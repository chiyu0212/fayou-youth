import { CIVIL_CODE_SOURCE, civilCodeArticles, type CivilCodeArticle } from '../data/civilCode.ts'

const CN_DIGITS: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9
}
const CN_UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000 }
const ARTICLE_NUMBER_PATTERN = /第\s*(\d{1,4}|[零〇一二两三四五六七八九十百千]+)\s*条/g
const LAW_NUMBER_PATTERN = /民法典[》\s]*(\d{1,4})\s*条/g

const articleMap = new Map(civilCodeArticles.map((item) => [item.number, item]))

export function parseChineseArticleNumber(value: unknown): number {
  const text = String(value || '').trim()
  if (/^\d+$/.test(text)) return Number(text)
  let total = 0
  let current = 0
  for (const char of text) {
    if (char in CN_DIGITS) {
      current = CN_DIGITS[char]
    } else if (char in CN_UNITS) {
      const unit = CN_UNITS[char]
      if (!current) current = 1
      total += current * unit
      current = 0
    } else {
      return NaN
    }
  }
  return total + current
}

export function extractCivilCodeReferences(query: unknown): number[] {
  const text = String(query || '')
  if (!/民法典/.test(text)) return []
  const numbers = []
  for (const pattern of [ARTICLE_NUMBER_PATTERN, LAW_NUMBER_PATTERN]) {
    pattern.lastIndex = 0
    let match
    while ((match = pattern.exec(text)) !== null) {
      const number = parseChineseArticleNumber(match[1])
      if (Number.isInteger(number) && articleMap.has(number)) numbers.push(number)
    }
  }
  return [...new Set(numbers)].slice(0, 5)
}

export interface StatuteSource {
  id: string
  law: string
  shortLaw: string
  articleNumber: number
  chineseNumber: string
  label: string
  sectionPath: string
  content: string
  source: {
    publisher: string
    url: string
    publishDate: string
    effectiveDate: string
    verifiedAt: string
    crossCheck: { publisher: string; url: string; publishDate: string; scope: string }
  }
  score: number
  rank: number
  [key: string]: unknown
}

export interface StatuteRetrievalResult {
  query: unknown
  law: string
  statuteCount: number
  statutes: StatuteSource[]
  elapsedMs: number
  retrievalMode: string
}

function buildSource(article: CivilCodeArticle, rank: number): StatuteSource {
  const sectionPath = [article.part, article.subpart, article.chapter, article.section].filter(Boolean).join(' / ')
  return {
    id: `civil-code-${article.number}`,
    law: CIVIL_CODE_SOURCE.law,
    shortLaw: CIVIL_CODE_SOURCE.shortName,
    articleNumber: article.number,
    chineseNumber: article.chinese,
    label: `《${CIVIL_CODE_SOURCE.law}》第${article.chinese}条`,
    sectionPath,
    content: article.content,
    source: {
      publisher: CIVIL_CODE_SOURCE.publisher,
      url: CIVIL_CODE_SOURCE.url,
      publishDate: CIVIL_CODE_SOURCE.publishDate,
      effectiveDate: CIVIL_CODE_SOURCE.effectiveDate,
      verifiedAt: CIVIL_CODE_SOURCE.verifiedAt,
      crossCheck: CIVIL_CODE_SOURCE.crossCheck
    },
    score: 100,
    rank
  }
}

// 只处理明确出现“民法典 + 第X条”的查询；命中返回官方文本，不做语义改写或法条推理。
export function retrieveStatutes(query: unknown): StatuteRetrievalResult {
  const startedAt = performance.now()
  const references = extractCivilCodeReferences(query)
  const statutes = references
    .map((number) => articleMap.get(number))
    .filter((article): article is CivilCodeArticle => Boolean(article))
    .map((article, index) => buildSource(article, index + 1))
  return {
    query,
    law: CIVIL_CODE_SOURCE.law,
    statuteCount: civilCodeArticles.length,
    statutes,
    elapsedMs: Math.max(0, performance.now() - startedAt),
    retrievalMode: '《民法典》条文号精确匹配（本地法条库）'
  }
}
