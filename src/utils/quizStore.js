export const QUIZ_STORE_KEY = 'fayou.quizAttempts.v1'
const MAX_ATTEMPTS = 50

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.slice(0, maxLength) : ''
}

function sanitizeWrong(item) {
  const cleanList = (list, max) =>
    Array.isArray(list)
      ? [...new Set(list.map((value) => cleanText(String(value), 4)).filter(Boolean))].slice(0, max)
      : []
  return {
    questionId: Number(item?.questionId) || 0,
    selected: cleanList(item?.selected, 8),
    correct: cleanList(item?.correct, 8)
  }
}

// 只保存成绩、用时与错题选项，不保存任何身份信息。
function sanitizeAttempt(record) {
  const now = new Date().toLocaleString('zh-CN', { hour12: false })
  const total = Math.max(0, Number(record?.total) || 0)
  const correctCount = Math.max(0, Math.min(total, Number(record?.correctCount) || 0))
  return {
    id: cleanText(String(record?.id || ''), 40),
    time: cleanText(record?.time, 32) || now,
    score: Math.max(0, Math.min(100, Math.round(Number(record?.score) || 0))),
    total,
    correctCount,
    elapsedSeconds: Math.max(0, Math.round(Number(record?.elapsedSeconds) || 0)),
    wrong: Array.isArray(record?.wrong) ? record.wrong.slice(0, 30).map(sanitizeWrong) : []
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

// 普法测评档案只保存在当前浏览器；存储不可用时退化为当前页面内存。
export function createQuizStore(storage = getBrowserStorage()) {
  let memory = []

  function read() {
    if (!storage) return memory
    try {
      const raw = storage.getItem(QUIZ_STORE_KEY)
      if (!raw) return memory
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter((item) => item && typeof item.id === 'string' && item.id)
        .map(sanitizeAttempt)
        .slice(0, MAX_ATTEMPTS)
    } catch {
      return memory
    }
  }

  function write(records) {
    memory = records.slice(0, MAX_ATTEMPTS)
    if (!storage) return false
    try {
      storage.setItem(QUIZ_STORE_KEY, JSON.stringify(memory))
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
    save(attempt) {
      const clean = sanitizeAttempt(attempt)
      if (!clean.id) throw new Error('测评记录缺少编号')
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

export const quizStore = createQuizStore()
