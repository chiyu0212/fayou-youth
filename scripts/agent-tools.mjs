import { civilCodeArticles, CIVIL_CODE_SOURCE } from '../src/data/civilCode.ts'
import { knowledgeArticles } from '../src/data/mock.ts'
import { legalCases } from '../src/data/casebook.ts'
import { tokenize, retrieveKnowledge } from '../src/utils/rag.ts'
import { retrieveCases } from '../src/utils/caseRetrieval.ts'

const articleMap = new Map(civilCodeArticles.map((item) => [item.number, item]))

const TOOL_LIMITS = { maxRoundCalls: 4, maxTotalCalls: 6 }

// 提供给大模型的工具定义（OpenAI / DeepSeek 兼容的 function calling 格式）。
export const AGENT_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'get_civil_code_article',
      description: '按条号读取《中华人民共和国民法典》单条官方原文与来源信息，例如用户明确询问“民法典第20条”。',
      parameters: {
        type: 'object',
        properties: {
          number: { type: 'integer', description: '民法典条文序号（1-1260），例如 20' }
        },
        required: ['number']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_civil_code',
      description:
        '用关键词在本地《民法典》1260 条中查找相关条文原文（本地关键词匹配，非语义检索），适用于用户未给出明确条号、需要自行找法条的情况，如“违约金过高”“定金不退”。',
      parameters: {
        type: 'object',
        properties: {
          keyword: { type: 'string', description: '法律关键词，例如“违约金”“定金”“格式条款”' },
          limit: { type: 'integer', description: '返回条数，1-5，默认 3' }
        },
        required: ['keyword']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_knowledge_base',
      description:
        '在本地 18 篇大学生普法知识文章中做 BM25F 检索（字段加权 + 领域词表查询扩展），返回相关片段、文章标题与分类。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '检索问题或关键词' }
        },
        required: ['query']
      }
    }
  },
  {
    type: 'function',
    function: {
      name: 'search_case_examples',
      description: '在本地 36 个公开案例摘要中检索相似案例，返回案情摘要、处理结果、行动提示与来源信息。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '检索问题或关键词' }
        },
        required: ['query']
      }
    }
  }
]

const TOOL_LABELS = {
  get_civil_code_article: '查询民法典条号原文',
  search_civil_code: '检索民法典相关条文',
  search_knowledge_base: '检索本地知识文章',
  search_case_examples: '检索公开案例摘要'
}

function statuteSource(article) {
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
    rank: 1
  }
}

function parseArgs(rawArgs) {
  if (rawArgs && typeof rawArgs === 'object') return rawArgs
  if (typeof rawArgs !== 'string' || !rawArgs.trim()) return {}
  try {
    const parsed = JSON.parse(rawArgs)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return null
  }
}

function emptySources() {
  return { statutes: [], knowledge: [], cases: [] }
}

function getCivilCodeArticle(args) {
  const number = Number(args.number)
  if (!Number.isInteger(number) || number < 1 || number > civilCodeArticles.length) {
    return {
      ok: false,
      args: { number: args.number ?? null },
      summary: `未找到《民法典》第${String(args.number ?? '')}条（有效范围 1-${civilCodeArticles.length}）`,
      result: { found: false, error: `条号无效，必须在 1-${civilCodeArticles.length} 之间` },
      sources: emptySources()
    }
  }
  const article = articleMap.get(number)
  if (!article) {
    return {
      ok: false,
      args: { number },
      summary: `本地法条库未收录第${number}条`,
      result: { found: false, error: '本地法条库未收录该条号' },
      sources: emptySources()
    }
  }
  const source = statuteSource(article)
  return {
    ok: true,
    args: { number },
    summary: `命中${source.label}`,
    result: {
      found: true,
      label: source.label,
      articleNumber: source.articleNumber,
      sectionPath: source.sectionPath,
      content: source.content,
      source: {
        publisher: source.source.publisher,
        publishDate: source.source.publishDate,
        effectiveDate: source.source.effectiveDate,
        url: source.source.url
      }
    },
    sources: { statutes: [source], knowledge: [], cases: [] }
  }
}

// 关键词检索：用与本地 BM25F 检索相同的分词/领域词表扩展，按命中的二元、三元词计分；属于词面匹配，不是语义检索。
function searchCivilCode(args) {
  const keyword = String(args.keyword || '')
    .trim()
    .slice(0, 60)
  if (!keyword) throw new Error('keyword 不能为空')
  const limit = Math.min(5, Math.max(1, Number.parseInt(args.limit, 10) || 3))
  const terms = [...new Set(tokenize(keyword, { expand: true }))]
  if (!terms.length) throw new Error('keyword 过短或没有可检索的词元')
  const ranked = civilCodeArticles
    .map((article) => {
      let score = 0
      let matchedDistinct = 0
      let trigramHit = false
      for (const term of terms) {
        if (!article.content.includes(term)) continue
        matchedDistinct += 1
        if (term.length >= 3) {
          trigramHit = true
          score += 2
        } else {
          score += 1
        }
      }
      return { article, score, matchedDistinct, trigramHit }
    })
    .filter((entry) => entry.trigramHit || entry.matchedDistinct >= 2)
    .sort((left, right) => right.score - left.score || left.article.number - right.article.number)
  const top = ranked.slice(0, limit)
  const statutes = top.map((entry) => statuteSource(entry.article))
  return {
    ok: true,
    args: { keyword, limit },
    summary: statutes.length
      ? `命中 ${statutes.length} 条相关条文（${statutes.map((item) => `第${item.chineseNumber}条`).join('、')}）`
      : '未命中相关条文',
    result: {
      keyword,
      totalMatched: ranked.length,
      note: statutes.length ? '关键词匹配结果，需结合原文判断是否适用' : '本地法条库未找到包含这些关键词的条文',
      articles: statutes.map((item) => ({
        articleNumber: item.articleNumber,
        label: item.label,
        sectionPath: item.sectionPath,
        content: item.content
      }))
    },
    sources: { statutes, knowledge: [], cases: [] }
  }
}

function searchKnowledgeBase(args) {
  const query = String(args.query || '')
    .trim()
    .slice(0, 200)
  if (!query) throw new Error('query 不能为空')
  const retrieval = retrieveKnowledge(query, knowledgeArticles, { topK: 3 })
  const sources = retrieval.sources.map((item) => ({ ...item, rank: item.rank || 1 }))
  return {
    ok: true,
    args: { query },
    summary: sources.length ? `命中 ${sources.length} 条知识片段` : '未命中知识片段',
    result: {
      query,
      note: sources.length ? '本地知识文章检索结果' : '本地知识库未检索到达到阈值的片段',
      items: sources.map((item) => ({ title: item.title, category: item.category, content: item.content }))
    },
    sources: { statutes: [], knowledge: sources, cases: [] }
  }
}

function searchCaseExamples(args) {
  const query = String(args.query || '')
    .trim()
    .slice(0, 200)
  if (!query) throw new Error('query 不能为空')
  const retrieval = retrieveCases(query, legalCases, { topK: 3 })
  const cases = retrieval.cases
  return {
    ok: true,
    args: { query },
    summary: cases.length ? `命中 ${cases.length} 个公开案例摘要` : '未命中公开案例',
    result: {
      query,
      note: cases.length ? '公开案例摘要，不当然适用于其他事实' : '本地案例库未检索到达到阈值的案例',
      items: cases.map((item) => ({
        title: item.title,
        kind: item.kind,
        story: item.story,
        result: item.result,
        insight: item.insight,
        source: { publisher: item.source.publisher, date: item.source.date },
        locator: item.locator
      }))
    },
    sources: { statutes: [], knowledge: [], cases }
  }
}

const TOOL_HANDLERS = {
  get_civil_code_article: getCivilCodeArticle,
  search_civil_code: searchCivilCode,
  search_knowledge_base: searchKnowledgeBase,
  search_case_examples: searchCaseExamples
}

// 执行单个本地工具；任何参数/执行错误都转成工具结果返回给模型，不让整次问答失败。
export function executeAgentTool(name, rawArgs) {
  const startedAt = performance.now()
  const label = TOOL_LABELS[name] || name
  const args = parseArgs(rawArgs)
  if (args === null) {
    return {
      ok: false,
      name,
      label,
      args: {},
      summary: '工具参数不是合法 JSON',
      result: { error: '工具参数必须是合法 JSON 对象' },
      sources: emptySources(),
      durationMs: Math.round(performance.now() - startedAt)
    }
  }
  const handler = TOOL_HANDLERS[name]
  if (!handler) {
    return {
      ok: false,
      name,
      label,
      args,
      summary: `未知工具：${name}`,
      result: { error: `未知工具：${name}` },
      sources: emptySources(),
      durationMs: Math.round(performance.now() - startedAt)
    }
  }
  try {
    const executed = handler(args)
    return {
      ...executed,
      name,
      label,
      durationMs: Math.max(0, Math.round(performance.now() - startedAt))
    }
  } catch (error) {
    return {
      ok: false,
      name,
      label,
      args,
      summary: `执行失败：${error.message}`,
      result: { error: error.message },
      sources: emptySources(),
      durationMs: Math.max(0, Math.round(performance.now() - startedAt))
    }
  }
}

export { TOOL_LIMITS }

// 把工具检索到的本地来源合并回自动检索的 pipeline（去重并保持来源标记一致）。
export function mergeToolSources(pipeline, toolState) {
  if (!pipeline || !toolState) return
  for (const item of toolState.statutes) {
    if (!pipeline.statuteSources.some((existing) => existing.articleNumber === item.articleNumber)) {
      pipeline.statuteSources.push({ ...item, viaTool: true, rank: pipeline.statuteSources.length + 1 })
    }
  }
  for (const item of toolState.knowledge) {
    if (!pipeline.knowledge.sources.some((existing) => existing.articleId === item.articleId)) {
      pipeline.knowledge.sources.push({ ...item, viaTool: true, rank: pipeline.knowledge.sources.length + 1 })
    }
  }
  for (const item of toolState.cases) {
    if (!pipeline.caseSources.some((existing) => existing.caseId === item.caseId)) {
      pipeline.caseSources.push({ ...item, viaTool: true, rank: pipeline.caseSources.length + 1 })
    }
  }
}
