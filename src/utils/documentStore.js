export const DOCUMENT_STORE_KEY = 'fayou.documents.v1'
const MAX_DOCUMENTS = 100

export const DOCUMENT_STATUS_TONE = {
  草稿: 'orange',
  已生成: 'green',
  已下载: 'blue',
  已归档: 'purple'
}

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.slice(0, maxLength) : ''
}

function sanitizeRecord(record) {
  const now = new Date().toLocaleString('zh-CN', { hour12: false })
  const status = Object.hasOwn(DOCUMENT_STATUS_TONE, record?.status) ? record.status : '已生成'
  const form = record?.form && typeof record.form === 'object' ? record.form : null
  return {
    id: cleanText(String(record?.id || ''), 40),
    name: cleanText(record?.name, 80) || '未命名文书',
    type: cleanText(record?.type, 40) || '其他文书',
    content: cleanText(record?.content, 20000),
    time: cleanText(record?.time, 32) || now,
    updatedAt: cleanText(record?.updatedAt, 32) || now,
    status,
    statusTone: DOCUMENT_STATUS_TONE[status],
    version: cleanText(record?.version, 12) || 'V1.0',
    template: cleanText(record?.template, 20),
    form: form ? JSON.parse(JSON.stringify(form)) : null
  }
}

export function nextDocumentVersion(version) {
  const matched = /^V(\d+)\.(\d+)$/.exec(String(version || ''))
  if (!matched) return 'V1.1'
  return `V${matched[1]}.${Number(matched[2]) + 1}`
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

// 文书只保存在当前浏览器；localStorage 不可用时退化为当前页面内存列表，不改用服务端存储。
export function createDocumentStore(storage = getBrowserStorage()) {
  let memoryRecords = []

  function read() {
    if (!storage) return memoryRecords
    try {
      const raw = storage.getItem(DOCUMENT_STORE_KEY)
      if (!raw) return memoryRecords
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter((item) => item && typeof item.id === 'string' && item.id)
        .map(sanitizeRecord)
        .slice(0, MAX_DOCUMENTS)
    } catch {
      return memoryRecords
    }
  }

  function write(records) {
    memoryRecords = records.slice(0, MAX_DOCUMENTS)
    if (!storage) return false
    try {
      storage.setItem(DOCUMENT_STORE_KEY, JSON.stringify(memoryRecords))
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
      if (!clean.id) throw new Error('文书记录缺少编号')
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
    },
    markStatus(id, status) {
      const current = read()
      const index = current.findIndex((item) => item.id === id)
      if (index < 0) return { records: current, persisted: Boolean(storage) }
      current[index] = sanitizeRecord({ ...current[index], status })
      const persisted = write(current)
      return { records: read(), persisted }
    }
  }
}

export const documentStore = createDocumentStore()
