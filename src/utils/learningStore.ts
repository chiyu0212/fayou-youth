export const LEARNING_STORE_KEY = 'fayou.lessonProgress.v1'
const MAX_LESSONS = 200

function cleanIds(ids: unknown, validIds?: readonly number[]): number[] {
  if (!Array.isArray(ids)) return []
  const valid = Array.isArray(validIds) ? new Set(validIds) : null
  const result: number[] = []
  for (const raw of ids) {
    const id = Number(raw)
    if (!Number.isInteger(id) || id <= 0) continue
    if (valid && !valid.has(id)) continue
    if (!result.includes(id)) result.push(id)
    if (result.length >= MAX_LESSONS) break
  }
  return result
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

// 普法小课堂学习进度只保存在当前浏览器（按案例 id 记录已学课堂）。
export function createLearningStore(storage: Storage | null = getBrowserStorage()) {
  let memory: number[] = []

  function read(validIds?: readonly number[]): number[] {
    if (!storage) return cleanIds(memory, validIds)
    try {
      const raw = storage.getItem(LEARNING_STORE_KEY)
      if (!raw) return cleanIds(memory, validIds)
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? cleanIds(parsed, validIds) : cleanIds(memory, validIds)
    } catch {
      return cleanIds(memory, validIds)
    }
  }

  return {
    isPersistent() {
      return Boolean(storage)
    },
    list(validIds?: readonly number[]) {
      return read(validIds)
    },
    toggle(id: number, validIds?: readonly number[]) {
      const current = read(validIds)
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
      memory = next
      let persisted = Boolean(storage)
      if (storage) {
        try {
          storage.setItem(LEARNING_STORE_KEY, JSON.stringify(next))
        } catch {
          persisted = false
        }
      }
      return { ids: next, persisted }
    },
    clear() {
      memory = []
      if (storage) {
        try {
          storage.removeItem(LEARNING_STORE_KEY)
        } catch {
          /* 忽略存储异常 */
        }
      }
    }
  }
}

export const learningStore = createLearningStore()
