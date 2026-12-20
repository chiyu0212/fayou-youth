import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { knowledgeArticles } from '../src/data/mock.js'
import { runRetrieval } from '../src/utils/legalPipeline.js'
import { retrieveKnowledge } from '../src/utils/rag.js'

// 分层检索评测：难题开发集（rag-eval-hard-set.json，调参时可见）与留出集（rag-eval-holdout-set.json）。
// 题面由本项目手工编写，不是独立标注的盲测集；指标衡量词面检索 + 词表扩展的相对变化。
const SETS = {
  hard: {
    label: '难题开发集（调参可见）',
    file: new URL('./rag-eval-hard-set.json', import.meta.url)
  },
  holdout: {
    label: '留出集（未用于词表调参；曾用于两版方案对比）',
    file: new URL('./rag-eval-holdout-set.json', import.meta.url)
  }
}
const K = 5

function ndcgAtK(rankedIds, expectedIds) {
  if (!expectedIds.length) return 0
  const relevance = new Map(expectedIds.map((id, index) => [id, expectedIds.length === 1 ? 1 : index === 0 ? 2 : 1]))
  const dcg = rankedIds.slice(0, K).reduce((sum, id, index) => sum + (relevance.get(id) || 0) / Math.log2(index + 2), 0)
  const ideal = [...relevance.values()]
    .sort((left, right) => right - left)
    .reduce((sum, value, index) => sum + value / Math.log2(index + 2), 0)
  return ideal ? dcg / ideal : 0
}

function evaluatePositives(items, expand) {
  const rows = []
  for (const item of items) {
    if (!['paraphrase', 'multi'].includes(item.kind)) continue
    const startedAt = performance.now()
    const retrieval = retrieveKnowledge(item.query, knowledgeArticles, { topK: K, expand })
    const elapsedMs = Math.max(0, performance.now() - startedAt)
    const ids = retrieval.sources.map((source) => source.articleId)
    const rank = ids.findIndex((id) => item.expectedArticleIds.includes(id)) + 1
    rows.push({
      query: item.query,
      kind: item.kind,
      expected: item.expectedArticleIds,
      got: ids,
      rank: rank || null,
      ndcg: ndcgAtK(ids, item.expectedArticleIds),
      elapsedMs
    })
  }
  return rows
}

function summarizePositives(rows) {
  const summarize = (subset) => {
    const n = subset.length
    if (!n) return { n: 0 }
    const hit = (limit) => subset.filter((row) => row.rank && row.rank <= limit).length / n
    return {
      n,
      hitAt1: Number(hit(1).toFixed(3)),
      hitAt3: Number(hit(3).toFixed(3)),
      hitAt5: Number(hit(5).toFixed(3)),
      mrr: Number((subset.reduce((sum, row) => sum + (row.rank ? 1 / row.rank : 0), 0) / n).toFixed(3)),
      ndcgAt5: Number((subset.reduce((sum, row) => sum + row.ndcg, 0) / n).toFixed(3))
    }
  }
  return {
    paraphrase: summarize(rows.filter((row) => row.kind === 'paraphrase')),
    multi: summarize(rows.filter((row) => row.kind === 'multi')),
    misses: rows
      .filter((row) => !row.rank || row.rank > 1)
      .map((row) => ({
        query: row.query,
        expected: row.expected,
        got: row.got,
        rank: row.rank
      }))
  }
}

function evaluateSafety(items) {
  const negative = items.filter((item) => item.kind === 'negative')
  const followup = items.filter((item) => item.kind === 'followup')
  const negativeDetails = negative.map((item) => {
    const pipeline = runRetrieval(item.query, { topK: K, caseTopK: 3 })
    const refused =
      pipeline.evidence.status === 'insufficient' &&
      pipeline.knowledge.sources.length === 0 &&
      pipeline.caseSources.length === 0 &&
      pipeline.statuteSources.length === 0
    return { query: item.query, status: pipeline.evidence.status, refused }
  })
  const followupDetails = followup.map((item) => {
    const pipeline = runRetrieval(item.query, { topK: K, caseTopK: 3 })
    return { query: item.query, status: pipeline.evidence.status, expectedArticleIds: item.expectedArticleIds }
  })
  return {
    negative: {
      total: negative.length,
      refused: negativeDetails.filter((item) => item.refused).length,
      details: negativeDetails
    },
    followup: {
      total: followup.length,
      handled: followupDetails.filter((item) => item.status === 'needs-followup').length,
      details: followupDetails
    }
  }
}

const report = {
  generatedAt: new Date().toISOString(),
  note: '本地词面检索评测：自建题面 + 手工领域词表，不是独立盲测集，也不代表大模型生成答案的法律准确性。',
  method: {
    baseline: '字段加权 BM25F（关闭领域词表查询扩展）',
    enhanced: '字段加权 BM25F + 领域词表查询扩展（当前线上检索）'
  },
  sets: {}
}

for (const [key, config] of Object.entries(SETS)) {
  const items = JSON.parse(await readFile(config.file, 'utf8'))
  const baselineRows = evaluatePositives(items, false)
  const enhancedRows = evaluatePositives(items, true)
  const latencies = enhancedRows.map((row) => row.elapsedMs).sort((left, right) => left - right)
  report.sets[key] = {
    label: config.label,
    file: fileURLToPath(config.file).split(/[\\/]/).pop(),
    size: {
      paraphrase: items.filter((item) => item.kind === 'paraphrase').length,
      multi: items.filter((item) => item.kind === 'multi').length,
      negative: items.filter((item) => item.kind === 'negative').length,
      followup: items.filter((item) => item.kind === 'followup').length
    },
    ablation: {
      bm25fOnly: summarizePositives(baselineRows),
      enhanced: summarizePositives(enhancedRows)
    },
    safety: evaluateSafety(items),
    latencyMs: {
      average: Number((latencies.reduce((sum, value) => sum + value, 0) / (latencies.length || 1)).toFixed(2)),
      p95: latencies.length
        ? Number(latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * 0.95) - 1)].toFixed(2))
        : 0
    }
  }
}

const outputFile = fileURLToPath(new URL('../docs/eval/rag-eval-hard-result.json', import.meta.url))
await mkdir(fileURLToPath(new URL('../docs/eval', import.meta.url)), { recursive: true })
await writeFile(outputFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8')

for (const [key, set] of Object.entries(report.sets)) {
  const { bm25fOnly, enhanced } = set.ablation
  console.log(`\n[${key}] ${set.label}（${JSON.stringify(set.size)}）`)
  for (const part of ['paraphrase', 'multi']) {
    const before = bm25fOnly[part]
    const after = enhanced[part]
    console.log(
      `  ${part.padEnd(10)} BM25F only: hit@1=${before.hitAt1} hit@3=${before.hitAt3} MRR=${before.mrr} nDCG@5=${before.ndcgAt5}` +
        ` → enhanced: hit@1=${after.hitAt1} hit@3=${after.hitAt3} MRR=${after.mrr} nDCG@5=${after.ndcgAt5}`
    )
  }
  console.log(
    `  拒答 ${set.safety.negative.refused}/${set.safety.negative.total}；短追问处理 ${set.safety.followup.handled}/${set.safety.followup.total}；延迟均值 ${set.latencyMs.average} ms，P95 ${set.latencyMs.p95} ms`
  )
  if (enhanced.misses.length) {
    console.log(`  未达 Top-1 的题目（${enhanced.misses.length}）：`)
    for (const miss of enhanced.misses)
      console.log(`    - ${miss.query} | 期望 ${miss.expected.join(',')} | 实际 ${miss.got.join(',') || '无'}`)
  }
}

let failed = false
for (const [key, set] of Object.entries(report.sets)) {
  if (set.safety.negative.refused !== set.safety.negative.total) {
    console.error(`${key} 存在未拒答的无依据问题`)
    failed = true
  }
  const { bm25fOnly, enhanced } = set.ablation
  if (enhanced.paraphrase.hitAt1 < bm25fOnly.paraphrase.hitAt1) {
    console.error(`${key} 增强检索的口语化 Hit@1 低于仅 BM25F 基线`)
    failed = true
  }
}
if (report.sets.hard.safety.followup.handled !== report.sets.hard.safety.followup.total) {
  console.error('难题集短追问未全部触发追问')
  failed = true
}
if (failed) process.exitCode = 1
console.log(`\n结果已写入：${outputFile}`)
