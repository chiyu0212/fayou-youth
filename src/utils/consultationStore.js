export const CONSULTATION_STORE_KEY = 'fayou.consultations.v1'
const MAX_RECORDS = 100
const MAX_SOURCES = 20

const MODE_LABELS = {
  'llm-rag': 'LLM RAG',
  'llm-direct': 'LLM 直答（无本地来源）',
  'llm-tool': 'LLM + 本地工具调用',
  'local-extractive': '离线检索摘录',
  'local-guidance': '本地规则提示',
  'safety-blocked': '安全拦截（未调用模型）'
}

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.slice(0, maxLength) : ''
}

function sanitizeSource(item) {
  return {
    type: ['statute', 'knowledge', 'case'].includes(item?.type) ? item.type : 'knowledge',
    title: cleanText(item?.title, 160),
    meta: cleanText(item?.meta, 160)
  }
}

// 咨询记录只保存当轮问答、模式与来源标题，不保存模型密钥或隐藏推理内容。
function sanitizeRecord(record) {
  const now = new Date().toLocaleString('zh-CN', { hour12: false })
  const query = cleanText(record?.query, 2000)
  const mode = Object.hasOwn(MODE_LABELS, record?.generationMode) ? record.generationMode : 'local-extractive'
  const sources = Array.isArray(record?.sources)
    ? record.sources
        .slice(0, MAX_SOURCES)
        .map(sanitizeSource)
        .filter((item) => item.title)
    : []
  const citations = Array.isArray(record?.citations)
    ? [...new Set(record.citations.map((item) => cleanText(item, 200)).filter(Boolean))].slice(0, 20)
    : []
  return {
    id: cleanText(String(record?.id || ''), 40),
    title: cleanText(record?.title, 80) || query.slice(0, 28) || '未命名咨询',
    query,
    answer: cleanText(record?.answer, 12000),
    time: cleanText(record?.time, 32) || now,
    updatedAt: cleanText(record?.updatedAt, 32) || now,
    category: cleanText(record?.category, 40) || '综合法律咨询',
    generationMode: mode,
    modeLabel: MODE_LABELS[mode],
    status: record?.status === '待补充' ? '待补充' : '已回复',
    citations,
    warning: cleanText(record?.warning, 400),
    sources,
    durationMs: Math.round(Number(record?.durationMs) || 0),
    retrievalMs: Math.round(Number(record?.retrievalMs) || 0),
    generationMs: Math.round(Number(record?.generationMs) || 0)
  }
}

function getBrowserStorage() {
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
export function createConsultationStore(storage = getBrowserStorage()) {
  let memoryRecords = []

  function read() {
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

  function write(records) {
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
    get(id) {
      return read().find((item) => item.id === id) || null
    },
    save(record) {
      const clean = sanitizeRecord(record)
      if (!clean.id) throw new Error('咨询记录缺少编号')
      const current = read()
      const index = current.findIndex((item) => item.id === clean.id)
      if (index >= 0) current[index] = clean
      else current.unshift(clean)
      const persisted = write(current)
      return { record: clean, records: read(), persisted }
    },
    remove(id) {
      const current = read().filter((item) => item.id !== id)
      const persisted = write(current)
      return { records: read(), persisted }
    }
  }
}

export const consultationStore = createConsultationStore()

export function consultationModeLabel(mode) {
  return MODE_LABELS[mode] || '本地检索'
}
