import assert from 'node:assert/strict'
import test from 'node:test'
import { knowledgeArticles } from '../src/data/mock.ts'
import { runRetrieval } from '../src/utils/legalPipeline.ts'
import { analyzeQuery, retrieveKnowledge, tokenize } from '../src/utils/rag.ts'

test('查询分析：口语词经领域词表扩展，纯虚词片段被剔除', () => {
  const analyzed = analyzeQuery('老板说月底结账，结果把我微信拉黑了')
  assert.match(analyzed.base, /拉黑/)
  assert.match(analyzed.expanded, /劳动报酬/)
  for (const term of ['拖欠', '工资', '报酬', '证据', '维权']) assert.ok(analyzed.terms.includes(term), term)
  assert.ok(!analyzed.terms.includes('把我'))
  assert.equal(analyzeQuery('刷单', { expand: false }).terms.includes('刑事'), false)
  assert.ok(tokenize('刷单', { expand: true }).includes('刑事'))
})

test('BM25F + 领域词表：无标题关键词的口语问题仍命中正确文章并保持分数单调', () => {
  const retrieval = retrieveKnowledge('老板说月底结账，结果把我微信拉黑了', knowledgeArticles, { topK: 5 })
  assert.equal(retrieval.sources[0].articleId, 1)
  assert.equal(retrieval.sources[0].rank, 1)
  assert.match(retrieval.retrievalMode, /BM25F/)
  assert.match(retrieval.retrievalMode, /领域词表查询扩展/)
  assert.equal(new Set(retrieval.sources.map((item) => item.articleId)).size, retrieval.sources.length)
  const scores = retrieval.sources.map((item) => item.score)
  assert.deepEqual(
    scores,
    [...scores].sort((left, right) => right - left)
  )
  assert.ok(scores.every((score) => score >= 12))
})

test('BM25F 字段加权：关闭扩展时标题/标签命中仍排在首位', () => {
  const retrieval = retrieveKnowledge('毕业论文引用', knowledgeArticles, { topK: 5, expand: false })
  assert.equal(retrieval.sources[0].articleId, 7)
  assert.match(retrieval.retrievalMode, /BM25F/)
  assert.doesNotMatch(retrieval.retrievalMode, /领域词表查询扩展/)
})

test('领域词表覆盖多个校园法场景：预付卡/行政处罚/肖像权', () => {
  const cases = [
    ['办了张健身年卡，商家说开卡就不能退', 13],
    ['收到交通违法罚单不服，可以去哪里申诉', 8],
    ['同学把我的脸换到搞笑视频里发群里怎么办', 12]
  ]
  for (const [query, expectedArticleId] of cases) {
    const retrieval = retrieveKnowledge(query, knowledgeArticles, { topK: 5 })
    assert.equal(retrieval.sources[0].articleId, expectedArticleId, query)
  }
})

test('无依据问题仍保守拒答：不返回知识、案例或法条来源', () => {
  for (const query of ['火星殖民地房产税税率是多少', '南极科考站房屋所有权归谁']) {
    const pipeline = runRetrieval(query, { topK: 5, caseTopK: 3 })
    assert.equal(pipeline.evidence.status, 'insufficient', query)
    assert.equal(pipeline.knowledge.sources.length, 0, query)
    assert.equal(pipeline.caseSources.length, 0, query)
    assert.equal(pipeline.statuteSources.length, 0, query)
  }
})

test('短追问仍触发补充事实提示，不被扩展词表误判为已支持', () => {
  for (const query of ['押金不退怎么办', '刷单了怎么办']) {
    const pipeline = runRetrieval(query, { topK: 5, caseTopK: 3 })
    assert.equal(pipeline.evidence.status, 'needs-followup', query)
  }
})

test('多子句问题拆分并 RRF 融合，单子句不触发融合', () => {
  const multi = retrieveKnowledge('租房押金被房东扣了，他还在群里公开我身份证号', knowledgeArticles, { topK: 5 })
  assert.match(multi.retrievalMode, /多子句 RRF 融合/)
  const ids = multi.sources.map((item) => item.articleId)
  assert.ok(ids.includes(2) && ids.includes(10), ids.join(','))
  const single = retrieveKnowledge('租房到期房东不退押金怎么办', knowledgeArticles, { topK: 5 })
  assert.doesNotMatch(single.retrievalMode, /RRF/)
  assert.ok(multi.sources.every((item) => item.bm25Score === undefined && typeof item.score === 'number'))
})
