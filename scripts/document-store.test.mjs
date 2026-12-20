import assert from 'node:assert/strict'
import test from 'node:test'
import { DOCUMENT_STORE_KEY, createDocumentStore, nextDocumentVersion } from '../src/utils/documentStore.ts'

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

test('文书保存后可重新读取并保留正文与版本字段', () => {
  const storage = createMemoryStorage()
  const store = createDocumentStore(storage)
  const saved = store.save({
    id: 'WS-1',
    name: '租房纠纷协商函',
    type: '租赁协商',
    content: '正文内容',
    time: '2026-12-19 10:00:00',
    version: 'V1.0',
    template: 'rent',
    form: { template: 'rent', name: '测试同学' }
  })
  assert.equal(saved.persisted, true)
  const reopened = createDocumentStore(storage).get('WS-1')
  assert.equal(reopened.content, '正文内容')
  assert.equal(reopened.form.name, '测试同学')
  assert.equal(reopened.status, '已生成')
  assert.equal(store.list().length, 1)
})

test('同编号再次保存会更新记录，删除后持久化移除', () => {
  const storage = createMemoryStorage()
  const store = createDocumentStore(storage)
  store.save({ id: 'WS-2', name: '原名称', content: '第一版' })
  store.save({ id: 'WS-2', name: '新名称', content: '第二版', version: nextDocumentVersion('V1.0'), status: '草稿' })
  assert.equal(store.list().length, 1)
  assert.equal(store.get('WS-2').content, '第二版')
  assert.equal(store.get('WS-2').version, 'V1.1')
  assert.equal(store.get('WS-2').status, '草稿')
  store.remove('WS-2')
  assert.equal(createDocumentStore(storage).list().length, 0)
  assert.equal(storage.getItem(DOCUMENT_STORE_KEY), '[]')
})

test('下载状态更新会写回存储；存储异常时退回内存且明确标记未持久化', () => {
  const storage = createMemoryStorage()
  const store = createDocumentStore(storage)
  store.save({ id: 'WS-3', name: '答辩书', content: '内容' })
  store.markStatus('WS-3', '已下载')
  assert.equal(createDocumentStore(storage).get('WS-3').status, '已下载')

  const brokenStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error('quota exceeded')
    },
    removeItem: () => {}
  }
  const fallback = createDocumentStore(brokenStorage)
  const result = fallback.save({ id: 'WS-4', name: '草稿', content: '内容' })
  assert.equal(result.persisted, false)
  assert.equal(fallback.list().length, 1)
})

test('无浏览器存储时不伪造持久化，版本号按次递增', () => {
  const store = createDocumentStore(null)
  assert.equal(store.isPersistent(), false)
  const result = store.save({ id: 'WS-5', name: '文书', content: '内容' })
  assert.equal(result.persisted, false)
  assert.equal(store.list().length, 1)
  assert.equal(nextDocumentVersion('V1.9'), 'V1.10')
  assert.equal(nextDocumentVersion('bad'), 'V1.1')
})

test('损坏或非数组的本地数据不会导致页面崩溃', () => {
  const storage = createMemoryStorage()
  storage.setItem(DOCUMENT_STORE_KEY, '{broken')
  assert.deepEqual(createDocumentStore(storage).list(), [])
  storage.setItem(DOCUMENT_STORE_KEY, JSON.stringify({ not: 'array' }))
  assert.deepEqual(createDocumentStore(storage).list(), [])
})
