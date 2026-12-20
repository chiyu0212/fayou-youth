import { chromium } from './browser.mjs'

const browser = await chromium.launch({
  channel: 'chromium',
  headless: true
})
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
const errors = []
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(`[console] ${message.text()}`)
})
page.on('pageerror', (error) => errors.push(`[pageerror] ${error.message}`))

const base = 'http://127.0.0.1:5173'
const results = []

async function visit(route) {
  await page.goto(`${base}/#${route}`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(600)
}

await visit('/knowledge')
await page.locator('.article-card').first().click()
await page.locator('.el-dialog').waitFor({ state: 'visible' })
results.push(['knowledge-dialog', await page.locator('.article-detail__content').isVisible()])
await page.keyboard.press('Escape')

await visit('/agent')
const beforeMessages = await page.locator('.message-row').count()
await page.locator('.quick-prompt-list button').first().click()
const promptValue = await page.locator('.composer-box textarea').inputValue()
await page.locator('.composer-toolbar .el-button').click()
await page.waitForTimeout(3100)
const afterMessages = await page.locator('.message-row').count()
results.push(['agent-multiturn', Boolean(promptValue) && afterMessages >= beforeMessages + 2])

await visit('/document')
await page.locator('.generate-button').click()
await page.waitForTimeout(1500)
const paperVisible = await page.locator('.paper-preview').isVisible()
await page.locator('.preview-actions .primary').click()
await page.waitForTimeout(250)
const rows = await page.locator('.history-panel .el-table__row').count()
results.push(['document-generate-save', paperVisible && rows > 0, rows])

await visit('/contract')
await page.locator('.review-button').click()
await page.waitForTimeout(1600)
results.push([
  'contract-review',
  (await page.locator('.risk-item').count()) === 7,
  await page.locator('.risk-item').count()
])

await visit('/cases')
await page.locator('.case-card').first().click()
await page.locator('.case-detail').waitFor({ state: 'visible' })
results.push(['case-dialog', await page.locator('.case-detail__content').isVisible()])
await page.keyboard.press('Escape')

await visit('/risk')
results.push([
  'risk-alert-count',
  (await page.locator('.alert-card').count()) === 6,
  await page.locator('.alert-card').count()
])

await visit('/classroom')
await page.locator('.lesson-card').first().click()
await page.locator('.lesson-detail').waitFor({ state: 'visible' })
results.push(['classroom-dialog', await page.locator('.lesson-detail__content').isVisible()])
await page.keyboard.press('Escape')

await visit('/calendar')
await page.locator('.calendar-event').first().hover()
await page.waitForTimeout(500)
results.push(['calendar-hover', await page.locator('.event-popover').first().isVisible()])

await visit('/consult-records')
await page.locator('.view-detail-btn').first().click()
await page.locator('.consult-detail').waitFor({ state: 'visible' })
results.push(['consult-detail', await page.locator('.consult-timeline').isVisible()])
await page.keyboard.press('Escape')

await visit('/document-records')
await page.locator('.doc-table-card .text-action').first().click()
await page.locator('.doc-preview-dialog').waitFor({ state: 'visible' })
results.push(['document-record-preview', await page.locator('.preview-body').isVisible()])
await page.keyboard.press('Escape')

await visit('/contract-records')
await page.locator('.contract-table-card .text-action').first().click()
await page.locator('.record-report').waitFor({ state: 'visible' })
results.push(['contract-record-report', await page.locator('.record-report__stats').isVisible()])
await page.keyboard.press('Escape')

await visit('/quiz')
await page.getByRole('button', { name: /体验示例答案/ }).click()
await page.locator('.side-submit-btn').click()
await page.waitForTimeout(500)
const resultVisible = await page.locator('.result-banner').isVisible()
const scoreText = await page.locator('.result-score-ring strong').innerText()
results.push(['quiz-submit', resultVisible && scoreText === '100', scoreText])
await page
  .getByRole('button', { name: /再测一次/ })
  .first()
  .click()
await page.getByRole('button', { name: /体验示例答案/ }).click()
await page.locator('.question-card').first().locator('.option-item').first().click()
await page.locator('.side-submit-btn').click()
await page.waitForTimeout(500)
const wrongAnalysisVisible = await page.locator('.wrong-list').isVisible()
const wrongScore = await page.locator('.result-score-ring strong').innerText()
results.push(['quiz-wrong-analysis', wrongAnalysisVisible && wrongScore === '90', wrongScore])

await visit('/profile')
await page.locator('.el-autocomplete input').click()
await page.waitForTimeout(350)
const suggestions = await page.locator('.el-autocomplete-suggestion li').count()
await page.keyboard.press('Escape')
await page.locator('.profile-avatar-wrap input').setInputFiles('.screenshots/dashboard.png')
await page.waitForTimeout(400)
const avatarPreviewVisible = await page.locator('.profile-avatar img').isVisible()
await page.locator('.profile-save-top').click()
await page.waitForTimeout(1000)
results.push(['profile-name-history', suggestions >= 3, suggestions])
results.push(['profile-avatar-upload', avatarPreviewVisible])

console.log(JSON.stringify(results, null, 2))
console.log('ERRORS', errors.length)
for (const error of errors) console.log(error)
await browser.close()
