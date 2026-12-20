export const PROFILE_STORE_KEY = 'fayou.profile.v1'

export interface ProfileData {
  account: string
  realName: string
  gender: string
  email: string
  phone: string
  role: string
  registerTime: string
  school: string
  studentId: string
  bio: string
  avatar: string
  notifyEmail: boolean
  notifyRisk: boolean
  notifyActivity: boolean
  [key: string]: unknown
}

const TEXT_FIELDS: Record<string, number> = {
  account: 40,
  realName: 30,
  gender: 10,
  email: 80,
  phone: 30,
  role: 30,
  registerTime: 30,
  studentId: 40,
  school: 60,
  bio: 160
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

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : ''
}

// 头像仅接受内联图片 dataURL 并限制大小，避免写入可执行脚本或超出存储配额。
function sanitizeAvatar(value: unknown): string {
  if (typeof value !== 'string') return ''
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return ''
  return value.length <= 700000 ? value : ''
}

function sanitizeProfile(input: Partial<ProfileData> | undefined, defaults: Partial<ProfileData>): ProfileData {
  const base: Record<string, unknown> = { ...defaults }
  for (const [key, max] of Object.entries(TEXT_FIELDS)) {
    base[key] = cleanText(input?.[key], max) || cleanText(defaults?.[key], max)
  }
  base.avatar = sanitizeAvatar(input?.avatar)
  base.notifyEmail = input?.notifyEmail !== false
  base.notifyRisk = input?.notifyRisk !== false
  base.notifyActivity = Boolean(input?.notifyActivity)
  return base as unknown as ProfileData
}

// 个人中心资料仅保存在当前浏览器；默认值为演示用的虚构资料。
export function createProfileStore(storage: Storage | null = getBrowserStorage()) {
  let memory: ProfileData | null = null

  function load(defaults: Partial<ProfileData> = {}): { profile: ProfileData; saved: boolean } {
    let saved: unknown = null
    if (storage) {
      try {
        const raw = storage.getItem(PROFILE_STORE_KEY)
        if (raw) saved = JSON.parse(raw)
      } catch {
        saved = null
      }
    } else {
      saved = memory
    }
    const clean = sanitizeProfile(saved || {}, defaults)
    return { profile: clean, saved: Boolean(saved) }
  }

  function save(profile: Partial<ProfileData>, defaults: Partial<ProfileData> = {}) {
    const clean = sanitizeProfile(profile, defaults)
    memory = clean
    if (!storage) return { profile: clean, persisted: false }
    try {
      storage.setItem(PROFILE_STORE_KEY, JSON.stringify(clean))
      return { profile: clean, persisted: true }
    } catch {
      return { profile: clean, persisted: false }
    }
  }

  return { isPersistent: () => Boolean(storage), load, save }
}

export const profileStore = createProfileStore()
