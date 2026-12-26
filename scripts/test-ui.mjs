import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { chromium } from './browser.mjs'

const baseUrl = process.argv[2] || 'http://127.0.0.1:5174'
const errors = []
const results = {}

function watch(page) {
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('favicon')) errors.push(`console: ${message.text()}`)
  })
}

const browser = await chromium.launch({ channel: 'chromium', headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } })
  const page = await context.newPage()
  watch(page)

  await page.goto(`${baseUrl}/#/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)

  await page.waitForSelector('.skip-link', { state: 'attached' })
  await page.keyboard.press('Tab')
  assert.equal(
    (await page.evaluate(() => document.activeElement?.textContent?.trim())) || '',
    '跳到主要内容',
    '首次 Tab 应聚焦跳转链接'
  )

  const kbd = await page.locator('.global-search kbd').innerText()
  assert.match(kbd, /^(Ctrl K|⌘ K)$/, '快捷键提示应按平台显示')
  await page.keyboard.press('Control+K')
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute('aria-label')),
    '搜索法律问题、案例或文书关键词',
    'Ctrl+K 应聚焦全局搜索'
  )
  await page.keyboard.type('兼职押金不退')
  await page.keyboard.press('Enter')
  await page.waitForURL(/#\/agent\?q=/, { timeout: 5000 })
  await page.waitForFunction(
    () => document.querySelector('.composer-box textarea')?.value === '兼职押金不退',
    undefined,
    { timeout: 5000 }
  )
  assert.ok(page.url().includes('/agent?q='), '搜索应跳转 Agent 并携带关键词')
  assert.equal(await page.locator('.composer-box textarea').inputValue(), '兼职押金不退', 'Agent 输入框应预填搜索词')
  results.searchShortcut = true

  await page.locator('.global-search input').fill('租房押金')
  await page.locator('.global-search input').press('Enter')
  await page.waitForFunction(() => document.querySelector('.composer-box textarea')?.value === '租房押金', undefined, {
    timeout: 5000
  })
  assert.equal(
    await page.locator('.composer-box textarea').inputValue(),
    '租房押金',
    '已在 Agent 页再次搜索应更新输入框'
  )
  results.searchWhileOnAgent = true

  assert.equal(await page.locator('.notice-dot').count(), 0, '通知按钮不应常驻红点')
  await page.locator('.topbar-icon-btn').click()
  await page.waitForSelector('.el-message')
  assert.ok((await page.locator('.el-message').last().innerText()).includes('暂未接入消息通知'), '通知按钮应如实提示')
  results.noticeHonest = true

  assert.ok((await page.locator('.system-status').innerText()).includes('服务运行正常'), '侧栏应显示真实服务状态')
  assert.equal(await page.locator('button.assistant-mini').count(), 1, '侧栏 Agent 入口应为可点击按钮')
  await page.locator('.assistant-mini').click()
  await page.waitForTimeout(300)
  assert.ok(page.url().includes('/agent'), '侧栏入口应跳转 Agent')
  results.serviceStatusAndEntry = true

  for (const route of ['/contract', '/document', '/knowledge', '/calendar', '/risk']) {
    await page.goto(`${baseUrl}/#${route}`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(300)
    assert.equal(await page.locator('.refresh-button').count(), 0, `${route} 不应显示无实际动作的刷新按钮`)
  }
  await page.goto(`${baseUrl}/#/`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  assert.equal(await page.locator('.refresh-button').count(), 1, '首页应保留真实刷新按钮')
  await page.locator('.refresh-button').click()
  await page.waitForSelector('.el-message')
  assert.ok((await page.locator('.el-message').last().innerText()).includes('当前页面数据已刷新'), '刷新提示应准确')
  results.refreshHonest = true

  await page.goto(`${baseUrl}/#/not-a-real-route`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  assert.ok(!page.url().includes('not-a-real-route'), '未知路由应回到首页')
  results.unknownRouteRedirect = true

  await page.goto(`${baseUrl}/#/agent`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  assert.equal(
    await page.locator('.message-actions button', { hasText: '有帮助' }).count(),
    0,
    '未接入的反馈按钮应移除'
  )
  assert.equal(await page.locator('.composer-toolbar button[title="添加附件"]').count(), 0, '未接入的附件按钮应移除')
  assert.equal(await page.locator('.chat-head__meta button').count(), 0, '无效的更多设置按钮应移除')

  const beforeImeRows = await page.locator('.message-row').count()
  await page.locator('.composer-box textarea').fill('输入法组合测试')
  await page
    .locator('.composer-box textarea')
    .dispatchEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })
  await page.waitForTimeout(200)
  assert.equal(await page.locator('.message-row').count(), beforeImeRows, '输入法组合态回车不应发送')
  assert.equal(await page.locator('.composer-box textarea').inputValue(), '输入法组合测试')
  await page.locator('.composer-box textarea').fill('')
  results.imeGuard = true

  await page.evaluate(() => localStorage.removeItem('fayou.consultations.v1'))
  await page.route('**/api/agent/stream', async () => {
    await new Promise(() => {})
  })
  await page.locator('.composer-box textarea').fill('停止生成测试问题')
  await page.locator('.composer-toolbar').getByRole('button', { name: /发送/ }).click()
  await page.waitForSelector('.composer-toolbar .el-button:has-text("停止生成")', { timeout: 5000 })
  await page
    .locator('.composer-toolbar')
    .getByRole('button', { name: /停止生成/ })
    .click()
  await page.waitForFunction(() => document.body.innerText.includes('已停止生成'), undefined, { timeout: 5000 })
  const stoppedBadge = await page.locator('.message-row.assistant .ai-badge').last().innerText()
  const stoppedWarning = await page.locator('.message-warning').last().innerText()
  const saved = await page.evaluate(() => localStorage.getItem('fayou.consultations.v1'))
  assert.ok(stoppedBadge.includes('已停止生成'), `停止后徽标应标记未完成，实际 ${stoppedBadge}`)
  assert.ok(stoppedWarning.includes('已停止生成'), '停止后应显示说明')
  assert.equal(await page.locator('.agent-identity em').innerText(), '已停止生成', '会话头部应标记已停止生成')
  assert.equal(saved, null, '停止的未完成回答不应写入咨询记录')
  assert.ok(
    await page
      .locator('.composer-toolbar')
      .getByRole('button', { name: /^发送$/ })
      .isVisible(),
    '停止后发送按钮应恢复'
  )
  await page.unroute('**/api/agent/stream')

  let nextBody = null
  await page.route('**/api/agent/stream', async (route) => {
    nextBody = route.request().postDataJSON()
    await route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: 'not-an-sse-stream'
    })
  })
  await page.locator('.composer-box textarea').fill('停止后继续追问')
  await page
    .locator('.composer-toolbar')
    .getByRole('button', { name: /^发送$/ })
    .click()
  await page.waitForFunction(
    () => !document.querySelector('.composer-toolbar')?.innerText.includes('停止生成'),
    undefined,
    { timeout: 5000 }
  )
  assert.ok(nextBody && Array.isArray(nextBody.history), '追问请求应携带对话历史')
  assert.ok(
    nextBody.history.every((item) => !(item.role === 'assistant' && item.content.includes('已停止生成'))),
    '已停止的未完成回答不应进入后续对话历史'
  )
  assert.ok(
    nextBody.history.some((item) => item.role === 'user' && item.content.includes('停止生成测试问题')),
    '停止前的用户问题应保留在对话历史中'
  )
  await page.unroute('**/api/agent/stream')
  await page.getByRole('button', { name: /新建对话/ }).click()
  await page.waitForTimeout(300)
  assert.ok(
    await page
      .locator('.composer-toolbar')
      .getByRole('button', { name: /^发送$/ })
      .isVisible()
  )
  results.stopGeneration = true

  await page.goto(`${baseUrl}/#/knowledge`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  await page.locator('.card-read-btn').first().focus()
  await page.keyboard.press('Enter')
  await page.locator('.el-dialog:visible .article-detail__content').waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  results.knowledgeKeyboard = true

  await page.goto(`${baseUrl}/#/cases`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  await page.locator('.read-case-btn').first().focus()
  await page.keyboard.press('Enter')
  await page.locator('.el-dialog:visible .case-detail__content').waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  results.caseKeyboard = true

  await page.goto(`${baseUrl}/#/classroom`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  await page.locator('.lesson-card h3 button').first().focus()
  await page.keyboard.press('Enter')
  await page.locator('.el-dialog:visible .lesson-detail__content').waitFor({ state: 'visible' })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
  results.classroomKeyboard = true

  await page.goto(`${baseUrl}/#/contract`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: /上传合同文件/ }).click()
  const dataTransfer = await page.evaluateHandle(() => {
    const transfer = new DataTransfer()
    transfer.items.add(
      new File(['房屋租赁合同\n第一条 押金概不退还。\n第二条 租赁期内甲方有权随时涨租。'], '拖拽测试合同.txt', {
        type: 'text/plain'
      })
    )
    return transfer
  })
  await page.locator('.upload-dropzone').dispatchEvent('drop', { dataTransfer })
  await page.waitForFunction(() => document.querySelectorAll('.risk-item').length > 0, undefined, { timeout: 5000 })
  assert.ok(
    (await page.locator('.upload-dropzone strong').innerText()).includes('拖拽测试合同.txt'),
    '拖拽上传应显示文件名'
  )
  await page.getByRole('button', { name: /粘贴合同文本/ }).click()
  await page.waitForTimeout(200)
  assert.ok(
    (await page.locator('.contract-textarea').inputValue()).includes('房屋租赁合同'),
    '拖拽上传应把文件正文填入合同文本并自动审查'
  )
  results.contractDrop = true

  await page.goto(`${baseUrl}/#/contract`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  await page.getByRole('button', { name: /上传合同文件/ }).click()
  await page.locator('.upload-dropzone input[type="file"]').setInputFiles({
    name: '房屋租赁合同-示例.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: readFileSync(new URL('./fixtures/contract-sample.docx', import.meta.url))
  })
  await page.waitForFunction(
    () => document.querySelector('.upload-dropzone strong')?.textContent?.includes('示例.docx'),
    undefined,
    { timeout: 5000 }
  )
  await page.waitForFunction(() => document.querySelectorAll('.risk-item').length > 0, undefined, { timeout: 5000 })
  await page.getByRole('button', { name: /粘贴合同文本/ }).click()
  await page.waitForTimeout(200)
  const docxText = await page.locator('.contract-textarea').inputValue()
  assert.ok(docxText.includes('房屋租赁合同') && docxText.includes('押金概不退还'), 'Word 上传应提取正文并触发自动审查')
  results.contractDocx = true

  await page.goto(`${baseUrl}/#/calendar`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  assert.equal(await page.locator('.calendar-nav button').first().getAttribute('aria-label'), '上个月')
  assert.equal(await page.locator('.calendar-nav button').last().getAttribute('aria-label'), '下个月')
  const monthDetailLabel = await page.locator('.month-event > button').first().getAttribute('aria-label')
  assert.ok(monthDetailLabel?.startsWith('查看节点详情：'), '月份节点详情按钮应有可访问名称')
  results.calendarLabels = true

  const resumeId = 'ZXRESUME0001'
  const resumeQuery = '兼职离职押金不退怎么办？'
  const resumeAnswer = '可先与对方协商，保留招聘记录、聊天记录与转账凭证，并向劳动保障监察部门投诉。'
  await page.goto(`${baseUrl}/#/consult-records`, { waitUntil: 'networkidle' })
  await page.evaluate(
    ({ id, query, answer }) => {
      const list = JSON.parse(localStorage.getItem('fayou.consultations.v1') || '[]')
      list.unshift({
        id,
        title: '兼职离职押金退还',
        query,
        answer,
        time: '2026-12-26 10:00:00',
        updatedAt: '2026-12-26 10:00:00',
        category: '兼职维权',
        generationMode: 'llm-rag',
        status: '已回复',
        citations: ['[S1] 兼职维权指南'],
        warning: '',
        sources: [{ type: 'knowledge', title: '兼职维权指南', meta: '兼职维权' }],
        durationMs: 1200,
        retrievalMs: 30,
        generationMs: 1100
      })
      localStorage.setItem('fayou.consultations.v1', JSON.stringify(list))
    },
    { id: resumeId, query: resumeQuery, answer: resumeAnswer }
  )
  await page.reload({ waitUntil: 'networkidle' })
  await page.waitForTimeout(400)
  const resumeRow = page.locator('.records-table .el-table__body-wrapper tbody tr').first()
  assert.ok((await resumeRow.innerText()).includes('兼职离职押金退还'), '咨询记录页应显示刚写入的本机记录')
  assert.equal(await resumeRow.locator('.demo-tag').count(), 0, '本机记录不应标记为示例')
  await resumeRow.getByRole('button', { name: '追问' }).click()
  await page.waitForURL(/#\/agent/, { timeout: 5000 })
  await page.waitForSelector('.restore-notice', { timeout: 5000 })
  assert.ok((await page.locator('.restore-notice').innerText()).includes(resumeId), 'Agent 应提示已载入记录编号')
  assert.ok(!page.url().includes('record='), '载入后应清理一次性的 record 参数')
  const restoredText = await page.locator('.chat-thread').innerText()
  assert.ok(restoredText.includes(resumeQuery), '应载入原问题')
  assert.ok(restoredText.includes(resumeAnswer), '应载入原回答')
  assert.ok((await page.locator('.chat-head__meta').innerText()).includes('1 轮'), '载入后本次会话应显示 1 轮上下文')
  const resumeCountBefore = await page.evaluate(
    () => JSON.parse(localStorage.getItem('fayou.consultations.v1') || '[]').length
  )

  let resumeBody = null
  await page.route('**/api/agent/stream', async (route) => {
    resumeBody = route.request().postDataJSON()
    await route.fulfill({ status: 200, contentType: 'text/plain', body: 'not-an-sse-stream' })
  })
  await page.locator('.composer-box textarea').fill('押金金额需要准备哪些证据？')
  await page
    .locator('.composer-toolbar')
    .getByRole('button', { name: /^发送$/ })
    .click()
  await page.waitForFunction(
    () => !document.querySelector('.composer-toolbar')?.innerText.includes('停止生成'),
    undefined,
    { timeout: 5000 }
  )
  await page.waitForTimeout(300)
  assert.ok(resumeBody && Array.isArray(resumeBody.history), '继续追问应携带对话历史')
  assert.ok(
    resumeBody.history.some((item) => item.role === 'user' && item.content.includes(resumeQuery)),
    '追问历史应包含载入的原问题'
  )
  assert.ok(
    resumeBody.history.some((item) => item.role === 'assistant' && item.content.includes('保留招聘记录')),
    '追问历史应包含载入的原回答'
  )
  const afterResume = await page.evaluate(() => JSON.parse(localStorage.getItem('fayou.consultations.v1') || '[]'))
  assert.equal(afterResume.length, resumeCountBefore + 1, '继续追问后应新增一条记录，并保留原记录')
  assert.equal(afterResume.find((item) => item.id === resumeId)?.answer, resumeAnswer, '原记录正文不应被修改')
  await page.unroute('**/api/agent/stream')
  results.resumeRecord = true
  await context.close()

  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const mobile = await mobileContext.newPage()
  watch(mobile)
  for (const route of ['/', '/agent', '/contract', '/document', '/quiz']) {
    await mobile.goto(`${baseUrl}/#${route}`, { waitUntil: 'networkidle' })
    await mobile.waitForTimeout(400)
    const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(overflow <= 2, `${route} 在 390px 下不应横向溢出，实际 ${overflow}px`)
  }
  results.mobileNoOverflow = true

  await mobile.goto(`${baseUrl}/#/knowledge`, { waitUntil: 'networkidle' })
  await mobile.waitForTimeout(400)
  const themePrimary = await mobile.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--el-color-primary').trim()
  )
  assert.equal(themePrimary, '#16a36a', 'Element Plus 主色应对齐品牌绿色')
  const paginationLabel = await mobile.locator('.el-pagination .btn-prev').getAttribute('aria-label')
  assert.equal(paginationLabel, '上一页', 'Element Plus 分页按钮应为中文可访问名称')
  results.themeAndLocale = true

  await mobile.goto(`${baseUrl}/#/`, { waitUntil: 'networkidle' })
  await mobile.waitForTimeout(300)
  const statIconColors = await mobile
    .locator('.stat-card__icon')
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).color))
  assert.ok(
    statIconColors.length === 5 && statIconColors.every((color) => color === 'rgb(22, 163, 106)'),
    '首页统计图标应统一为品牌绿色'
  )
  const refreshBg = await mobile.locator('.refresh-button').evaluate((el) => getComputedStyle(el).backgroundColor)
  assert.equal(refreshBg, 'rgb(22, 163, 106)', '顶部主操作按钮应使用品牌绿色')
  results.kpiAccent = true
  const mobileNavLabel = await mobile.locator('.side-nav__item').first().getAttribute('aria-label')
  assert.equal(mobileNavLabel, '首页', '图标导航在窄屏下应有可访问名称')
  results.mobileNavLabel = true
  await mobileContext.close()
} finally {
  await browser.close()
}

assert.deepEqual(errors, [], `页面出现错误：${errors.join('; ')}`)
console.log(JSON.stringify({ ok: true, results, errors }, null, 2))
