import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { knowledgeArticles } from '../data/mock'
import { downloadText } from '../utils/download'
import { getKnowledgeStats } from '../utils/rag'
import { buildLocalPipelineAnswer, runRetrieval } from '../utils/legalPipeline'
import { consultationStore } from '../utils/consultationStore'
import { assessQuerySafety } from '../utils/safety'

export interface SourceItem {
  id?: string
  articleId?: string | number
  articleNumber?: number
  caseId?: string | number
  title?: string
  category?: string
  label?: string
  content?: string
  sectionPath?: string
  source?: {
    publisher?: string
    publishDate?: string
    effectiveDate?: string
    date?: string
    url?: string
    [key: string]: unknown
  }
  [key: string]: unknown
}

export interface ToolCallRecord {
  name: string
  label?: string
  args?: Record<string, unknown>
  ok?: boolean
  summary?: string
  durationMs?: number
}

export interface EvidenceInfo {
  status?: string
  label?: string
  matchedCount?: number
  needed?: string[]
}

export interface GenerationInfo {
  mode: string
  provider: string
  model: string
}

export interface TimingInfo {
  retrievalMs?: number
  generationMs?: number
  totalMs?: number
  [key: string]: unknown
}

export interface LegalResult {
  answer: string
  citations?: string[]
  sources?: SourceItem[]
  caseSources?: SourceItem[]
  statuteSources?: SourceItem[]
  evidence?: EvidenceInfo
  generation: GenerationInfo
  timing?: TimingInfo
  retrieval?: { elapsedMs?: number }
  warning?: string
  toolCalls?: ToolCallRecord[]
  safety?: {
    blocked?: boolean
    category?: string
    categoryLabel?: string
    ruleId?: string
    stage?: string
  }
  [key: string]: unknown
}

interface AgentMessage {
  id: number
  role: 'user' | 'assistant'
  time: string
  content: string
  citations?: string[]
  warning?: string
  toolCalls?: ToolCallRecord[]
  generationMode?: string
  generation?: 'system' | 'llm' | 'local'
  streaming?: boolean
}

interface AgentStep {
  title: string
  detail: string
  status: 'pending' | 'running' | 'done'
}

interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
}

interface SseEvent {
  type?: string
  sources?: SourceItem[]
  caseSources?: SourceItem[]
  statuteSources?: SourceItem[]
  evidence?: EvidenceInfo
  timing?: { retrievalMs?: number }
  plannedMode?: string
  streaming?: boolean
  call?: ToolCallRecord
  text?: string
  result?: LegalResult
  message?: string
}

interface ApiHealthState {
  reachable: boolean
  configured: boolean
  provider: string
  model: string
  articleCount: number
  chunkCount: number
  [key: string]: unknown
}

const localStats = getKnowledgeStats(knowledgeArticles)

const quickPrompts = [
  '兼职打工被拖欠工资怎么办？',
  '租房合同藏坑该如何维权？',
  '校园贷、刷单有哪些法律风险？',
  '论文、配图版权侵权需要承担什么责任？',
  '遇到校园霸凌怎么通过法律途径维权？'
]

function nowTime() {
  return new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
}

function formatDateTime(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

// 把一次问答整理为可保存的本机咨询记录（来源只存标题与出处，不存模型原文之外的隐藏信息）。
function buildConsultationRecord(result: LegalResult, query: string) {
  const sources = [
    ...(result.statuteSources || []).map((item) => ({
      type: 'statute',
      title: item.label || '',
      meta: [item.source?.publisher, item.source?.publishDate].filter(Boolean).join(' · ')
    })),
    ...(result.sources || []).map((item) => ({
      type: 'knowledge',
      title: item.title || '',
      meta: item.category || ''
    })),
    ...(result.caseSources || []).map((item) => ({
      type: 'case',
      title: item.title || '',
      meta: [item.source?.publisher, item.source?.date].filter(Boolean).join(' · ')
    }))
  ]
  const category = result.safety?.blocked
    ? '安全拦截提示'
    : result.sources?.[0]?.category ||
      result.caseSources?.[0]?.category ||
      (result.statuteSources?.length ? '法律条文咨询' : '综合法律咨询')
  return {
    id: `ZX${Date.now().toString(36).toUpperCase()}`,
    title: query.replace(/\s+/g, ' ').slice(0, 28),
    query,
    answer: result.answer,
    time: formatDateTime(new Date()),
    category,
    generationMode: result.generation?.mode || 'local-extractive',
    status: result.generation?.mode === 'local-guidance' ? '待补充' : '已回复',
    citations: result.citations || [],
    warning: result.warning || '',
    sources,
    durationMs: result.timing?.totalMs || 0,
    retrievalMs: result.timing?.retrievalMs || 0,
    generationMs: result.timing?.generationMs || 0
  }
}

function initialSteps(): AgentStep[] {
  return [
    { title: '理解咨询问题', detail: '等待用户输入问题', status: 'pending' },
    { title: '提取问题要素', detail: '尚未提取时间、金额、主体等要素', status: 'pending' },
    {
      title: '检索本地知识库',
      detail: `准备检索 ${localStats.articleCount} 篇文章 / ${localStats.chunkCount} 个切片`,
      status: 'pending'
    },
    { title: '拼接 RAG 上下文', detail: '等待召回结果', status: 'pending' },
    { title: '生成并回传来源', detail: '等待生成结果', status: 'pending' }
  ]
}

function isLlmMode(mode: string | undefined): boolean {
  return mode !== undefined && ['llm-rag', 'llm-direct', 'llm-tool'].includes(mode)
}

// 生成方式文案集中维护，供对话徽标、会话头部与导出文本共用，避免多处嵌套三元表达式漂移。
export function sessionModeBadge(mode: string): string {
  switch (mode) {
    case 'llm-rag':
      return 'LLM RAG'
    case 'llm-direct':
      return 'LLM 直答'
    case 'llm-tool':
      return 'LLM + 工具调用'
    case 'safety-blocked':
      return '安全拦截'
    case 'safety-output-filtered':
      return '输出安全过滤'
    case 'stopped':
      return '已停止生成'
    default:
      return 'RAG'
  }
}

export function messageModeBadge(message: Pick<AgentMessage, 'generation' | 'generationMode'>): string {
  if (message.generation === 'llm') {
    if (message.generationMode === 'llm-direct') return 'LLM 直答 · 无本地来源'
    if (message.generationMode === 'llm-tool') return 'LLM + 本地工具调用'
    return 'LLM RAG'
  }
  switch (message.generationMode) {
    case 'stopped':
      return '已停止生成 · 未完成'
    case 'safety-blocked':
      return '安全拦截 · 未调用模型'
    case 'safety-output-filtered':
      return '安全拦截 · 输出已过滤'
    case 'local-guidance':
      return '本地规则提示'
    default:
      return message.generation === 'local' ? '离线检索' : 'Agent'
  }
}

function describeSessionMode(mode: string, apiLabel: string): string {
  switch (mode) {
    case 'llm-rag':
      return `LLM RAG（${apiLabel}）`
    case 'llm-direct':
      return `LLM 直答（无本地来源，${apiLabel}）`
    case 'llm-tool':
      return `LLM + 本地工具调用（${apiLabel}）`
    case 'safety-blocked':
      return '安全拦截（未调用模型）'
    case 'safety-output-filtered':
      return '安全拦截（模型输出已过滤）'
    case 'stopped':
      return '已停止生成（未完成，不写入咨询记录）'
    case 'local-guidance':
      return '本地规则提示（未调用模型）'
    default:
      return '离线检索摘录'
  }
}

function describeMessageMode(message: Pick<AgentMessage, 'generation' | 'generationMode'>): string {
  if (message.generationMode === 'stopped') return '已停止生成（未完成）'
  if (message.generation === 'llm') {
    if (message.generationMode === 'llm-direct') return 'LLM 直答（无本地来源）'
    if (message.generationMode === 'llm-tool') return 'LLM + 本地工具调用'
    return 'LLM RAG'
  }
  switch (message.generationMode) {
    case 'safety-blocked':
      return '安全拦截（未调用模型）'
    case 'safety-output-filtered':
      return '安全拦截（模型输出已过滤）'
    case 'local-guidance':
      return '本地规则提示（未调用模型）'
    default:
      return message.generation === 'local' ? '离线检索摘录' : ''
  }
}

export function useLegalAgent() {
  const route = useRoute()
  const router = useRouter()
  const inputText = ref(typeof route.query.q === 'string' ? route.query.q : '')
  const chatRef = ref<HTMLElement | null>(null)
  const isThinking = ref(false)
  const sessionRounds = ref(0)
  const currentQuery = ref('')
  const activeStep = ref(0)
  const knowledgeSources = ref<SourceItem[]>([])
  const caseSources = ref<SourceItem[]>([])
  const statuteSources = ref<SourceItem[]>([])
  const evidenceLabel = ref('')
  const sourceVisible = ref(false)
  const selectedSource = ref<SourceItem | null>(null)
  const lastTotalMs = ref<number | null>(null)
  const lastRetrievalMs = ref<number | null>(null)
  const lastGenerationMs = ref<number | null>(null)
  const generationMode = ref('unknown')
  const restoredRecordId = ref('')
  const apiHealth = ref<ApiHealthState>({
    reachable: false,
    configured: false,
    provider: 'local',
    model: '',
    articleCount: localStats.articleCount,
    chunkCount: localStats.chunkCount
  })
  let requestController: AbortController | null = null
  let sessionToken = 0
  let stopRequested = false

  watch(
    () => route.query.q,
    (value) => {
      if (typeof value === 'string' && value) inputText.value = value
    }
  )

  const articleCount = computed(() => apiHealth.value.articleCount || localStats.articleCount)
  const chunkCount = computed(() => apiHealth.value.chunkCount || localStats.chunkCount)
  const apiModeLabel = computed(() => {
    if (apiHealth.value.configured) return `${apiHealth.value.provider} · ${apiHealth.value.model}`
    return apiHealth.value.reachable ? '本地检索 · LLM 未配置' : '离线检索模式'
  })
  const apiStatusClass = computed(() => (apiHealth.value.configured ? 'connected' : 'local'))

  const messages = ref<AgentMessage[]>([
    {
      id: 1,
      role: 'assistant',
      time: nowTime(),
      content:
        '你好，我是法小佑。请描述你遇到的法律问题。我会先从本地 18 篇普法文章中检索相关片段，再把片段与问题一起交给已配置的大模型；如果未配置模型，页面会明确标记为“离线检索摘录”。',
      generation: 'system'
    }
  ])

  const steps = ref<AgentStep[]>(initialSteps())
  const activeTip = computed(() => {
    const tips = ['正在理解问题', '正在提取问题要素', '正在检索本地知识库', '正在拼接 RAG 上下文', '正在生成回答']
    return tips[Math.min(activeStep.value, tips.length - 1)]
  })
  const traceState = computed(() => (isThinking.value ? '运行中' : '就绪'))

  function canUseApi() {
    return typeof window !== 'undefined' && !window.location.protocol.startsWith('file:')
  }

  async function refreshApiHealth() {
    if (!canUseApi()) return
    try {
      const response = await fetch('/api/health', { signal: AbortSignal.timeout(8000) })
      if (!response.ok) throw new Error(`健康检查 HTTP ${response.status}`)
      const payload = (await response.json()) as Partial<ApiHealthState>
      apiHealth.value = { ...apiHealth.value, ...payload, reachable: true }
    } catch {
      apiHealth.value = { ...apiHealth.value, reachable: false, configured: false }
    }
  }

  function scrollToBottom() {
    nextTick(() => {
      if (chatRef.value) chatRef.value.scrollTop = chatRef.value.scrollHeight
    })
  }

  function pickPrompt(text: string) {
    inputText.value = text
    ElMessage.success('已填入问题，可直接发送')
  }

  function extractFactDetail(query: string, historyLength: number): string {
    const detail: string[] = []
    const amount = query.match(/(?:人民币)?\s*(\d+(?:\.\d+)?)\s*(?:元|块|万)/)
    const time = query.match(/(?:\d{1,4}\s*年)?\s*\d{1,2}\s*月(?:\s*\d{1,2}\s*日)?|\d+\s*天|\d+\s*周|\d+\s*个月/)
    if (amount) detail.push(`金额 ${amount[1]}${amount[0].includes('万') ? ' 万' : ' 元'}`)
    if (time) detail.push(`时间 ${time[0].trim()}`)
    detail.push(`${query.replace(/\s/g, '').length} 字问题`)
    if (historyLength) detail.push(`${historyLength} 条对话上下文`)
    return detail.join(' · ')
  }

  function openSource(source: SourceItem) {
    selectedSource.value = source
    sourceVisible.value = true
  }

  async function copyMessage(message: AgentMessage) {
    const content = `${message.content}${message.citations?.length ? `\n\n参考来源：${message.citations.join('、')}` : ''}`
    try {
      await navigator.clipboard.writeText(content)
      ElMessage.success('回复内容已复制')
    } catch {
      ElMessage.warning('浏览器未允许剪贴板访问')
    }
  }

  function localFallback(query: string, history: ChatTurn[]): LegalResult {
    const startedAt = performance.now()
    const safety = assessQuerySafety(query)
    if (!safety.allowed) {
      return {
        answer: safety.reply || '',
        citations: [],
        sources: [],
        caseSources: [],
        statuteSources: [],
        evidence: { status: 'blocked', label: '安全拦截（未检索）', needed: [], matchedCount: 0 },
        generation: { mode: 'safety-blocked', provider: 'safety-filter', model: 'rule-based-input-filter' },
        safety: {
          blocked: true,
          category: safety.category || '',
          categoryLabel: safety.categoryLabel || '',
          ruleId: safety.ruleId || ''
        },
        warning: safety.warning || '安全规则拦截：未调用大模型、未检索来源。',
        toolCalls: [],
        timing: { retrievalMs: 0, generationMs: 0, totalMs: Math.max(0, performance.now() - startedAt) }
      }
    }
    const pipeline = runRetrieval(query, { topK: 5, caseTopK: 3 })
    const answer = buildLocalPipelineAnswer(pipeline)
    const totalMs = Math.max(0, performance.now() - startedAt)
    return {
      answer: answer.answer,
      citations: answer.citations,
      sources: pipeline.knowledge.sources,
      caseSources: pipeline.caseSources,
      statuteSources: pipeline.statuteSources,
      retrieval: pipeline.knowledge,
      caseRetrieval: pipeline.caseRetrieval,
      statuteRetrieval: pipeline.statuteRetrieval,
      evidence: pipeline.evidence,
      generation: { mode: answer.mode, provider: 'local', model: 'BM25F retrieval' },
      warning: canUseApi()
        ? 'API 服务不可用，已回退到本地检索。'
        : '当前以文件方式打开页面，无法连接服务端 API，已使用本地检索摘录。',
      timing: { retrievalMs: pipeline.knowledge.elapsedMs, generationMs: 0, totalMs, historyCount: history.length }
    }
  }

  async function sendMessage() {
    const text = inputText.value.trim()
    if (!text || isThinking.value) return
    stopRequested = false
    const history: ChatTurn[] = messages.value
      .filter(
        (message) =>
          ['user', 'assistant'].includes(message.role) &&
          message.generation !== 'system' &&
          !message.streaming &&
          message.generationMode !== 'stopped'
      )
      .slice(-6)
      .map((message) => ({ role: message.role, content: message.content }))

    inputText.value = ''
    currentQuery.value = text
    messages.value.push({ id: Date.now(), role: 'user', time: nowTime(), content: text })
    sessionRounds.value += 1
    isThinking.value = true
    activeStep.value = 2
    knowledgeSources.value = []
    caseSources.value = []
    statuteSources.value = []
    evidenceLabel.value = ''
    steps.value = [
      { title: '理解咨询问题', detail: '已记录问题文本与最近对话', status: 'done' },
      { title: '提取问题要素', detail: extractFactDetail(text, history.length), status: 'done' },
      {
        title: '检索本地知识库',
        detail: `在 ${articleCount.value} 篇文章 / ${chunkCount.value} 个切片中执行 BM25 检索`,
        status: 'running'
      },
      { title: '拼接 RAG 上下文', detail: '等待 Top-K 召回结果', status: 'pending' },
      { title: '生成并回传来源', detail: '等待模型或本地检索返回', status: 'pending' }
    ]
    scrollToBottom()

    const token = sessionToken
    let assistantIndex = -1
    function assistantEntry(): AgentMessage {
      if (assistantIndex < 0) {
        messages.value.push({
          id: Date.now() + 1,
          role: 'assistant',
          time: nowTime(),
          content: '',
          citations: [],
          warning: '',
          toolCalls: [],
          generationMode: 'unknown',
          generation: 'local',
          streaming: true
        })
        assistantIndex = messages.value.length - 1
      }
      return messages.value[assistantIndex]
    }

    let result: LegalResult
    if (canUseApi()) {
      const controller = new AbortController()
      requestController = controller
      const timeout = setTimeout(() => controller.abort(), 95000)
      try {
        const response = await fetch('/api/agent/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify({ query: text, history }),
          signal: controller.signal
        })
        if (!response.ok) {
          const payload = await response.json().catch(() => null)
          throw new Error(payload?.error || `API HTTP ${response.status}`)
        }
        const contentType = response.headers.get('content-type') || ''
        if (!response.body || !contentType.includes('text/event-stream')) {
          // 兼容未启用流式输出的服务端：退回普通 JSON 响应。
          const payload = (await response.json().catch(() => null)) as LegalResult | null
          if (!payload?.answer) throw new Error('API 未返回回答内容')
          result = payload
        } else {
          const reader = response.body.getReader()
          const decoder = new TextDecoder()
          let buffer = ''
          let doneResult: LegalResult | null = null
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            let separatorIndex
            while ((separatorIndex = buffer.indexOf('\n\n')) >= 0) {
              const frame = buffer.slice(0, separatorIndex)
              buffer = buffer.slice(separatorIndex + 2)
              const dataLine = frame.split('\n').find((line) => line.startsWith('data:'))
              if (!dataLine) continue
              let event: SseEvent
              try {
                event = JSON.parse(dataLine.slice(5).trim())
              } catch {
                continue
              }
              if (event.type === 'meta') {
                knowledgeSources.value = event.sources || []
                caseSources.value = event.caseSources || []
                statuteSources.value = event.statuteSources || []
                evidenceLabel.value = event.evidence?.label || ''
                lastRetrievalMs.value = Math.round(event.timing?.retrievalMs ?? 0)
                generationMode.value = event.plannedMode || 'unknown'
                steps.value = [
                  { title: '理解咨询问题', detail: '已记录问题文本与最近对话', status: 'done' },
                  { title: '提取问题要素', detail: extractFactDetail(text, history.length), status: 'done' },
                  {
                    title: '检索本地知识库',
                    detail: `命中法条原文 ${event.statuteSources?.length || 0} 条、知识片段 ${event.sources?.length || 0} 条、关联案例 ${event.caseSources?.length || 0} 个`,
                    status: 'done'
                  },
                  {
                    title: '拼接 RAG 上下文',
                    detail: `构造 ${event.statuteSources?.length || 0} 条法条、${event.sources?.length || 0} 段知识来源、${event.caseSources?.length || 0} 个案例摘要并附加最近 ${history.length} 条对话`,
                    status: 'done'
                  },
                  {
                    title: '生成并回传来源',
                    detail: event.streaming
                      ? `${apiModeLabel.value} 流式生成中，逐字显示模型返回内容`
                      : '未调用模型，返回本地检索结果',
                    status: 'running'
                  }
                ]
                if (event.streaming) {
                  const entry = assistantEntry()
                  entry.generationMode = event.plannedMode || 'unknown'
                  entry.generation = isLlmMode(event.plannedMode) ? 'llm' : 'local'
                }
              } else if (event.type === 'tool') {
                if (event.call) {
                  const entry = assistantEntry()
                  if (!Array.isArray(entry.toolCalls)) entry.toolCalls = []
                  entry.toolCalls.push(event.call)
                  const detail = `${event.call.label || event.call.name}：${event.call.summary}（${event.call.durationMs} ms）`
                  const existing = steps.value.find((item) => item.title === '调用本地工具')
                  if (existing) {
                    existing.detail = `${existing.detail}；${detail}`
                  } else {
                    const last = steps.value.at(-1)
                    if (last) steps.value.pop()
                    steps.value.push({ title: '调用本地工具', detail, status: 'done' })
                    if (last) steps.value.push(last)
                  }
                }
              } else if (event.type === 'delta') {
                if (typeof event.text === 'string' && event.text) {
                  assistantEntry().content += event.text
                  scrollToBottom()
                }
              } else if (event.type === 'done') {
                doneResult = event.result || null
              } else if (event.type === 'error') {
                throw new Error(event.message || '服务端流式返回失败')
              }
            }
          }
          if (!doneResult) throw new Error('流式响应未完整结束')
          result = doneResult
        }
      } catch (error) {
        // 会话已切换时丢弃过期请求，避免旧请求回退覆盖新会话的 API 状态。
        if (token !== sessionToken) return
        if (stopRequested) {
          if (assistantIndex >= 0) {
            const entry = messages.value[assistantIndex]
            const partial = entry.content.trim()
            entry.streaming = false
            entry.generationMode = 'stopped'
            entry.generation = 'local'
            entry.citations = []
            entry.warning = partial
              ? '已停止生成，以上内容可能不完整，本次回答未写入咨询记录。'
              : '已停止生成，本次回答未完成，未写入咨询记录。'
            if (!partial) entry.content = '已停止生成。'
          } else {
            messages.value.push({
              id: Date.now() + 1,
              role: 'assistant',
              time: nowTime(),
              content: '已停止生成。',
              warning: '已停止生成，本次回答未完成，未写入咨询记录。',
              citations: [],
              generationMode: 'stopped',
              generation: 'local'
            })
          }
          const lastStep = steps.value.at(-1)
          if (lastStep) {
            lastStep.detail = '已手动停止生成'
            lastStep.status = 'done'
          }
          generationMode.value = 'stopped'
          activeStep.value = 2
          isThinking.value = false
          scrollToBottom()
          return
        }
        if (token === sessionToken && assistantIndex >= 0) messages.value[assistantIndex].content = ''
        const err = error instanceof Error ? error : new Error(String(error))
        result = localFallback(text, history)
        result.warning = `${result.warning ?? ''}${err.name === 'AbortError' ? ' 请求超时。' : ` ${err.message}`}`
        apiHealth.value = { ...apiHealth.value, reachable: false, configured: false }
      } finally {
        clearTimeout(timeout)
        if (requestController === controller) requestController = null
      }
    } else {
      result = localFallback(text, history)
    }

    // 会话已新建或切换时丢弃过期响应，避免把旧回答写进新会话。
    if (token !== sessionToken) return

    knowledgeSources.value = result.sources || []
    caseSources.value = result.caseSources || []
    statuteSources.value = result.statuteSources || []
    evidenceLabel.value = result.evidence?.label || ''
    lastRetrievalMs.value = Math.round(result.timing?.retrievalMs ?? result.retrieval?.elapsedMs ?? 0)
    lastGenerationMs.value = Math.round(result.timing?.generationMs ?? 0)
    lastTotalMs.value = Math.round(result.timing?.totalMs ?? 0)
    generationMode.value = result.generation?.mode || 'local-extractive'
    if (generationMode.value === 'safety-blocked' || generationMode.value === 'safety-output-filtered') {
      steps.value =
        generationMode.value === 'safety-output-filtered'
          ? [
              { title: '理解咨询问题', detail: '已记录问题文本与最近对话', status: 'done' },
              { title: '提取问题要素', detail: extractFactDetail(text, history.length), status: 'done' },
              {
                title: '检索本地知识库',
                detail: '已完成本地检索；为避免误导，输出被过滤后不展示来源与引用',
                status: 'done'
              },
              {
                title: '生成并回传来源',
                detail: `模型回答命中输出安全规则：${result.safety?.categoryLabel || '输出风险'}（${result.safety?.ruleId || 'output-filter'}），已替换为安全提示并清空引用`,
                status: 'done'
              }
            ]
          : [
              { title: '理解咨询问题', detail: '已记录问题文本与最近对话', status: 'done' },
              {
                title: '安全规则检查',
                detail: `命中内容安全规则：${result.safety?.categoryLabel || '安全拦截'}（未检索、未调用模型）`,
                status: 'done'
              },
              { title: '生成并回传来源', detail: '安全拦截，直接返回提示，不调用大模型', status: 'done' }
            ]
    } else {
      steps.value = [
        { title: '理解咨询问题', detail: '已记录问题文本与最近对话', status: 'done' },
        { title: '提取问题要素', detail: extractFactDetail(text, history.length), status: 'done' },
        {
          title: '检索本地知识库',
          detail: `命中法条原文 ${result.statuteSources?.length || 0} 条、知识片段 ${result.sources?.length || 0} 条、关联案例 ${result.caseSources?.length || 0} 个`,
          status: 'done'
        },
        {
          title: '拼接 RAG 上下文',
          detail: `构造 ${result.statuteSources?.length || 0} 条法条、${result.sources?.length || 0} 段知识来源、${result.caseSources?.length || 0} 个案例摘要并附加最近 ${history.length} 条对话`,
          status: 'done'
        },
        {
          title: '生成并回传来源',
          detail:
            generationMode.value === 'llm-tool'
              ? `${result.generation.provider} / ${result.generation.model} 调用本地工具 ${result.toolCalls?.length || 0} 次后生成回答（流式接收）`
              : generationMode.value === 'llm-rag'
                ? `${result.generation.provider} / ${result.generation.model} RAG 生成完成（流式接收）`
                : generationMode.value === 'llm-direct'
                  ? `${result.generation.provider} / ${result.generation.model} 直接回答（无本地来源，流式接收）`
                  : generationMode.value === 'local-guidance'
                    ? `依据不足或需追问：${result.evidence?.label || '本地规则提示'}`
                    : '未配置 LLM，返回本地检索摘录',
          status: 'done'
        }
      ]
    }
    if (isLlmMode(generationMode.value)) {
      const toolCount = result.toolCalls?.length || 0
      if (toolCount > 0 && !steps.value.some((item) => item.title === '调用本地工具')) {
        const last = steps.value.at(-1)
        if (last) steps.value.pop()
        steps.value.push({
          title: '调用本地工具',
          detail: (result.toolCalls || []).map((call) => `${call.label || call.name}：${call.summary}`).join('；'),
          status: 'done'
        })
        if (last) steps.value.push(last)
      }
    }
    activeStep.value =
      generationMode.value === 'safety-blocked' ? 2 : generationMode.value === 'safety-output-filtered' ? 3 : 4
    isThinking.value = false
    const generation = isLlmMode(generationMode.value) ? 'llm' : 'local'
    if (assistantIndex >= 0) {
      const entry = messages.value[assistantIndex]
      entry.content = result.answer
      entry.citations = result.citations || []
      entry.warning = result.warning || ''
      entry.toolCalls = result.toolCalls || []
      entry.generationMode = generationMode.value
      entry.generation = generation
      entry.streaming = false
    } else {
      messages.value.push({
        id: Date.now() + 1,
        role: 'assistant',
        time: nowTime(),
        content: result.answer,
        citations: result.citations || [],
        warning: result.warning || '',
        toolCalls: result.toolCalls || [],
        generationMode: generationMode.value,
        generation
      })
    }
    try {
      consultationStore.save(buildConsultationRecord(result, text))
    } catch {
      // 本机存储不可用时不影响本次回答展示
    }
    scrollToBottom()
  }

  function stopGeneration() {
    if (!isThinking.value) return
    stopRequested = true
    requestController?.abort()
  }

  function handleKeydown(event: KeyboardEvent) {
    // 中文输入法组合态下回车用于确认候选词，不应触发发送。
    if (event.isComposing || event.keyCode === 229) return
    if (event.key === 'Escape' && isThinking.value) {
      event.preventDefault()
      stopGeneration()
      return
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      sendMessage()
    }
  }

  function startNewChat() {
    sessionToken += 1
    requestController?.abort()
    requestController = null
    stopRequested = false
    currentQuery.value = ''
    inputText.value = ''
    messages.value = [
      {
        id: Date.now(),
        role: 'assistant',
        time: nowTime(),
        content: '新对话已创建。请描述你遇到的法律问题，我会先检索本地知识库，再根据是否配置大模型明确标注回答方式。',
        generation: 'system'
      }
    ]
    sessionRounds.value = 0
    isThinking.value = false
    knowledgeSources.value = []
    caseSources.value = []
    statuteSources.value = []
    evidenceLabel.value = ''
    steps.value = initialSteps()
    activeStep.value = 0
    lastTotalMs.value = null
    lastRetrievalMs.value = null
    lastGenerationMs.value = null
    generationMode.value = 'unknown'
    sourceVisible.value = false
    restoredRecordId.value = ''
    ElMessage.success('已创建新的咨询会话')
  }

  function exportConversation() {
    const sessionMode = describeSessionMode(generationMode.value, apiModeLabel.value)
    const text = messages.value
      .map((message) => {
        const role = message.role === 'user' ? '我' : '法小佑'
        const mode = describeMessageMode(message)
        const friendlyMode = mode ? `（${mode}）` : ''
        const toolsText = message.toolCalls?.length
          ? `\n工具调用：${message.toolCalls.map((call) => `${call.label || call.name}（${call.summary}）`).join('；')}`
          : ''
        return `[${message.time}] ${role}${friendlyMode}\n${message.content}${toolsText}${message.citations?.length ? `\n\n参考来源：${message.citations.join('、')}` : ''}`
      })
      .join('\n\n' + '—'.repeat(30) + '\n\n')
    downloadText(
      `法佑青年 · AI普法咨询记录\n导出时间：${new Date().toLocaleString('zh-CN')}\n检索方式：BM25F 本地知识切片与案例摘要检索\n生成方式：${sessionMode}\n\n${text}\n\n提示：本结论仅供普法学习参考，不替代专业律师意见。`,
      '法佑青年-法律咨询结论.txt'
    )
    ElMessage.success('咨询结论已导出')
  }

  function displayTimeOf(value: string): string {
    const match = value.match(/(\d{1,2}:\d{2})(?::\d{2})?$/)
    return match ? match[1] : value
  }

  // 从本机咨询记录载入一轮问答作为上下文；不修改原记录，追问产生的新问答会另存为一条记录。
  function restoreConsultationRecord(recordId: string): boolean {
    const record = consultationStore.get(recordId)
    if (!record) {
      ElMessage.warning('未找到对应的本机咨询记录（可能已删除或来自其他浏览器），已按新对话处理')
      return false
    }
    if (!record.query || !record.answer) {
      ElMessage.warning('该记录没有保存问答正文，无法载入继续追问')
      return false
    }
    if (record.generationMode === 'safety-blocked' || record.generationMode === 'safety-output-filtered') {
      ElMessage.warning('安全拦截类记录没有正式回答，不能载入继续追问')
      return false
    }
    sessionToken += 1
    requestController?.abort()
    requestController = null
    stopRequested = false
    isThinking.value = false
    const generation = isLlmMode(record.generationMode) ? 'llm' : 'local'
    const time = displayTimeOf(record.time)
    messages.value = [
      {
        id: 1,
        role: 'assistant',
        time: nowTime(),
        content:
          '你好，我是法小佑。已载入一条本机咨询记录作为上下文，你可以直接补充事实或继续追问；新问答会另存为新的咨询记录。',
        generation: 'system'
      },
      { id: Date.now(), role: 'user', time, content: record.query },
      {
        id: Date.now() + 1,
        role: 'assistant',
        time,
        content: record.answer,
        citations: record.citations || [],
        warning: record.warning || '',
        generationMode: record.generationMode,
        generation
      }
    ]
    sessionRounds.value = 1
    currentQuery.value = record.query
    knowledgeSources.value = []
    caseSources.value = []
    statuteSources.value = []
    evidenceLabel.value = ''
    steps.value = [
      {
        title: '载入历史咨询',
        detail: `${record.id} · ${record.modeLabel || record.generationMode} · 已恢复问答正文与引用`,
        status: 'done'
      }
    ]
    activeStep.value = 0
    lastTotalMs.value = record.durationMs || null
    lastRetrievalMs.value = record.retrievalMs || null
    lastGenerationMs.value = record.generationMs || null
    generationMode.value = record.generationMode
    sourceVisible.value = false
    restoredRecordId.value = record.id
    scrollToBottom()
    ElMessage.success('已载入历史问答，可继续追问')
    return true
  }

  let handledRecordQuery = ''
  async function applyRecordQuery() {
    const raw = route.query.record
    if (typeof raw !== 'string' || !raw || raw === handledRecordQuery) return
    handledRecordQuery = raw
    restoreConsultationRecord(raw)
    const nextQuery = typeof route.query.q === 'string' && route.query.q ? { q: route.query.q } : {}
    try {
      await router.replace({ path: '/agent', query: nextQuery })
    } catch {
      // 路由替换失败不影响本机历史已载入
    }
  }

  watch(
    () => route.query.record,
    () => {
      applyRecordQuery().catch(() => {})
    }
  )

  onMounted(() => {
    refreshApiHealth()
    applyRecordQuery().catch(() => {})
  })
  onBeforeUnmount(() => requestController?.abort())

  return {
    inputText,
    chatRef,
    isThinking,
    sessionRounds,
    currentQuery,
    quickPrompts,
    messages,
    steps,
    knowledgeSources,
    caseSources,
    statuteSources,
    evidenceLabel,
    activeTip,
    traceState,
    articleCount,
    chunkCount,
    apiModeLabel,
    apiStatusClass,
    lastTotalMs,
    lastRetrievalMs,
    lastGenerationMs,
    generationMode,
    restoredRecordId,
    sourceVisible,
    selectedSource,
    sendMessage,
    stopGeneration,
    handleKeydown,
    startNewChat,
    exportConversation,
    pickPrompt,
    openSource,
    copyMessage
  }
}
