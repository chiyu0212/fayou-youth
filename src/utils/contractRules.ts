export const CONTRACT_RULE_VERSION = 'local-rules-v1.0'

export interface ContractRule {
  id: string
  category: string
  level: string
  title: string
  patterns: RegExp[]
  suggestion: string
  law: string
}

export interface ContractRuleFinding {
  id: number
  ruleId: string
  level: string
  levelText: string
  title: string
  clause: string
  evidence: string
  keyword: string
  matchStart: number
  matchEnd: number
  suggestion: string
  law: string
  category: string
  source: string
}

export const contractRules: ContractRule[] = [
  {
    id: 'deposit-no-refund',
    category: '押金与费用',
    level: 'high',
    title: '押金“概不退还”或一律不退',
    patterns: [
      /(?:押金|保证金)[^。\n]{0,60}(?:概不退还|不予退还|一律不退|不退还|不退)/i,
      /(?:概不退还|一律不退|不予退还)[^。\n]{0,30}(?:押金|保证金)/i
    ],
    suggestion:
      '删除绝对不退的表述，明确押金返还期限、扣减条件和凭证要求。建议改为：租赁期满且无违约、无欠费并完成交接后，出租人应在约定期限内退还押金；主张扣减的，应提供维修票据、损坏照片等证据。',
    law: '《民法典》第四百九十七条、第七百一十条'
  },
  {
    id: 'rent-unilateral-increase',
    category: '租金条款',
    level: 'high',
    title: '出租方保留单方随时涨租权利',
    patterns: [
      /(?:甲方|出租人)[^。\n]{0,70}(?:随时|单方|任意)[^。\n]{0,30}(?:调整|上涨|提高)[^。\n]{0,25}租金/i,
      /(?:随时|单方|任意)[^。\n]{0,40}(?:调整|上涨|提高)租金/i
    ],
    suggestion: '租期内租金应固定。若约定续租调价，应明确调整周期、上限、计算方式和提前通知期限，避免出租人单方决定。',
    law: '《民法典》第五百四十三条、第七百零四条'
  },
  {
    id: 'maintenance-all-tenant',
    category: '维修责任',
    level: 'medium',
    title: '全部设施维修责任转嫁承租人',
    patterns: [
      /(?:所有|全部)[^。\n]{0,45}(?:维修|维护)[^。\n]{0,45}(?:乙方|承租人)[^。\n]{0,15}(?:承担|负责)/i,
      /(?:维修|维护)[^。\n]{0,25}(?:费用|责任)[^。\n]{0,40}(?:全部|一律|均由|由乙方|由承租人)[^。\n]{0,20}(?:承担|负责)/i
    ],
    suggestion:
      '区分自然损耗与人为损坏。房屋主体结构及非因承租人原因造成的设施故障，通常应由出租人维修；因承租人使用不当造成的损坏，可由承租人承担。',
    law: '《民法典》第七百一十二条、第七百一十三条'
  },
  {
    id: 'early-termination-unequal',
    category: '解除与违约',
    level: 'medium',
    title: '提前退租责任过重或双方不对等',
    patterns: [
      /(?:乙方|承租人)[^。\n]{0,40}(?:提前退租|提前解除)[^。\n]{0,60}(?:不退|不返还|不予退还|一律不退)/i,
      /(?:甲方|出租人)[^。\n]{0,60}(?:提前|随时)[^。\n]{0,30}(?:收回|解除)[^。\n]{0,45}(?:无需|不承担|不退)/i
    ],
    suggestion:
      '双方违约责任应对等，并明确通知期限、违约金上限和剩余租金结算方式。建议将违约金限制在合理范围，避免以“已付租金及押金一律不退”替代实际损失计算。',
    law: '《民法典》第五百八十五条、第四百九十七条'
  },
  {
    id: 'landlord-unannounced-entry',
    category: '居住权益',
    level: 'medium',
    title: '出租方可在未约定期限内随时入户',
    patterns: [/(?:甲方|出租人)[^。\n]{0,45}(?:随时|任意|无需通知|不经通知)[^。\n]{0,30}(?:进入|入户|检查)/i],
    suggestion: '明确入户检查应提前通知并取得承租人同意，紧急抢修等特殊情况除外；不得影响承租人正常居住和隐私。',
    law: '《民法典》第一千零三十二条、第七百零八条'
  },
  {
    id: 'jurisdiction-landlord-location',
    category: '争议解决',
    level: 'low',
    title: '争议管辖约定偏向出租方所在地',
    patterns: [
      /(?:甲方|出租人)[^。\n]{0,25}(?:所在地|住所地)[^。\n]{0,35}(?:人民法院|法院)[^。\n]{0,25}(?:管辖|起诉)/i
    ],
    suggestion:
      '结合争议性质核对管辖约定。房屋租赁纠纷通常与不动产所在地联系更紧密，可根据法律规定和实际便利性协商调整。',
    law: '《民事诉讼法》第三十四条、第三十五条'
  },
  {
    id: 'utilities-all-tenant',
    category: '费用承担',
    level: 'low',
    title: '水电燃气及物业等费用全部由承租人承担但缺少计费规则',
    patterns: [
      /(?:水|电|燃气|宽带|物业)[^。\n]{0,80}(?:均由|全部由|一律由|由乙方|由承租人)[^。\n]{0,20}(?:承担|支付)/i
    ],
    suggestion:
      '补充各项费用的初始读数、计费单价、缴费周期、逾期责任，以及物业费是否已包含在租金中，避免入住后产生争议。',
    law: '《民法典》第五百一十条'
  },
  {
    id: 'unilateral-amendment',
    category: '合同变更',
    level: 'medium',
    title: '一方保留单方变更或解释合同的权利',
    patterns: [
      /(?:甲方|出租人|一方)[^。\n]{0,50}(?:有权|可以|保留)[^。\n]{0,35}(?:单方|随时)[^。\n]{0,30}(?:变更|修改|解释)[^。\n]{0,20}(?:合同|条款|本协议)/i,
      /(?:单方|随时)[^。\n]{0,30}(?:变更|修改|解释)[^。\n]{0,20}(?:合同|条款|本协议)/i
    ],
    suggestion:
      '合同的变更应经双方协商一致并以书面形式确认。删除单方变更或单方解释条款，避免一方在履约中改变核心权利义务。',
    law: '《民法典》第五百四十三条、第四百九十六条'
  },
  {
    id: 'excessive-penalty',
    category: '违约责任',
    level: 'medium',
    title: '违约金或赔偿责任明显缺乏上限',
    patterns: [
      /(?:违约金|赔偿|罚款)[^。\n]{0,45}(?:全部|双倍|三倍|无上限|任意|一切|所有)[^。\n]{0,30}(?:扣除|赔偿|支付|承担)/i
    ],
    suggestion:
      '将违约金与实际损失、违约程度挂钩，并设置明确上限。对“全部扣除”“无限赔偿”等表述，应要求补充计算依据和上限。',
    law: '《民法典》第五百八十五条'
  },
  {
    id: 'all-losses-tenant',
    category: '责任分配',
    level: 'high',
    title: '一切损失或责任均由承租人承担',
    patterns: [
      /(?:一切|全部|任何)[^。\n]{0,30}(?:损失|责任|后果)[^。\n]{0,35}(?:由乙方|由承租人)[^。\n]{0,20}(?:承担|赔偿|负责)/i
    ],
    suggestion:
      '按过错和责任来源划分损失承担，不应概括性要求承租人承担一切损失。因房屋本身缺陷、第三人行为或出租人过错造成的损失，应由相应责任主体承担。',
    law: '《民法典》第五百七十七条、第一千一百六十五条'
  },
  {
    id: 'short-notice-termination',
    category: '解除条件',
    level: 'low',
    title: '提前解除合同的通知期过短',
    patterns: [
      /(?:提前)[^。\n]{0,12}(?:1|2|3|一日|两日|三日|24小时)[^。\n]{0,18}(?:通知|告知)[^。\n]{0,35}(?:解除|收回|退租|搬离)/i
    ],
    suggestion:
      '根据租期、搬家和重新招租的实际情况设置合理通知期，并明确通知方式、交接安排和费用结算，避免承租人来不及安排。',
    law: '《民法典》第五百六十二条、第五百六十三条'
  },
  {
    id: 'automatic-renewal',
    category: '续租条款',
    level: 'low',
    title: '约定自动续租但未说明退出方式',
    patterns: [/(?:自动续期|自动续租|期满后自动|租期届满后自动)/i],
    suggestion: '明确自动续租的触发条件、续租期限、租金标准，以及承租人在何时、以何种方式可以拒绝续租，避免被动续约。',
    law: '《民法典》第七百三十四条'
  }
]

function getClauseAt(text: string, start: number, end: number): string {
  const boundaryPattern = /[\n。；]/
  let clauseStart = 0
  let clauseEnd = text.length

  for (let index = start - 1; index >= 0; index -= 1) {
    if (boundaryPattern.test(text[index])) {
      clauseStart = index + 1
      break
    }
    if (start - index > 240) {
      clauseStart = index
      break
    }
  }

  for (let index = end; index < text.length; index += 1) {
    if (boundaryPattern.test(text[index])) {
      clauseEnd = index + 1
      break
    }
    if (index - end > 240) {
      clauseEnd = index + 1
      break
    }
  }

  return text.slice(clauseStart, clauseEnd).trim()
}

interface RegexMatch {
  start: number
  end: number
  text: string
}

function regexMatches(text: string, pattern: RegExp): RegexMatch[] {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`
  const expression = new RegExp(pattern.source, flags)
  const matches: RegexMatch[] = []
  let match: RegExpExecArray | null

  while ((match = expression.exec(text)) !== null) {
    if (match.index === expression.lastIndex) expression.lastIndex += 1
    matches.push({ start: match.index, end: match.index + match[0].length, text: match[0] })
    if (matches.length >= 4) break
  }

  return matches
}

export function scanContract(contractText: unknown) {
  const text = String(contractText || '')
  const startedAt = performance.now()
  interface ContractCandidate {
    rule: ContractRule
    matchStart: number
    matchEnd: number
    evidence: string
    clause: string
  }
  const candidates: ContractCandidate[] = []

  for (const rule of contractRules) {
    for (const pattern of rule.patterns) {
      for (const match of regexMatches(text, pattern)) {
        candidates.push({
          rule,
          matchStart: match.start,
          matchEnd: match.end,
          evidence: match.text,
          clause: getClauseAt(text, match.start, match.end)
        })
      }
    }
  }

  candidates.sort((left, right) => left.matchStart - right.matchStart || left.matchEnd - right.matchEnd)
  const selected: ContractCandidate[] = []
  const seen = new Set<string>()

  for (const candidate of candidates) {
    const key = `${candidate.rule.id}:${candidate.matchStart}:${candidate.matchEnd}`
    if (seen.has(key)) continue
    const overlaps = selected.some(
      (item) => candidate.matchStart < item.matchEnd && candidate.matchEnd > item.matchStart
    )
    if (overlaps) continue
    seen.add(key)
    selected.push(candidate)
  }

  const levelLabels: Record<string, string> = { high: '高风险', medium: '中风险', low: '低风险' }
  const findings: ContractRuleFinding[] = selected.map((item, index) => ({
    id: index + 1,
    ruleId: item.rule.id,
    level: item.rule.level,
    levelText: levelLabels[item.rule.level] || '',
    title: item.rule.title,
    clause: item.clause,
    evidence: item.evidence,
    keyword: item.evidence,
    matchStart: item.matchStart,
    matchEnd: item.matchEnd,
    suggestion: item.rule.suggestion,
    law: item.rule.law,
    category: item.rule.category,
    source: 'rule-engine'
  }))

  const elapsedMs = Math.max(0, performance.now() - startedAt)
  return {
    findings,
    elapsedMs,
    ruleCount: contractRules.length,
    engineVersion: CONTRACT_RULE_VERSION,
    scannedCharacters: text.replace(/\s/g, '').length
  }
}

export function calculateContractRisk(findings: Array<{ level: string }>) {
  const counts = { high: 0, medium: 0, low: 0, total: findings.length }
  for (const finding of findings) {
    if (finding.level === 'high') counts.high += 1
    else if (finding.level === 'medium') counts.medium += 1
    else if (finding.level === 'low') counts.low += 1
  }
  const penalty = counts.high * 18 + counts.medium * 10 + counts.low * 4
  const densityPenalty = Math.max(0, counts.total - 4) * 2
  const score = Math.max(0, Math.min(100, 100 - penalty - densityPenalty))
  return { counts, score }
}
