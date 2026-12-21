import { tokenize } from './rag.ts'
import type { LegalCase } from '../data/casebook.ts'

const MAX_CASE_COUNT = 3

interface CaseDocument {
  item: LegalCase
  tokens: string[]
  frequencies: Map<string, number>
}

interface CaseIndex {
  documents: CaseDocument[]
  documentFrequency: Map<string, number>
  averageLength: number
}

export interface RetrievedCase {
  id: string
  caseId: number
  title: string
  category: string
  kind: string
  agency: string
  locator: string
  source: {
    publisher: string
    credit: string
    title: string
    date: string
    url: string
  }
  story: string
  result: string
  insight: string
  excerpt: string
  score: number
  rank: number
  [key: string]: unknown
}

export interface CaseRetrievalResult {
  query: unknown
  caseCount: number
  cases: RetrievedCase[]
  elapsedMs: number
  retrievalMode: string
}

interface CaseRetrievalOptions {
  topK?: number
  minScore?: number
}

function buildCaseIndex(cases: LegalCase[]): CaseIndex {
  const documents = cases.map((item) => {
    const tokens = tokenize(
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
    const frequencies = new Map<string, number>()
    for (const term of tokens) frequencies.set(term, (frequencies.get(term) || 0) + 1)
    return { item, tokens, frequencies }
  })
  const documentFrequency = new Map<string, number>()
  let totalLength = 0
  for (const document of documents) {
    totalLength += document.tokens.length
    for (const term of document.frequencies.keys()) {
      documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1)
    }
  }
  return {
    documents,
    documentFrequency,
    averageLength: documents.length ? totalLength / documents.length : 0
  }
}

// 案例数据为静态常量；按数组引用缓存分词与词频，避免每次检索重复计算。
const caseIndexCache = new WeakMap<LegalCase[], CaseIndex>()

function getCaseIndex(cases: LegalCase[]): CaseIndex {
  let cached = caseIndexCache.get(cases)
  if (!cached) {
    cached = buildCaseIndex(cases)
    caseIndexCache.set(cases, cached)
  }
  return cached
}

function scoreCase(
  queryTerms: string[],
  document: CaseDocument,
  documentFrequency: Map<string, number>,
  averageLength: number,
  documentCount: number
): number {
  const frequencies = document.frequencies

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

function caseExcerpt(item: LegalCase): string {
  const text = `案情：${item.story} 处理结果：${item.result}`
  return text.length > 170 ? `${text.slice(0, 170)}…` : text
}

// 只在公开案例摘要内做词法检索；命中的来源、日期和原文定位随结果返回，供人工核对。
export function retrieveCases(
  query: unknown,
  cases: LegalCase[],
  options: CaseRetrievalOptions = {}
): CaseRetrievalResult {
  const startedAt = performance.now()
  const { documents, documentFrequency, averageLength } = getCaseIndex(cases)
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
