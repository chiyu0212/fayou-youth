<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { consultationRecords as seedRecords } from '../data/mock'
import { downloadText } from '../utils/download'
import { consultationModeLabel, consultationStore } from '../utils/consultationStore'

interface ConsultationSource {
  type?: string
  title?: string
  meta?: string
}

interface ConsultationRecord {
  id: string
  title: string
  query?: string
  answer?: string
  time: string
  category: string
  generationMode?: string
  status: string
  citations?: string[]
  warning?: string
  sources?: ConsultationSource[]
  durationMs?: number
  retrievalMs?: number
  generationMs?: number
  demo?: boolean
  mode?: string
  duration?: string
  [key: string]: unknown
}

const router = useRouter()
// 示例记录只展示列表字段，未保存问答正文，也不参与本机持久化。
const demoRecords = seedRecords.map((item) => ({ ...item, demo: true })) as unknown as ConsultationRecord[]
const userRecords = ref<ConsultationRecord[]>(consultationStore.list() as ConsultationRecord[])
const storagePersistent = ref(consultationStore.isPersistent())
const keyword = ref('')
const category = ref('全部分类')
const status = ref('全部状态')
const page = ref(1)
const pageSize = 8
const detailVisible = ref(false)
const selectedRecord = ref<ConsultationRecord | null>(null)

const records = computed<ConsultationRecord[]>(() => [...userRecords.value, ...demoRecords])
const categories = computed(() => ['全部分类', ...new Set(records.value.map((item) => item.category))])
const statuses = computed(() => ['全部状态', ...new Set(records.value.map((item) => item.status))])

const filtered = computed(() =>
  records.value.filter((record) => {
    const term = keyword.value.trim().toLowerCase()
    const matchesTerm =
      !term || [record.title, record.id, record.category, record.query || ''].join(' ').toLowerCase().includes(term)
    const matchesCategory = category.value === '全部分类' || record.category === category.value
    const matchesStatus = status.value === '全部状态' || record.status === status.value
    return matchesTerm && matchesCategory && matchesStatus
  })
)

watch([keyword, category, status], () => {
  page.value = 1
})
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))

const statusTone: Record<string, string> = {
  已回复: 'green',
  待补充: 'orange',
  已转人工: 'blue'
}

const stats = computed(() => {
  const real = userRecords.value
  const replied = real.filter((item) => item.status === '已回复').length
  const pending = real.filter((item) => item.status === '待补充').length
  const totalMs = real.reduce((sum, item) => sum + (item.durationMs || 0), 0)
  return {
    total: real.length,
    replied,
    pending,
    demos: demoRecords.length,
    avgMs: real.length ? Math.round(totalMs / real.length) : 0
  }
})

const categoryStats = computed(() => {
  const counts = new Map<string, number>()
  for (const record of userRecords.value) {
    counts.set(record.category, (counts.get(record.category) || 0) + 1)
  }
  const total = Math.max(1, userRecords.value.length)
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label, count]) => ({ label, count, percent: Math.round((count / total) * 100) }))
})

function refreshRecords() {
  userRecords.value = consultationStore.list() as ConsultationRecord[]
  storagePersistent.value = consultationStore.isPersistent()
  ElMessage.success('已重新读取当前浏览器的本机咨询记录')
}

function modeText(record: ConsultationRecord) {
  if (record.demo) return record.mode || '演示模式'
  return consultationModeLabel(record.generationMode)
}

function durationText(record: ConsultationRecord) {
  if (record.demo) return record.duration || '—'
  if (!record.durationMs) return '—'
  return record.durationMs >= 1000 ? `${(record.durationMs / 1000).toFixed(2)} s` : `${record.durationMs} ms`
}

function resetFilters() {
  keyword.value = ''
  category.value = '全部分类'
  status.value = '全部状态'
  page.value = 1
}

function openDetail(record: ConsultationRecord) {
  selectedRecord.value = record
  detailVisible.value = true
}

// 把本机咨询记录带入 Agent 作为上下文继续追问；示例记录未保存正文，不提供载入。
function resumeRecord(record: ConsultationRecord) {
  if (record.demo) {
    ElMessage.warning('示例记录未保存问答正文，无法载入继续追问')
    return
  }
  if (!record.query || !record.answer) {
    ElMessage.warning('该记录没有保存完整问答，无法载入继续追问')
    return
  }
  if (record.generationMode === 'safety-blocked' || record.generationMode === 'safety-output-filtered') {
    ElMessage.warning('安全拦截类记录没有正式回答，不能载入继续追问')
    return
  }
  detailVisible.value = false
  router.push({ path: '/agent', query: { record: record.id } })
}

function detailText(record: ConsultationRecord): string {
  if (record.demo)
    return `【示例记录】${record.id} | ${record.title} | ${record.time} | ${record.category} | ${record.status}`
  const lines = [
    `法佑青年 · 法律咨询记录 ${record.id}`,
    `时间：${record.time}`,
    `分类：${record.category}`,
    `回答方式：${consultationModeLabel(record.generationMode)}`,
    '',
    `【我的问题】${record.query}`,
    '',
    `【法小佑回答】${record.answer}`
  ]
  if (record.citations?.length) lines.push('', `【参考来源】${record.citations.join('、')}`)
  if (record.warning) lines.push('', `【提示】${record.warning}`)
  lines.push('', '本记录保存在当前浏览器；回答仅供普法学习参考，不替代专业律师意见。')
  return lines.join('\n')
}

function exportDetail(record: ConsultationRecord | null) {
  if (!record) return
  if (record.demo) {
    ElMessage.warning('示例记录未保存问答正文，不能导出')
    return
  }
  downloadText(detailText(record), `法佑青年-咨询记录-${record.id}.txt`)
  ElMessage.success('本次咨询记录已导出')
}

async function deleteRecord(record: ConsultationRecord) {
  if (record.demo) {
    ElMessage.info('示例记录仅用于界面演示，不能删除')
    return
  }
  try {
    await ElMessageBox.confirm(`确定删除“${record.title}”的咨询记录吗？删除后不可恢复。`, '删除咨询记录', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    })
    const result = consultationStore.remove(record.id)
    userRecords.value = result.records
    storagePersistent.value = result.persisted
    if (selectedRecord.value?.id === record.id) detailVisible.value = false
    ElMessage.success(result.persisted ? '本机咨询记录已删除' : '当前会话记录已删除（本机存储不可用）')
  } catch {
    // 用户取消删除
  }
}

function exportRecords() {
  const content = filtered.value
    .map(
      (record) =>
        `${record.id} | ${record.demo ? '示例' : '本机'} | ${record.title} | ${record.time} | ${record.category} | ${modeText(record)} | ${record.status}`
    )
    .join('\n')
  downloadText(
    `法佑青年 · 法律咨询记录\n导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}\n本机记录 ${stats.value.total} 条 · 示例 ${stats.value.demos} 条\n\n${content}`,
    '法律咨询记录.txt'
  )
  ElMessage.success('当前筛选结果已导出为清单')
}
</script>

<template>
  <div class="records-page">
    <PageHeader
      title="法律咨询记录"
      :subtitle="
        storagePersistent
          ? '保存在当前浏览器的 Agent 问答记录，可回看结论、来源与回答方式；带“示例”标记的是演示数据'
          : '当前浏览器本地存储不可用，记录仅在本次页面会话保留；带“示例”标记的是演示数据'
      "
      @refresh="refreshRecords"
    >
      <template #extra>
        <el-button plain size="small" class="header-soft-btn" @click="exportRecords">
          <el-icon><Download /></el-icon> 导出记录
        </el-button>
        <el-button type="primary" size="small" class="new-consult-btn" @click="router.push('/agent')">
          <el-icon><Plus /></el-icon> 发起新咨询
        </el-button>
      </template>
    </PageHeader>

    <section class="record-stats">
      <div class="record-stat">
        <span class="record-stat__icon blue"
          ><el-icon><ChatDotRound /></el-icon
        ></span>
        <div>
          <span>本机咨询记录</span><strong>{{ stats.total }}<small>条</small></strong>
        </div>
        <i>{{ storagePersistent ? '当前浏览器' : '仅本会话' }}</i>
      </div>
      <div class="record-stat">
        <span class="record-stat__icon green"
          ><el-icon><CircleCheck /></el-icon
        ></span>
        <div>
          <span>已获得回答</span><strong>{{ stats.replied }}<small>条</small></strong>
        </div>
        <i>含本地摘录</i>
      </div>
      <div class="record-stat">
        <span class="record-stat__icon orange"
          ><el-icon><User /></el-icon
        ></span>
        <div>
          <span>待补充事实</span><strong>{{ stats.pending }}<small>条</small></strong>
        </div>
        <i>本地规则提示</i>
      </div>
      <div class="record-stat">
        <span class="record-stat__icon purple"
          ><el-icon><Timer /></el-icon
        ></span>
        <div>
          <span>平均耗时</span><strong>{{ stats.avgMs }}<small>ms</small></strong>
        </div>
        <i>按本机记录计算</i>
      </div>
    </section>

    <div class="record-insight-strip">
      <div class="insight-icon">
        <el-icon><Opportunity /></el-icon>
      </div>
      <div>
        <strong>咨询洞察</strong>
        <span v-if="categoryStats.length"
          >最近咨询主要集中在「{{ categoryStats[0].label }}」，共 {{ categoryStats[0].count }} 条（占
          {{ categoryStats[0].percent }}%）。</span
        >
        <span v-else>还没有本机咨询记录；在 AI 普法 Agent 提问后，这里会按检索到的知识分类汇总。</span>
      </div>
      <div class="insight-tags">
        <span v-for="item in categoryStats" :key="item.label">{{ item.label }} {{ item.percent }}%</span>
      </div>
      <button type="button" @click="router.push('/knowledge')">
        查看相关知识 <el-icon><Right /></el-icon>
      </button>
    </div>

    <div class="toolbar">
      <div class="toolbar__left">
        <el-input v-model="keyword" placeholder="搜索咨询标题、编号或问题" clearable style="width: 240px">
          <template #prefix
            ><el-icon><Search /></el-icon
          ></template>
        </el-input>
        <el-select v-model="category" style="width: 160px">
          <el-option v-for="item in categories" :key="item" :label="item" :value="item" />
        </el-select>
        <el-select v-model="status" style="width: 120px">
          <el-option v-for="item in statuses" :key="item" :label="item" :value="item" />
        </el-select>
      </div>
      <div class="toolbar__right">
        <span class="result-count"
          >筛选结果 <b>{{ filtered.length }}</b> 条（本机 {{ stats.total }} · 示例 {{ stats.demos }}）</span
        >
        <button type="button" class="reset-btn" @click="resetFilters">
          <el-icon><RefreshLeft /></el-icon> 重置
        </button>
      </div>
    </div>

    <section class="panel data-card records-table">
      <el-table :data="paged" style="width: 100%" size="small">
        <el-table-column type="selection" width="42" />
        <el-table-column label="咨询标题" min-width="250">
          <template #default="{ row }">
            <div class="consult-title-cell">
              <span class="consult-icon" :class="row.risk === '高风险' ? 'red' : 'green'"
                ><el-icon><ChatLineRound /></el-icon
              ></span>
              <div>
                <strong>{{ row.title }} <span v-if="row.demo" class="tag orange demo-tag">示例</span></strong>
                <small
                  >{{ row.id }} · {{ row.demo ? `${row.rounds} 轮对话` : `${row.sources?.length || 0} 条来源` }}</small
                >
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="time" label="咨询时间" width="155" />
        <el-table-column label="咨询分类" width="145">
          <template #default="{ row }"
            ><span
              class="tag"
              :class="row.category.includes('诈骗') ? 'red' : row.category.includes('兼职') ? 'green' : 'blue'"
              >{{ row.category }}</span
            ></template
          >
        </el-table-column>
        <el-table-column label="Agent回复状态" width="130">
          <template #default="{ row }"
            ><span class="dot-tag" :class="statusTone[row.status]">{{ row.status }}</span></template
          >
        </el-table-column>
        <el-table-column label="回答方式" width="150">
          <template #default="{ row }"
            ><span class="tag" :class="row.demo ? 'orange' : 'blue'">{{ modeText(row) }}</span></template
          >
        </el-table-column>
        <el-table-column label="耗时" width="90">
          <template #default="{ row }">{{ durationText(row) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="196" align="right" fixed="right">
          <template #default="{ row }">
            <div class="consult-actions">
              <button type="button" class="view-detail-btn" @click="openDetail(row)">查看</button>
              <button v-if="!row.demo" type="button" class="text-action" @click="resumeRecord(row)">追问</button>
              <button v-if="!row.demo" type="button" class="text-action danger" @click="deleteRecord(row)">删除</button>
            </div>
          </template>
        </el-table-column>
      </el-table>
      <div class="table-pagination">
        <span
          >共 {{ filtered.length }} 条（本机 {{ stats.total }} · 示例
          {{ stats.demos }}），本机记录保存在当前浏览器</span
        >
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

    <div class="record-bottom">
      <section class="panel quick-access">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>相关服务入口</h3>
            </div>
            <p>从一次咨询延伸到完整解决方案</p>
          </div>
        </div>
        <div class="quick-service-grid">
          <button type="button" @click="router.push('/agent')">
            <span class="blue"
              ><el-icon><ChatDotRound /></el-icon
            ></span>
            <div><strong>继续咨询</strong><small>向 Agent 补充问题</small></div>
            <el-icon><Right /></el-icon>
          </button>
          <button type="button" @click="router.push('/document')">
            <span class="green"
              ><el-icon><Document /></el-icon
            ></span>
            <div><strong>生成维权文书</strong><small>把咨询结论变为正式文书</small></div>
            <el-icon><Right /></el-icon>
          </button>
          <button type="button" @click="router.push('/contract')">
            <span class="orange"
              ><el-icon><DocumentChecked /></el-icon
            ></span>
            <div><strong>审查相关合同</strong><small>识别条款风险与修改点</small></div>
            <el-icon><Right /></el-icon>
          </button>
        </div>
      </section>
      <section class="panel privacy-panel">
        <div class="privacy-shield">
          <el-icon><Lock /></el-icon>
        </div>
        <div>
          <strong>咨询记录本地保存说明</strong>
          <p>
            本机咨询记录只写入当前浏览器
            localStorage，不上传服务器，也未做加密处理；请勿在共享电脑保留敏感信息，清除站点数据后会丢失。
          </p>
        </div>
        <span class="tag green"
          ><el-icon><CircleCheck /></el-icon> 本地保存</span
        >
      </section>
    </div>

    <el-dialog v-model="detailVisible" title="咨询详情回看" width="740px">
      <div v-if="selectedRecord" class="consult-detail">
        <div class="consult-detail__head">
          <div class="consult-detail__icon">
            <el-icon><ChatDotRound /></el-icon>
          </div>
          <div>
            <h3>{{ selectedRecord.title }} <span v-if="selectedRecord.demo" class="tag orange demo-tag">示例</span></h3>
            <p>{{ selectedRecord.id }} · {{ selectedRecord.time }} · {{ selectedRecord.category }}</p>
          </div>
          <span class="dot-tag" :class="statusTone[selectedRecord.status]">{{ selectedRecord.status }}</span>
        </div>
        <div class="consult-timeline">
          <template v-if="selectedRecord.demo">
            <div class="timeline-item">
              <span class="timeline-node"></span>
              <div>
                <strong>示例记录</strong>
                <p>
                  该条目仅用于展示咨询列表的字段结构，没有保存当轮问题、回答正文与来源。请前往 AI 普法 Agent
                  提问，生成真实的本机咨询记录。
                </p>
              </div>
            </div>
          </template>
          <template v-else>
            <div class="timeline-item">
              <span class="timeline-node"></span>
              <div>
                <strong>我发起咨询</strong>
                <p>{{ selectedRecord.query }}</p>
                <small>{{ selectedRecord.time }}</small>
              </div>
            </div>
            <div class="timeline-item agent">
              <span class="timeline-node"></span>
              <div>
                <strong>法小佑 · {{ consultationModeLabel(selectedRecord.generationMode) }}</strong>
                <p class="consult-answer">{{ selectedRecord.answer }}</p>
                <div v-if="selectedRecord.warning" class="consult-warning">
                  <el-icon><Warning /></el-icon> {{ selectedRecord.warning }}
                </div>
                <div v-if="selectedRecord.citations?.length" class="timeline-citations">
                  <span v-for="citation in selectedRecord.citations" :key="citation">{{ citation }}</span>
                </div>
                <div v-if="selectedRecord.sources?.length" class="consult-sources">
                  <small
                    >检索来源：{{
                      selectedRecord.sources
                        .map((item) => `${item.title}${item.meta ? `（${item.meta}）` : ''}`)
                        .join('；')
                    }}</small
                  >
                </div>
                <div class="conclusion-box">
                  <span>
                    <el-icon><CircleCheckFilled /></el-icon>
                    实际耗时：检索 {{ selectedRecord.retrievalMs }} ms · 生成 {{ selectedRecord.generationMs }} ms ·
                    总计 {{ selectedRecord.durationMs }} ms
                  </span>
                  <button type="button" @click="exportDetail(selectedRecord)">导出结论</button>
                </div>
                <small>{{ selectedRecord.time }}</small>
              </div>
            </div>
          </template>
        </div>
        <div class="consult-detail__foot">
          <span
            ><el-icon><Cpu /></el-icon>
            {{
              selectedRecord.demo
                ? '演示数据 · 未保存正文'
                : `本机保存 · ${consultationModeLabel(selectedRecord.generationMode)}`
            }}</span
          >
          <button v-if="selectedRecord.demo" type="button" @click="router.push('/agent')">
            去 Agent 新提问 <el-icon><Right /></el-icon>
          </button>
          <button v-else type="button" @click="resumeRecord(selectedRecord)">
            载入继续追问 <el-icon><Right /></el-icon>
          </button>
        </div>
      </div>
      <template #footer>
        <el-button size="small" @click="detailVisible = false">关闭</el-button>
        <el-button v-if="selectedRecord && !selectedRecord.demo" size="small" @click="resumeRecord(selectedRecord)"
          >载入继续追问</el-button
        >
        <el-button size="small" type="primary" :disabled="selectedRecord?.demo" @click="exportDetail(selectedRecord)"
          >导出本次结论</el-button
        >
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.header-soft-btn {
  height: 35px;
  color: var(--ink-soft);
  font-size: var(--text-label);
  border-color: var(--line-dark);
}

.new-consult-btn {
  height: 35px;
  font-size: var(--text-label);
  background: var(--primary);
  border-color: var(--primary);
}

.record-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.record-stat {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 9px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
}

.record-stat__icon {
  display: grid;
  width: 33px;
  height: 33px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 9px;
}

.record-stat > div {
  display: flex;
  flex-direction: column;
}

.record-stat div span {
  color: var(--muted-light);
  font-size: var(--text-small);
}

.record-stat strong {
  margin-top: 2px;
  color: #23382c;
  font-size: var(--text-metric);
  line-height: 1;
}

.record-stat strong small {
  margin-left: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-weight: 400;
}

.record-stat > i {
  margin-left: auto;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
}

.record-insight-strip {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 12px;
  padding: 9px 13px;
  background: linear-gradient(90deg, #f4fbf7, #fff);
  border: 1px solid #e2f0e8;
  border-radius: 8px;
}

.insight-icon {
  display: grid;
  width: 27px;
  height: 27px;
  place-items: center;
  color: #c98e1e;
  background: var(--orange-soft);
  border-radius: 7px;
}

.record-insight-strip > div:nth-child(2) {
  display: flex;
  flex-direction: column;
}

.record-insight-strip strong {
  color: #40564a;
  font-size: var(--text-body);
}

.record-insight-strip span {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.insight-tags {
  display: flex;
  gap: 5px;
  margin-left: auto;
}

.insight-tags span {
  padding: 4px 6px;
  color: #6d7e74;
  font-size: var(--text-caption);
  background: #fff;
  border: 1px solid #e8eeea;
  border-radius: 4px;
}

.record-insight-strip > button {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: 8px;
  padding: 0;
  color: var(--primary);
  font-size: var(--text-caption);
  background: none;
  border: 0;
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

.records-table {
  margin-bottom: 13px;
}

.consult-title-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.consult-icon {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 7px;
}

.consult-icon.red {
  color: var(--red);
  background: var(--red-soft);
}

.consult-title-cell > div {
  display: flex;
  flex-direction: column;
}

.consult-title-cell strong {
  color: #3d5145;
  font-size: var(--text-label);
  font-weight: 500;
}

.consult-title-cell small {
  margin-top: 3px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.risk-text {
  padding: 2px 5px;
  font-size: var(--text-caption);
  border-radius: 3px;
}

.risk-text.high {
  color: var(--red);
  background: var(--red-soft);
}
.risk-text.medium {
  color: #bd810b;
  background: var(--orange-soft);
}
.risk-text.low {
  color: #118b5e;
  background: var(--primary-soft);
}

.view-detail-btn {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-left: auto;
  padding: 6px 2px;
  color: var(--primary-deep);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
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

.table-pagination :deep(.el-pagination) {
  --el-pagination-hover-color: var(--primary);
}

.table-pagination :deep(.el-pager li.is-active) {
  background: var(--primary);
}

.record-bottom {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(280px, 0.55fr);
  gap: 13px;
}

.quick-service-grid {
  display: flex;
  gap: 7px;
  padding: 10px 15px 15px;
}

.quick-service-grid button {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 7px;
  padding: 9px;
  text-align: left;
  background: #fbfcfb;
  border: 1px solid #edf1ef;
  border-radius: 7px;
  cursor: pointer;
}

.quick-service-grid button:hover {
  border-color: #cde6da;
}

.quick-service-grid button > span {
  display: grid;
  width: 27px;
  height: 27px;
  place-items: center;
  border-radius: 7px;
}

.quick-service-grid button > span.blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.quick-service-grid button > span.green {
  color: var(--primary);
  background: var(--primary-soft);
}
.quick-service-grid button > span.orange {
  color: var(--orange);
  background: var(--orange-soft);
}

.quick-service-grid button > div {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.quick-service-grid strong {
  color: #52645a;
  font-size: var(--text-label);
}

.quick-service-grid small {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.quick-service-grid button > .el-icon {
  color: var(--muted-light);
  font-size: var(--text-small);
}

.privacy-panel {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 15px;
}

.privacy-shield {
  display: grid;
  width: 35px;
  height: 35px;
  place-items: center;
  color: var(--primary);
  font-size: 17px;
  background: var(--primary-soft);
  border-radius: 9px;
}

.privacy-panel > div:nth-child(2) {
  flex: 1;
}

.privacy-panel strong {
  color: #44584c;
  font-size: var(--text-body);
}

.privacy-panel p {
  margin: 3px 0 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  line-height: 1.5;
}

.privacy-panel .tag {
  display: flex;
  align-items: center;
  gap: 2px;
  white-space: nowrap;
}

.consult-detail__head {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--line);
}

.consult-detail__icon {
  display: grid;
  width: 36px;
  height: 36px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 9px;
}

.consult-detail__head > div:nth-child(2) {
  flex: 1;
}

.consult-detail__head h3 {
  margin: 0;
  color: #31483a;
  font-size: var(--text-reading);
}

.consult-detail__head p {
  margin: 3px 0 0;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.consult-timeline {
  max-height: 410px;
  padding: 14px 4px 4px;
  overflow-y: auto;
}

.timeline-item {
  position: relative;
  display: flex;
  gap: 10px;
  padding: 0 0 13px 4px;
}

.timeline-node {
  position: relative;
  flex: 0 0 8px;
  width: 8px;
  height: 8px;
  margin-top: 5px;
  background: #9eaca4;
  border: 2px solid #fff;
  border-radius: 50%;
  box-shadow: 0 0 0 1px #dbe5df;
}

.timeline-item.agent .timeline-node {
  background: var(--primary);
  box-shadow: 0 0 0 1px #b8dfcb;
}

.timeline-item:not(:last-child)::before {
  position: absolute;
  top: 13px;
  bottom: 0;
  left: 7px;
  width: 1px;
  content: '';
  background: #e4ebe7;
}

.timeline-item > div {
  flex: 1;
  padding: 9px 11px;
  background: #fbfcfb;
  border: 1px solid #edf1ef;
  border-radius: 7px;
}

.timeline-item.agent > div {
  background: #f6fcf9;
  border-color: #e2f0e8;
}

.timeline-item strong {
  color: #41554a;
  font-size: var(--text-small);
}

.timeline-item p {
  margin: 4px 0;
  color: #6e7e75;
  font-size: var(--text-label);
  line-height: 1.7;
}

.timeline-item small {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.timeline-citations {
  display: flex;
  gap: 5px;
  margin: 5px 0;
}

.timeline-citations span {
  padding: 3px 6px;
  color: #2d8965;
  font-size: var(--text-caption);
  background: #e9f8f1;
  border-radius: 3px;
}

.conclusion-box {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 6px 0;
  padding: 7px 8px;
  color: #3e7c5f;
  font-size: var(--text-label);
  background: #fff;
  border: 1px solid #dcece3;
  border-radius: 4px;
}

.conclusion-box span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.conclusion-box button {
  padding: 0;
  color: var(--primary);
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

.consult-detail__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 11px;
  color: #9be0bf;
  font-size: var(--text-caption);
  background: #193b2d;
  border-radius: 7px;
}

.consult-detail__foot span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.consult-detail__foot button {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  color: #fff;
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

@media (max-width: 1000px) {
  .record-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .record-bottom {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 800px) {
  .record-insight-strip {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .insight-tags {
    margin-left: 36px;
  }

  .quick-service-grid {
    flex-direction: column;
  }
}

.insight-tags,
.record-insight-strip,
.consult-detail__head,
.timeline-citations,
.conclusion-box,
.consult-detail__foot {
  flex-wrap: wrap;
  row-gap: 8px;
}
@media (max-width: 700px) {
  .privacy-panel {
    flex-wrap: wrap;
  }
  .insight-tags {
    margin-left: 0;
  }
}
@media (max-width: 520px) {
  .record-stat {
    padding: 12px;
    gap: 6px;
    align-content: flex-start;
  }
  .record-stat > :last-child {
    width: 100%;
    margin-left: 0;
  }
}

.demo-tag {
  margin-left: 2px;
  vertical-align: 1px;
}

.consult-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 8px;
}

.consult-answer {
  max-height: 320px;
  overflow-y: auto;
  white-space: pre-wrap;
  line-height: 1.85;
}

.consult-warning {
  display: flex;
  gap: 4px;
  margin: 8px 0;
  padding: 7px 9px;
  color: #8a6a1f;
  font-size: var(--text-small);
  line-height: 1.6;
  background: #fffaf0;
  border: 1px solid #f1e2c2;
  border-radius: 6px;
}

.consult-sources {
  margin-top: 6px;
  color: var(--muted-light);
  line-height: 1.7;
}
</style>
