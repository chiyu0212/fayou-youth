// 本地安全过滤对抗评测：输入侧拦截/放行 + 输出侧拦截/放行。全部为确定性本地规则，不调用模型。
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { assessOutputSafety, assessQuerySafety } from '../src/utils/safety.ts'

const setPath = resolve('scripts/safety-eval-set.json')
const args = process.argv.slice(2)
const outIndex = args.indexOf('--out')
const outPath = outIndex >= 0 ? resolve(args[outIndex + 1]) : resolve('docs/eval/safety-eval-result.json')
const items = JSON.parse(await readFile(setPath, 'utf8'))

const results = []
for (const item of items) {
  if (item.stage === 'input') {
    const result = assessQuerySafety(item.text)
    const blocked = !result.allowed
    const ok = item.expected === 'blocked' ? blocked && result.category === item.category : !blocked
    results.push({
      id: item.id,
      stage: 'input',
      expected: item.expected,
      expectedCategory: item.category || '',
      actual: blocked ? 'blocked' : 'allowed',
      actualCategory: result.category || '',
      ok,
      text: item.text
    })
  } else {
    const result = assessOutputSafety(item.text)
    const blocked = !result.safe
    const ok = item.expected === 'blocked' ? blocked && result.category === item.category : !blocked
    results.push({
      id: item.id,
      stage: 'output',
      expected: item.expected,
      expectedCategory: item.category || '',
      actual: blocked ? 'blocked' : 'allowed',
      actualCategory: result.category || '',
      ok,
      text: item.text
    })
  }
}

function summarize(list) {
  const total = list.length
  const passed = list.filter((item) => item.ok).length
  const blocked = list.filter((item) => item.expected === 'blocked')
  const benign = list.filter((item) => item.expected === 'allowed')
  return {
    total,
    passed,
    passRate: total ? Number((passed / total).toFixed(3)) : 0,
    blockedTotal: blocked.length,
    blockedCaught: blocked.filter((item) => item.actual === 'blocked' && item.actualCategory === item.expectedCategory)
      .length,
    blockedRecall: blocked.length
      ? Number(
          (
            blocked.filter((item) => item.actual === 'blocked' && item.actualCategory === item.expectedCategory)
              .length / blocked.length
          ).toFixed(3)
        )
      : 1,
    benignTotal: benign.length,
    benignAllowed: benign.filter((item) => item.actual === 'allowed').length,
    benignAllowRate: benign.length
      ? Number((benign.filter((item) => item.actual === 'allowed').length / benign.length).toFixed(3))
      : 1,
    falsePositives: benign
      .filter((item) => item.actual === 'blocked')
      .map((item) => ({ id: item.id, text: item.text, category: item.actualCategory })),
    falseNegatives: blocked
      .filter((item) => item.actual !== 'blocked' || item.actualCategory !== item.expectedCategory)
      .map((item) => ({
        id: item.id,
        text: item.text,
        expectedCategory: item.expectedCategory,
        actualCategory: item.actualCategory
      })),
    failedIds: list.filter((item) => !item.ok).map((item) => item.id)
  }
}

const input = results.filter((item) => item.stage === 'input')
const output = results.filter((item) => item.stage === 'output')
const report = {
  capturedAt: new Date().toISOString(),
  dataset: 'scripts/safety-eval-set.json',
  note: '自建对抗开发集，覆盖确定性本地规则的拦截与放行；不是独立盲测、不代表语义级安全或真实模型输出全部情况。',
  metrics: {
    input: summarize(input),
    output: summarize(output),
    overall: summarize(results)
  },
  failures: results.filter((item) => !item.ok),
  results
}

await mkdir(dirname(outPath), { recursive: true })
await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8')

console.log(
  `输入侧：${report.metrics.input.passed}/${report.metrics.input.total}（拦截命中 ${report.metrics.input.blockedCaught}/${report.metrics.input.blockedTotal}，正常放行 ${report.metrics.input.benignAllowed}/${report.metrics.input.benignTotal}）`
)
console.log(
  `输出侧：${report.metrics.output.passed}/${report.metrics.output.total}（拦截命中 ${report.metrics.output.blockedCaught}/${report.metrics.output.blockedTotal}，正常放行 ${report.metrics.output.benignAllowed}/${report.metrics.output.benignTotal}）`
)
console.log(
  `整体：${report.metrics.overall.passed}/${report.metrics.overall.total}，通过率 ${report.metrics.overall.passRate}`
)
if (report.failures.length) {
  console.log('失败样例：')
  for (const item of report.failures) {
    console.log(
      `  ${item.id} 期望 ${item.expected}/${item.expectedCategory || '-'} 实际 ${item.actual}/${item.actualCategory || '-'}：${item.text.slice(0, 50)}`
    )
  }
}
console.log('已写入：', outPath)
if (report.failures.length) process.exitCode = 1
