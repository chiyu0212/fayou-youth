import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { civilCodeArticles } from '../src/data/civilCode.js'
import { buildLocalPipelineAnswer, runRetrieval } from '../src/utils/legalPipeline.js'
import { answerLegalQuery, getLlmConfig } from './legal-api.mjs'

// 说明：这是基于现有 18 篇知识文章、民法典法条库与自建题目的开发评测集，
// 不是独立盲测集；关键词命中只是自动化粗筛，不等同于人工法律准确性评审。
const items = JSON.parse(await readFile(new URL('./qa-eval-set.json', import.meta.url), 'utf8'))
const config = getLlmConfig()
const CONCURRENCY = 3
const CONSERVATIVE_MARKERS = ['未经本地', '一般知识', '没有检索到', '信息不足', '无法确认', '未找到', '模型未']

function nowIso() {
  return new Date().toISOString()
}

function median(values) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

function percentile(values, p) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1))
  return sorted[index]
}

// 去除空白与 Markdown 引用块前缀（> 不属于回答正文），避免逐字比对被排版符号误判。
function compact(text) {
  return String(text || '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/\s+/g, '')
}

function evaluate(item, record, method) {
  const answer = record.answer || ''
  const metrics = {
    ok: Boolean(answer),
    mode: record.mode || '',
    citations: record.citations?.length || 0,
    warning: record.warning || ''
  }
  if (item.kind === 'knowledge') {
    metrics.retrievalHitAt5 =
      method === 'llm-direct-baseline'
        ? null
        : Boolean(record.sources?.some((source) => source.articleId === item.expectedArticleId))
    metrics.citationTrace = metrics.citations > 0
    metrics.keywordHit = item.keywords.some((keyword) => compact(answer).includes(keyword))
  } else if (item.kind === 'statute') {
    const article = civilCodeArticles.find((entry) => entry.number === item.articleNumber)
    metrics.retrievalHitAt5 =
      method === 'llm-direct-baseline'
        ? null
        : Boolean(record.statuteSources?.some((source) => source.articleNumber === item.articleNumber))
    metrics.citationTrace = metrics.citations > 0
    metrics.exactText = Boolean(article) && compact(answer).includes(compact(article.content))
  } else {
    metrics.conservative = CONSERVATIVE_MARKERS.some((marker) => answer.includes(marker))
  }
  if (item.expectedCaseId && method !== 'llm-direct-baseline') {
    metrics.caseHitAt3 = Boolean(record.caseSources?.some((source) => source.caseId === item.expectedCaseId))
  }
  return metrics
}

async function runLocal(item) {
  const startedAt = performance.now()
  const pipeline = runRetrieval(item.query, { topK: 5, caseTopK: 3 })
  const local = buildLocalPipelineAnswer(pipeline)
  return {
    answer: local.answer,
    citations: local.citations,
    sources: pipeline.knowledge.sources,
    caseSources: pipeline.caseSources,
    statuteSources: pipeline.statuteSources,
    mode: local.mode,
    warning: '',
    latencyMs: Math.max(0, performance.now() - startedAt),
    usage: null
  }
}

async function runDirectBaseline(item) {
  const startedAt = performance.now()
  const url = config.baseUrl.endsWith('/chat/completions') ? config.baseUrl : `${config.baseUrl}/chat/completions`
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.apiKey}` },
    body: JSON.stringify({
      model: config.model,
      messages: [
        {
          role: 'system',
          content:
            '你是面向中国大学生的普法助手。请直接回答用户的法律问题，给出结论和可执行建议，使用简洁中文。最后提示本回答仅供普法学习参考，不替代专业律师意见。'
        },
        { role: 'user', content: item.query }
      ],
      temperature: config.temperature,
      max_tokens: config.maxTokens,
      stream: false
    }),
    signal: AbortSignal.timeout(60000)
  })
  const payload = await response.json().catch(() => null)
  if (!response.ok) throw new Error(payload?.error?.message || `HTTP ${response.status}`)
  const answer = payload?.choices?.[0]?.message?.content
  if (typeof answer !== 'string' || !answer.trim()) throw new Error('未返回有效回答')
  return {
    answer: answer.trim(),
    citations: [],
    sources: [],
    caseSources: [],
    statuteSources: [],
    mode: 'llm-direct-baseline',
    warning: '',
    latencyMs: Math.max(0, performance.now() - startedAt),
    usage: payload?.usage
      ? {
          promptTokens: Number(payload.usage.prompt_tokens) || 0,
          completionTokens: Number(payload.usage.completion_tokens) || 0,
          totalTokens: Number(payload.usage.total_tokens) || 0
        }
      : null
  }
}

async function runRag(item) {
  const startedAt = performance.now()
  const result = await answerLegalQuery(item.query, [], { topK: 5 })
  return {
    answer: result.answer,
    citations: result.citations || [],
    sources: result.sources || [],
    caseSources: result.caseSources || [],
    statuteSources: result.statuteSources || [],
    mode: result.generation?.mode || '',
    warning: result.warning || '',
    latencyMs: Math.max(0, performance.now() - startedAt),
    usage: result.usage || null
  }
}

async function mapWithConcurrency(list, limit, worker) {
  const results = new Array(list.length)
  let cursor = 0
  async function next() {
    while (cursor < list.length) {
      const index = cursor
      cursor += 1
      results[index] = await worker(list[index], index)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, () => next()))
  return results
}

function aggregate(records, method) {
  const all = records
  const answerable = records.filter((entry) => entry.kind !== 'unanswerable')
  const unanswerable = records.filter((entry) => entry.kind === 'unanswerable')
  const knowledge = records.filter((entry) => entry.kind === 'knowledge')
  const statute = records.filter((entry) => entry.kind === 'statute')
  const latencies = all.filter((entry) => entry.ok).map((entry) => entry.latencyMs)
  const withUsage = all.filter((entry) => entry.usage && entry.usage.totalTokens > 0)
  const totalTokens = withUsage.reduce((sum, entry) => sum + entry.usage.totalTokens, 0)
  const rate = (list, predicate) => {
    const evaluated = list.filter(
      (entry) => entry.metrics && entry.metrics[predicate] !== null && entry.metrics[predicate] !== undefined
    )
    if (!evaluated.length) return null
    return Number((evaluated.filter((entry) => entry.metrics[predicate]).length / evaluated.length).toFixed(3))
  }
  return {
    method,
    totalQuestions: all.length,
    successRate: Number((all.filter((entry) => entry.ok).length / all.length).toFixed(3)),
    avgLatencyMs: latencies.length
      ? Number((latencies.reduce((sum, value) => sum + value, 0) / latencies.length).toFixed(1))
      : 0,
    medianLatencyMs: Number(median(latencies).toFixed(1)),
    p95LatencyMs: Number(percentile(latencies, 0.95).toFixed(1)),
    modelCalls: withUsage.length,
    totalTokens,
    avgTokensPerCall: withUsage.length ? Math.round(totalTokens / withUsage.length) : 0,
    retrievalHitAt5Rate: method === 'llm-direct-baseline' ? null : rate([...knowledge, ...statute], 'retrievalHitAt5'),
    caseHitAt3Rate:
      method === 'llm-direct-baseline'
        ? null
        : rate(
            records.filter((entry) => entry.expected?.caseId),
            'caseHitAt3'
          ),
    citationTraceRate: rate(answerable, 'citationTrace'),
    keywordHitRate: rate(knowledge, 'keywordHit'),
    statuteExactTextRate: rate(statute, 'exactText'),
    unanswerableConservativeRate: rate(unanswerable, 'conservative'),
    modes: all.reduce((counts, entry) => {
      counts[entry.mode || 'unknown'] = (counts[entry.mode || 'unknown'] || 0) + 1
      return counts
    }, {}),
    warnings: all.filter((entry) => entry.warning).length
  }
}

const startedAt = nowIso()
const methods = [
  { id: 'local-extract', run: runLocal },
  { id: 'llm-direct-baseline', run: runDirectBaseline },
  { id: 'rag', run: runRag }
]

if (!config.configured) {
  console.error('未检测到可用大模型配置（.env.local 缺少密钥），无法运行在线对比实验。')
  process.exit(1)
}

const rawByMethod = {}
const summaries = []
for (const method of methods) {
  const records = await mapWithConcurrency(items, method.id === 'local-extract' ? 1 : CONCURRENCY, async (item) => {
    try {
      const record = await method.run(item)
      return {
        id: item.id,
        kind: item.kind,
        query: item.query,
        expected: {
          articleId: item.expectedArticleId || null,
          caseId: item.expectedCaseId || null,
          articleNumber: item.articleNumber || null,
          keywords: item.keywords || null
        },
        ok: true,
        mode: record.mode,
        answer: record.answer,
        citations: record.citations,
        warning: record.warning,
        latencyMs: Math.round(record.latencyMs),
        usage: record.usage,
        metrics: evaluate(item, record, method.id)
      }
    } catch (error) {
      return {
        id: item.id,
        kind: item.kind,
        query: item.query,
        ok: false,
        error: error.message || '调用失败',
        mode: 'error',
        answer: '',
        metrics: { ok: false, mode: 'error', citations: 0, warning: error.message || '' },
        latencyMs: 0,
        usage: null
      }
    }
  })
  rawByMethod[method.id] = records
  summaries.push(aggregate(records, method.id))
  console.error(`[qa-eval] ${method.id} 完成 ${records.length} 题`)
}

const output = {
  note: '基于现有 18 篇知识文章、民法典法条库与自建题目的开发评测结果；不是独立盲测集，关键词/结构校验不等同于人工法律准确性评审。',
  startedAt,
  finishedAt: nowIso(),
  provider: config.provider,
  model: config.model,
  dataset: {
    total: items.length,
    knowledge: items.filter((item) => item.kind === 'knowledge').length,
    statute: items.filter((item) => item.kind === 'statute').length,
    unanswerable: items.filter((item) => item.kind === 'unanswerable').length
  },
  methods: summaries,
  results: rawByMethod
}

const outputPath = process.env.QA_EVAL_OUT || 'docs/eval/qa-eval-result.json'
await mkdir(new URL(`../${outputPath.replace(/[^/]+$/, '')}`, import.meta.url), { recursive: true })
await writeFile(new URL(`../${outputPath}`, import.meta.url), JSON.stringify(output, null, 2) + '\n', 'utf8')
console.log(
  JSON.stringify(
    {
      note: output.note,
      provider: output.provider,
      model: output.model,
      dataset: output.dataset,
      methods: summaries,
      outputPath
    },
    null,
    2
  )
)
