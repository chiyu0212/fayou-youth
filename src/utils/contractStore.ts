export const CONTRACT_STORE_KEY = 'fayou.contracts.v1'
const MAX_RECORDS = 100
const MAX_FINDINGS = 120

export const CONTRACT_STATUS_TONE: Record<string, string> = {
  已完成: 'green',
  已导出: 'blue'
}

export interface ContractFindingRecord {
  id: number
  source: string
  ruleId: string
  level: string
  levelText: string
  title: string
  clause: string
  evidence: string
  risk: string
  suggestion: string
  law: string
  [key: string]: unknown
}

export interface ContractLlmMeta {
  provider: string
  model: string
  time: string
  latencyMs: number
  warning: string
  [key: string]: unknown
}

export interface ContractRecord {
  id: string
  name: string
  time: string
  updatedAt: string
  risks: number
  high: number
  medium: number
  low: number
  score: number
  durationMs: number
  rules: number
  ruleVersion: string
  status: string
  statusTone: string
  findings: ContractFindingRecord[]
  llmFindings: ContractFindingRecord[]
  llmMeta: ContractLlmMeta | null
  laws: string[]
  [key: string]: unknown
}

export interface ContractRecordInput {
  id?: unknown
  name?: unknown
  time?: unknown
  updatedAt?: unknown
  risks?: unknown
  high?: unknown
  medium?: unknown
  low?: unknown
  score?: unknown
  durationMs?: unknown
  rules?: unknown
  ruleVersion?: unknown
  status?: unknown
  findings?: unknown
  llmFindings?: unknown
  llmMeta?: unknown
  laws?: unknown
  [key: string]: unknown
}

export interface ContractReportFinding {
  id?: string | number
  level?: string
  levelText?: string
  title?: string
  clause?: string
  evidence?: string
  risk?: string
  suggestion?: string
  law?: string
  ruleId?: string
  [key: string]: unknown
}

export interface ContractReportRecord {
  id: string
  name: string
  time: string
  risks: number
  high: number
  medium: number
  low: number
  score: number
  rules?: number
  ruleVersion?: string
  findings?: ContractReportFinding[]
  llmFindings?: ContractReportFinding[]
  llmMeta?: Partial<ContractLlmMeta> | null
}

export interface ContractLlmPayload {
  findings?: unknown
  provider?: string
  model?: string
  latencyMs?: number
  warning?: string
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : ''
}

function sanitizeFinding(item: unknown): ContractFindingRecord {
  const source = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
  const rawLevel = typeof source.level === 'string' ? source.level : ''
  return {
    id: Number(source.id) || 0,
    source: source.source === 'llm-semantic' ? 'llm-semantic' : 'rule-engine',
    ruleId: cleanText(source.ruleId, 40),
    level: ['high', 'medium', 'low'].includes(rawLevel) ? rawLevel : 'low',
    levelText: cleanText(source.levelText, 10) || '低风险',
    title: cleanText(source.title, 120),
    clause: cleanText(source.clause, 400),
    evidence: cleanText(source.evidence, 400),
    risk: cleanText(source.risk, 200),
    suggestion: cleanText(source.suggestion, 600),
    law: cleanText(source.law, 200)
  }
}

// 只保留审查结论与命中明细；不保存合同原文，除非用户主动导出。
function sanitizeRecord(record: ContractRecordInput | undefined): ContractRecord {
  const source = record && typeof record === 'object' ? record : {}
  const now = new Date().toLocaleString('zh-CN', { hour12: false })
  const rawStatus = typeof source.status === 'string' ? source.status : ''
  const status = Object.hasOwn(CONTRACT_STATUS_TONE, rawStatus) ? rawStatus : '已完成'
  const findings = Array.isArray(source.findings) ? source.findings.slice(0, MAX_FINDINGS).map(sanitizeFinding) : []
  const llmFindings = Array.isArray(source.llmFindings) ? source.llmFindings.slice(0, 8).map(sanitizeFinding) : []
  const rawMeta =
    source.llmMeta && typeof source.llmMeta === 'object' ? (source.llmMeta as Record<string, unknown>) : null
  const llmMeta: ContractLlmMeta | null = rawMeta
    ? {
        provider: cleanText(rawMeta.provider, 40),
        model: cleanText(rawMeta.model, 80),
        time: cleanText(rawMeta.time, 32),
        latencyMs: Math.round(Number(rawMeta.latencyMs) || 0),
        warning: cleanText(rawMeta.warning, 200)
      }
    : null
  const laws = Array.isArray(source.laws)
    ? [...new Set(source.laws.map((item) => cleanText(item, 200)).filter(Boolean))].slice(0, 60)
    : []
  const high = Number(source.high) || 0
  const medium = Number(source.medium) || 0
  const low = Number(source.low) || 0
  return {
    id: cleanText(String(source.id || ''), 40),
    name: cleanText(source.name, 120) || '未命名合同',
    time: cleanText(source.time, 32) || now,
    updatedAt: cleanText(source.updatedAt, 32) || now,
    risks: Number(source.risks) || findings.length,
    high,
    medium,
    low,
    score: Math.max(0, Math.min(100, Math.round(Number(source.score) || 0))),
    durationMs: Number(source.durationMs) || 0,
    rules: Number(source.rules) || 0,
    ruleVersion: cleanText(source.ruleVersion, 32),
    status,
    statusTone: CONTRACT_STATUS_TONE[status],
    findings,
    llmFindings,
    llmMeta,
    laws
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

// 合同审查记录只保存在当前浏览器；localStorage 不可用时退化为当前页面内存列表。
export function createContractStore(storage: Storage | null = getBrowserStorage()) {
  let memoryRecords: ContractRecord[] = []

  function read(): ContractRecord[] {
    if (!storage) return memoryRecords
    try {
      const raw = storage.getItem(CONTRACT_STORE_KEY)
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

  function write(records: ContractRecord[]): boolean {
    memoryRecords = records.slice(0, MAX_RECORDS)
    if (!storage) return false
    try {
      storage.setItem(CONTRACT_STORE_KEY, JSON.stringify(memoryRecords))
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
    save(record: ContractRecordInput) {
      const clean = sanitizeRecord(record)
      if (!clean.id) throw new Error('合同审查记录缺少编号')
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
    // 保存大模型语义补充结果；与规则命中分开存放，不改变规则风险统计。
    setLlmFindings(id: string, payload: ContractLlmPayload = {}) {
      const current = read()
      const index = current.findIndex((item) => item.id === id)
      if (index < 0) return { record: null, records: current, persisted: Boolean(storage) }
      current[index] = sanitizeRecord({
        ...current[index],
        llmFindings: Array.isArray(payload.findings) ? payload.findings : [],
        llmMeta: {
          provider: payload.provider || '',
          model: payload.model || '',
          time: new Date().toLocaleString('zh-CN', { hour12: false }),
          latencyMs: payload.latencyMs || 0,
          warning: payload.warning || ''
        }
      })
      const persisted = write(current)
      return { record: current[index], records: read(), persisted }
    },
    markExported(id: string) {
      const current = read()
      const index = current.findIndex((item) => item.id === id)
      if (index < 0) return { records: current, persisted: Boolean(storage) }
      current[index] = sanitizeRecord({ ...current[index], status: '已导出' })
      const persisted = write(current)
      return { records: read(), persisted }
    }
  }
}

export const contractStore = createContractStore()

// 生成可导出的纯文本审查报告；记录未保存合同原文，只含命中明细与汇总。
export function formatContractReport(record: ContractReportRecord) {
  const lines = [
    '法佑青年 · 合同规则审查报告',
    '',
    `合同名称：${record.name}`,
    `记录编号：${record.id}`,
    `审查时间：${record.time}`,
    `审查方式：本地规则引擎（${record.ruleVersion || '未标注'}）`,
    `扫描规则：${record.rules || 0} 条`,
    `风险评分（启发式）：${record.score} / 100`,
    `风险总数：${record.risks}（高 ${record.high} / 中 ${record.medium} / 低 ${record.low}）`,
    '',
    '—'.repeat(36),
    ''
  ]
  if (record.findings?.length) {
    for (const item of record.findings) {
      lines.push(
        `【${item.levelText}】${item.title}`,
        `命中原文：${item.evidence || '未保存'}`,
        `风险条款：${item.clause || '未保存'}`,
        `修改建议：${item.suggestion}`,
        `法律依据：${item.law}`,
        `规则编号：${item.ruleId}`,
        ''
      )
    }
  } else {
    lines.push('说明：该记录未保存逐条命中明细。', '')
  }
  if (record.llmFindings?.length) {
    lines.push('', '【大模型语义补充（模型生成，需人工核对，不计入规则风险评分）】', '')
    for (const item of record.llmFindings) {
      lines.push(
        `[模型提示 · ${item.levelText}] ${item.title}`,
        `合同原文：${item.clause || '未摘录'}`,
        `风险说明：${item.risk || '未说明'}`,
        `修改建议：${item.suggestion}`,
        `法律依据：${item.law || '模型未给出，需人工核对'}`,
        ''
      )
    }
    if (record.llmMeta?.model)
      lines.push(
        `模型来源：${record.llmMeta.provider || ''} / ${record.llmMeta.model}${record.llmMeta.time ? `（${record.llmMeta.time}）` : ''}`,
        ''
      )
  }
  lines.push(
    '重要提示：本报告由本地规则引擎生成，风险评分是规则权重计算结果，不是经司法验证的识别准确率。模型语义补充由外部大模型生成，未经规则或律师核验。记录未保存合同原文；本报告仅用于风险提示与普法参考，不替代专业律师意见。'
  )
  return lines.join('\n')
}
