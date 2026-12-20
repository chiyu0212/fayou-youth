const CHUNK_TARGET_LENGTH = 240
const CHUNK_OVERLAP_LENGTH = 60
const MAX_SOURCE_COUNT = 5

const QUERY_EXPANSIONS = [
  { triggers: ['欠薪', '拖欠工资', '拖工资', '讨薪', '不发工资'], terms: ['工资', '报酬', '支付', '劳动'] },
  { triggers: ['兼职', '打工', '实习'], terms: ['劳务', '劳动', '报酬', '用工'] },
  { triggers: ['租房', '房东', '押金', '退租'], terms: ['租赁', '承租人', '出租人', '合同'] },
  { triggers: ['刷单', '校园贷', '跑分', '出借银行卡'], terms: ['诈骗', '帮助信息网络犯罪', '支付结算', '刑事'] },
  { triggers: ['盗图', '论文', '配图', '版权', '转载'], terms: ['著作权', '合理使用', '信息网络传播权', '署名'] },
  { triggers: ['霸凌', '欺凌', '人身伤害'], terms: ['学校', '侵权责任', '人身损害', '安全管理'] },
  { triggers: ['隐私', '个人信息', '通讯录', '人脸'], terms: ['个人信息保护', '最小必要', '同意', '删除'] },
  { triggers: ['退费', '预付卡', '网购', '虚假宣传'], terms: ['消费者', '格式条款', '退货', '经营者'] }
]

const STOP_WORDS = new Set([
  '的',
  '了',
  '和',
  '与',
  '及',
  '在',
  '是',
  '我',
  '你',
  '他',
  '她',
  '它',
  '们',
  '有',
  '没有',
  '不',
  '吗',
  '呢',
  '啊',
  '怎么',
  '怎么办',
  '如何',
  '什么',
  '哪些',
  '是否',
  '可以',
  '需要',
  '应该',
  '如果',
  '因为',
  '所以',
  '但是',
  '以及',
  '一个',
  '请问',
  '老师',
  '同学',
  '现在',
  '这个',
  '那个',
  '这种',
  '进行',
  '通过',
  '相关',
  '问题',
  '情况',
  '可能',
  '能否',
  '就是'
])

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[\u3000\s]+/g, ' ')
    .trim()
}

// 去掉疑问脚手架，避免“有什么/怎么办”等套话与文章里的“有什么区别”误匹配。
const QUESTION_SCAFFOLD_PATTERN =
  /有什么|是什么|有什么用|有什么区别|有哪些|怎么办|怎么样|为什么|怎么|如何|是否|能不能|可不可以|请问|想问一下|麻烦问一下/g

function stripQuestionScaffolds(text) {
  return text.replace(QUESTION_SCAFFOLD_PATTERN, ' ').replace(/\s+/g, ' ').trim()
}

function expandQuery(query) {
  const normalized = normalizeText(query)
  const additions = []
  for (const item of QUERY_EXPANSIONS) {
    if (item.triggers.some((trigger) => normalized.includes(trigger))) additions.push(...item.terms)
  }
  return `${normalized} ${additions.join(' ')}`
}

export function tokenize(value, options = {}) {
  const baseText = stripQuestionScaffolds(normalizeText(value))
  const text = options.expand ? expandQuery(baseText) : baseText
  const tokens = []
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

function splitLongText(text, maxLength) {
  if (text.length <= maxLength) return [text]
  const sentences = text.split(/(?<=[。！？；])/).filter(Boolean)
  const chunks = []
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

function withOverlap(previous, next) {
  if (!previous || next.length >= CHUNK_TARGET_LENGTH) return next
  return `${previous.slice(-CHUNK_OVERLAP_LENGTH)}${next}`
}

export function buildKnowledgeChunks(articles) {
  const chunks = []
  for (const article of articles) {
    const rawChunks = []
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
      chunks.push({
        id: `kb-${article.id}-${chunkIndex + 1}`,
        articleId: article.id,
        chunkIndex,
        title: article.title,
        category: article.category,
        law: article.law || '',
        tags: article.tags || [],
        text,
        excerpt: text.length > 150 ? `${text.slice(0, 150)}…` : text
      })
    })
  }
  return chunks
}

function buildIndex(chunks) {
  const documents = chunks.map((chunk) => ({
    chunk,
    tokens: tokenize([chunk.title, chunk.title, chunk.category, chunk.tags.join(' '), chunk.law, chunk.text].join(' '))
  }))
  const documentFrequency = new Map()
  let totalLength = 0

  for (const document of documents) {
    totalLength += document.tokens.length
    const uniqueTerms = new Set(document.tokens)
    for (const term of uniqueTerms) documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1)
  }

  return {
    documents,
    documentFrequency,
    averageLength: documents.length ? totalLength / documents.length : 0
  }
}

function bm25Score(queryTerms, document, documentFrequency, averageLength, documentCount) {
  const frequencies = new Map()
  for (const term of document.tokens) frequencies.set(term, (frequencies.get(term) || 0) + 1)

  const k1 = 1.5
  const b = 0.75
  let score = 0

  for (const term of queryTerms) {
    const frequency = frequencies.get(term) || 0
    if (!frequency) continue
    const frequencyInDocuments = documentFrequency.get(term) || 0
    const idf = Math.log(1 + (documentCount - frequencyInDocuments + 0.5) / (frequencyInDocuments + 0.5))
    const lengthNormalization = 1 - b + b * (document.tokens.length / (averageLength || 1))
    score += idf * ((frequency * (k1 + 1)) / (frequency + k1 * lengthNormalization))
  }

  return score
}

export function getKnowledgeStats(articles) {
  const chunks = buildKnowledgeChunks(articles)
  return { articleCount: articles.length, chunkCount: chunks.length }
}

export function retrieveKnowledge(query, articles, options = {}) {
  const startedAt = performance.now()
  const chunks = buildKnowledgeChunks(articles)
  const index = buildIndex(chunks)
  const expand = options.expand !== false
  const queryTerms = [...new Set(tokenize(query, { expand }))]
  const topK = options.topK || MAX_SOURCE_COUNT

  const ranked = index.documents
    .map((document) => ({
      ...document,
      score: bm25Score(queryTerms, document, index.documentFrequency, index.averageLength, index.documents.length)
    }))
    .sort((left, right) => right.score - left.score)

  // 低于阈值的词面重合不足以作为回答依据，宁可不返回，避免把无关片段当成来源。
  const minScore = options.minScore ?? 12
  const diverseResults = []
  const seenArticles = new Set()
  for (const document of ranked) {
    if (document.score < minScore || diverseResults.length >= topK) continue
    if (seenArticles.has(document.chunk.articleId)) continue
    seenArticles.add(document.chunk.articleId)
    diverseResults.push(document)
  }

  const selected = diverseResults.map((document, indexPosition) => ({
    id: document.chunk.id,
    articleId: document.chunk.articleId,
    title: document.chunk.title,
    category: document.chunk.category,
    law: document.chunk.law,
    tags: document.chunk.tags,
    excerpt: document.chunk.excerpt,
    content: document.chunk.text,
    score: Number(document.score.toFixed(1)),
    rank: indexPosition + 1
  }))

  const elapsedMs = Math.max(0, performance.now() - startedAt)
  return {
    query,
    articleCount: articles.length,
    chunkCount: chunks.length,
    topK,
    sources: selected,
    elapsedMs,
    retrievalMode: expand ? 'BM25 + 中文三元字符匹配（本地检索）' : 'BM25 + 中文三元字符匹配（基线：未启用查询扩展）'
  }
}

export function buildLocalRetrievalAnswer(retrieval) {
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
