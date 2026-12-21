// 探测当前环境是否有可写的 localStorage；不可用（隐私模式、配额耗尽、Node 环境）时返回 null。
export function getBrowserStorage(): Storage | null {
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
