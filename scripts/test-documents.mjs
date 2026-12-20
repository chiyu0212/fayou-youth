import assert from 'node:assert/strict'
import { chromium } from './browser.mjs'

const baseUrl = process.argv[2] || 'http://127.0.0.1:5174'
const marker = 'UI测试标记-20261219'
const results = {}
const errors = []

function watch(page) {
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('favicon')) errors.push(`console: ${message.text()}`)
  })
}

const browser = await chromium.launch({ channel: 'chromium', headless: true })
try {
  // 1. 文书生成 -> 编辑正文 -> 保存 -> 刷新 -> 记录页读取 -> 继续编辑 -> 删除
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } })
  const page = await context.newPage()
  watch(page)
  await page.goto(`${baseUrl}/#/document`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /按模板生成文书/ }).click()
  await page.getByRole('button', { name: /编辑正文/ }).click()
  const editDialog = page.locator('.el-dialog:visible')
  const textarea = editDialog.locator('textarea')
  const original = await textarea.inputValue()
  await textarea.fill(`${original}\n${marker}`)
  await editDialog.getByRole('button', { name: '应用修改' }).click()
  await page.waitForTimeout(400)
  assert.ok((await page.locator('.paper-body').innerText()).includes(marker), '正文编辑后预览应包含修改内容')
  await page
    .locator('.preview-actions')
    .getByRole('button', { name: /^保存$|更新保存/ })
    .click()
  await page.waitForTimeout(500)
  const savedRaw = await page.evaluate(() => localStorage.getItem('fayou.documents.v1'))
  const saved = JSON.parse(savedRaw || '[]')
  assert.equal(saved.length, 1, '保存后本机应只有 1 份用户记录')
  assert.ok(saved[0].content.includes(marker), '本机记录应保存编辑后的正文')
  assert.equal(saved[0].form.template, 'labor', '本机记录应保存表单快照用于继续编辑')
  const recordId = saved[0].id
  results.savedId = recordId
  results.savedVersion = saved[0].version

  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  assert.equal(await page.locator('.history-panel .el-table__row').count(), 1, '刷新后生成页应显示本机记录')

  await page.goto(`${baseUrl}/#/document-records`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  await page.screenshot({ path: '.screenshots/documents-records-desktop.png', fullPage: false })
  const firstRow = page.locator('.doc-table-card .el-table__body-wrapper tbody tr').first()
  assert.ok((await firstRow.innerText()).includes('兼职劳务维权申请书'), '记录页首行应为本机保存的文书')
  assert.ok((await firstRow.locator('.demo-tag').count()) === 0, '本机记录不应标记为示例')

  await firstRow.getByRole('button', { name: '查看' }).click()
  const previewDialog = page.locator('.el-dialog:visible')
  assert.ok((await previewDialog.locator('.preview-body').innerText()).includes(marker), '记录页预览应读取保存的正文')
  await previewDialog.getByRole('button', { name: '继续编辑' }).click()
  await page.waitForTimeout(700)
  assert.ok(page.url().includes('record='), '继续编辑应跳转并携带记录编号')
  assert.ok((await page.locator('.paper-body').innerText()).includes(marker), '继续编辑应载入已保存正文')
  await page.locator('.preview-actions').getByRole('button', { name: '更新保存' }).click()
  await page.waitForTimeout(500)
  const updated = JSON.parse((await page.evaluate(() => localStorage.getItem('fayou.documents.v1'))) || '[]')
  assert.equal(updated.length, 1, '更新保存不应新增重复记录')
  assert.equal(updated[0].version, 'V1.1', '再次保存应递增小版本号')
  results.updatedVersion = updated[0].version

  await page.goto(`${baseUrl}/#/document-records`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  await page
    .locator('.doc-table-card .el-table__body-wrapper tbody tr')
    .first()
    .getByRole('button', { name: '删除' })
    .click()
  await page.locator('.el-message-box').getByRole('button', { name: '确认删除' }).click()
  await page.waitForTimeout(500)
  const afterDelete = JSON.parse((await page.evaluate(() => localStorage.getItem('fayou.documents.v1'))) || '[]')
  assert.equal(afterDelete.length, 0, '删除后本机存储应为空')
  assert.equal(
    (await page.locator('.doc-table-card .el-table__body-wrapper .demo-tag').count()) > 0,
    true,
    '示例记录仍应保留并标记'
  )
  results.deleteOk = true

  // 合同审查记录页为示例数据页，确认移除虚构统计后页面可正常渲染并明确标注演示。
  await page.goto(`${baseUrl}/#/contract-records`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const contractText = await page.locator('.contract-records-page').innerText()
  assert.ok(
    contractText.includes('演示数据') && contractText.includes('本地合同规则数'),
    '合同记录页应标明演示数据并展示真实规则数'
  )
  assert.ok(!contractText.includes('96.8'), '合同记录页不应再显示虚构识别率')
  results.contractRecordsHonest = true

  // 2. 新的浏览器上下文看不到上一上下文的本地文书（本机存储隔离）
  const isolated = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const mobile = await isolated.newPage()
  watch(mobile)
  await mobile.goto(`${baseUrl}/#/document-records`, { waitUntil: 'networkidle' })
  await mobile.waitForTimeout(400)
  const isolatedRecords = await mobile.evaluate(() => localStorage.getItem('fayou.documents.v1'))
  assert.equal(isolatedRecords, null, '新浏览器上下文不应共享前一个本机存储')
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  results.mobileRecordsOverflowPx = overflow
  assert.ok(overflow <= 2, `手机宽度下记录页不应横向溢出，实际 ${overflow}px`)

  // 3. 手机宽度问答：案例来源展示与跳转案例详情
  await mobile.goto(`${baseUrl}/#/agent`, { waitUntil: 'networkidle' })
  await mobile.locator('.composer-box textarea').fill('奶茶店兼职离职被拒付工资怎么办？')
  await mobile.locator('.composer-toolbar').getByRole('button', { name: /发送/ }).click()
  await mobile.waitForSelector('.case-source-card', { timeout: 20000 })
  const caseCount = await mobile.locator('.case-source-card').count()
  assert.ok(caseCount > 0, '问答应展示关联公开案例')
  const caseText = await mobile.locator('.case-source-card').first().innerText()
  assert.ok(caseText.includes('云南长安网') && caseText.includes('原文定位') === false, '案例卡片应展示来源与日期')
  assert.ok(caseText.includes('云南长安网') && caseText.includes('2024-08-15'), '案例卡片应展示来源与日期')
  const agentOverflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  results.mobileAgentOverflowPx = agentOverflow
  assert.ok(agentOverflow <= 2, `手机宽度下问答页不应横向溢出，实际 ${agentOverflow}px`)
  await mobile.screenshot({ path: '.screenshots/agent-cases-mobile.png', fullPage: false })
  await mobile
    .locator('.case-source-card')
    .first()
    .getByRole('button', { name: /查看案例/ })
    .click()
  await mobile.waitForTimeout(700)
  assert.ok(mobile.url().includes('/cases?id=1'), '点击案例应跳转到案例库并定位到对应案例')
  assert.ok(
    (await mobile.locator('.el-dialog:visible').innerText()).includes('奶茶店拒付'),
    '案例详情弹窗应展示对应案例'
  )
  results.agentCaseJump = true
  await isolated.close()
  await context.close()
} finally {
  await browser.close()
}

assert.deepEqual(errors, [], `页面出现错误：${errors.join('; ')}`)
console.log(JSON.stringify({ ok: true, results, errors }, null, 2))
