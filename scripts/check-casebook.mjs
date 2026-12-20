import assert from 'node:assert/strict'
import { sources } from '../src/data/caseSources.ts'
import { legalCases, sourceCount, matchesCase } from '../src/data/casebook.ts'

const publications = Object.values(sources)
assert.equal(sourceCount, publications.length, '有重复或未引用的原文')
for (const key of ['id', 'title', 'story']) {
  assert.equal(new Set(legalCases.map((item) => item[key])).size, legalCases.length, `案例字段重复 ${key}`)
}
assert.equal(new Set(legalCases.map((item) => item.lesson.question)).size, legalCases.length, '课堂问题重复')
assert.equal(
  new Set(legalCases.map((item) => `${item.source.url}#${item.locator}`)).size,
  legalCases.length,
  '原文定位重复'
)
for (const item of legalCases) {
  assert.ok(publications.includes(item.source))
  assert.ok(Number.isInteger(item.id) && item.id > 0)
  assert.ok(item.tags.length && item.tags.every((tag) => matchesCase(item, tag)))
  assert.ok(matchesCase(item, item.source.publisher))
  for (const field of ['kind', 'locator', 'category', 'story', 'result', 'insight', 'title']) {
    assert.ok(item[field]?.trim(), `案例 ${item.id} 缺少 ${field}`)
  }
  for (const field of ['topic', 'question', 'why', 'task']) {
    assert.ok(item.lesson[field]?.trim(), `课程 ${item.id} 缺少 ${field}`)
  }
  assert.equal(typeof item.lesson.answer, 'boolean')
}
for (const source of publications) {
  assert.equal(new URL(source.url).protocol, 'https:')
  assert.ok(source.title && source.publisher)
  assert.equal(new Date(source.date).toISOString().slice(0, 10), source.date)
}
console.log(`${legalCases.length} 个案例及配套课堂，${sourceCount} 篇原文，数据检查通过`)

// 可选的联网检查只比对网页元数据和案号，不能替代对案情与结论的人工核读。
async function checkPublication(source) {
  const response = await fetch(source.url, { signal: AbortSignal.timeout(15000) })
  assert.ok(response.ok, `HTTP ${response.status}`)
  const text = (await response.text()).replace(/<[^>]*>|&\w+;|\s/g, '')
  assert.ok(text.includes(source.title.replace(/\s/g, '')), '网页标题不匹配')
  assert.ok(text.replace(/[年月]/g, '-').includes(source.date), '未找到发布日期')
  for (const item of legalCases.filter((item) => item.source === source && item.docket)) {
    assert.ok(text.includes(item.docket), `未找到案号 ${item.docket}`)
  }
}
if (process.argv.includes('--online')) {
  for (const source of publications) {
    try {
      await checkPublication(source)
    } catch (error) {
      console.error(source.title, source.url, error.message)
      process.exitCode = 1
    }
  }
  if (!process.exitCode) console.log(`${sourceCount} 篇网页标题、发布日期及已收录案号核对通过`)
}
