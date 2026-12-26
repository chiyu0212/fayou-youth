import test from 'node:test'
import assert from 'node:assert/strict'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { DOCX_MIME, buildDocx, docxXmlToText, extractDocxText } from '../src/utils/docx.ts'

function zipWithDocumentXml(xml) {
  return zipSync({ 'word/document.xml': strToU8(xml) })
}

test('buildDocx 生成包含标题、正文、转义与样式的 docx', () => {
  const bytes = buildDocx('租房 <合同> & 附件', '第一行 A&B\n\n  <script> & "quotes" \n')
  assert.ok(bytes instanceof Uint8Array)
  assert.equal(DOCX_MIME, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  const files = unzipSync(bytes)
  for (const name of [
    '[Content_Types].xml',
    '_rels/.rels',
    'word/document.xml',
    'word/styles.xml',
    'word/_rels/document.xml.rels'
  ]) {
    assert.ok(files[name], `应包含 ${name}`)
  }
  const documentXml = strFromU8(files['word/document.xml'])
  assert.match(documentXml, /租房 &lt;合同&gt; &amp; 附件/)
  assert.match(documentXml, /&lt;script&gt; &amp; &quot;quotes&quot;/)
  assert.match(documentXml, /w:firstLineChars="200"/)
  assert.match(documentXml, /w:pgSz w:w="11906" w:h="16838"/)
  assert.match(documentXml, /w:eastAsia="黑体"/)
  const text = extractDocxText(bytes)
  assert.ok(text.startsWith('租房 <合同> & 附件\n由「法佑青年'))
  assert.ok(text.includes('第一行 A&B'))
  assert.ok(text.includes('<script> & "quotes"'))
  assert.ok(text.includes('不替代专业律师意见'))
})

test('buildDocx 处理空标题与非法控制字符', () => {
  const bytes = buildDocx('   ', '正文\u0001\u0008内容')
  const text = extractDocxText(bytes)
  assert.ok(text.includes('未命名文书'))
  assert.ok(text.includes('正文内容'))
})

test('docxXmlToText 提取段落、制表、换行、表格与 XML 实体', () => {
  const xml = `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>甲方</w:t></w:r><w:tab/><w:r><w:t xml:space="preserve">乙方 &amp; 丙方</w:t></w:r></w:p><w:p><w:r><w:t>第一行</w:t><w:br/><w:t>第二行</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>单元格A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>单元格B &#x4E2D; &#20013;</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t>结尾&unknown;&#xZZ;</w:t></w:r></w:p></w:body></w:document>`
  assert.equal(docxXmlToText(xml), '甲方\t乙方 & 丙方\n第一行\n第二行\n单元格A\t单元格B 中 中\n结尾&unknown;&#xZZ;')
})

test('docxXmlToText 处理空文本与多余空行', () => {
  assert.equal(docxXmlToText(''), '')
  const xml = '<w:p/><w:p/><w:p><w:r><w:t>A</w:t></w:r></w:p><w:p><w:r><w:t>B</w:t></w:r></w:p>'
  assert.equal(docxXmlToText(xml), 'A\nB')
})

test('extractDocxText 对无效压缩包、缺少正文与超大正文抛出明确错误', () => {
  assert.throws(() => extractDocxText(strToU8('not a zip file')), /DOCX_INVALID/)
  const withoutDocument = zipSync({ 'word/styles.xml': strToU8('<w:styles/>') })
  assert.throws(() => extractDocxText(withoutDocument), /DOCX_INVALID/)
  assert.throws(() => extractDocxText(new ArrayBuffer(0)), /DOCX_INVALID/)
  const huge = zipWithDocumentXml(`<w:t>${'x'.repeat(8 * 1024 * 1024 + 1)}</w:t>`)
  assert.throws(() => extractDocxText(huge), /DOCX_TOO_LARGE/)
})

test('extractDocxText 兼容 filter 未压缩空文档并接受 ArrayBuffer', () => {
  const xml = '<w:p><w:r><w:t>Direct</w:t></w:r></w:p>'
  const zipped = zipWithDocumentXml(xml)
  const buffer = zipped.buffer.slice(zipped.byteOffset, zipped.byteOffset + zipped.byteLength)
  assert.equal(extractDocxText(buffer), 'Direct')
  assert.equal(extractDocxText(zipWithDocumentXml('<w:document/>')), '')
})
