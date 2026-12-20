import assert from 'node:assert/strict'
import { CIVIL_CODE_SOURCE, civilCodeArticles } from '../src/data/civilCode.js'

const HOT_ARTICLE_20 = '不满八周岁的未成年人为无民事行为能力人，由其法定代理人代理实施民事法律行为。'

assert.equal(civilCodeArticles.length, 1260, '民法典条文数量应为 1260 条')
assert.equal(CIVIL_CODE_SOURCE.articleCount, 1260)
assert.match(CIVIL_CODE_SOURCE.url, /^https:\/\/www\.court\.gov\.cn\//)
assert.match(CIVIL_CODE_SOURCE.crossCheck.url, /^http:\/\/www\.npc\.gov\.cn\//)
assert.equal(CIVIL_CODE_SOURCE.effectiveDate, '2021-01-01')

civilCodeArticles.forEach((article, index) => {
  assert.equal(article.number, index + 1, `条文编号应连续：第 ${index + 1} 条`)
  assert.ok(article.chinese && article.part && article.content, `第 ${article.number} 条字段不完整`)
  assert.equal(article.content, article.content.trim())
  assert.ok(!/[\r\n]{3,}/.test(article.content))
})

const article20 = civilCodeArticles[19]
assert.equal(article20.number, 20)
assert.equal(article20.part, '第一编 总则')
assert.equal(article20.chapter, '第二章 自然人')
assert.equal(article20.content, HOT_ARTICLE_20, '第二十条文本需与官方页面一致')

assert.match(civilCodeArticles[1259].content, /本法自2021年1月1日起施行/)
assert.ok(
  civilCodeArticles.some((article) => article.subpart.includes('分编')),
  '分编信息应保留'
)

console.log(`民法典 ${civilCodeArticles.length} 条及来源元数据检查通过`)
