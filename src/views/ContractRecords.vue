<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { contractHistory as seedRecords } from '../data/mock'
import { contractRules } from '../utils/contractRules'
import { downloadHtml, downloadText } from '../utils/download'
import { contractStore, formatContractReport } from '../utils/contractStore'

interface ContractFinding {
  id?: string | number
  level?: string
  levelText?: string
  title?: string
  clause?: string
  risk?: string
  evidence?: string
  suggestion?: string
  law?: string
  ruleId?: string
  [key: string]: unknown
}

interface ContractLlmMeta {
  provider?: string
  model?: string
  time?: string
  [key: string]: unknown
}

interface ContractRecord {
  id: string
  name: string
  time: string
  updatedAt?: string
  status: string
  demo?: boolean
  risks: number
  high: number
  medium: number
  low: number
  score: number
  rules?: number
  ruleVersion?: string
  durationMs?: number
  findings?: ContractFinding[]
  llmFindings?: ContractFinding[]
  llmMeta?: ContractLlmMeta | null
  laws?: string[]
  [key: string]: unknown
}

const router = useRouter()
// 示例记录只展示字段结构，不保存命中明细，也不参与本机持久化。
const demoRecords = seedRecords.map((item) => ({ ...item, demo: true })) as ContractRecord[]
const userRecords = ref<ContractRecord[]>(contractStore.list() as ContractRecord[])
const storagePersistent = ref(contractStore.isPersistent())
const keyword = ref('')
const levelFilter = ref('全部风险等级')
const page = ref(1)

function resetFilters() {
  keyword.value = ''
  levelFilter.value = '全部风险等级'
  page.value = 1
}
const pageSize = 8
const reportVisible = ref(false)
const selectedRecord = ref<ContractRecord | null>(null)

const records = computed<ContractRecord[]>(() => [...userRecords.value, ...demoRecords])

const filtered = computed(() => {
  const term = keyword.value.trim().toLowerCase()
  return records.value.filter((record) => {
    const matches = !term || [record.name, record.id].join(' ').toLowerCase().includes(term)
    let levelMatch = true
    if (levelFilter.value === '高风险') levelMatch = record.high > 0
    if (levelFilter.value === '中风险') levelMatch = record.high === 0 && record.medium > 0
    if (levelFilter.value === '低风险') levelMatch = record.high === 0 && record.medium === 0
    return matches && levelMatch
  })
})

watch([keyword, levelFilter], () => {
  page.value = 1
})
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))

const stats = computed(() => {
  const real = userRecords.value
  const risks = real.reduce((sum, item) => sum + item.risks, 0)
  const high = real.reduce((sum, item) => sum + item.high, 0)
  const medium = real.reduce((sum, item) => sum + item.medium, 0)
  const low = real.reduce((sum, item) => sum + item.low, 0)
  return {
    total: real.length,
    exported: real.filter((item) => item.status === '已导出').length,
    withHigh: real.filter((item) => item.high > 0).length,
    demos: demoRecords.length,
    risks,
    high,
    medium,
    low,
    averageRisks: real.length ? (risks / real.length).toFixed(1) : '0.0'
  }
})

const riskDistribution = computed(() => {
  const total = Math.max(1, stats.value.risks)
  return [
    {
      label: '高风险',
      value: Number(((stats.value.high / total) * 100).toFixed(1)),
      count: stats.value.high,
      tone: 'red'
    },
    {
      label: '中风险',
      value: Number(((stats.value.medium / total) * 100).toFixed(1)),
      count: stats.value.medium,
      tone: 'orange'
    },
    {
      label: '低风险',
      value: Number(((stats.value.low / total) * 100).toFixed(1)),
      count: stats.value.low,
      tone: 'blue'
    }
  ]
})

const conclusionText = computed(() => {
  const record = selectedRecord.value
  if (!record) return ''
  if (record.demo) return '示例记录仅用于展示列表与报告字段结构，未保存当次命中条款与原文定位，不代表真实审查结论。'
  const llmNote = record.llmFindings?.length
    ? `另有 ${record.llmFindings.length} 项大模型语义补充提示（单独标注、需人工核对，未计入评分）。`
    : ''
  if (!record.risks) return `本次本地规则扫描未命中已配置的风险条款，仍建议人工复核合同全文。${llmNote}`
  return `本次本地规则扫描命中 ${record.risks} 项风险（高 ${record.high} / 中 ${record.medium} / 低 ${record.low}），启发式评分 ${record.score} 分。建议按命中明细逐条核对原文并修改后再签署；评分是规则权重计算结果，不代表经司法验证的准确率。${llmNote}`
})

function barWidth(value: number): string {
  return `${Math.min(100, Math.max(6, value))}%`
}

function refreshRecords() {
  userRecords.value = contractStore.list() as ContractRecord[]
  storagePersistent.value = contractStore.isPersistent()
}

function openReport(record: ContractRecord) {
  selectedRecord.value = record
  reportVisible.value = true
}

function exportReport(record: ContractRecord | null) {
  if (!record) return
  if (record.demo) {
    ElMessage.warning('示例记录未保存审查明细，不能导出')
    return
  }
  downloadHtml(formatContractReport(record), `${record.name}-规则审查报告.html`, '合同规则审查报告')
  const result = contractStore.markExported(record.id)
  userRecords.value = result.records
  storagePersistent.value = result.persisted
  if (selectedRecord.value?.id === record.id) {
    selectedRecord.value = userRecords.value.find((item) => item.id === record.id) || record
  }
  ElMessage.success('规则审查报告已导出')
}

async function deleteRecord(record: ContractRecord) {
  if (record.demo) {
    ElMessage.info('示例记录仅用于界面演示，不能删除')
    return
  }
  try {
    await ElMessageBox.confirm(`确定删除“${record.name}”的审查记录吗？删除后不可恢复。`, '删除审查记录', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    })
    const result = contractStore.remove(record.id)
    userRecords.value = result.records
    storagePersistent.value = result.persisted
    if (selectedRecord.value?.id === record.id) reportVisible.value = false
    ElMessage.success(result.persisted ? '本机审查记录已删除' : '当前会话记录已删除（本机存储不可用）')
  } catch {
    // 用户取消删除
  }
}

function exportAll() {
  const lines = filtered.value.map((record) =>
    [
      record.id,
      record.demo ? '示例' : '本机',
      record.name,
      record.time,
      `风险 ${record.risks} 项`,
      `评分 ${record.score}`,
      record.status
    ].join(' | ')
  )
  const content = `法佑青年 · 合同审查记录清单\n导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}\n本机记录 ${stats.value.total} 份 · 示例 ${stats.value.demos} 份\n\n${lines.join('\n')}`
  downloadText(content, '法佑青年-合同审查记录清单.txt')
  ElMessage.success('当前筛选结果已导出为清单')
}
</script>

<template>
  <div class="contract-records-page">
    <PageHeader
      title="合同审查记录"
      :subtitle="
        storagePersistent
          ? '查看保存在当前浏览器的合同审查记录，可预览命中明细、导出或删除；带“示例”标记的是演示数据'
          : '当前浏览器本地存储不可用，记录仅在本次页面会话保留；带“示例”标记的是演示数据'
      "
      @refresh="refreshRecords"
    >
      <template #extra>
        <el-button plain size="small" class="header-soft-btn" @click="exportAll">
          <el-icon><Download /></el-icon> 导出汇总
        </el-button>
        <el-button type="primary" size="small" class="new-review-btn" @click="router.push('/contract')">
          <el-icon><Plus /></el-icon> 发起合同审查
        </el-button>
      </template>
    </PageHeader>

    <section class="contract-record-stats">
      <div class="contract-record-stat">
        <div class="stat-icon green">
          <el-icon><DocumentChecked /></el-icon>
        </div>
        <div>
          <span>本机审查记录</span><strong>{{ stats.total }}<small>份</small></strong
          ><em>{{ storagePersistent ? '仅存当前浏览器' : '仅本次会话' }}</em>
        </div>
      </div>
      <div class="contract-record-stat">
        <div class="stat-icon red">
          <el-icon><WarningFilled /></el-icon>
        </div>
        <div>
          <span>本机命中风险</span><strong>{{ stats.risks }}<small>项</small></strong
          ><em class="red-text">高风险 {{ stats.high }} 项</em>
        </div>
      </div>
      <div class="contract-record-stat">
        <div class="stat-icon orange">
          <el-icon><DataAnalysis /></el-icon>
        </div>
        <div>
          <span>平均每份风险</span><strong>{{ stats.averageRisks }}<small>项</small></strong
          ><em>按本机记录计算</em>
        </div>
      </div>
      <div class="contract-record-stat">
        <div class="stat-icon blue">
          <el-icon><CircleCheck /></el-icon>
        </div>
        <div>
          <span>本地合同规则数</span><strong>{{ contractRules.length }}<small>条</small></strong
          ><em>已导出 {{ stats.exported }} 份</em>
        </div>
      </div>
    </section>

    <section class="risk-overview-strip">
      <div class="risk-overview-icon">
        <el-icon><Umbrella /></el-icon>
      </div>
      <div class="risk-overview-copy">
        <strong>合同安全概览</strong>
        <span v-if="stats.total"
          >本机共保存 {{ stats.total }} 份审查记录，其中
          {{ stats.withHigh }} 份包含高风险条款；统计范围仅限本机记录。</span
        >
        <span v-else>当前浏览器还没有保存审查记录；在“合同 / 协议规则审查”页执行一次审查后，这里会显示本机统计。</span>
      </div>
      <div class="risk-overview-bars">
        <div>
          <span>高风险</span><i><b :style="{ width: barWidth((stats.high / Math.max(1, stats.total)) * 100) }"></b></i
          ><em>{{ stats.high }}</em>
        </div>
        <div>
          <span>中风险</span><i><b :style="{ width: barWidth((stats.medium / Math.max(1, stats.total)) * 100) }"></b></i
          ><em>{{ stats.medium }}</em>
        </div>
        <div>
          <span>低风险</span><i><b :style="{ width: barWidth((stats.low / Math.max(1, stats.total)) * 100) }"></b></i
          ><em>{{ stats.low }}</em>
        </div>
      </div>
      <button type="button" @click="router.push('/contract')">
        继续审查 <el-icon><Right /></el-icon>
      </button>
    </section>

    <div class="toolbar">
      <div class="toolbar__left">
        <el-input v-model="keyword" placeholder="搜索合同名称或编号" clearable style="width: 250px">
          <template #prefix
            ><el-icon><Search /></el-icon
          ></template>
        </el-input>
        <el-select v-model="levelFilter" style="width: 145px">
          <el-option label="全部风险等级" value="全部风险等级" />
          <el-option label="高风险" value="高风险" />
          <el-option label="中风险" value="中风险" />
          <el-option label="低风险" value="低风险" />
        </el-select>
      </div>
      <div class="toolbar__right">
        <span class="result-count"
          >当前筛选 <b>{{ filtered.length }}</b> 份（本机 {{ stats.total }} · 示例 {{ stats.demos }}）</span
        >
        <button type="button" class="reset-btn" @click="resetFilters">
          <el-icon><RefreshLeft /></el-icon> 重置
        </button>
      </div>
    </div>

    <section class="panel data-card contract-table-card">
      <div class="table-title">
        <div>
          <div class="panel-head__title">
            <span class="panel-head__accent"></span>
            <h3>审查记录列表</h3>
          </div>
          <p>本机记录保留命中明细；示例记录仅用于展示字段结构</p>
        </div>
        <div class="legend">
          <span><i class="high"></i>高风险</span>
          <span><i class="medium"></i>中风险</span>
          <span><i class="low"></i>低风险</span>
        </div>
      </div>
      <el-table :data="paged" style="width: 100%" size="small">
        <el-table-column type="selection" width="42" />
        <el-table-column label="合同名称" min-width="255">
          <template #default="{ row }">
            <div class="contract-name">
              <span class="contract-icon" :class="row.high > 0 ? 'red' : 'green'"
                ><el-icon><Document /></el-icon
              ></span>
              <div>
                <strong>{{ row.name }} <span v-if="row.demo" class="tag orange demo-tag">示例</span></strong
                ><small>{{ row.id }} · {{ row.ruleVersion || '示例数据' }}</small>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="time" label="审查时间" width="165" />
        <el-table-column label="风险数量" width="150">
          <template #default="{ row }">
            <div class="risk-breakdown">
              <strong>{{ row.risks }}</strong>
              <span
                ><i class="high"></i>{{ row.high }} <i class="medium"></i>{{ row.medium }} <i class="low"></i
                >{{ row.low }}</span
              >
            </div>
          </template>
        </el-table-column>
        <el-table-column label="风险等级" width="100">
          <template #default="{ row }">
            <span class="tag" :class="row.high > 0 ? 'red' : row.medium > 0 ? 'orange' : 'green'">
              {{ row.high > 0 ? '较高风险' : row.medium > 0 ? '一般风险' : '低风险' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="综合评分" width="125">
          <template #default="{ row }">
            <div class="score-cell">
              <div><span :style="{ width: `${row.score}%` }"></span></div>
              <em :class="row.score < 70 ? 'low' : row.score < 85 ? 'mid' : 'good'">{{ row.score }}</em>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="205" align="right" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <button type="button" class="text-action" @click="openReport(row)">查看报告</button>
              <template v-if="!row.demo">
                <button type="button" class="text-action" @click="exportReport(row)">导出</button>
                <button type="button" class="text-action danger" @click="deleteRecord(row)">删除</button>
              </template>
            </div>
          </template>
        </el-table-column>
      </el-table>
      <div class="table-pagination">
        <span>本机记录保存在当前浏览器 localStorage；合同审查使用本地规则，不调用大模型</span>
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="filtered.length"
          layout="prev, pager, next"
          background
          small
        />
      </div>
    </section>

    <div class="contract-record-bottom">
      <section class="panel risk-distribution">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>风险类型分布</h3>
            </div>
            <p>仅统计本机保存的审查记录中的命中风险；示例记录不计入</p>
          </div>
          <span class="sample-note">本机样本 {{ stats.total }} 份</span>
        </div>
        <div class="distribution-list">
          <div v-for="item in riskDistribution" :key="item.label" class="distribution-row">
            <span class="distribution-index" :class="item.tone"
              ><el-icon><Warning /></el-icon
            ></span>
            <div class="distribution-copy">
              <div>
                <strong>{{ item.label }}</strong><span>{{ item.count }} 项 · {{ item.value }}%</span>
              </div>
              <div class="distribution-bar"><i :class="item.tone" :style="{ width: barWidth(item.value) }"></i></div>
            </div>
          </div>
        </div>
      </section>

      <section class="panel review-tip-panel">
        <div class="review-tip-head">
          <div class="review-tip-icon">
            <el-icon><Opportunity /></el-icon>
          </div>
          <span class="tag orange">本周审查提示</span>
        </div>
        <h3>签字前，务必确认“押金”和“维修”</h3>
        <p>押金不是房东的保证金，扣除必须与明确损失对应并保留凭证。房屋主体和自然损耗维修责任通常应由出租方承担。</p>
        <div class="tip-law">
          <el-icon><ScaleToOriginal /></el-icon><span>《民法典》第七百一十条 · 第七百一十二条</span>
        </div>
        <button type="button" @click="router.push('/contract')">
          重新审查一份合同 <el-icon><Right /></el-icon>
        </button>
      </section>
    </div>

    <el-dialog v-model="reportVisible" title="合同审查报告详情" width="740px">
      <div v-if="selectedRecord" class="record-report">
        <div class="record-report__cover">
          <div class="report-icon">
            <el-icon><DocumentChecked /></el-icon>
          </div>
          <div>
            <h3>{{ selectedRecord.name }}</h3>
            <p>{{ selectedRecord.id }} · {{ selectedRecord.time }}</p>
          </div>
          <span class="report-score">{{ selectedRecord.score }}<small>分</small></span>
        </div>
        <div class="record-report__stats">
          <div>
            <span>风险总数</span><strong>{{ selectedRecord.risks }}</strong>
          </div>
          <div class="high">
            <span>高风险</span><strong>{{ selectedRecord.high }}</strong>
          </div>
          <div class="medium">
            <span>中风险</span><strong>{{ selectedRecord.medium }}</strong>
          </div>
          <div class="low">
            <span>低风险</span><strong>{{ selectedRecord.low }}</strong>
          </div>
        </div>
        <div class="report-block">
          <h4><span>01</span> 命中风险明细</h4>
          <template v-if="selectedRecord.findings?.length">
            <div
              v-for="item in selectedRecord.findings"
              :key="`${item.ruleId}-${item.id}`"
              class="report-risk-item"
              :class="item.level"
            >
              <span class="risk-tag">{{ item.levelText }}</span>
              <div>
                <strong>{{ item.title }}</strong>
                <p v-if="item.evidence">命中原文：{{ item.evidence }}</p>
                <p>修改建议：{{ item.suggestion }}</p>
                <p>法律依据：{{ item.law }} · 规则 {{ item.ruleId }}</p>
              </div>
            </div>
          </template>
          <p v-else class="report-conclusion">
            该记录未保存逐条命中明细。请前往“合同 / 协议规则审查”页执行一次新的规则审查。
          </p>
        </div>
        <div v-if="selectedRecord.llmFindings?.length" class="report-block">
          <h4><span>02</span> 大模型语义补充（模型生成，需人工核对）</h4>
          <div
            v-for="item in selectedRecord.llmFindings"
            :key="`llm-${item.id}`"
            class="report-risk-item"
            :class="item.level"
          >
            <span class="risk-tag">模型提示</span>
            <div>
              <strong>{{ item.title }}</strong>
              <p v-if="item.clause">合同原文：{{ item.clause }}</p>
              <p v-if="item.risk">风险说明：{{ item.risk }}</p>
              <p>修改建议：{{ item.suggestion }}</p>
              <p v-if="item.law">法律依据：{{ item.law }}</p>
            </div>
          </div>
          <p v-if="selectedRecord.llmMeta?.model" class="report-conclusion">
            模型来源：{{ selectedRecord.llmMeta.provider }} / {{ selectedRecord.llmMeta.model }} ·
            {{ selectedRecord.llmMeta.time }}；以上内容由外部模型补充生成，未经规则或律师核验，且不计入规则风险统计。
          </p>
        </div>
        <div class="report-block">
          <h4>
            <span>{{ selectedRecord.llmFindings?.length ? '03' : '02' }}</span> 审查结论
          </h4>
          <p class="report-conclusion">{{ conclusionText }}</p>
        </div>
        <div class="report-note">
          <el-icon><InfoFilled /></el-icon>
          审查结果由本地规则生成，风险分是规则权重计算值而非准确率；记录不保存合同原文，仅供普法参考，重大合同建议咨询专业律师。
        </div>
      </div>
      <template #footer>
        <el-button size="small" @click="reportVisible = false">关闭</el-button>
        <el-button size="small" type="primary" :disabled="selectedRecord?.demo" @click="exportReport(selectedRecord)"
          ><el-icon><Download /></el-icon> 导出完整报告</el-button
        >
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.demo-tag {
  margin-left: 2px;
  vertical-align: 1px;
}

.header-soft-btn {
  height: 35px;
  color: var(--ink-soft);
  font-size: var(--text-label);
  border-color: var(--line-dark);
}

.new-review-btn {
  height: 35px;
  font-size: var(--text-label);
  background: var(--blue);
  border-color: var(--blue);
}

.contract-record-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.contract-record-stat {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
}

.stat-icon {
  display: grid;
  width: 33px;
  height: 33px;
  place-items: center;
  border-radius: 9px;
}

.stat-icon.green {
  color: var(--primary);
  background: var(--primary-soft);
}
.stat-icon.red {
  color: var(--red);
  background: var(--red-soft);
}
.stat-icon.orange {
  color: var(--orange);
  background: var(--orange-soft);
}
.stat-icon.blue {
  color: var(--blue);
  background: var(--blue-soft);
}

.contract-record-stat > div:nth-child(2) {
  display: flex;
  flex-direction: column;
}

.contract-record-stat span {
  color: var(--muted-light);
  font-size: var(--text-small);
}

.contract-record-stat strong {
  margin-top: 1px;
  color: #263c2f;
  font-size: var(--text-metric);
  line-height: 1.2;
}

.contract-record-stat strong small {
  margin-left: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-weight: 400;
}

.contract-record-stat em {
  margin-top: 2px;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
}

.contract-record-stat em.red-text {
  color: var(--red);
}

.risk-overview-strip {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 12px;
  padding: 10px 13px;
  background: linear-gradient(90deg, #fff8f7, #fffdfc 60%, #f9fcfa);
  border: 1px solid #f1e4e1;
  border-radius: 8px;
}

.risk-overview-icon {
  display: grid;
  width: 29px;
  height: 29px;
  place-items: center;
  color: var(--red);
  background: var(--red-soft);
  border-radius: 7px;
}

.risk-overview-copy {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.risk-overview-copy strong {
  color: #5a403c;
  font-size: var(--text-body);
}

.risk-overview-copy span {
  margin-top: 2px;
  color: #93817d;
  font-size: var(--text-small);
}

.risk-overview-bars {
  display: flex;
  gap: 9px;
}

.risk-overview-bars > div {
  display: grid;
  grid-template-columns: max-content 48px min-content;
  align-items: center;
  gap: 4px;
  color: #8d7c78;
  font-size: var(--text-caption);
}

.risk-overview-bars i {
  height: 3px;
  overflow: hidden;
  background: #f0e5e2;
  border-radius: 3px;
}

.risk-overview-bars b {
  display: block;
  height: 100%;
  background: var(--red);
  border-radius: 3px;
}

.risk-overview-bars div:nth-child(2) b {
  background: var(--orange);
}
.risk-overview-bars div:nth-child(3) b {
  background: var(--primary);
}

.risk-overview-bars em {
  color: #5e4d49;
  font-size: var(--text-caption);
  font-style: normal;
}

.risk-overview-strip > button {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: 4px;
  padding: 5px 8px;
  color: var(--primary);
  font-size: var(--text-caption);
  background: #fff;
  border: 1px solid #e3eae6;
  border-radius: 5px;
  cursor: pointer;
}

.reset-btn {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.contract-table-card {
  margin-bottom: 13px;
}

.table-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px 10px;
}

.table-title .panel-head__title h3 {
  font-size: var(--text-reading);
}

.table-title p {
  margin: 3px 0 0 12px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.legend {
  display: flex;
  gap: 11px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.legend span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.legend i,
.risk-breakdown i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
}

.legend i.high,
.risk-breakdown i.high {
  background: var(--red);
}
.legend i.medium,
.risk-breakdown i.medium {
  background: var(--orange);
}
.legend i.low,
.risk-breakdown i.low {
  background: var(--primary);
}

.contract-name {
  display: flex;
  align-items: center;
  gap: 8px;
}

.contract-icon {
  display: grid;
  width: 28px;
  height: 30px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 5px;
}

.contract-icon.red {
  color: var(--red);
  background: var(--red-soft);
}

.contract-name > div {
  display: flex;
  flex-direction: column;
}

.contract-name strong {
  color: #3d5044;
  font-size: var(--text-label);
  font-weight: 500;
}

.contract-name small {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.risk-breakdown {
  display: flex;
  align-items: center;
  gap: 6px;
}

.risk-breakdown > strong {
  color: #3c5144;
  font-size: var(--text-body);
}

.risk-breakdown > span {
  display: flex;
  align-items: center;
  gap: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.risk-breakdown i {
  margin-left: 2px;
}

.score-cell {
  display: flex;
  align-items: center;
  gap: 5px;
}

.score-cell > div {
  width: 48px;
  height: 4px;
  overflow: hidden;
  background: #edf2ef;
  border-radius: 3px;
}

.score-cell > div span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #f0ad52, var(--primary));
  border-radius: 3px;
}

.score-cell em {
  font-size: var(--text-small);
  font-style: normal;
}

.score-cell em.low {
  color: var(--red);
}
.score-cell em.mid {
  color: var(--orange);
}
.score-cell em.good {
  color: var(--primary);
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 9px;
}

.table-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  border-top: 1px solid #edf1ef;
}

.table-pagination :deep(.el-pager li.is-active) {
  background: var(--primary);
}

.contract-record-bottom {
  display: grid;
  grid-template-columns: minmax(0, 1.25fr) minmax(300px, 0.75fr);
  gap: 13px;
}

.sample-note {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.distribution-list {
  padding: 6px 16px 13px;
}

.distribution-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 0;
  border-bottom: 1px solid #f1f4f2;
}

.distribution-row:last-child {
  border-bottom: 0;
}

.distribution-index {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  border-radius: 6px;
}

.distribution-index.red {
  color: var(--red);
  background: var(--red-soft);
}
.distribution-index.orange {
  color: var(--orange);
  background: var(--orange-soft);
}
.distribution-index.blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.distribution-index.purple {
  color: var(--purple);
  background: var(--purple-soft);
}
.distribution-index.green {
  color: var(--primary);
  background: var(--primary-soft);
}

.distribution-copy {
  flex: 1;
}

.distribution-copy > div:first-child {
  display: flex;
  justify-content: space-between;
  color: #4e6255;
}

.distribution-copy strong {
  font-size: var(--text-small);
  font-weight: 500;
}

.distribution-copy span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.distribution-bar {
  height: 3px;
  margin-top: 5px;
  overflow: hidden;
  background: #edf2ef;
  border-radius: 3px;
}

.distribution-bar i {
  display: block;
  height: 100%;
  border-radius: 3px;
}

.distribution-bar i.red {
  background: linear-gradient(90deg, #f5afa9, var(--red));
}
.distribution-bar i.orange {
  background: linear-gradient(90deg, #f3d08b, var(--orange));
}
.distribution-bar i.blue {
  background: linear-gradient(90deg, #9dbcf1, var(--blue));
}
.distribution-bar i.purple {
  background: linear-gradient(90deg, #bdb4f0, var(--purple));
}
.distribution-bar i.green {
  background: linear-gradient(90deg, #93d9ba, var(--primary));
}

.review-tip-panel {
  position: relative;
  padding: 17px;
  overflow: hidden;
  background: linear-gradient(120deg, #fffaf1, #fffdfa 60%, #f9fcf9);
  border-color: #f0e5cd;
}

.review-tip-panel::after {
  position: absolute;
  right: -28px;
  bottom: -38px;
  width: 130px;
  height: 130px;
  content: '';
  border: 1px solid rgba(212, 164, 67, 0.14);
  border-radius: 50%;
}

.review-tip-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.review-tip-icon {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  color: #c18b1d;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 4px 10px rgba(126, 89, 20, 0.06);
}

.review-tip-panel h3 {
  margin: 14px 0 6px;
  color: #5c4a2b;
  font-size: var(--text-reading);
  font-weight: 650;
}

.review-tip-panel > p {
  margin: 0;
  color: #8e7b5e;
  font-size: var(--text-small);
  line-height: 1.8;
}

.tip-law {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 10px;
  padding: 7px 8px;
  color: #9a7b3e;
  font-size: var(--text-caption);
  background: rgba(255, 255, 255, 0.65);
  border: 1px solid #efe2c7;
  border-radius: 5px;
}

.review-tip-panel > button {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 11px;
  padding: 0;
  color: #b07b11;
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.record-report__cover {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 14px;
  background: #f3faf6;
  border: 1px solid #e0efe7;
  border-radius: 8px;
}

.report-icon {
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  color: var(--primary);
  background: #fff;
  border-radius: 9px;
}

.record-report__cover h3 {
  margin: 0;
  color: #304b3c;
  font-size: var(--text-subhead);
}

.record-report__cover p {
  margin: 3px 0 0;
  color: var(--muted-light);
  font-size: var(--text-label);
}

.report-score {
  margin-left: auto;
  color: var(--primary);
  font-size: 25px;
  font-weight: 700;
}

.report-score small {
  margin-left: 1px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-weight: 400;
}

.record-report__stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 7px;
  margin-top: 10px;
}

.record-report__stats div {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px;
  background: #f8faf9;
  border-radius: 6px;
}

.record-report__stats span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.record-report__stats strong {
  margin-top: 2px;
  color: #3e5246;
  font-size: var(--text-metric);
}

.record-report__stats .high strong {
  color: var(--red);
}
.record-report__stats .medium strong {
  color: var(--orange);
}
.record-report__stats .low strong {
  color: var(--primary);
}

.report-block {
  margin-top: 14px;
}

.report-block h4 {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 0 0 7px;
  color: #415a4c;
  font-size: var(--text-reading);
}

.report-block h4 span {
  color: var(--primary);
  font-size: var(--text-caption);
}

.report-risk-item {
  display: flex;
  gap: 8px;
  margin-bottom: 7px;
  padding: 8px 10px;
  background: #fbfcfb;
  border: 1px solid #edf1ef;
  border-left: 2px solid var(--orange);
  border-radius: 5px;
}

.report-risk-item.high {
  border-left-color: var(--red);
}

.risk-tag {
  flex: 0 0 auto;
  min-height: 1.5rem;
  padding: 2px 4px;
  color: var(--red);
  font-size: var(--text-caption);
  background: var(--red-soft);
  border-radius: 3px;
}

.report-risk-item.medium .risk-tag {
  color: var(--orange);
  background: var(--orange-soft);
}

.report-risk-item.low .risk-tag {
  color: var(--primary);
  background: var(--primary-soft);
}

.report-risk-item.low {
  border-left-color: var(--primary);
}

.report-risk-item strong {
  color: #4c6054;
  font-size: var(--text-body);
}

.report-risk-item p {
  margin: 3px 0 0;
  color: var(--muted-light);
  font-size: var(--text-label);
  line-height: 1.6;
}

.report-conclusion {
  margin: 0;
  padding: 9px 11px;
  color: #63746a;
  font-size: var(--text-body);
  line-height: 1.8;
  background: #f8faf9;
  border-radius: 5px;
}

.report-note {
  display: flex;
  gap: 4px;
  margin-top: 10px;
  color: #a08b5c;
  font-size: var(--text-small);
}

@media (max-width: 1050px) {
  .contract-record-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .contract-record-bottom {
    grid-template-columns: minmax(0, 1fr);
  }

  .risk-overview-bars {
    display: none;
  }
}

@media (max-width: 700px) {
  .risk-overview-strip {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .risk-overview-copy {
    width: calc(100% - 40px);
  }

  .table-title {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
  }
}

.risk-overview-strip,
.legend,
.record-report__cover,
.report-risk-item {
  flex-wrap: wrap;
  row-gap: 8px;
}
.risk-overview-copy {
  flex-basis: 16rem;
}
@media (max-width: 700px) {
  .record-report__stats {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (max-width: 520px) {
  .contract-record-stat {
    padding: 12px;
    gap: 6px;
    align-content: flex-start;
  }
  .contract-record-stat > div:nth-child(2) {
    width: 100%;
  }
}
</style>
