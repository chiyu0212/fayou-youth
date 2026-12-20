import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CONTRACT_RULE_VERSION,
  calculateContractRisk,
  contractRules,
  scanContract
} from '../src/utils/contractRules.ts'
import { sampleContract } from '../src/data/mock.ts'

test('合同规则引擎命中示例合同的押金/涨租等条款并返回可追溯定位', () => {
  const review = scanContract(sampleContract)
  assert.equal(review.ruleCount, contractRules.length)
  assert.ok(review.engineVersion.startsWith('local-rules-v'))
  assert.equal(review.engineVersion, CONTRACT_RULE_VERSION)
  assert.ok(review.findings.length >= 5)
  const ids = review.findings.map((item) => item.ruleId)
  assert.ok(ids.includes('deposit-no-refund'))
  assert.ok(ids.includes('rent-unilateral-increase'))
  for (const finding of review.findings) {
    assert.equal(finding.source, 'rule-engine')
    assert.ok(finding.matchEnd > finding.matchStart)
    assert.ok(finding.clause.length > 0)
    assert.ok(sampleContract.slice(finding.matchStart, finding.matchEnd) === finding.evidence)
  }
  assert.equal(scanContract('').findings.length, 0)
  assert.equal(scanContract('本合同由双方自愿签署，租金按月支付。').findings.length, 0)
})

test('合同风险评分按命中等级扣分并受密度惩罚，范围保持在 0–100', () => {
  const review = scanContract(sampleContract)
  const risk = calculateContractRisk(review.findings)
  assert.equal(risk.counts.total, review.findings.length)
  assert.equal(risk.counts.high + risk.counts.medium + risk.counts.low, review.findings.length)
  assert.ok(risk.score >= 0 && risk.score <= 100)
  assert.equal(calculateContractRisk([]).score, 100)
  const single = calculateContractRisk([{ level: 'high' }])
  assert.deepEqual(single.counts, { high: 1, medium: 0, low: 0, total: 1 })
  assert.equal(single.score, 82)
})
