export const CONSULTATION_STORE_KEY = 'fayou.consultations.v1'
const MAX_RECORDS = 100
const MAX_SOURCES = 20

export interface ConsultationSource {
  type: string
  title: string
  meta: string
}

export interface ConsultationRecord {
  id: string
  title: string
  query: string
  answer: string
  time: string
  updatedAt: string
  category: string
  generationMode: string
  modeLabel: string
  status: string
  citations: string[]
  warning: string
  sources: ConsultationSource[]
  durationMs: number
  retrievalMs: number
  generationMs: number
  [key: string]: unknown
}

export interface ConsultationRecordInput {
  id?: unknown
  title?: unknown
  query?: unknown
  answer?: unknown
  time?: unknown
  updatedAt?: unknown
  category?: unknown
  generationMode?: unknown
  status?: unknown
  citations?: unknown
  warning?: unknown
  sources?: unknown
  durationMs?: unknown
  retrievalMs?: unknown
  generationMs?: unknown
  [key: string]: unknown
}

const MODE_LABELS: Record<string, string> = {
  'llm-rag': 'LLM RAG',
  'llm-direct': 'LLM 直答（无本地来源）',
  'llm-tool': 'LLM + 本地工具调用',
  'local-extractive': '离线检索摘录',
  'local-guidance': '本地规则提示',
  'safety-blocked': '安全拦截（未调用模型）',
  'safety-output-filtered': '安全拦截（模型输出已过滤）'
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : ''
}

function sanitizeSource(item: unknown): ConsultationSource {
  const source = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
  return {
    type: ['statute', 'knowledge', 'case'].includes(String(source.type)) ? String(source.type) : 'knowledge',
    title: cleanText(source.title, 160),
    meta: cleanText(source.meta, 160)
  }
}

// 咨询记录只保存当轮问答、模式与来源标题，不保存模型密钥或隐藏推理内容。
function sanitizeRecord(record: ConsultationRecordInput | undefined): ConsultationRecord {
  const source = record && typeof record === 'object' ? record : {}
  const now = new Date().toLocaleString('zh-CN', { hour12: false })
  const query = cleanText(source.query, 2000)
  const rawMode = typeof source.generationMode === 'string' ? source.generationMode : ''
  const mode = Object.hasOwn(MODE_LABELS, rawMode) ? rawMode : 'local-extractive'
  const sources = Array.isArray(source.sources)
    ? source.sources
        .slice(0, MAX_SOURCES)
        .map(sanitizeSource)
        .filter((item) => item.title)
    : []
  const citations = Array.isArray(source.citations)
    ? [...new Set(source.citations.map((item) => cleanText(item, 200)).filter(Boolean))].slice(0, 20)
    : []
  return {
    id: cleanText(String(source.id || ''), 40),
    title: cleanText(source.title, 80) || query.slice(0, 28) || '未命名咨询',
    query,
    answer: cleanText(source.answer, 12000),
    time: cleanText(source.time, 32) || now,
    updatedAt: cleanText(source.updatedAt, 32) || now,
    category: cleanText(source.category, 40) || '综合法律咨询',
    generationMode: mode,
    modeLabel: MODE_LABELS[mode],
    status: source.status === '待补充' ? '待补充' : '已回复',
    citations,
    warning: cleanText(source.warning, 400),
    sources,
    durationMs: Math.round(Number(source.durationMs) || 0),
    retrievalMs: Math.round(Number(source.retrievalMs) || 0),
    generationMs: Math.round(Number(source.generationMs) || 0)
  }
}

function getBrowserStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') return null
    const probe = 'fayou.storage.probe'
    localStorage.setItem(probe, '1')
    localStorage.removeItem(probe)
    return localStorage
  } catch {
    return null
  }
}

// 咨询记录只保存在当前浏览器；localStorage 不可用时退化为当前页面内存列表。
export function createConsultationStore(storage: Storage | null = getBrowserStorage()) {
  let memoryRecords: ConsultationRecord[] = []

  function read(): ConsultationRecord[] {
    if (!storage) return memoryRecords
    try {
      const raw = storage.getItem(CONSULTATION_STORE_KEY)
      if (!raw) return memoryRecords
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter((item) => item && typeof item.id === 'string' && item.id)
        .map(sanitizeRecord)
        .slice(0, MAX_RECORDS)
    } catch {
      return memoryRecords
    }
  }

  function write(records: ConsultationRecord[]): boolean {
    memoryRecords = records.slice(0, MAX_RECORDS)
    if (!storage) return false
    try {
      storage.setItem(CONSULTATION_STORE_KEY, JSON.stringify(memoryRecords))
      return true
    } catch {
      return false
    }
  }

  return {
    isPersistent() {
      return Boolean(storage)
    },
    list() {
      return read()
    },
    get(id: string) {
      return read().find((item) => item.id === id) || null
    },
    save(record: ConsultationRecordInput) {
      const clean = sanitizeRecord(record)
      if (!clean.id) throw new Error('咨询记录缺少编号')
      const current = read()
      const index = current.findIndex((item) => item.id === clean.id)
      if (index >= 0) current[index] = clean
      else current.unshift(clean)
      const persisted = write(current)
      return { record: clean, records: read(), persisted }
    },
    remove(id: string) {
      const current = read().filter((item) => item.id !== id)
      const persisted = write(current)
      return { records: read(), persisted }
    }
  }
}

export const consultationStore = createConsultationStore()

export function consultationModeLabel(mode?: string): string {
  return (mode && MODE_LABELS[mode]) || '本地检索'
}
