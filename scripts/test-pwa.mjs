import { chromium } from './browser.mjs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const profile = await mkdtemp(join(tmpdir(), 'fayou-pwa-'))
const context = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true
})
const page = context.pages()[0]
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text())
})

await page.goto('http://127.0.0.1:8080/', { waitUntil: 'networkidle' })
const swReady = await page.evaluate(async () => {
  const registration = await navigator.serviceWorker.ready
  return Boolean(registration.active)
})
await page.waitForTimeout(1500)
await context.setOffline(true)
await page.reload({ waitUntil: 'domcontentloaded' })
await page.waitForTimeout(1200)
const offline = {
  title: await page.title(),
  heading: await page.locator('h1').first().innerText(),
  controlled: await page.evaluate(() => Boolean(navigator.serviceWorker.controller))
}

await page.screenshot({ path: '.screenshots/pwa-mobile-offline.png', fullPage: false })
await context.close()

const restartedContext = await chromium.launchPersistentContext(profile, {
  channel: 'chromium',
  headless: true,
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  offline: true
})
const restartedPage = restartedContext.pages()[0]
await restartedPage.goto('http://127.0.0.1:8080/', { waitUntil: 'domcontentloaded', timeout: 15000 })
await restartedPage.waitForTimeout(1200)
const restartedOffline = {
  title: await restartedPage.title(),
  heading: await restartedPage.locator('h1').first().innerText(),
  controlled: await restartedPage.evaluate(() => Boolean(navigator.serviceWorker.controller))
}
console.log(JSON.stringify({ swReady, offline, restartedOffline, errors }, null, 2))
await restartedContext.close()
await rm(profile, { recursive: true, force: true })
