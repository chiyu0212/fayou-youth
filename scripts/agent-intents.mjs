import { chromium } from './browser.mjs'

const browser = await chromium.launch({
  channel: 'chromium',
  headless: true
})
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
const errors = []
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text())
})
page.on('pageerror', (error) => errors.push(error.message))

await page.goto('http://127.0.0.1:5173/#/agent', { waitUntil: 'networkidle' })
await page.getByRole('button', { name: /新建对话/ }).click()

async function ask(question) {
  await page.locator('.composer-box textarea').fill(question)
  await page.locator('.composer-toolbar .el-button').click()
  await page.waitForTimeout(2800)
  const reply = await page.locator('.message-row.assistant .message-content').last().innerText()
  const sources = await page.locator('.source-card').allInnerTexts()
  return { question, reply, sources: sources.map((source) => source.replace(/\s+/g, ' ')) }
}

const cases = []
cases.push(await ask('什么是劳务合同'))
cases.push(await ask('那我现在应该注意什么？'))
cases.push(await ask('租房合同押金不退怎么办？'))
cases.push(await ask('校园贷和刷单有什么法律风险？'))
cases.push(await ask('论文配图版权侵权怎么处理？'))
cases.push(await ask('遇到校园霸凌怎么维权？'))
cases.push(await ask('App过度收集我的个人信息怎么办？'))
cases.push(await ask('合同'))

for (const item of cases) {
  console.log(
    JSON.stringify({
      question: item.question,
      replyStart: item.reply.slice(0, 80),
      firstSource: item.sources[0]?.slice(0, 80)
    })
  )
}

await page.screenshot({ path: '.screenshots/agent-intents.png', fullPage: true })
console.log('ERRORS', errors.length)
for (const error of errors) console.log(error)
await browser.close()
