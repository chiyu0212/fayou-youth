export const CALENDAR_STORE_KEY = 'fayou.calendarReminders.v1'
const MAX_REMINDERS = 80

function cleanKeys(keys: unknown): string[] {
  if (!Array.isArray(keys)) return []
  const result: string[] = []
  for (const raw of keys) {
    const key = typeof raw === 'string' ? raw.slice(0, 160) : ''
    if (!key || result.includes(key)) continue
    result.push(key)
    if (result.length >= MAX_REMINDERS) break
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

// 法律日历提醒只保存订阅的节点键（日期|标题），仅存当前浏览器，不会真正推送通知。
export function createCalendarStore(storage: Storage | null = getBrowserStorage()) {
  let memory: string[] = []

  function read() {
    if (!storage) return memory
    try {
      const raw = storage.getItem(CALENDAR_STORE_KEY)
      if (!raw) return memory
      return cleanKeys(JSON.parse(raw))
    } catch {
      return memory
    }
  }

  function write(keys: unknown): boolean {
    memory = cleanKeys(keys)
    if (!storage) return false
    try {
      storage.setItem(CALENDAR_STORE_KEY, JSON.stringify(memory))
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
    toggle(key: string) {
      const current = read()
      const next = current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
      const persisted = write(next)
      return { keys: read(), persisted }
    },
    setKeys(keys: unknown) {
      const persisted = write(keys)
      return { keys: read(), persisted }
    }
  }
}

export const calendarStore = createCalendarStore()
