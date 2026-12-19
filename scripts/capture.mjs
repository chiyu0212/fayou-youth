import { chromium } from './browser.mjs'
import { mkdir } from 'node:fs/promises'

const routes = [
  ['dashboard', '/'],
  ['knowledge', '/#/knowledge'],
  ['agent', '/#/agent'],
  ['document', '/#/document'],
  ['contract', '/#/contract'],
  ['cases', '/#/cases'],
  ['risk', '/#/risk'],
  ['classroom', '/#/classroom'],
  ['calendar', '/#/calendar'],
  ['consult-records', '/#/consult-records'],
  ['document-records', '/#/document-records'],
  ['contract-records', '/#/contract-records'],
  ['quiz', '/#/quiz'],
  ['profile', '/#/profile']
]

const browser = await chromium.launch({
  channel: 'chromium',
  headless: true
})
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 })
const errors = []
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`[console] ${message.text()}`)
})
page.on('pageerror', (error) => errors.push(`[pageerror] ${error.message}`))

await mkdir('.screenshots', { recursive: true })
for (const [name, route] of routes) {
  await page.goto(`http://127.0.0.1:5173${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(1000)
  const info = await page.evaluate(() => ({
    title: document.title,
    height: document.documentElement.scrollHeight,
    contentHeight: document.querySelector('.page-content')?.scrollHeight || 0,
    emptyText: document.body.innerText.trim().length,
    charts: document.querySelectorAll('canvas').length,
    dialogs: document.querySelectorAll('.el-dialog').length
  }))
  await page.screenshot({ path: `.screenshots/${name}.png`, fullPage: true })
  console.log(JSON.stringify({ name, route, ...info }))
}

console.log('ERRORS', errors.length)
for (const error of errors) console.log(error)
await browser.close()
