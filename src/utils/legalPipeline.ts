import { knowledgeArticles } from '../data/mock.ts'
import { legalCases } from '../data/casebook.ts'
import { retrieveKnowledge, type KnowledgeRetrievalResult, type RetrievedSource } from './rag.ts'
import { retrieveCases, type CaseRetrievalResult, type RetrievedCase } from './caseRetrieval.ts'
import { retrieveStatutes, type StatuteRetrievalResult, type StatuteSource } from './statuteRetrieval.ts'

export interface EvidenceResult {
  status: 'supported' | 'needs-followup' | 'insufficient'
  label: string
  needed: string[]
  matchedCount: number
}

export interface RetrievalPipeline {
  statuteRetrieval: StatuteRetrievalResult
  statuteSources: StatuteSource[]
  knowledge: KnowledgeRetrievalResult
  caseRetrieval: CaseRetrievalResult
  caseSources: RetrievedCase[]
  evidence: EvidenceResult
}

export interface LocalPipelineAnswer {
  answer: string
  citations: string[]
  mode: 'local-guidance' | 'local-extractive'
}

interface RetrievalOptions {
  topK?: number
  caseTopK?: number
}

const FOLLOW_UP_FACTS = [
  '事件发生的具体时间',
  '对方身份及双方的约定或行为',
  '已经保存的证据（聊天记录、转账凭证、合同等）',
  '你希望达到的处理结果'
]
const MISSING_BASIS_FACTS = [...FOLLOW_UP_FACTS, '争议金额或涉及的具体权利义务']

export function caseCitation(item: RetrievedCase): string {
  return `案例：${item.title}（${item.source.publisher}，${item.source.date}）`
}

export function statuteCitation(item: StatuteSource): string {
  return `${item.label}（${item.source.publisher}，${item.source.publishDate}）`
}

// 本地规则只判断“能否检索到来源、问题是否给出基本事实”，不是对法律结论正确性的判断。
export function assessEvidence(
  query: unknown,
  knowledgeSources: RetrievedSource[],
  caseSources: RetrievedCase[],
  statuteSources: StatuteSource[] = []
): EvidenceResult {
  const clean = String(query || '').trim()
  const matched = knowledgeSources.length + caseSources.length + statuteSources.length
  if (!matched) {
    return {
      status: 'insufficient',
      label: '未检索到直接依据',
      needed: MISSING_BASIS_FACTS,
      matchedCount: 0
    }
  }
  if (clean.length < 9 && !/\d/.test(clean) && !statuteSources.length) {
    return {
      status: 'needs-followup',
      label: '需要补充关键事实',
      needed: FOLLOW_UP_FACTS,
      matchedCount: matched
    }
  }
  return {
    status: 'supported',
    label: '有可核对的本地来源',
    needed: [],
    matchedCount: matched
  }
}

export function runRetrieval(query: unknown, options: RetrievalOptions = {}): RetrievalPipeline {
  const statuteRetrieval = retrieveStatutes(query)
  const knowledge = retrieveKnowledge(query, knowledgeArticles, { topK: options.topK || 5 })
  const caseRetrieval = retrieveCases(query, legalCases, { topK: options.caseTopK || 3 })
  const statuteSources = statuteRetrieval.statutes
  const evidence = assessEvidence(query, knowledge.sources, caseRetrieval.cases, statuteSources)
  return {
    statuteRetrieval,
    statuteSources,
    knowledge,
    caseRetrieval,
    caseSources: caseRetrieval.cases,
    evidence
  }
}

function knowledgeBlock(sources: RetrievedSource[]): string {
  return sources
    .slice(0, 3)
    .map((source, index) => `${index + 1}. ${source.title}\n${source.content}`)
    .join('\n\n')
}

function statuteBlock(sources: StatuteSource[]): string {
  return sources
    .map((item, index) => {
      return `[L${index + 1}] ${item.label}\n章节：${item.sectionPath || '未标注'}\n条文原文：${item.content}\n来源：${item.source.publisher}，发布 ${item.source.publishDate}；施行 ${item.source.effectiveDate}；原文链接：${item.source.url}`
    })
    .join('\n\n')
}

function caseBlock(sources: RetrievedCase[]): string {
  return sources
    .map((item, index) => {
      return `[C${index + 1}] ${item.title}（${item.kind}｜来源：${item.source.publisher}，${item.source.date}；原文定位：${item.locator}）\n案情摘要：${item.story}\n处理结果：${item.result}\n行动提示：${item.insight}`
    })
    .join('\n\n')
}

export function buildLocalPipelineAnswer(pipeline: RetrievalPipeline): LocalPipelineAnswer {
  const statuteSources = pipeline.statuteSources || []
  const knowledgeSources = pipeline.knowledge.sources
  const caseSources = pipeline.caseSources
  const evidence = pipeline.evidence
  const citations = [
    ...statuteSources.map(statuteCitation),
    ...knowledgeSources.map((source) => source.title),
    ...caseSources.map(caseCitation)
  ]

  if (evidence.status === 'insufficient') {
    return {
      answer: `【本地规则提示】本地知识库（${pipeline.knowledge.articleCount} 篇文章）、公开案例库（${pipeline.caseRetrieval.caseCount} 个案例）和民法典法条库（${pipeline.statuteRetrieval?.statuteCount || 0} 条）没有检索到与该问题直接匹配的片段。为避免给出无依据的结论，请补充以下信息后再试：\n${evidence.needed.map((item, index) => `${index + 1}. ${item}`).join('\n')}\n\n本提示由本地检索规则生成，仅用于普法学习参考。`,
      citations: [],
      mode: 'local-guidance'
    }
  }

  if (evidence.status === 'needs-followup') {
    return {
      answer: `【本地规则提示 · 需先补充事实】这个问题提供了 ${evidence.matchedCount} 条可能相关的来源，但描述较简短，暂不能据此给出针对性结论。请先补充：\n${evidence.needed.map((item, index) => `${index + 1}. ${item}`).join('\n')}\n\n以下是检索到的可能相关片段，仅供核对：\n\n${statuteSources.length ? `${statuteBlock(statuteSources)}\n\n` : ''}${knowledgeBlock(knowledgeSources)}${caseSources.length ? `\n\n【公开案例（摘要，不当然适用于其他事实）】\n\n${caseBlock(caseSources)}` : ''}\n\n本提示由本地检索规则生成，仅用于普法学习参考。`,
      citations,
      mode: 'local-guidance'
    }
  }

  const statuteText = statuteSources.length
    ? `从本地法条库中精确命中的官方条文原文：\n\n${statuteBlock(statuteSources)}`
    : ''
  const knowledgeText = knowledgeSources.length
    ? `从 ${pipeline.knowledge.articleCount} 篇文章、${pipeline.knowledge.chunkCount} 个知识切片中实际检索到的相关片段：\n\n${knowledgeBlock(knowledgeSources)}`
    : `本地知识库未检索到与问题直接匹配的摘录片段。`
  const caseText = caseSources.length
    ? `【关联公开案例（摘要，依据 ${pipeline.caseRetrieval.caseCount} 个案例的本地检索，不当然适用于其他事实）】\n\n${caseBlock(caseSources)}`
    : ''

  const blocks = []
  if (statuteText) blocks.push(statuteText)
  if (knowledgeSources.length || !statuteText) {
    if (!statuteText || knowledgeSources.length)
      blocks.push(statuteText ? `知识文章检索摘录：\n\n${knowledgeBlock(knowledgeSources)}` : knowledgeText)
  }
  if (caseText) blocks.push(caseText)

  return {
    answer: `【离线检索模式】当前未配置大模型 API，因此没有生成式法律回答。\n\n${blocks.join('\n\n')}\n\n以上为本地法条原文、知识库与案例库的检索结果。配置 LLM API 后，系统会把问题、对话历史和这些片段一起送入大模型生成回答。法条原文请以官方发布文本为准；本回答仅用于普法学习参考，不替代专业律师意见。`,
    citations,
    mode: 'local-extractive'
  }
}
