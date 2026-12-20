import { tokenize } from './rag.js'

const MAX_CASE_COUNT = 3

function buildCaseDocuments(cases) {
  return cases.map((item) => ({
    item,
    tokens: tokenize(
      [
        item.title,
        item.title,
        item.category,
        item.kind,
        item.tags.join(' '),
        item.story,
        item.result,
        item.insight,
        item.lesson?.question || '',
        item.lesson?.why || '',
        item.lesson?.task || ''
      ].join(' ')
    )
  }))
}

function scoreCase(queryTerms, document, documentFrequency, averageLength, documentCount) {
  const frequencies = new Map()
  for (const term of document.tokens) frequencies.set(term, (frequencies.get(term) || 0) + 1)

  const k1 = 1.5
  const b = 0.75
  let score = 0
  for (const term of queryTerms) {
    const frequency = frequencies.get(term) || 0
    if (!frequency) continue
    const termDocumentFrequency = documentFrequency.get(term) || 0
    const idf = Math.log(1 + (documentCount - termDocumentFrequency + 0.5) / (termDocumentFrequency + 0.5))
    const normalization = 1 - b + b * (document.tokens.length / (averageLength || 1))
    score += idf * ((frequency * (k1 + 1)) / (frequency + k1 * normalization))
  }
  return score
}

function caseExcerpt(item) {
  const text = `案情：${item.story} 处理结果：${item.result}`
  return text.length > 170 ? `${text.slice(0, 170)}…` : text
}

// 只在公开案例摘要内做词法检索；命中的来源、日期和原文定位随结果返回，供人工核对。
export function retrieveCases(query, cases, options = {}) {
  const startedAt = performance.now()
  const documents = buildCaseDocuments(cases)
  const documentFrequency = new Map()
  let totalLength = 0
  for (const document of documents) {
    totalLength += document.tokens.length
    for (const term of new Set(document.tokens)) {
      documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1)
    }
  }
  const averageLength = documents.length ? totalLength / documents.length : 0
  const queryTerms = [...new Set(tokenize(query, { expand: true }))]
  const topK = options.topK || MAX_CASE_COUNT
  const minScore = options.minScore ?? 8

  const ranked = documents
    .map((document) => ({
      document,
      score: scoreCase(queryTerms, document, documentFrequency, averageLength, documents.length)
    }))
    .filter((entry) => entry.score >= minScore)
    .sort((left, right) => right.score - left.score)
    .slice(0, topK)

  const selected = ranked.map((entry, index) => {
    const item = entry.document.item
    return {
      id: `case-${item.id}`,
      caseId: item.id,
      title: item.title,
      category: item.category,
      kind: item.kind,
      agency: item.agency || '',
      locator: item.locator,
      source: {
        publisher: item.source.publisher,
        credit: item.source.credit || '',
        title: item.source.title,
        date: item.source.date,
        url: item.source.url
      },
      story: item.story,
      result: item.result,
      insight: item.insight,
      excerpt: caseExcerpt(item),
      score: Number(entry.score.toFixed(1)),
      rank: index + 1
    }
  })

  return {
    query,
    caseCount: cases.length,
    cases: selected,
    elapsedMs: Math.max(0, performance.now() - startedAt),
    retrievalMode: '案例摘要 BM25 + 领域词表查询扩展（本地词面检索）'
  }
}
