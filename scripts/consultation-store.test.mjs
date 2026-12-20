import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CONSULTATION_STORE_KEY,
  consultationModeLabel,
  createConsultationStore
} from '../src/utils/consultationStore.js'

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

test('咨询记录保存后可重新读取问答、模式与来源', () => {
  const storage = createMemoryStorage()
  const store = createConsultationStore(storage)
  const saved = store.save({
    id: 'ZX-1',
    title: '奶茶店兼职离职被拒付工资',
    query: '奶茶店兼职离职被拒付工资怎么办？',
    answer: '建议先固定考勤与聊天记录……',
    time: '2026-12-19 17:00:00',
    category: '兼职劳务',
    generationMode: 'llm-rag',
    status: '已回复',
    citations: ['《中华人民共和国民法典》第五百七十九条'],
    warning: '',
    sources: [
      { type: 'statute', title: '《中华人民共和国民法典》第五百七十九条', meta: '最高人民法院官网 · 2020-06-01' }
    ],
    durationMs: 2456,
    retrievalMs: 4,
    generationMs: 2400
  })
  assert.equal(saved.persisted, true)
  const reopened = createConsultationStore(storage).get('ZX-1')
  assert.equal(reopened.query, '奶茶店兼职离职被拒付工资怎么办？')
  assert.equal(reopened.answer, '建议先固定考勤与聊天记录……')
  assert.equal(reopened.generationMode, 'llm-rag')
  assert.equal(reopened.modeLabel, 'LLM RAG')
  assert.equal(reopened.sources[0].title, '《中华人民共和国民法典》第五百七十九条')
  assert.equal(reopened.durationMs, 2456)
})

test('待补充状态、未知模式与超长字段会被规范化', () => {
  const storage = createMemoryStorage()
  const store = createConsultationStore(storage)
  const saved = store.save({
    id: 'ZX-2',
    query: '刷单了怎么办',
    answer: 'x'.repeat(13000),
    generationMode: 'unknown-mode',
    status: '待补充',
    title: ''
  })
  assert.equal(saved.record.status, '待补充')
  assert.equal(saved.record.generationMode, 'local-extractive')
  assert.equal(saved.record.title, '刷单了怎么办')
  assert.equal(saved.record.answer.length, 12000)
  assert.equal(consultationModeLabel('llm-direct'), 'LLM 直答（无本地来源）')
})

test('记录删除后持久化移除，存储异常时退回内存并标记未持久化', () => {
  const storage = createMemoryStorage()
  const store = createConsultationStore(storage)
  store.save({ id: 'ZX-3', query: '问题', answer: '回答' })
  store.remove('ZX-3')
  assert.equal(createConsultationStore(storage).list().length, 0)
  assert.equal(storage.getItem(CONSULTATION_STORE_KEY), '[]')

  const brokenStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota exceeded')
    },
    removeItem: () => {}
  }
  const fallback = createConsultationStore(brokenStorage)
  const result = fallback.save({ id: 'ZX-4', query: '问题', answer: '回答' })
  assert.equal(result.persisted, false)
  assert.equal(fallback.list().length, 1)

  const bare = createConsultationStore(null)
  assert.equal(bare.isPersistent(), false)
  assert.equal(bare.save({ id: 'ZX-5', query: '问题', answer: '回答' }).persisted, false)
})

test('损坏或非数组的本地数据不会导致页面崩溃', () => {
  const storage = createMemoryStorage()
  storage.setItem(CONSULTATION_STORE_KEY, '{broken')
  assert.deepEqual(createConsultationStore(storage).list(), [])
  storage.setItem(CONSULTATION_STORE_KEY, JSON.stringify({ not: 'array' }))
  assert.deepEqual(createConsultationStore(storage).list(), [])
})
