import { chromium } from './browser.mjs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const browser = await chromium.launch({
  channel: 'chromium',
  headless: true
})
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
const errors = []
const failedRequests = []
page.on('pageerror', (error) => errors.push(error.message))
page.on('console', (message) => {
  if (message.type() === 'error' && !message.text().includes('favicon')) errors.push(message.text())
})
page.on('requestfailed', (request) => failedRequests.push(request.url()))

const url = pathToFileURL(resolve('法佑青年-离线版.html')).href
await page.goto(url, { waitUntil: 'load' })
await page.waitForTimeout(1800)
const dashboard = {
  title: await page.title(),
  heading: await page.locator('h1').first().innerText(),
  charts: await page.locator('canvas').count()
}

await page.getByRole('button', { name: /AI普法Agent/ }).click()
await page.waitForTimeout(1200)
const agent = {
  url: page.url().split('#')[1],
  heading: await page.locator('h1').first().innerText(),
  messages: await page.locator('.message-row').count()
}

await page.screenshot({ path: '.screenshots/offline-file.png', fullPage: false })

// 离线单文件内验证：问答本地检索展示案例来源，文书可生成并保存到本机记录。
await page.locator('.composer-box textarea').fill('奶茶店兼职离职被拒付工资怎么办？')
await page.locator('.composer-toolbar').getByRole('button', { name: /发送/ }).click()
await page.waitForSelector('.case-source-card', { timeout: 20000 })
const offlineAgent = {
  knowledgeCards: await page.locator('.source-card').count(),
  caseCards: await page.locator('.case-source-card').count(),
  modeBadge: await page.locator('.message-row.assistant .ai-badge').last().innerText()
}
await page.screenshot({ path: '.screenshots/offline-agent-cases.png', fullPage: false })

// 离线法条精确命中：本地法条库展示官方原文与来源，不调用在线模型。
await page.locator('.composer-box textarea').fill('民法典第20条是什么')
await page.locator('.composer-toolbar').getByRole('button', { name: /发送/ }).click()
await page.waitForSelector('.statute-card', { timeout: 20000 })
const offlineStatute = {
  cards: await page.locator('.statute-card').count(),
  hasArticle20: (await page.locator('.statute-card').first().innerText()).includes(
    '不满八周岁的未成年人为无民事行为能力人'
  ),
  emptyStateHidden: (await page.locator('.rag-empty').count()) === 0,
  firstCardVisible: await page.locator('.statute-card').first().isVisible()
}
await page.screenshot({ path: '.screenshots/offline-agent-statute.png', fullPage: false })

// 离线问答同样把每轮问答写入本机咨询记录，记录页区分本机与示例。
await page.waitForFunction(
  () => {
    try {
      return JSON.parse(localStorage.getItem('fayou.consultations.v1') || '[]').length >= 2
    } catch {
      return false
    }
  },
  { timeout: 10000 }
)
const offlineConsultStored = await page.evaluate(() => {
  try {
    return JSON.parse(localStorage.getItem('fayou.consultations.v1') || '[]')
  } catch {
    return []
  }
})
await page.evaluate(() => {
  window.location.hash = '#/consult-records'
})
await page.waitForTimeout(900)
const offlineConsultRecords = {
  stored: offlineConsultStored.length,
  storedModes: [...new Set(offlineConsultStored.map((item) => item.generationMode))],
  storedHasAnswer: offlineConsultStored.every((item) => typeof item.answer === 'string' && item.answer.length > 0),
  realRowActions: await page.locator('.records-page .el-table__row').first().getByRole('button').allInnerTexts(),
  demoTagRows: await page.locator('.records-page .demo-tag').count()
}
await page.screenshot({ path: '.screenshots/offline-consult-records.png', fullPage: false })

await page.evaluate(() => {
  window.location.hash = '#/document'
})
await page.waitForTimeout(900)
await page.getByRole('button', { name: /按模板生成文书/ }).click()
await page
  .locator('.preview-actions')
  .getByRole('button', { name: /^保存$|更新保存/ })
  .click()
await page.waitForTimeout(500)
const offlineStorage = await page.evaluate(() => {
  try {
    return JSON.parse(localStorage.getItem('fayou.documents.v1') || '[]').length
  } catch {
    return -1
  }
})
const offlineDocument = {
  historyRows: await page.locator('.history-panel .el-table__row').count(),
  persistedRecords: offlineStorage
}
await page.screenshot({ path: '.screenshots/offline-document.png', fullPage: false })

// 离线单文件内验证：合同规则审查后记录写入本机，记录页可查看命中明细。
await page.evaluate(() => {
  window.location.hash = '#/contract'
})
await page.waitForTimeout(900)
await page.getByRole('button', { name: /开始规则审查/ }).click()
await page.waitForTimeout(700)
const offlineContractStored = await page.evaluate(() => {
  try {
    const list = JSON.parse(localStorage.getItem('fayou.contracts.v1') || '[]')
    return { count: list.length, findings: list[0]?.findings?.length || 0 }
  } catch {
    return { count: -1, findings: 0 }
  }
})
await page.evaluate(() => {
  window.location.hash = '#/contract-records'
})
await page.waitForTimeout(900)
const offlineContract = {
  stored: offlineContractStored.count,
  storedFindings: offlineContractStored.findings,
  realRowExists: await page
    .locator('.contract-records-page .el-table__row')
    .first()
    .getByRole('button', { name: '导出' })
    .count(),
  demoTagRows: await page.locator('.contract-records-page .demo-tag').count()
}
await page.screenshot({ path: '.screenshots/offline-contract-records.png', fullPage: false })

// 回到首页：统计卡与最近动态读取同一浏览器保存的本机记录
await page.evaluate(() => {
  window.location.hash = '#/'
})
await page.waitForTimeout(1000)
const offlineDashboard = {
  statCards: await page.locator('.stat-card').count(),
  activityItems: await page.locator('.activity-item').count(),
  canvases: await page.locator('canvas').count()
}

console.log(
  JSON.stringify(
    {
      dashboard,
      agent,
      offlineAgent,
      offlineStatute,
      offlineConsultRecords,
      offlineDocument,
      offlineContract,
      offlineDashboard,
      errors,
      failedRequests
    },
    null,
    2
  )
)
await browser.close()
if (
  errors.length ||
  failedRequests.length ||
  !offlineAgent.caseCards ||
  !offlineStatute.cards ||
  !offlineStatute.emptyStateHidden ||
  !offlineStatute.firstCardVisible ||
  offlineConsultRecords.stored < 2 ||
  !offlineConsultRecords.storedHasAnswer ||
  !offlineConsultRecords.realRowActions.includes('删除') ||
  !offlineConsultRecords.demoTagRows ||
  offlineDocument.historyRows < 1 ||
  offlineContract.stored < 1 ||
  offlineContract.realRowExists < 1 ||
  !offlineContract.demoTagRows ||
  offlineDashboard.statCards !== 5 ||
  offlineDashboard.activityItems < 1
)
  process.exitCode = 1
