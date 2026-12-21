import { FILLER_CHARS, QUERY_EXPANSIONS, STOP_WORDS } from './ragLexicon.ts'

export interface KnowledgeArticle {
  id: string | number
  title: string
  category: string
  content: string
  summary?: string
  tags?: string[]
  law?: string
  [key: string]: unknown
}

export interface KnowledgeChunk {
  id: string
  articleId: string | number
  chunkIndex: number
  title: string
  category: string
  law: string
  tags: string[]
  text: string
  excerpt: string
}

export interface RetrievedSource {
  id: string
  articleId: string | number
  title: string
  category: string
  law: string
  tags: string[]
  excerpt: string
  content: string
  score: number
  rank: number
  [key: string]: unknown
}

export interface KnowledgeRetrievalResult {
  query: string
  articleCount: number
  chunkCount: number
  topK: number
  sources: RetrievedSource[]
  elapsedMs: number
  retrievalMode: string
}

export interface QueryAnalysis {
  base: string
  expanded: string
  terms: string[]
}

interface TokenizeOptions {
  expand?: boolean
}

interface RetrieveKnowledgeOptions {
  expand?: boolean
  topK?: number
  minScore?: number
}

interface KnowledgeIndexDocument {
  chunk: KnowledgeChunk
  fields: Record<string, string[]>
  frequencies: Map<string, number>
  weightedLength: number
}

interface KnowledgeIndex {
  documents: KnowledgeIndexDocument[]
  documentFrequency: Map<string, number>
  averageLength: number
}

const CHUNK_TARGET_LENGTH = 240
const CHUNK_OVERLAP_LENGTH = 60
const MAX_SOURCE_COUNT = 5

// BM25F 字段权重：标题/标签/分类命中的片段比正文偶然提到词更相关。
const FIELD_WEIGHTS: Record<string, number> = { title: 3, tags: 2.5, category: 2, law: 1.5, text: 1 }
// 多子句问题拆分后用倒数排名融合（RRF）合并各子句排名，避免某一子句的长词压过另一子句。
const RRF_K = 60
const QUERY_CLAUSE_SPLIT = /[，,；;。！!？?]+|(?:还有|另外|同时|并且|而且|以及)/

function normalizeText(value: unknown): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[\u3000\s]+/g, ' ')
    .trim()
}

// 去掉疑问脚手架，避免“有什么/怎么办”等套话与文章里的“有什么区别”误匹配。
const QUESTION_SCAFFOLD_PATTERN =
  /有什么|是什么|有什么用|有什么区别|有哪些|怎么办|怎么样|为什么|怎么|如何|是否|能不能|可不可以|请问|想问一下|麻烦问一下/g

function stripQuestionScaffolds(text: string): string {
  return text.replace(QUESTION_SCAFFOLD_PATTERN, ' ').replace(/\s+/g, ' ').trim()
}

function isAsciiTerm(term: string): boolean {
  return /^[a-z0-9 ]+$/.test(term)
}

function matchesTrigger(text: string, trigger: string): boolean {
  if (!trigger) return false
  if (!isAsciiTerm(trigger)) return text.includes(trigger)
  return new RegExp(`(^|[^a-z0-9])${trigger}([^a-z0-9]|$)`).test(text)
}

function expandQuery(normalizedBase: string): string {
  if (!normalizedBase) return ''
  const additions = []
  for (const item of QUERY_EXPANSIONS) {
    if (item.triggers.some((trigger) => matchesTrigger(normalizedBase, trigger))) additions.push(...item.terms)
  }
  return additions.length ? `${normalizedBase} ${additions.join(' ')}` : normalizedBase
}

function rawTokens(text: string): string[] {
  const tokens: string[] = []
  const latinWords = text.match(/[a-z0-9]+/g) || []
  tokens.push(...latinWords.filter((word) => word.length > 1 && !STOP_WORDS.has(word)))

  const chineseSegments = text.match(/[\u4e00-\u9fff]+/g) || []
  for (const segment of chineseSegments) {
    const characters = [...segment]
    for (let index = 0; index < characters.length - 1; index += 1) {
      const bigram = characters[index] + characters[index + 1]
      if (!STOP_WORDS.has(bigram)) tokens.push(bigram)
    }
    if (characters.length > 4) {
      for (let index = 0; index < characters.length - 2; index += 1) {
        tokens.push(characters[index] + characters[index + 1] + characters[index + 2])
      }
    }
  }
  return tokens
}

export function tokenize(value: unknown, options: TokenizeOptions = {}): string[] {
  const baseText = stripQuestionScaffolds(normalizeText(value))
  const text = options.expand ? expandQuery(baseText) : baseText
  return rawTokens(text)
}

function isFillerTerm(term: string): boolean {
  if (term.length < 2) return false
  return [...term].every((char) => FILLER_CHARS.has(char))
}

// 查询分析：归一 → 去疑问套话 → 领域词表扩展 → 去重并剔除纯虚词片段。
export function analyzeQuery(query: unknown, options: { expand?: boolean } = {}): QueryAnalysis {
  const base = stripQuestionScaffolds(normalizeText(query))
  const expanded = options.expand === false ? base : expandQuery(base)
  const terms: string[] = []
  const seen = new Set<string>()
  for (const term of rawTokens(expanded)) {
    if (seen.has(term) || isFillerTerm(term)) continue
    seen.add(term)
    terms.push(term)
  }
  return { base, expanded, terms }
}

function splitLongText(text: string, maxLength: number): string[] {
  if (text.length <= maxLength) return [text]
  const sentences = text.split(/(?<=[。！？；])/).filter(Boolean)
  const chunks: string[] = []
  let current = ''

  for (const sentence of sentences) {
    if ((current + sentence).length <= maxLength) {
      current += sentence
      continue
    }
    if (current) chunks.push(current)
    if (sentence.length > maxLength) {
      for (let index = 0; index < sentence.length; index += maxLength) {
        chunks.push(sentence.slice(index, index + maxLength))
      }
      current = ''
    } else {
      current = sentence
    }
  }

  if (current) chunks.push(current)
  return chunks
}

function withOverlap(previous: string, next: string): string {
  if (!previous || next.length >= CHUNK_TARGET_LENGTH) return next
  return `${previous.slice(-CHUNK_OVERLAP_LENGTH)}${next}`
}

export function buildKnowledgeChunks(articles: KnowledgeArticle[]): KnowledgeChunk[] {
  const chunks: KnowledgeChunk[] = []
  for (const article of articles) {
    const rawChunks: string[] = []
    if (article.summary) rawChunks.push(article.summary.trim())
    const paragraphs = String(article.content || '')
      .split(/\n+/)
      .map((item) => item.trim())
      .filter(Boolean)
    let current = ''

    for (const paragraph of paragraphs) {
      const pieces = splitLongText(paragraph, CHUNK_TARGET_LENGTH)
      for (const piece of pieces) {
        if ((current + piece).length <= CHUNK_TARGET_LENGTH) {
          current += `${current ? '\n' : ''}${piece}`
        } else {
          if (current) rawChunks.push(current)
          current = piece
        }
      }
    }
    if (current) rawChunks.push(current)

    rawChunks.forEach((chunkText, chunkIndex) => {
      const text = chunkIndex === 0 ? chunkText : withOverlap(rawChunks[chunkIndex - 1], chunkText)
      const chunk: KnowledgeChunk = {
        id: `kb-${article.id}-${chunkIndex + 1}`,
        articleId: article.id,
        chunkIndex,
        title: article.title,
        category: article.category,
        law: article.law || '',
        tags: article.tags || [],
        text,
        excerpt: text.length > 150 ? `${text.slice(0, 150)}…` : text
      }
      chunks.push(chunk)
    })
  }
  return chunks
}

function buildIndex(chunks: KnowledgeChunk[]): KnowledgeIndex {
  const documents = chunks.map((chunk) => {
    const fields: Record<string, string[]> = {
      title: rawTokens(normalizeText(chunk.title)),
      tags: rawTokens(normalizeText((chunk.tags || []).join(' '))),
      category: rawTokens(normalizeText(chunk.category)),
      law: rawTokens(normalizeText(chunk.law)),
      text: rawTokens(normalizeText(chunk.text))
    }
    const frequencies = new Map<string, number>()
    let weightedLength = 0
    for (const [field, tokens] of Object.entries(fields)) {
      const weight = FIELD_WEIGHTS[field]
      weightedLength += tokens.length * weight
      for (const term of tokens) frequencies.set(term, (frequencies.get(term) || 0) + weight)
    }
    return { chunk, fields, frequencies, weightedLength }
  })

  const documentFrequency = new Map<string, number>()
  let totalLength = 0
  for (const document of documents) {
    totalLength += document.weightedLength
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

function idfOf(term: string, documentFrequency: Map<string, number>, documentCount: number): number {
  const frequencyInDocuments = documentFrequency.get(term) || 0
  return Math.log(1 + (documentCount - frequencyInDocuments + 0.5) / (frequencyInDocuments + 0.5))
}

function bm25Score(
  queryTerms: string[],
  document: KnowledgeIndexDocument,
  documentFrequency: Map<string, number>,
  averageLength: number,
  documentCount: number
): number {
  const k1 = 1.5
  const b = 0.75
  let score = 0

  for (const term of queryTerms) {
    const weightedFrequency = document.frequencies.get(term) || 0
    if (!weightedFrequency) continue
    const idf = idfOf(term, documentFrequency, documentCount)
    const lengthNormalization = 1 - b + b * (document.weightedLength / (averageLength || 1))
    score += idf * ((weightedFrequency * (k1 + 1)) / (weightedFrequency + k1 * lengthNormalization))
  }

  return score
}

// “A，还 B”这类多子句问题拆成独立子句分别检索；单子句问题只有一个查询变体。
function buildQueryVariants(parsed: QueryAnalysis, expand: boolean): Array<{ text: string; terms: string[] }> {
  if (!parsed.base) return []
  const variants = [{ text: parsed.base, terms: parsed.terms }]
  const clauses = parsed.base
    .split(QUERY_CLAUSE_SPLIT)
    .map((item) => item.replace(/[\s]+/g, ' ').trim())
    .filter(Boolean)
  if (clauses.length <= 1) return variants
  for (const clause of clauses) {
    const analyzed = analyzeQuery(clause, { expand })
    if (analyzed.terms.length < 2) continue
    if (variants.some((item) => item.text === analyzed.base)) continue
    variants.push({ text: analyzed.base, terms: analyzed.terms })
  }
  return variants
}

interface KnowledgeRetrievalCache {
  chunks: KnowledgeChunk[]
  index: KnowledgeIndex
}

// 文章数组在应用内是静态常量；按数组引用缓存切片与索引，避免每次问答重复分词建索引。
const knowledgeCache = new WeakMap<KnowledgeArticle[], KnowledgeRetrievalCache>()

function getKnowledgeCache(articles: KnowledgeArticle[]): KnowledgeRetrievalCache {
  let cached = knowledgeCache.get(articles)
  if (!cached) {
    const chunks = buildKnowledgeChunks(articles)
    cached = { chunks, index: buildIndex(chunks) }
    knowledgeCache.set(articles, cached)
  }
  return cached
}

export function getKnowledgeStats(articles: KnowledgeArticle[]): { articleCount: number; chunkCount: number } {
  const { chunks } = getKnowledgeCache(articles)
  return { articleCount: articles.length, chunkCount: chunks.length }
}

export function retrieveKnowledge(
  query: unknown,
  articles: KnowledgeArticle[],
  options: RetrieveKnowledgeOptions = {}
): KnowledgeRetrievalResult {
  const startedAt = performance.now()
  const { chunks, index } = getKnowledgeCache(articles)
  const expand = options.expand !== false
  const parsed = analyzeQuery(query, { expand })
  const variants = buildQueryVariants(parsed, expand)
  const topK = options.topK || MAX_SOURCE_COUNT
  const minScore = options.minScore ?? 12
  const documentCount = index.documents.length

  // 每个查询变体单独做 BM25F，再按排名倒数融合（RRF）；单变体时顺序与 BM25F 完全一致。
  const variantScores: number[][] = variants.map((variant) =>
    index.documents.map((document) =>
      bm25Score(variant.terms, document, index.documentFrequency, index.averageLength, documentCount)
    )
  )
  const variantRanks: Array<Map<number, number>> = variantScores.map((list) => {
    const rankMap = new Map<number, number>()
    list
      .map((score, documentIndex) => ({ score, documentIndex }))
      .sort((left, right) => right.score - left.score || left.documentIndex - right.documentIndex)
      .forEach((item, position) => {
        if (item.score > 0) rankMap.set(item.documentIndex, position + 1)
      })
    return rankMap
  })

  const ranked = chunks
    .map((chunk, documentIndex) => {
      const bestBm25 = Math.max(...variantScores.map((list) => list[documentIndex]))
      let rrf = 0
      for (const rankMap of variantRanks) {
        const rank = rankMap.get(documentIndex)
        if (rank) rrf += 1 / (RRF_K + rank)
      }
      return { chunk, bestBm25, rrf }
    })
    .sort((left, right) => right.rrf - left.rrf || right.bestBm25 - left.bestBm25)

  // 低于阈值的词面重合不足以作为回答依据，宁可不返回，避免把无关片段当成来源。
  const selected: RetrievedSource[] = []
  const seenArticles = new Set<string | number>()
  for (const entry of ranked) {
    if (entry.bestBm25 < minScore || selected.length >= topK) continue
    if (seenArticles.has(entry.chunk.articleId)) continue
    seenArticles.add(entry.chunk.articleId)
    selected.push({
      id: entry.chunk.id,
      articleId: entry.chunk.articleId,
      title: entry.chunk.title,
      category: entry.chunk.category,
      law: entry.chunk.law,
      tags: entry.chunk.tags,
      excerpt: entry.chunk.excerpt,
      content: entry.chunk.text,
      score: Number(entry.bestBm25.toFixed(1)),
      rank: selected.length + 1
    })
  }

  const modeParts = ['BM25F 字段加权']
  if (variants.length > 1) modeParts.push(`多子句 RRF 融合（${variants.length} 个查询变体）`)
  if (expand) modeParts.push('领域词表查询扩展')
  const elapsedMs = Math.max(0, performance.now() - startedAt)
  return {
    query: parsed.base,
    articleCount: articles.length,
    chunkCount: chunks.length,
    topK,
    sources: selected,
    elapsedMs,
    retrievalMode: `${modeParts.join(' + ')}（本地词面检索，非语义检索）`
  }
}

export function buildLocalRetrievalAnswer(retrieval: KnowledgeRetrievalResult): {
  answer: string
  citations: string[]
} {
  if (!retrieval.sources.length) {
    return {
      answer:
        '【离线检索模式】当前未配置大模型 API，且没有从知识库中检索到足够相关的片段。请补充事件时间、当事人、金额、证据和希望达到的结果，再重新检索。',
      citations: []
    }
  }

  const sourceBlocks = retrieval.sources.slice(0, 3).map((source, index) => {
    return `${index + 1}. ${source.title}\n${source.content}`
  })

  return {
    answer: `【离线检索模式】当前未配置大模型 API，因此没有生成式法律回答。以下是系统从 ${retrieval.articleCount} 篇文章、${retrieval.chunkCount} 个知识切片中实际检索到的相关片段，供核对原文：\n\n${sourceBlocks.join('\n\n')}\n\n以上仅为知识库检索摘录。配置 LLM API 后，系统会把问题、对话历史和这些片段一起送入大模型生成回答。`,
    citations: retrieval.sources.map((source) => source.title)
  }
}
