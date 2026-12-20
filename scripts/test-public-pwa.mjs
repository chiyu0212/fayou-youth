import { chromium } from './browser.mjs'
import { readFile } from 'node:fs/promises'

const url = (await readFile('手机公网访问地址.txt', 'utf8')).trim()
const browser = await chromium.launch({
  channel: 'chromium',
  headless: true
})
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text())
})

await page.goto(url, { waitUntil: 'load', timeout: 150000 })
const swReady = await page.evaluate(async () => {
  const registration = await navigator.serviceWorker.ready
  return Boolean(registration.active)
})
console.log(
  JSON.stringify(
    {
      url,
      title: await page.title(),
      heading: await page.locator('h1').first().innerText(),
      swReady,
      errors
    },
    null,
    2
  )
)
await browser.close()
