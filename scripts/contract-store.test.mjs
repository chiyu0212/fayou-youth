import assert from 'node:assert/strict'
import test from 'node:test'
import { CONTRACT_STORE_KEY, createContractStore, formatContractReport } from '../src/utils/contractStore.js'

function createMemoryStorage() {
  const data = new Map()
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => {
      data.set(key, String(value))
    },
    removeItem: (key) => {
      data.delete(key)
    }
  }
}

const sampleFinding = {
  id: 1,
  ruleId: 'R-01',
  level: 'high',
  levelText: '高风险',
  title: '押金概不退还',
  clause: '押金概不退还',
  evidence: '押金概不退还',
  suggestion: '删除该条款并约定退还条件',
  law: '《民法典》第四百九十七条'
}

test('合同审查记录保存后可重新读取命中明细，且不保存合同原文', () => {
  const storage = createMemoryStorage()
  const store = createContractStore(storage)
  const saved = store.save({
    id: 'HT-1',
    name: '租赁合同.txt',
    time: '2026-12-19 16:00:00',
    risks: 1,
    high: 1,
    medium: 0,
    low: 0,
    score: 82,
    durationMs: 1.2,
    rules: 12,
    ruleVersion: 'local-rules-v1.0',
    status: '已完成',
    findings: [sampleFinding],
    laws: ['《民法典》第四百九十七条'],
    contractText: '不应保存的合同原文'
  })
  assert.equal(saved.persisted, true)
  const reopened = createContractStore(storage).get('HT-1')
  assert.equal(reopened.findings.length, 1)
  assert.equal(reopened.findings[0].title, '押金概不退还')
  assert.equal(reopened.findings[0].suggestion, '删除该条款并约定退还条件')
  assert.equal(reopened.contractText, undefined)
  assert.equal(storage.getItem(CONTRACT_STORE_KEY).includes('不应保存的合同原文'), false)
})

test('导出状态写回存储；删除后持久化移除', () => {
  const storage = createMemoryStorage()
  const store = createContractStore(storage)
  store.save({
    id: 'HT-2',
    name: '协议.txt',
    risks: 1,
    high: 0,
    medium: 1,
    low: 0,
    score: 90,
    findings: [sampleFinding]
  })
  store.markExported('HT-2')
  assert.equal(createContractStore(storage).get('HT-2').status, '已导出')
  store.remove('HT-2')
  assert.equal(createContractStore(storage).list().length, 0)
})

test('存储异常时退回内存并标记未持久化；无存储时不伪造持久化', () => {
  const brokenStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota exceeded')
    },
    removeItem: () => {}
  }
  const fallback = createContractStore(brokenStorage)
  const result = fallback.save({ id: 'HT-3', name: '合同' })
  assert.equal(result.persisted, false)
  assert.equal(fallback.list().length, 1)

  const bare = createContractStore(null)
  assert.equal(bare.isPersistent(), false)
  assert.equal(bare.save({ id: 'HT-4', name: '合同' }).persisted, false)
})

test('损坏或非数组的本地数据不会导致页面崩溃', () => {
  const storage = createMemoryStorage()
  storage.setItem(CONTRACT_STORE_KEY, '{broken')
  assert.deepEqual(createContractStore(storage).list(), [])
  storage.setItem(CONTRACT_STORE_KEY, JSON.stringify({ not: 'array' }))
  assert.deepEqual(createContractStore(storage).list(), [])
})

test('导出的报告文本包含命中明细与说明，无明细时如实标注', () => {
  const text = formatContractReport({
    id: 'HT-5',
    name: '租赁合同.txt',
    time: '2026-12-19 16:00:00',
    risks: 1,
    high: 1,
    medium: 0,
    low: 0,
    score: 82,
    rules: 12,
    ruleVersion: 'local-rules-v1.0',
    findings: [sampleFinding]
  })
  assert.ok(text.includes('【高风险】押金概不退还'))
  assert.ok(text.includes('修改建议：删除该条款并约定退还条件'))
  assert.ok(text.includes('记录未保存合同原文'))
  const empty = formatContractReport({
    id: 'HT-6',
    name: '示例',
    risks: 0,
    high: 0,
    medium: 0,
    low: 0,
    score: 100,
    findings: []
  })
  assert.ok(empty.includes('该记录未保存逐条命中明细'))
})

test('大模型语义补充单独保存，不改变规则风险统计并写入导出报告', () => {
  const storage = createMemoryStorage()
  const store = createContractStore(storage)
  store.save({
    id: 'HT-7',
    name: '租赁合同.txt',
    risks: 1,
    high: 1,
    medium: 0,
    low: 0,
    score: 82,
    findings: [sampleFinding]
  })
  const result = store.setLlmFindings('HT-7', {
    provider: 'deepseek',
    model: 'deepseek-chat',
    latencyMs: 1234,
    warning: '',
    findings: [
      {
        ...sampleFinding,
        id: 1,
        source: 'llm-semantic',
        title: '押金扣除情形不明',
        risk: '缺少扣款凭证要求',
        law: '《民法典》第四百九十七条（模型提示，需人工核对）'
      }
    ]
  })
  assert.equal(result.record.risks, 1)
  assert.equal(result.record.findings[0].source, 'rule-engine')
  assert.equal(result.record.llmFindings.length, 1)
  assert.equal(result.record.llmFindings[0].source, 'llm-semantic')
  assert.equal(result.record.llmMeta.model, 'deepseek-chat')
  const reopened = createContractStore(storage).get('HT-7')
  assert.equal(reopened.llmFindings[0].risk, '缺少扣款凭证要求')
  const text = formatContractReport(reopened)
  assert.ok(text.includes('大模型语义补充（模型生成，需人工核对'))
  assert.ok(text.includes('押金扣除情形不明'))
  assert.ok(text.includes('模型来源：deepseek / deepseek-chat'))
  assert.equal(store.setLlmFindings('missing', {}).record, null)
})
