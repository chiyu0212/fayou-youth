import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'node:http'
import {
  analyzeContractSemantics,
  answerLegalQuery,
  getLlmConfig,
  handleLegalApi,
  resetRateLimitState,
  streamLegalQuery
} from './legal-api.mjs'
import { AGENT_TOOLS, executeAgentTool } from './agent-tools.mjs'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

process.env.NODE_ENV = 'test'

const question = '租房到期，房东不退押金怎么办？'
// 保留原始 fetch，避免被模型模拟函数拦截本地 SSE 测试请求。
const nativeFetch = globalThis.fetch

// 此文件在独立测试进程中执行。所有请求都由本地替身接管，不使用真实凭证或模型额度。
function mockModel(t, key, handler) {
  Object.assign(process.env, {
    LLM_PROVIDER: 'deepseek',
    DEEPSEEK_API_KEY: '',
    LLM_API_KEY: key,
    LLM_BASE_URL: 'https://model.invalid/v1',
    LLM_MODEL: 'test-model'
  })
  return t.mock.method(globalThis, 'fetch', handler)
}

test('未配置密钥时只返回本地摘录，按文章去重', async (t) => {
  const request = mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const result = await answerLegalQuery(question)
  assert.equal(request.mock.callCount(), 0)
  assert.equal(result.generation.mode, 'local-extractive')
  assert.equal(result.sources[0].category, '房屋租赁')
  assert.equal(new Set(result.sources.map((item) => item.articleId)).size, result.sources.length)
  assert.ok(result.answer.includes(result.sources[0].content))
})

test('模拟模型成功：请求包含检索片段，回答标明模式和引用', async (t) => {
  const request = mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [{ message: { content: '测试回答 [S1]' } }]
    })
  )
  const result = await answerLegalQuery(question)
  assert.equal(request.mock.callCount(), 1)
  const [url, options] = request.mock.calls[0].arguments
  assert.equal(url, 'https://model.invalid/v1/chat/completions')
  const { messages } = JSON.parse(options.body)
  assert.ok(messages.at(-1).content.includes(question))
  assert.ok(messages.at(-1).content.includes(result.sources[0].content))
  assert.equal(result.generation.mode, 'llm-rag')
  assert.deepEqual(result.citations, [result.sources[0].title])
})

test('模拟模型不可用：明确提示回退，不把摘录标成模型回答', async (t) => {
  const request = mockModel(t, 'test-only', async () => new Response(null, { status: 503 }))
  const result = await answerLegalQuery(question)
  assert.equal(request.mock.callCount(), 1)
  assert.equal(result.generation.mode, 'local-extractive')
  assert.match(result.warning, /回退/)
  assert.ok(result.answer.includes(result.sources[0].content))
})

test('案例关联：命中公开案例时返回来源、日期、原文定位与原文链接', async (t) => {
  mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const result = await answerLegalQuery('奶茶店兼职离职被拒付工资怎么办？')
  assert.ok(result.caseSources.length > 0)
  const top = result.caseSources[0]
  assert.equal(top.caseId, 1)
  assert.equal(top.source.publisher, '云南长安网')
  assert.ok(top.source.url.startsWith('https://'))
  assert.ok(top.locator.length > 0)
  assert.ok(result.answer.includes('关联公开案例'))
  assert.ok(result.answer.includes(top.source.publisher))
  assert.ok(result.citations.some((item) => item.startsWith('案例：')))
})

test('本地法条库：民法典第20条精确命中官方原文，不再落入无依据分支', async (t) => {
  const request = mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const result = await answerLegalQuery('民法典第20条是什么')
  assert.equal(request.mock.callCount(), 0)
  assert.equal(result.evidence.status, 'supported')
  assert.equal(result.statuteSources.length, 1)
  const statute = result.statuteSources[0]
  assert.equal(statute.articleNumber, 20)
  assert.equal(statute.label, '《中华人民共和国民法典》第二十条')
  assert.equal(statute.content, '不满八周岁的未成年人为无民事行为能力人，由其法定代理人代理实施民事法律行为。')
  assert.equal(statute.source.url, 'https://www.court.gov.cn/zixun/xiangqing/233181.html')
  assert.equal(statute.source.effectiveDate, '2021-01-01')
  assert.ok(result.citations.some((item) => item.startsWith('《中华人民共和国民法典》第二十条')))
  assert.ok(result.answer.includes(statute.content))
  assert.ok(result.answer.includes('最高人民法院官网'))
  assert.equal(result.generation.mode, 'local-extractive')
})

test('已配置模型时法条原文作为 [L1] 进入提示词并接受法条引用', async (t) => {
  const request = mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [
        {
          message: {
            content:
              '根据 [L1]，《中华人民共和国民法典》第二十条规定：“不满八周岁的未成年人为无民事行为能力人，由其法定代理人代理实施民事法律行为。”'
          }
        }
      ]
    })
  )
  const result = await answerLegalQuery('《民法典》第二十条是什么')
  assert.equal(request.mock.callCount(), 1)
  const { messages } = JSON.parse(request.mock.calls[0].arguments[1].body)
  const prompt = messages.at(-1).content
  assert.ok(prompt.includes('[L1] 《中华人民共和国民法典》第二十条'))
  assert.ok(prompt.includes('不满八周岁的未成年人为无民事行为能力人'))
  assert.ok(messages[0].content.includes('逐字引用对应条号与原文'))
  assert.equal(result.evidence.status, 'supported')
  assert.equal(result.generation.mode, 'llm-rag')
  assert.equal(result.warning, '')
  assert.ok(result.citations[0].startsWith('《中华人民共和国民法典》第二十条'))
})

test('未配置密钥时简短模糊问题先追问且不调用模型', async (t) => {
  const request = mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const result = await answerLegalQuery('刷单了怎么办')
  assert.equal(request.mock.callCount(), 0)
  assert.equal(result.evidence.status, 'needs-followup')
  assert.equal(result.generation.mode, 'local-guidance')
  assert.match(result.answer, /请先补充/)
  assert.match(result.warning, /未配置大模型 API/)
  assert.equal(result.timing.generationMs, 0)
})

test('未配置密钥且缺少依据：说明缺依据，不调用模型也不伪造结论', async (t) => {
  const request = mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const result = await answerLegalQuery('火星殖民地房产税税率是多少')
  assert.equal(request.mock.callCount(), 0)
  assert.equal(result.evidence.status, 'insufficient')
  assert.equal(result.sources.length, 0)
  assert.equal(result.caseSources.length, 0)
  assert.equal(result.generation.mode, 'local-guidance')
  assert.match(result.answer, /没有检索到/)
  assert.deepEqual(result.citations, [])
})

test('通用法律问题不再因“有什么”误命中知识文章，配置模型时改为直答', async (t) => {
  const request = mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [
        {
          message: {
            content:
              '以下为模型一般知识，未经本地检索来源核验：宪法是国家的根本法，具有最高法律效力，主要确认公民基本权利、国家机构组织与权力运行规则。'
          }
        }
      ]
    })
  )
  const result = await answerLegalQuery('宪法有什么作用')
  assert.equal(request.mock.callCount(), 1)
  assert.equal(result.evidence.status, 'insufficient')
  assert.equal(result.sources.length, 0)
  assert.equal(result.caseSources.length, 0)
  assert.equal(result.generation.mode, 'llm-direct')
  assert.match(result.warning, /未经本地来源核验/)
  const { messages } = JSON.parse(request.mock.calls[0].arguments[1].body)
  assert.ok(messages[0].content.includes('应先用通俗语言给出实质性回答'))
  assert.ok(result.answer.includes('宪法是国家的根本法'))
})

test('已配置模型但无本地来源：改为模型直答并明确标注未核验、无本地引用', async (t) => {
  const request = mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [{ message: { content: '以下为模型一般知识，未经本地检索来源核验；请以官方文本为准。' } }]
    })
  )
  const result = await answerLegalQuery('火星殖民地房产税税率是多少')
  assert.equal(request.mock.callCount(), 1)
  const { messages } = JSON.parse(request.mock.calls[0].arguments[1].body)
  const systemPrompt = messages[0].content
  assert.ok(systemPrompt.includes('不得编造法条原文'))
  assert.ok(messages.at(-1).content.includes('知识文章片段 0 条'))
  assert.equal(result.evidence.status, 'insufficient')
  assert.equal(result.sources.length, 0)
  assert.equal(result.caseSources.length, 0)
  assert.equal(result.generation.mode, 'llm-direct')
  assert.equal(result.generation.provider, 'deepseek')
  assert.deepEqual(result.citations, [])
  assert.match(result.warning, /未经本地来源核验/)
  assert.ok(result.timing.generationMs >= 0)
})

test('已配置模型时简短模糊问题仍调用模型，提示词保留追问要求', async (t) => {
  const request = mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [{ message: { content: '请问你遇到的是刷单返利、垫付资金，还是已经提供了银行卡？' } }]
    })
  )
  const result = await answerLegalQuery('刷单了怎么办')
  assert.equal(request.mock.callCount(), 1)
  const { messages } = JSON.parse(request.mock.calls[0].arguments[1].body)
  assert.ok(messages[0].content.includes('如果检索片段不足以支持结论，要明确说明信息不足并追问关键事实'))
  assert.equal(result.evidence.status, 'needs-followup')
  assert.equal(result.generation.mode, 'llm-rag')
  assert.equal(result.warning, '')
})

test('无本地来源时模型调用失败：回退本地规则提示，不把失败标成模型回答', async (t) => {
  const request = mockModel(t, 'test-only', async () => new Response(null, { status: 503 }))
  const result = await answerLegalQuery('火星殖民地房产税税率是多少')
  assert.equal(request.mock.callCount(), 1)
  assert.equal(result.generation.mode, 'local-guidance')
  assert.match(result.warning, /回退到本地规则提示/)
  assert.match(result.answer, /没有检索到/)
  assert.deepEqual(result.citations, [])
})

test('模型成功时提示词同时包含知识片段与案例摘要，并接受案例引用', async (t) => {
  const request = mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [{ message: { content: '可参考公开案例 [C1] 与知识片段 [S1]' } }]
    })
  )
  const result = await answerLegalQuery('奶茶店兼职离职被拒付工资怎么办？')
  const { messages } = JSON.parse(request.mock.calls[0].arguments[1].body)
  const prompt = messages.at(-1).content
  assert.ok(prompt.includes('公开案例摘要'))
  assert.ok(prompt.includes(result.caseSources[0].title))
  assert.equal(result.generation.mode, 'llm-rag')
  assert.ok(
    result.citations.includes(
      `案例：${result.caseSources[0].title}（${result.caseSources[0].source.publisher}，${result.caseSources[0].source.date}）`
    )
  )
})

function sseResponse(parts) {
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(encoder.encode(part))
      controller.close()
    }
  })
  return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
}

test('流式回答：配置模型后按 SSE 分片接收增量并保留引用与模式', async (t) => {
  const request = mockModel(t, 'test-only', async () =>
    sseResponse([
      'data: {"choices":[{"delta":{"content":"根据"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":" [L1]，' + '民法典第二十条"}}]}\n\n',
      'data: [DONE]\n\n'
    ])
  )
  const metas = []
  const deltas = []
  const result = await streamLegalQuery('民法典第20条是什么', [], {
    onMeta: (meta) => metas.push(meta),
    onDelta: (text) => deltas.push(text)
  })
  assert.equal(request.mock.callCount(), 1)
  const [, options] = request.mock.calls[0].arguments
  assert.equal(JSON.parse(options.body).stream, true)
  assert.equal(metas.length, 1)
  assert.equal(metas[0].plannedMode, 'llm-rag')
  assert.equal(metas[0].statuteSources.length, 1)
  assert.deepEqual(deltas, ['根据', ' [L1]，民法典第二十条'])
  assert.equal(result.generation.mode, 'llm-rag')
  assert.equal(result.answer, '根据 [L1]，民法典第二十条')
  assert.ok(result.citations[0].startsWith('《中华人民共和国民法典》第二十条'))
  assert.equal(result.warning, '')
})

test('流式回答：未配置密钥时不访问外部接口，只返回本地摘录', async (t) => {
  const request = mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const metas = []
  const deltas = []
  const result = await streamLegalQuery('奶茶店兼职离职被拒付工资怎么办？', [], {
    onMeta: (meta) => metas.push(meta),
    onDelta: (text) => deltas.push(text)
  })
  assert.equal(request.mock.callCount(), 0)
  assert.equal(metas[0].streaming, false)
  assert.equal(metas[0].plannedMode, 'local-extractive')
  assert.equal(deltas.length, 0)
  assert.equal(result.generation.mode, 'local-extractive')
})

test('流式回答：模型接口失败时回退本地并说明原因', async (t) => {
  mockModel(t, 'test-only', async () => new Response(null, { status: 503 }))
  const result = await streamLegalQuery('奶茶店兼职离职被拒付工资怎么办？', [], { onDelta: () => {} })
  assert.equal(result.generation.mode, 'local-extractive')
  assert.match(result.warning, /流式调用失败.*回退到本地检索摘录/)
  assert.ok(result.answer.includes(result.sources[0].content))
})

test('SSE 路由：输出 meta / done 事件并结束响应', async (t) => {
  mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const server = createServer(async (req, res) => {
    const handled = await handleLegalApi(req, res)
    if (!handled) res.end()
  })
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
  const { port } = server.address()
  try {
    const response = await nativeFetch(`http://127.0.0.1:${port}/api/agent/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: '奶茶店兼职离职被拒付工资怎么办？', history: [] })
    })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /text\/event-stream/)
    const raw = await response.text()
    const events = raw
      .split('\n\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => JSON.parse(line.slice(5)))
    assert.equal(events[0].type, 'meta')
    assert.ok(events[0].sources.length > 0)
    assert.equal(events.at(-1).type, 'done')
    assert.equal(events.at(-1).result.generation.mode, 'local-extractive')
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose))
  }
})

test('合同语义分析：未配置密钥时不调用模型并明确说明', async (t) => {
  const request = mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const result = await analyzeContractSemantics('租赁合同：押金概不退还。', [])
  assert.equal(request.mock.callCount(), 0)
  assert.equal(result.configured, false)
  assert.deepEqual(result.findings, [])
  assert.match(result.warning, /未配置大模型 API/)
})

test('合同语义分析：解析模型返回的 JSON 并标注来源、限制条数与等级', async (t) => {
  const request = mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [
        {
          message: {
            content:
              '```json\n[{"level":"high","title":"押金退还条件不明","clause":"押金概不退还","risk":"排除了承租人主要权利","suggestion":"明确退还条件与扣款凭证","law":"《民法典》第四百九十七条"},{"title":"缺少维修责任约定","clause":"","risk":"维修责任不清","suggestion":"补充维修条款","law":""},{"title":"","clause":"无效条目"},{"level":"bad","title":"第六条","clause":"","risk":"临时条目","suggestion":"x","law":""},{"title":"第七条","clause":"a","risk":"b","suggestion":"c","law":""},{"title":"第八条","clause":"a","risk":"b","suggestion":"c","law":""},{"title":"第九条","clause":"a","risk":"b","suggestion":"c","law":""}]\n```'
          }
        }
      ],
      usage: { prompt_tokens: 120, completion_tokens: 80, total_tokens: 200 }
    })
  )
  const result = await analyzeContractSemantics('租赁合同：押金概不退还。', [
    { levelText: '高风险', title: '押金不退', clause: '押金概不退还' }
  ])
  assert.equal(request.mock.callCount(), 1)
  const { messages, stream } = JSON.parse(request.mock.calls[0].arguments[1].body)
  assert.equal(stream, false)
  assert.ok(messages.at(-1).content.includes('押金概不退还'))
  assert.ok(messages.at(-1).content.includes('本地规则已命中风险'))
  assert.ok(messages[0].content.includes('只输出 JSON 数组'))
  assert.equal(result.configured, true)
  assert.equal(result.findings.length, 6)
  assert.equal(result.findings[0].source, 'llm-semantic')
  assert.equal(result.findings[0].levelText, '高风险')
  assert.ok(result.findings[0].law.includes('需人工核对'))
  assert.equal(result.findings[1].levelText, '中风险')
  assert.equal(result.findings[1].suggestion, '补充维修条款')
  assert.equal(result.findings[2].law, '')
  assert.equal(result.usage.totalTokens, 200)
  assert.equal(result.warning, '')
})

test('合同语义分析：模型未返回可解析 JSON 时如实提示，不伪造条目', async (t) => {
  mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [{ message: { content: '我无法判断该合同的风险。' } }]
    })
  )
  const result = await analyzeContractSemantics('合同正文', [])
  assert.equal(result.configured, true)
  assert.deepEqual(result.findings, [])
  assert.match(result.warning, /未返回可解析/)
})

test('合同语义分析：模型接口失败时抛出错误，由接口返回失败原因', async (t) => {
  mockModel(
    t,
    'test-only',
    async () => new Response(JSON.stringify({ error: { message: 'rate limited' } }), { status: 429 })
  )
  await assert.rejects(() => analyzeContractSemantics('合同正文', []), /rate limited/)
})

test('问答结果回传模型用量字段（模拟成功时）', async (t) => {
  mockModel(t, 'test-only', async () =>
    Response.json({
      choices: [{ message: { content: '测试回答 [S1]' } }],
      usage: { prompt_tokens: 300, completion_tokens: 50, total_tokens: 350 }
    })
  )
  const result = await answerLegalQuery('租房到期，房东不退押金怎么办？')
  assert.equal(result.usage.totalTokens, 350)
  assert.equal(result.usage.promptTokens, 300)
})

async function withLegalServer(run) {
  const server = createServer(async (req, res) => {
    const handled = await handleLegalApi(req, res)
    if (!handled) res.end()
  })
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen))
  const { port } = server.address()
  try {
    return await run(`http://127.0.0.1:${port}`)
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose))
  }
}

async function postQuery(base, path = '/api/agent') {
  const response = await nativeFetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': '203.0.113.9' },
    body: JSON.stringify({ query: '', contractText: '', history: [] })
  })
  await response.text()
  return response.status
}

test('模型接口限流：同一 IP 超过每分钟上限返回 429，健康检查不受影响', async (t) => {
  mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  Object.assign(process.env, {
    API_RATE_LIMIT_PER_MINUTE: '12',
    API_RATE_LIMIT_PER_IP_DAILY: '0',
    API_DAILY_LIMIT: '100',
    API_TOTAL_LIMIT: '0'
  })
  resetRateLimitState()
  try {
    await withLegalServer(async (base) => {
      const statuses = []
      for (let index = 0; index < 14; index += 1) statuses.push(await postQuery(base))
      assert.ok(
        statuses.slice(0, 12).every((status) => status !== 429),
        `前 12 次不应被限流：${statuses.join(',')}`
      )
      assert.equal(statuses.at(-1), 429)
      assert.equal(await postQuery(base, '/api/contract/analyze'), 429)
      const health = await nativeFetch(`${base}/api/health`)
      assert.equal(health.status, 200)
    })
  } finally {
    resetRateLimitState()
  }
})

test('模型接口限流：支持单 IP 每日上限与全局总额度', async (t) => {
  mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  resetRateLimitState()
  try {
    Object.assign(process.env, {
      API_RATE_LIMIT_PER_MINUTE: '100',
      API_RATE_LIMIT_PER_IP_DAILY: '2',
      API_DAILY_LIMIT: '100',
      API_TOTAL_LIMIT: '0'
    })
    await withLegalServer(async (base) => {
      assert.notEqual(await postQuery(base), 429)
      assert.notEqual(await postQuery(base), 429)
      assert.equal(await postQuery(base), 429)
    })

    resetRateLimitState()
    Object.assign(process.env, {
      API_RATE_LIMIT_PER_MINUTE: '100',
      API_RATE_LIMIT_PER_IP_DAILY: '0',
      API_DAILY_LIMIT: '100',
      API_TOTAL_LIMIT: '2'
    })
    await withLegalServer(async (base) => {
      assert.notEqual(await postQuery(base), 429)
      assert.notEqual(await postQuery(base), 429)
      assert.equal(await postQuery(base), 429)
    })

    resetRateLimitState()
    Object.assign(process.env, {
      API_RATE_LIMIT_PER_MINUTE: '100',
      API_RATE_LIMIT_PER_IP_DAILY: '0',
      API_DAILY_LIMIT: '2',
      API_TOTAL_LIMIT: '0'
    })
    await withLegalServer(async (base) => {
      assert.notEqual(await postQuery(base), 429)
      assert.notEqual(await postQuery(base), 429)
      assert.equal(await postQuery(base), 429)
    })

    // 每分钟超限的拒绝请求不应消耗单 IP 日额度；时间前进 61 秒后仍应可用第 2 次日额度。
    resetRateLimitState()
    Object.assign(process.env, {
      API_RATE_LIMIT_PER_MINUTE: '1',
      API_RATE_LIMIT_PER_IP_DAILY: '2',
      API_DAILY_LIMIT: '100',
      API_TOTAL_LIMIT: '0'
    })
    const realNow = Date.now
    try {
      await withLegalServer(async (base) => {
        assert.notEqual(await postQuery(base), 429)
        assert.equal(await postQuery(base), 429)
        assert.equal(await postQuery(base), 429)
        Date.now = () => realNow() + 61000
        assert.notEqual(await postQuery(base), 429)
        Date.now = () => realNow() + 122000
        assert.equal(await postQuery(base), 429)
      })
    } finally {
      Date.now = realNow
    }

    // 非法数值配置回退到默认值，避免 NaN 使限流或模型参数失效。
    const previousTemperature = process.env.LLM_TEMPERATURE
    process.env.LLM_TEMPERATURE = 'not-a-number'
    assert.equal(getLlmConfig().temperature, 0.2)
    if (previousTemperature === undefined) delete process.env.LLM_TEMPERATURE
    else process.env.LLM_TEMPERATURE = previousTemperature
  } finally {
    resetRateLimitState()
    Object.assign(process.env, {
      API_RATE_LIMIT_PER_MINUTE: '',
      API_RATE_LIMIT_PER_IP_DAILY: '',
      API_DAILY_LIMIT: '',
      API_TOTAL_LIMIT: ''
    })
  }
})

test('本地工具：条号查询返回官方原文，关键词/知识/案例检索可执行并处理非法参数', () => {
  assert.equal(AGENT_TOOLS.length, 4)
  const statute = executeAgentTool('get_civil_code_article', '{"number":20}')
  assert.equal(statute.ok, true)
  assert.equal(statute.sources.statutes[0].articleNumber, 20)
  assert.ok(statute.result.content.includes('不满八周岁的未成年人'))
  assert.equal(statute.sources.statutes[0].source.url, 'https://www.court.gov.cn/zixun/xiangqing/233181.html')
  assert.equal(executeAgentTool('get_civil_code_article', '{"number":99999}').ok, false)
  const keyword = executeAgentTool('search_civil_code', '{"keyword":"违约金"}')
  assert.equal(keyword.ok, true)
  assert.ok(keyword.sources.statutes.length > 0)
  assert.ok(keyword.result.articles.some((item) => item.content.includes('违约金')))
  const knowledge = executeAgentTool('search_knowledge_base', '{"query":"房东不退押金"}')
  assert.equal(knowledge.ok, true)
  assert.ok(knowledge.sources.knowledge.length > 0)
  const cases = executeAgentTool('search_case_examples', '{"query":"兼职被拖欠工资"}')
  assert.equal(cases.ok, true)
  assert.ok(cases.sources.cases.length > 0)
  const unknown = executeAgentTool('drop_database', '{}')
  assert.equal(unknown.ok, false)
  assert.match(unknown.summary, /未知工具/)
  const badJson = executeAgentTool('search_civil_code', '{bad')
  assert.equal(badJson.ok, false)
  assert.match(badJson.summary, /JSON/)
})

test('Function Calling：模型自主调用本地工具后基于工具结果回答，来源合并回结果', async (t) => {
  const bodies = []
  const request = mockModel(t, 'test-only', async (url, options) => {
    const body = JSON.parse(options.body)
    bodies.push(body)
    if (bodies.length === 1) {
      return Response.json({
        choices: [
          {
            message: {
              role: 'assistant',
              content: '',
              tool_calls: [
                {
                  id: 'call_1',
                  type: 'function',
                  function: { name: 'search_civil_code', arguments: JSON.stringify({ keyword: '违约金' }) }
                }
              ]
            }
          }
        ]
      })
    }
    const toolMessage = body.messages.find((item) => item.role === 'tool')
    const payload = JSON.parse(toolMessage.content)
    return Response.json({
      choices: [{ message: { content: `根据工具检索到的条文，可参考${payload.articles[0].label}。` } }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 }
    })
  })
  const result = await answerLegalQuery('火星殖民地房产税税率是多少')
  assert.equal(request.mock.callCount(), 2)
  assert.equal(bodies[0].tools.length, 4)
  assert.equal(bodies[0].tool_choice, 'auto')
  assert.ok(bodies[1].messages.some((item) => item.role === 'tool' && item.tool_call_id === 'call_1'))
  assert.equal(result.generation.mode, 'llm-tool')
  assert.equal(result.toolCalls.length, 1)
  assert.equal(result.toolCalls[0].name, 'search_civil_code')
  assert.equal(result.toolCalls[0].ok, true)
  assert.match(result.toolCalls[0].summary, /命中/)
  assert.ok(
    result.statuteSources.some(
      (item) =>
        item.label === result.toolCalls[0].summary.match(/第.+条/)?.[0]?.replace(/^/, '《中华人民共和国民法典》') ||
        item.content.includes('违约金')
    )
  )
  assert.ok(result.citations.some((item) => item.startsWith('《中华人民共和国民法典》')))
  assert.match(result.warning, /工具/)
  assert.equal(result.usage.totalTokens, 15)
})

test('Function Calling 流式：先累积工具调用增量，再执行工具并流式输出最终回答', async (t) => {
  const encoder = new TextEncoder()
  const chunk = (payload) => `data: ${JSON.stringify(payload)}\n\n`
  const request = mockModel(t, 'test-only', async (url, options) => {
    const body = JSON.parse(options.body)
    const hasToolResult = body.messages.some((item) => item.role === 'tool')
    if (!hasToolResult) {
      const callChunk = chunk({
        choices: [
          {
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: 'call_s1',
                  type: 'function',
                  function: { name: 'get_civil_code_article', arguments: '{"number":20}' }
                }
              ]
            }
          }
        ]
      })
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode(callChunk))
          controller.enqueue(encoder.encode('data: [DONE]\n\n'))
          controller.close()
        }
      })
      return new Response(stream, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
    }
    return sseResponse([
      'data: {"choices":[{"delta":{"content":"根据 "}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"[L1]，不满八周岁的未成年人由法定代理人代理。"}}]}\n\n',
      'data: [DONE]\n\n'
    ])
  })
  const metas = []
  const deltas = []
  const tools = []
  const result = await streamLegalQuery('火星殖民地房产税税率是多少', [], {
    onMeta: (meta) => metas.push(meta),
    onDelta: (text) => deltas.push(text),
    onTool: (call) => tools.push(call)
  })
  assert.equal(request.mock.callCount(), 2)
  assert.deepEqual(
    tools.map((item) => item.name),
    ['get_civil_code_article']
  )
  assert.ok(tools[0].summary.includes('第二十条'))
  assert.deepEqual(deltas, ['根据 ', '[L1]，不满八周岁的未成年人由法定代理人代理。'])
  assert.equal(result.generation.mode, 'llm-tool')
  assert.equal(result.toolCalls.length, 1)
  assert.ok(result.statuteSources.some((item) => item.articleNumber === 20))
  assert.ok(result.citations[0].startsWith('《中华人民共和国民法典》第二十条'))
  assert.match(result.warning, /工具/)
  assert.equal(metas.length, 1)
})

test('Function Calling：模型不支持 tools 返回 400 时自动去掉工具重试一次', async (t) => {
  const bodies = []
  const request = mockModel(t, 'test-only', async (url, options) => {
    const body = JSON.parse(options.body)
    bodies.push(body)
    if (body.tools)
      return new Response(JSON.stringify({ error: { message: 'tools is not supported' } }), { status: 400 })
    return Response.json({ choices: [{ message: { content: '测试回答 [S1]' } }] })
  })
  const result = await answerLegalQuery(question)
  assert.equal(request.mock.callCount(), 2)
  assert.ok(Array.isArray(bodies[0].tools))
  assert.equal(bodies[1].tools, undefined)
  assert.equal(result.generation.mode, 'llm-rag')
  assert.deepEqual(result.toolCalls, [])
})

test('Function Calling：工具轮次达到上限后强制关闭工具，要求模型直接作答', async (t) => {
  const bodies = []
  const request = mockModel(t, 'test-only', async (url, options) => {
    const body = JSON.parse(options.body)
    bodies.push(body)
    if (bodies.length <= 2) {
      return Response.json({
        choices: [
          {
            message: {
              content: '',
              tool_calls: [
                {
                  id: `call_${bodies.length}`,
                  type: 'function',
                  function: { name: 'get_civil_code_article', arguments: '{"number":20}' }
                }
              ]
            }
          }
        ]
      })
    }
    return Response.json({ choices: [{ message: { content: '已获取条文，以下基于工具结果回答 [L1]。' } }] })
  })
  const result = await answerLegalQuery('火星殖民地房产税税率是多少')
  assert.equal(request.mock.callCount(), 3)
  assert.equal(bodies[0].tools.length, 4)
  assert.equal(bodies[1].tools.length, 4)
  assert.equal(bodies[2].tools, undefined)
  assert.equal(result.generation.mode, 'llm-tool')
  assert.equal(result.toolCalls.length, 2)
  assert.ok(result.statuteSources.some((item) => item.articleNumber === 20))
})

test('限流计数持久化：内存清空后从状态文件恢复额度，状态文件不保存明文 IP', async (t) => {
  mockModel(t, '', () => {
    throw new Error('不应发起请求')
  })
  const stateFile = `.runtime/tmp/rate-limit-test-${process.pid}-${Date.now()}.json`
  const previous = {
    stateFile: process.env.RATE_LIMIT_STATE_FILE,
    minute: process.env.API_RATE_LIMIT_PER_MINUTE,
    ipDaily: process.env.API_RATE_LIMIT_PER_IP_DAILY,
    daily: process.env.API_DAILY_LIMIT,
    total: process.env.API_TOTAL_LIMIT
  }
  process.env.RATE_LIMIT_STATE_FILE = stateFile
  Object.assign(process.env, {
    API_RATE_LIMIT_PER_MINUTE: '100',
    API_RATE_LIMIT_PER_IP_DAILY: '0',
    API_DAILY_LIMIT: '100',
    API_TOTAL_LIMIT: '2'
  })
  resetRateLimitState()
  try {
    await withLegalServer(async (base) => {
      assert.notEqual(await postQuery(base), 429)
      assert.notEqual(await postQuery(base), 429)
      const raw = await readFile(resolve(stateFile), 'utf8')
      assert.ok(!raw.includes('203.0.113.9'), '状态文件不应保存明文 IP')
      assert.equal(JSON.parse(raw).totalUsed, 2)

      // 模拟进程重启：清空内存但保留状态文件，下一次请求应读取文件并因总额度用尽被拒绝。
      resetRateLimitState({ keepPersistedCounts: true })
      assert.equal(await postQuery(base), 429)
      assert.equal(await postQuery(base, '/api/contract/analyze'), 429)
    })
  } finally {
    resetRateLimitState()
    if (previous.stateFile === undefined) delete process.env.RATE_LIMIT_STATE_FILE
    else process.env.RATE_LIMIT_STATE_FILE = previous.stateFile
    for (const [key, value] of [
      ['API_RATE_LIMIT_PER_MINUTE', previous.minute],
      ['API_RATE_LIMIT_PER_IP_DAILY', previous.ipDaily],
      ['API_DAILY_LIMIT', previous.daily],
      ['API_TOTAL_LIMIT', previous.total]
    ]) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    resetRateLimitState()
  }
})
