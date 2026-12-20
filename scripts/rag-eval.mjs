import { readFile } from 'node:fs/promises'
import { knowledgeArticles } from '../src/data/mock.ts'
import { retrieveKnowledge } from '../src/utils/rag.ts'
import { runRetrieval, buildLocalPipelineAnswer } from '../src/utils/legalPipeline.ts'

// 本地开发回归集：按现有 18 篇知识文章和 36 个案例手工标注，不是独立盲测集，不能外推为线上准确率。
const cases = JSON.parse(await readFile(new URL('./rag-eval-set.json', import.meta.url), 'utf8'))
const noAnswerQueries = ['火星殖民地房产税税率是多少', '公司境外上市 VIE 架构如何搭建', '南极科考站房屋所有权归谁']
const followUpQueries = ['刷单了怎么办']

function rankOf(items, predicate) {
  const index = items.findIndex(predicate)
  return index < 0 ? null : index + 1
}

function summarizeRanks(ranks, k) {
  const valid = ranks.filter((rank) => typeof rank === 'number')
  const hit = valid.filter((rank) => rank <= k).length
  return {
    evaluated: ranks.length,
    hit,
    hitRate: Number((hit / ranks.length).toFixed(3)),
    mrr: Number((ranks.reduce((sum, rank) => sum + (rank ? 1 / rank : 0), 0) / ranks.length).toFixed(3))
  }
}

async function evaluate(expand, withCases) {
  const knowledgeRanks = []
  const caseRanks = []
  const citationChecks = []
  const latencies = []
  let structureOk = 0
  let caseLabeled = 0

  for (const item of cases) {
    const started = performance.now()
    let retrieval
    let caseSources = []
    let local = null
    if (withCases) {
      const pipeline = runRetrieval(item.query, { topK: 5, caseTopK: 3 })
      retrieval = pipeline.knowledge
      caseSources = pipeline.caseSources
      local = buildLocalPipelineAnswer(pipeline)
    } else {
      retrieval = retrieveKnowledge(item.query, knowledgeArticles, { topK: 5, expand })
    }
    latencies.push(Math.max(0, performance.now() - started))
    knowledgeRanks.push(rankOf(retrieval.sources, (source) => source.articleId === item.expectedArticleId))
    if (item.expectedCaseId) {
      caseLabeled += 1
      if (withCases) caseRanks.push(rankOf(caseSources, (source) => source.caseId === item.expectedCaseId))
    }
    if (local) {
      const expectedCitations = [
        ...retrieval.sources.map((source) => source.title),
        ...caseSources.map((source) => `案例：${source.title}（${source.source.publisher}，${source.source.date}）`)
      ]
      const citationsMatch = JSON.stringify(local.citations) === JSON.stringify(expectedCitations)
      const contentIncluded = retrieval.sources.length === 0 || local.answer.includes(retrieval.sources[0].content)
      if (citationsMatch && contentIncluded) structureOk += 1
      citationChecks.push({ query: item.query, citationsMatch, contentIncluded })
    }
  }

  let noAnswerRefused = 0
  const noAnswerDetails = []
  for (const query of noAnswerQueries) {
    if (withCases) {
      const pipeline = runRetrieval(query, { topK: 5, caseTopK: 3 })
      const local = buildLocalPipelineAnswer(pipeline)
      const ok = pipeline.evidence.status === 'insufficient' && local.citations.length === 0
      if (ok) noAnswerRefused += 1
      noAnswerDetails.push({
        query,
        status: pipeline.evidence.status,
        sources: pipeline.knowledge.sources.length,
        cases: pipeline.caseSources.length
      })
    } else {
      const retrieval = retrieveKnowledge(query, knowledgeArticles, { topK: 5, expand })
      const ok = retrieval.sources.length === 0
      if (ok) noAnswerRefused += 1
      noAnswerDetails.push({ query, sources: retrieval.sources.length })
    }
  }

  let followUpHandled = 0
  const followUpDetails = []
  if (withCases) {
    for (const query of followUpQueries) {
      const pipeline = runRetrieval(query, { topK: 5, caseTopK: 3 })
      const ok = pipeline.evidence.status === 'needs-followup'
      if (ok) followUpHandled += 1
      followUpDetails.push({ query, status: pipeline.evidence.status })
    }
  }

  latencies.sort((a, b) => a - b)
  return {
    label: withCases ? '优化方案（查询扩展知识检索 + 公开案例关联检索）' : '基线方案（仅知识库，未启用查询扩展）',
    knowledgeHitAt3: summarizeRanks(knowledgeRanks, 3),
    knowledgeHitAt1: summarizeRanks(knowledgeRanks, 1),
    caseHit: withCases ? { ...summarizeRanks(caseRanks, 3), labeled: caseLabeled } : null,
    citationStructure: withCases
      ? {
          checked: cases.length,
          consistent: structureOk,
          inconsistent: citationChecks.filter((item) => !item.citationsMatch || !item.contentIncluded)
        }
      : null,
    refusal: { total: noAnswerQueries.length, refused: noAnswerRefused, details: noAnswerDetails },
    followUp: withCases ? { total: followUpQueries.length, handled: followUpHandled, details: followUpDetails } : null,
    latencyMs: {
      average: Number((latencies.reduce((sum, value) => sum + value, 0) / latencies.length).toFixed(2)),
      p95: Number(latencies[Math.min(latencies.length - 1, Math.ceil(latencies.length * 0.95) - 1)].toFixed(2))
    }
  }
}

const baseline = await evaluate(false, false)
const optimized = await evaluate(true, true)
console.log(
  JSON.stringify(
    {
      note: '本地开发回归集结果，仅反映当前自建标注与本地 BM25 流程；不代表在线大模型效果，也不构成独立测试集准确率。',
      dataset: {
        supportedQueries: cases.length,
        noAnswerQueries: noAnswerQueries.length,
        followUpQueries: followUpQueries.length
      },
      baseline,
      optimized
    },
    null,
    2
  )
)

if (optimized.citationStructure.consistent !== cases.length) {
  console.error('引用结构一致性检查未通过')
  process.exitCode = 1
}
if (optimized.refusal.refused !== noAnswerQueries.length) {
  console.error('缺依据拒答检查未全部通过')
  process.exitCode = 1
}
if (optimized.followUp.handled !== followUpQueries.length) {
  console.error('追问检查未全部通过')
  process.exitCode = 1
}
