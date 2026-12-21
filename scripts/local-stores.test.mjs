import assert from 'node:assert/strict'
import test from 'node:test'
import { LEARNING_STORE_KEY, createLearningStore } from '../src/utils/learningStore.ts'
import { QUIZ_STORE_KEY, createQuizStore } from '../src/utils/quizStore.ts'
import { CALENDAR_STORE_KEY, createCalendarStore } from '../src/utils/calendarStore.ts'
import { PROFILE_STORE_KEY, createProfileStore } from '../src/utils/profileStore.ts'
import { getBrowserStorage } from '../src/utils/browserStorage.ts'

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

test('学习进度：切换已学并按有效案例 id 过滤，重新读取保持持久化', () => {
  const storage = createMemoryStorage()
  const store = createLearningStore(storage)
  store.toggle(5, [1, 5, 9])
  store.toggle(999, [1, 5, 9])
  store.toggle(1, [1, 5, 9])
  assert.deepEqual(createLearningStore(storage).list([1, 5, 9]).sort(), [1, 5])
  const toggledOff = store.toggle(5, [1, 5, 9])
  assert.deepEqual(toggledOff.ids, [1])
  const broken = createLearningStore({
    getItem: () => null,
    setItem: () => {
      throw new Error('quota')
    },
    removeItem: () => {}
  })
  assert.equal(broken.toggle(2, [2]).persisted, false)
  assert.deepEqual(broken.list([2]), [2])
})

test('测评档案：保存成绩与错题、删除记录并规范字段', () => {
  const storage = createMemoryStorage()
  const store = createQuizStore(storage)
  const saved = store.save({
    id: 'QS-1',
    time: '2026/12/19 18:00:00',
    score: 80,
    total: 8,
    correctCount: 7,
    elapsedSeconds: 95,
    wrong: [{ questionId: 3, selected: ['B'], correct: ['A', 'C'] }]
  })
  assert.equal(saved.persisted, true)
  const list = createQuizStore(storage).list()
  assert.equal(list.length, 1)
  assert.equal(list[0].score, 80)
  assert.deepEqual(list[0].wrong[0].correct, ['A', 'C'])
  store.remove('QS-1')
  assert.equal(createQuizStore(storage).list().length, 0)
  assert.equal(storage.getItem(QUIZ_STORE_KEY), '[]')
})

test('日历提醒：切换与批量设置持久化，去重并忽略无效键', () => {
  const storage = createMemoryStorage()
  const store = createCalendarStore(storage)
  store.toggle('2026-12-04|国家宪法日 · 宪法晨读')
  const set = store.setKeys(['a', 'a', '', 123, 'b'])
  assert.deepEqual(set.keys, ['a', 'b'])
  assert.deepEqual(createCalendarStore(storage).list(), ['a', 'b'])
  const off = store.toggle('a')
  assert.deepEqual(off.keys, ['b'])
  const broken = createCalendarStore({
    getItem: () => null,
    setItem: () => {
      throw new Error('quota')
    },
    removeItem: () => {}
  })
  assert.equal(broken.toggle('x').persisted, false)
})

test('个人中心资料：保存并重新读取，拒绝非图片 dataURL 头像', () => {
  const storage = createMemoryStorage()
  const store = createProfileStore(storage)
  const defaults = {
    account: 'demo',
    realName: '演示同学',
    email: 'demo@example.com',
    phone: '13800000000',
    notifyEmail: true,
    notifyRisk: true,
    notifyActivity: false
  }
  const saved = store.save(
    {
      ...defaults,
      realName: '新名字',
      avatar: 'data:image/png;base64,iVBORw0KGgo=',
      notifyActivity: true,
      extra: '不应保存'
    },
    defaults
  )
  assert.equal(saved.persisted, true)
  const reopened = createProfileStore(storage).load(defaults)
  assert.equal(reopened.saved, true)
  assert.equal(reopened.profile.realName, '新名字')
  assert.equal(reopened.profile.notifyActivity, true)
  assert.equal(reopened.profile.avatar, 'data:image/png;base64,iVBORw0KGgo=')
  assert.equal(reopened.profile.extra, undefined)

  const malicious = store.save({ ...defaults, avatar: 'javascript:alert(1)' }, defaults)
  assert.equal(malicious.profile.avatar, '')
  const broken = createProfileStore({
    getItem: () => null,
    setItem: () => {
      throw new Error('quota')
    },
    removeItem: () => {}
  })
  assert.equal(broken.save(defaults, defaults).persisted, false)
})

test('新增本地存储键统一使用 fayou 前缀且损坏数据不崩溃', () => {
  const storage = createMemoryStorage()
  storage.setItem(LEARNING_STORE_KEY, '{broken')
  storage.setItem(QUIZ_STORE_KEY, '{broken')
  storage.setItem(CALENDAR_STORE_KEY, '{broken')
  storage.setItem(PROFILE_STORE_KEY, '{broken')
  assert.deepEqual(createLearningStore(storage).list(), [])
  assert.deepEqual(createQuizStore(storage).list(), [])
  assert.deepEqual(createCalendarStore(storage).list(), [])
  assert.equal(createProfileStore(storage).load({ realName: '默认' }).profile.realName, '默认')

  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  try {
    delete globalThis.localStorage
    assert.equal(getBrowserStorage(), null)
    const working = createMemoryStorage()
    Object.defineProperty(globalThis, 'localStorage', { value: working, configurable: true })
    assert.equal(getBrowserStorage(), working)
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        setItem: () => {
          throw new Error('quota')
        },
        removeItem: () => {}
      },
      configurable: true
    })
    assert.equal(getBrowserStorage(), null)
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage)
    else delete globalThis.localStorage
  }
})
