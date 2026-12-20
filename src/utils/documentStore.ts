export const DOCUMENT_STORE_KEY = 'fayou.documents.v1'
const MAX_DOCUMENTS = 100

export interface DocumentRecord {
  id: string
  name: string
  type: string
  content: string
  time: string
  updatedAt: string
  status: string
  statusTone: string
  version: string
  template: string
  form: DocumentFormSnapshot | null
  [key: string]: unknown
}

export interface DocumentFormSnapshot {
  template?: string
  name?: string
  [key: string]: unknown
}

export interface DocumentRecordInput {
  id?: unknown
  name?: unknown
  type?: unknown
  content?: unknown
  time?: unknown
  updatedAt?: unknown
  status?: unknown
  version?: unknown
  template?: unknown
  form?: unknown
  [key: string]: unknown
}

export const DOCUMENT_STATUS_TONE: Record<string, string> = {
  草稿: 'orange',
  已生成: 'green',
  已下载: 'blue',
  已归档: 'purple'
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : ''
}

function sanitizeRecord(record: DocumentRecordInput | undefined): DocumentRecord {
  const source = record && typeof record === 'object' ? record : {}
  const now = new Date().toLocaleString('zh-CN', { hour12: false })
  const rawStatus = typeof source.status === 'string' ? source.status : ''
  const status = Object.hasOwn(DOCUMENT_STATUS_TONE, rawStatus) ? rawStatus : '已生成'
  const form = source.form && typeof source.form === 'object' ? (source.form as DocumentFormSnapshot) : null
  return {
    id: cleanText(String(source.id || ''), 40),
    name: cleanText(source.name, 80) || '未命名文书',
    type: cleanText(source.type, 40) || '其他文书',
    content: cleanText(source.content, 20000),
    time: cleanText(source.time, 32) || now,
    updatedAt: cleanText(source.updatedAt, 32) || now,
    status,
    statusTone: DOCUMENT_STATUS_TONE[status],
    version: cleanText(source.version, 12) || 'V1.0',
    template: cleanText(source.template, 20),
    form: form ? JSON.parse(JSON.stringify(form)) : null
  }
}

export function nextDocumentVersion(version: unknown): string {
  const matched = /^V(\d+)\.(\d+)$/.exec(String(version || ''))
  if (!matched) return 'V1.1'
  return `V${matched[1]}.${Number(matched[2]) + 1}`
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

// 文书只保存在当前浏览器；localStorage 不可用时退化为当前页面内存列表，不改用服务端存储。
export function createDocumentStore(storage: Storage | null = getBrowserStorage()) {
  let memoryRecords: DocumentRecord[] = []

  function read(): DocumentRecord[] {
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

  function write(records: DocumentRecord[]): boolean {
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
    get(id: string) {
      return read().find((item) => item.id === id) || null
    },
    save(record: DocumentRecordInput) {
      const clean = sanitizeRecord(record)
      if (!clean.id) throw new Error('文书记录缺少编号')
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
    },
    markStatus(id: string, status: string) {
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
