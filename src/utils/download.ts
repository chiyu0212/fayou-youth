import { DOCX_MIME, buildDocx } from './docx'

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function downloadText(content: string, filename: string): void {
  downloadBlob(new Blob([content], { type: 'text/plain;charset=utf-8' }), filename)
}

export function downloadDocx(title: string, content: string, filename: string): void {
  const bytes = buildDocx(title, content)
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
  downloadBlob(new Blob([buffer], { type: DOCX_MIME }), filename.endsWith('.docx') ? filename : `${filename}.docx`)
}

export function downloadHtml(content: string, filename: string, title = '法佑青年导出文件'): void {
  const safeTitle = escapeHtml(title)
  const safeContent = escapeHtml(content)
  const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    body { max-width: 820px; margin: 48px auto; padding: 0 36px; color: #1a2b23; font-family: "Microsoft YaHei", sans-serif; line-height: 1.9; }
    h1 { text-align: center; font-size: 24px; }
    .meta { color: #718078; font-size: 12px; text-align: center; border-bottom: 1px solid #dce6e0; padding-bottom: 18px; }
    .content { white-space: pre-wrap; font-size: 14px; }
    .footer { margin-top: 40px; color: #8a978f; font-size: 11px; text-align: center; }
  </style>
</head>
<body>
  <h1>${safeTitle}</h1>
  <div class="meta">由「法佑青年 · 大学生普法 Agent」生成 · ${new Date().toLocaleString('zh-CN')}</div>
  <div class="content">${safeContent}</div>
  <div class="footer">本文件由智能普法系统辅助生成，仅用于学习与参考，不替代专业律师意见。</div>
</body>
</html>`
  downloadBlob(
    new Blob([html], { type: 'text/html;charset=utf-8' }),
    filename.endsWith('.html') ? filename : `${filename}.html`
  )
}

export function formatCount(value: unknown): string {
  return Number(value).toLocaleString('zh-CN')
}

export function escapeHtml(text: unknown): string {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}
