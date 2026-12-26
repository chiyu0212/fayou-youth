import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const MAX_DOCUMENT_XML_BYTES = 8 * 1024 * 1024

const XML_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }

function decodeXmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (match, entity: string) => {
    if (entity.startsWith('#')) {
      const isHex = entity[1] === 'x' || entity[1] === 'X'
      const code = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : match
    }
    return XML_ENTITIES[entity] ?? match
  })
}

// 从 word/document.xml 读取正文：保留段落换行、制表符、表格单元格与软换行；忽略域代码与修订删除文本。
export function docxXmlToText(xml: string): string {
  const tokenPattern =
    /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br[^>]*\/>|<w:cr\s*\/>|<\/w:p>|<w:p\s*\/>|<\/w:tc>|<\/w:tr>/g
  let text = ''
  for (const match of xml.matchAll(tokenPattern)) {
    const token = match[0]
    if (match[1] !== undefined) {
      text += decodeXmlEntities(match[1])
    } else if (token.startsWith('<w:tab')) {
      text += '\t'
    } else if (token.startsWith('<w:br') || token.startsWith('<w:cr')) {
      text += '\n'
    } else if (token === '</w:p>' || token === '<w:p/>') {
      text += '\n'
    } else if (token === '</w:tc>') {
      text = `${text.replace(/\n+$/, '')}\t`
    } else if (token === '</w:tr>') {
      text += '\n'
    }
  }
  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function extractDocxText(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, { filter: (file) => file.name.toLowerCase() === 'word/document.xml' })
  } catch {
    throw new Error('DOCX_INVALID')
  }
  const documentXml = files['word/document.xml']
  if (!documentXml) throw new Error('DOCX_INVALID')
  if (documentXml.length > MAX_DOCUMENT_XML_BYTES) throw new Error('DOCX_TOO_LARGE')
  return docxXmlToText(strFromU8(documentXml))
}

function stripInvalidXmlChars(text: string): string {
  let result = ''
  for (const char of text) {
    const code = char.codePointAt(0) || 0
    const valid =
      code === 0x9 ||
      code === 0xa ||
      code === 0xd ||
      (code >= 0x20 && code <= 0xd7ff) ||
      (code >= 0xe000 && code <= 0xfffd) ||
      (code >= 0x10000 && code <= 0x10ffff)
    if (valid) result += char
  }
  return result
}

function escapeXml(text: string): string {
  return stripInvalidXmlChars(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

interface RunStyle {
  size: number
  bold?: boolean
  color?: string
  font?: string
}

function runXml(text: string, style: RunStyle): string {
  const font = style.font ?? '宋体'
  const rPr = [
    `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="${font}" w:cs="Times New Roman"/>`,
    style.bold ? '<w:b/><w:bCs/>' : '',
    style.color ? `<w:color w:val="${style.color}"/>` : '',
    `<w:sz w:val="${style.size}"/><w:szCs w:val="${style.size}"/>`
  ].join('')
  return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`
}

function buildDocumentXml(title: string, content: string): string {
  const normalizedTitle = title.replace(/\s+/g, ' ').trim() || '未命名文书'
  const meta = `由「法佑青年 · 大学生普法 Agent」生成 · ${new Date().toLocaleString('zh-CN', { hour12: false })}`
  const paragraphs: string[] = [
    `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="0" w:after="120"/></w:pPr>${runXml(normalizedTitle, { size: 36, bold: true, font: '黑体' })}</w:p>`,
    `<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="240"/></w:pPr>${runXml(meta, { size: 20, color: '718078' })}</w:p>`
  ]
  for (const rawLine of content.replace(/\r\n?/g, '\n').split('\n')) {
    const line = rawLine.replace(/[ \t]+$/, '')
    if (!line.trim()) {
      paragraphs.push('<w:p/>')
      continue
    }
    paragraphs.push(
      `<w:p><w:pPr><w:spacing w:line="360" w:lineRule="auto" w:after="60"/><w:ind w:firstLineChars="200"/><w:jc w:val="both"/></w:pPr>${runXml(line, { size: 24 })}</w:p>`
    )
  }
  paragraphs.push(
    `<w:p><w:pPr><w:spacing w:before="360"/><w:jc w:val="center"/></w:pPr>${runXml('本文件由「法佑青年 · 大学生普法 Agent」辅助生成，仅用于学习与参考，不替代专业律师意见。', { size: 16, color: '8A978F' })}</w:p>`
  )
  return `${XML_HEADER}<w:document xmlns:w="${WORD_NS}"><w:body>${paragraphs.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="851" w:footer="992" w:gutter="0"/></w:sectPr></w:body></w:document>`
}

export function buildDocx(title: string, content: string): Uint8Array {
  const contentTypes = `${XML_HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`
  const rootRels = `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
  const documentRels = `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
  const styles = `${XML_HEADER}<w:styles xmlns:w="${WORD_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rootRels),
    'word/document.xml': strToU8(buildDocumentXml(title, content)),
    'word/styles.xml': strToU8(styles),
    'word/_rels/document.xml.rels': strToU8(documentRels)
  }
  return zipSync(files, { level: 6 })
}

export { DOCX_MIME }
