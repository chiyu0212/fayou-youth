// 将技术文档 HTML 打印为 A4 PDF（使用项目内 Chromium，不修改系统配置）。
import { chromium } from '../../scripts/browser.mjs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const dir = resolve('docs/technical')
const htmlPath = resolve(dir, '法佑青年-技术文档.html')
const pdfPath = resolve(dir, '法佑青年-大学生普法Agent-技术文档.pdf')
const footer = `<div style="width:100%;padding:0 13mm;font-family:Microsoft YaHei,Arial,sans-serif;font-size:7.5pt;color:#6b7c73;display:flex;justify-content:space-between;"><span>法佑青年 · 大学生普法 Agent｜技术文档 V1.0</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`
const browser = await chromium.launch({ channel: 'chromium', headless: true })
try {
  const page = await browser.newPage()
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  await page.pdf({
    path: pdfPath,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: true,
    margin: { top: '14mm', bottom: '16mm', left: '13mm', right: '13mm' },
    headerTemplate: '<span></span>',
    footerTemplate: footer
  })
  console.log('PDF generated:', pdfPath)
} finally {
  await browser.close()
}
