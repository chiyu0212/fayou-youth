<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { documentHistory as seedRecords } from '../data/mock'
import { downloadDocx, downloadHtml, downloadText } from '../utils/download'
import { documentStore } from '../utils/documentStore'

interface DocumentRecord {
  id: string
  name: string
  type: string
  content?: string
  time: string
  updatedAt?: string
  status: string
  version: string
  template?: string
  demo?: boolean
  [key: string]: unknown
}

const router = useRouter()
// 示例记录只展示字段结构，不保存正文，也不参与本机持久化。
const demoRecords = seedRecords.map((item) => ({ ...item, demo: true })) as DocumentRecord[]
const userRecords = ref<DocumentRecord[]>(documentStore.list() as DocumentRecord[])
const storagePersistent = ref(documentStore.isPersistent())
const keyword = ref('')
const typeFilter = ref('全部类型')
const statusFilter = ref('全部状态')
const page = ref(1)
const pageSize = 6
const previewVisible = ref(false)
const selectedRecord = ref<DocumentRecord | null>(null)

const records = computed<DocumentRecord[]>(() => [...userRecords.value, ...demoRecords])
const types = computed(() => ['全部类型', ...new Set(records.value.map((item) => item.type))])
const statuses = ['全部状态', '已生成', '已下载', '草稿', '已归档']
const statusTone: Record<string, string> = { 已生成: 'green', 已下载: 'blue', 草稿: 'orange', 已归档: 'purple' }

const filtered = computed(() =>
  records.value.filter((record) => {
    const term = keyword.value.trim().toLowerCase()
    const matchTerm = !term || [record.name, record.id, record.type].join(' ').toLowerCase().includes(term)
    const matchType = typeFilter.value === '全部类型' || record.type === typeFilter.value
    const matchStatus = statusFilter.value === '全部状态' || record.status === statusFilter.value
    return matchTerm && matchType && matchStatus
  })
)

const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize, page.value * pageSize))

watch([keyword, typeFilter, statusFilter], () => {
  page.value = 1
})
watch(
  () => filtered.value.length,
  (count) => {
    page.value = Math.min(page.value, Math.max(1, Math.ceil(count / pageSize)))
  }
)

const typeStats = computed(() => {
  const counts: Record<string, number> = {}
  records.value.forEach((record) => {
    counts[record.type] = (counts[record.type] || 0) + 1
  })
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
})

const stats = computed(() => ({
  total: userRecords.value.length,
  downloaded: userRecords.value.filter((item) => item.status === '已下载').length,
  drafts: userRecords.value.filter((item) => item.status === '草稿').length,
  demos: demoRecords.length
}))

function refreshRecords() {
  userRecords.value = documentStore.list() as DocumentRecord[]
  storagePersistent.value = documentStore.isPersistent()
}

function resetFilters() {
  keyword.value = ''
  typeFilter.value = '全部类型'
  statusFilter.value = '全部状态'
  page.value = 1
}

function recordContent(record: DocumentRecord): string {
  if (record.demo) {
    return `【示例记录】\n本记录仅用于展示文书列表字段，未保存文书正文。\n\n文书名称：${record.name}\n文件编号：${record.id}\n文书类型：${record.type}\n生成时间：${record.time}\n版本：${record.version}`
  }
  return record.content || '该记录没有保存正文。'
}

function openPreview(record: DocumentRecord) {
  selectedRecord.value = record
  previewVisible.value = true
}

function exportRecord(record: DocumentRecord, format: 'html' | 'docx') {
  if (record.demo) {
    ElMessage.warning('示例记录未保存正文，不能导出')
    return
  }
  if (!record.content) {
    ElMessage.warning('该记录没有保存正文，不能导出')
    return
  }
  if (format === 'docx') {
    downloadDocx(record.name, record.content, `${record.name}-${record.id}.docx`)
  } else {
    downloadHtml(record.content, `${record.name}-${record.id}.html`, record.name)
  }
  const result = documentStore.markStatus(record.id, '已下载')
  userRecords.value = result.records
  storagePersistent.value = result.persisted
  if (selectedRecord.value?.id === record.id)
    selectedRecord.value = userRecords.value.find((item) => item.id === record.id) || record
  ElMessage.success(format === 'docx' ? '已导出 Word（.docx）文件' : '已导出可打印的 HTML 文件')
}

function downloadRecord(record: DocumentRecord) {
  exportRecord(record, 'html')
}

function downloadRecordWord(record: DocumentRecord) {
  exportRecord(record, 'docx')
}

function editRecord(record: DocumentRecord) {
  if (record.demo) {
    ElMessage.info('示例记录没有保存正文，不能继续编辑')
    return
  }
  previewVisible.value = false
  router.push({ path: '/document', query: { record: record.id } })
}

async function deleteRecord(record: DocumentRecord) {
  if (record.demo) {
    ElMessage.info('示例记录仅用于界面演示，不能删除')
    return
  }
  try {
    await ElMessageBox.confirm(`确定删除“${record.name}”吗？删除后不可恢复。`, '删除文书记录', {
      type: 'warning',
      confirmButtonText: '确认删除',
      cancelButtonText: '取消'
    })
    const result = documentStore.remove(record.id)
    userRecords.value = result.records
    storagePersistent.value = result.persisted
    ElMessage.success(result.persisted ? '本机文书记录已删除' : '当前会话记录已删除（本机存储不可用）')
  } catch {
    // 取消删除
  }
}

function refreshList() {
  refreshRecords()
  ElMessage.success('已重新读取当前浏览器的本机记录')
}

function exportList() {
  const lines = records.value.map((item) =>
    [item.id, item.demo ? '示例' : '本机', item.name, item.type, item.time, item.status].join(' | ')
  )
  downloadText(
    `法佑青年 · 文书清单\n导出时间：${new Date().toLocaleString('zh-CN', { hour12: false })}\n\n${lines.join('\n')}`,
    '法佑青年-文书清单.txt'
  )
  ElMessage.success('已导出当前文书清单')
}
</script>

<template>
  <div class="doc-records-page">
    <PageHeader
      title="文书生成记录"
      :subtitle="
        storagePersistent
          ? '查看保存于当前浏览器的文书，可预览、下载、继续编辑或删除；示例记录仅用于界面演示'
          : '当前浏览器本地存储不可用，记录仅在本次页面会话保留；示例记录仅用于界面演示'
      "
      @refresh="refreshList"
    >
      <template #extra>
        <el-button plain size="small" class="header-soft-btn" @click="exportList">
          <el-icon><FolderOpened /></el-icon> 导出清单
        </el-button>
        <el-button type="primary" size="small" class="new-doc-btn" @click="router.push('/document')">
          <el-icon><Plus /></el-icon> 新建文书
        </el-button>
      </template>
    </PageHeader>

    <section class="doc-record-stats">
      <div class="doc-record-stat">
        <div class="stat-top">
          <span>本机保存</span
          ><i
            ><el-icon><Document /></el-icon
          ></i>
        </div>
        <strong>{{ stats.total }}</strong>
        <div class="stat-foot">
          <span>{{ storagePersistent ? '仅存于当前浏览器' : '仅本次页面会话' }}</span><em>本机</em>
        </div>
      </div>
      <div class="doc-record-stat">
        <div class="stat-top">
          <span>已下载使用</span
          ><i
            ><el-icon><Download /></el-icon
          ></i>
        </div>
        <strong>{{ stats.downloaded }}</strong>
        <div class="stat-foot"><span>HTML / Word 均可导出</span><em>本机</em></div>
      </div>
      <div class="doc-record-stat">
        <div class="stat-top">
          <span>草稿待完善</span
          ><i
            ><el-icon><EditPen /></el-icon
          ></i>
        </div>
        <strong>{{ stats.drafts }}</strong>
        <div class="stat-foot"><span>保存为草稿后计入</span><em class="orange-text">待处理</em></div>
      </div>
      <div class="doc-record-stat">
        <div class="stat-top">
          <span>示例记录</span
          ><i
            ><el-icon><MagicStick /></el-icon
          ></i>
        </div>
        <strong>{{ stats.demos }}</strong>
        <div class="stat-foot"><span>仅展示字段，无正文</span><em>示例</em></div>
      </div>
    </section>

    <div class="toolbar">
      <div class="toolbar__left">
        <el-input v-model="keyword" placeholder="搜索文书名称或编号" clearable style="width: 250px">
          <template #prefix
            ><el-icon><Search /></el-icon
          ></template>
        </el-input>
        <el-select v-model="typeFilter" style="width: 150px">
          <el-option v-for="item in types" :key="item" :label="item" :value="item" />
        </el-select>
        <el-select v-model="statusFilter" style="width: 120px">
          <el-option v-for="item in statuses" :key="item" :label="item" :value="item" />
        </el-select>
      </div>
      <div class="toolbar__right">
        <span class="result-count"
          >共 <b>{{ filtered.length }}</b> 份文书</span
        >
        <button type="button" class="reset-btn" @click="resetFilters">
          <el-icon><RefreshLeft /></el-icon> 重置
        </button>
      </div>
    </div>

    <section class="panel data-card doc-table-card">
      <div class="table-title">
        <div>
          <div class="panel-head__title">
            <span class="panel-head__accent"></span>
            <h3>全部文书</h3>
          </div>
          <p>本机保存 {{ userRecords.length }} 份 · 当前筛选结果 {{ filtered.length }} 份</p>
        </div>
        <div class="table-title__filters">
          <span><i class="dot green"></i>当前列表 {{ filtered.length }}</span>
          <span><i class="dot orange"></i>草稿 {{ records.filter((item) => item.status === '草稿').length }}</span>
        </div>
      </div>
      <el-table :data="paged" style="width: 100%" size="small">
        <el-table-column type="selection" width="42" />
        <el-table-column label="文书名称" min-width="260">
          <template #default="{ row }">
            <div class="doc-name">
              <span class="doc-file"
                ><el-icon><Document /></el-icon
              ></span>
              <div>
                <strong>{{ row.name }} <span v-if="row.demo" class="tag orange demo-tag">示例</span></strong
                ><small>{{ row.id }} · {{ row.version }}</small>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="type" label="文书类型" width="135" />
        <el-table-column prop="time" label="生成时间" width="165" />
        <el-table-column label="状态" width="95">
          <template #default="{ row }"
            ><span class="dot-tag" :class="statusTone[row.status] || row.statusTone">{{ row.status }}</span></template
          >
        </el-table-column>
        <el-table-column label="文件格式" width="100">
          <template #default><span class="file-format">HTML / Word</span></template>
        </el-table-column>
        <el-table-column label="操作" width="186" align="right" fixed="right">
          <template #default="{ row }">
            <div class="row-actions">
              <button type="button" class="text-action" @click="openPreview(row)">查看</button>
              <button type="button" class="text-action" @click="downloadRecord(row)">HTML</button>
              <button type="button" class="text-action" @click="downloadRecordWord(row)">Word</button>
              <button type="button" class="text-action danger" @click="deleteRecord(row)">删除</button>
            </div>
          </template>
        </el-table-column>
      </el-table>
      <div class="table-pagination">
        <span>本机保存 {{ stats.total }} 份 · 已下载 {{ stats.downloaded }} 份 · 草稿 {{ stats.drafts }} 份</span>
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

    <div class="doc-bottom">
      <section class="panel type-ranking">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>常用文书类型</h3>
            </div>
            <p>根据当前列表中的文书类型统计</p>
          </div>
          <el-button text size="small" @click="router.push('/document')">查看更多模板</el-button>
        </div>
        <div class="type-ranking-list">
          <div v-for="([type, count], index) in typeStats" :key="type" class="type-rank-item">
            <span class="rank-index" :class="`rank-${index + 1}`">{{ index + 1 }}</span>
            <div class="rank-copy">
              <div>
                <strong>{{ type }}</strong><span>{{ count }} 份</span>
              </div>
              <div class="rank-bar"><i :style="{ width: `${(count / (typeStats[0]?.[1] || 1)) * 100}%` }"></i></div>
            </div>
            <button type="button" @click="router.push('/document')">使用模板</button>
          </div>
        </div>
      </section>
      <section class="panel doc-tip">
        <div class="doc-tip__art">
          <el-icon><Reading /></el-icon>
          <span></span><span></span>
        </div>
        <div class="doc-tip__copy">
          <span class="tag green">文书小贴士</span>
          <h3>提交前，再核对一次事实与证据</h3>
          <p>
            文书中的时间、金额、主体名称应与证据材料保持一致。签名和日期需要手写，附件建议按“证据名称 +
            证明目的”进行编号。
          </p>
          <button type="button" @click="router.push('/knowledge')">
            查看普法知识 <el-icon><Right /></el-icon>
          </button>
        </div>
      </section>
    </div>

    <el-dialog v-model="previewVisible" title="文书预览" width="720px">
      <div v-if="selectedRecord" class="doc-preview-dialog">
        <div class="preview-head">
          <div class="preview-brand">
            <span>法</span>
            <div><strong>法佑青年 · 法律文书</strong><small>FAYOU YOUTH LEGAL DOCUMENT</small></div>
          </div>
          <span class="tag" :class="statusTone[selectedRecord.status] || 'green'"
            >{{ selectedRecord.status }}<template v-if="selectedRecord.demo"> · 示例</template></span
          >
        </div>
        <div class="preview-meta">
          <span>{{ selectedRecord.id }}</span>
          <span>{{ selectedRecord.time }}</span>
          <span>{{ selectedRecord.version }}</span>
        </div>
        <h2>{{ selectedRecord.name }}</h2>
        <div class="preview-body">{{ recordContent(selectedRecord) }}</div>
        <div class="preview-stamp">法佑青年<span>文书辅助专用章</span></div>
      </div>
      <template #footer>
        <el-button size="small" @click="previewVisible = false">关闭</el-button>
        <template v-if="selectedRecord && !selectedRecord.demo">
          <el-button size="small" @click="downloadRecord(selectedRecord)"
            ><el-icon><Download /></el-icon> 下载 HTML</el-button
          >
          <el-button size="small" @click="downloadRecordWord(selectedRecord)"
            ><el-icon><Document /></el-icon> 下载 Word</el-button
          >
          <el-button size="small" type="primary" @click="editRecord(selectedRecord)">继续编辑</el-button>
        </template>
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

.new-doc-btn {
  height: 35px;
  font-size: var(--text-label);
  background: var(--primary);
  border-color: var(--primary);
}

.doc-record-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 12px;
}

.doc-record-stat {
  padding: 13px 15px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
}

.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #7e8c84;
  font-size: var(--text-small);
}

.stat-top i {
  display: grid;
  width: 27px;
  height: 27px;
  place-items: center;
  color: var(--primary);
  font-style: normal;
  background: var(--primary-soft);
  border-radius: 7px;
}

.doc-record-stat > strong {
  display: block;
  margin-top: 7px;
  color: #243a2e;
  font-size: 22px;
  line-height: 1;
}

.doc-record-stat > strong small {
  margin-left: 2px;
  color: var(--muted-light);
  font-size: var(--text-small);
  font-weight: 400;
}

.stat-foot {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 7px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.stat-foot em {
  padding: 2px 4px;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
  background: var(--primary-soft);
  border-radius: 3px;
}

.stat-foot em.orange-text {
  color: var(--orange);
  background: var(--orange-soft);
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

.doc-table-card {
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

.table-title > div > p {
  margin: 3px 0 0 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.table-title__filters {
  display: flex;
  gap: 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.table-title__filters span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
}

.dot.green {
  background: var(--primary);
}
.dot.orange {
  background: var(--orange);
}

.doc-name {
  display: flex;
  align-items: center;
  gap: 8px;
}

.doc-file {
  display: grid;
  width: 28px;
  height: 31px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 5px;
}

.doc-name > div {
  display: flex;
  flex-direction: column;
}

.doc-name strong {
  color: #3c5044;
  font-size: var(--text-label);
  font-weight: 500;
}

.doc-name small {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.file-format {
  padding: 2px 5px;
  color: #63776b;
  font-size: var(--text-caption);
  background: #f4f7f5;
  border-radius: 3px;
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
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

.doc-bottom {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(320px, 0.8fr);
  gap: 13px;
}

.type-ranking-list {
  padding: 7px 16px 13px;
}

.type-rank-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 0;
  border-bottom: 1px solid #f0f3f1;
}

.type-rank-item:last-child {
  border-bottom: 0;
}

.rank-index {
  display: grid;
  width: 21px;
  height: 21px;
  place-items: center;
  color: var(--muted-light);
  font-family: Georgia, serif;
  font-size: var(--text-body);
  font-weight: 700;
  background: #f4f7f5;
  border-radius: 5px;
}

.rank-index.rank-1 {
  color: #b57b07;
  background: #fff7e6;
}
.rank-index.rank-2 {
  color: #60758f;
  background: #f1f5fa;
}
.rank-index.rank-3 {
  color: #9a7253;
  background: #fbf3ed;
}

.rank-copy {
  flex: 1;
}

.rank-copy > div:first-child {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.rank-copy strong {
  color: #4c6053;
  font-size: var(--text-label);
  font-weight: 500;
}

.rank-copy span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.rank-bar {
  height: 3px;
  margin-top: 5px;
  overflow: hidden;
  background: #edf2ef;
  border-radius: 3px;
}

.rank-bar i {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #7fd7b1, var(--primary));
  border-radius: 3px;
}

.type-rank-item > button {
  padding: 4px 7px;
  color: var(--primary);
  font-size: var(--text-caption);
  background: #f3faf6;
  border: 1px solid #deeee6;
  border-radius: 4px;
  cursor: pointer;
}

.doc-tip {
  position: relative;
  display: flex;
  gap: 13px;
  padding: 19px;
  overflow: hidden;
  background: linear-gradient(110deg, #f4fbf7, #fbfdfc 60%, #f0faf4);
  border-color: #dfeee6;
}

.doc-tip__art {
  position: relative;
  display: grid;
  flex: 0 0 78px;
  width: 78px;
  height: 92px;
  place-items: center;
  color: #3d8f6a;
  font-size: 32px;
  background: #fff;
  border: 1px solid #dfeee5;
  border-radius: 8px;
  box-shadow: 0 8px 18px rgba(31, 82, 56, 0.07);
  transform: rotate(-3deg);
}

.doc-tip__art::before {
  position: absolute;
  top: 17px;
  left: 12px;
  width: 25px;
  height: 3px;
  content: '';
  background: #d8eae0;
  border-radius: 2px;
  box-shadow:
    0 8px 0 #e5f0ea,
    0 16px 0 #e5f0ea,
    0 24px 0 #e5f0ea;
}

.doc-tip__art span {
  position: absolute;
  right: -10px;
  width: 22px;
  height: 22px;
  border: 1px solid #bfe5d2;
  border-radius: 50%;
}

.doc-tip__art span:first-of-type {
  top: -8px;
}
.doc-tip__art span:last-of-type {
  bottom: -11px;
  left: -12px;
}

.doc-tip__copy {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
}

.doc-tip__copy .tag {
  min-height: 1.5rem;
  padding: 0 5px;
  font-size: var(--text-caption);
}

.doc-tip__copy h3 {
  margin: 8px 0 4px;
  color: #2f4d3d;
  font-size: var(--text-reading);
  font-weight: 650;
}

.doc-tip__copy p {
  margin: 0;
  color: #7c8c83;
  font-size: var(--text-small);
  line-height: 1.7;
}

.doc-tip__copy button {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 8px;
  padding: 0;
  color: var(--primary);
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

.doc-preview-dialog {
  position: relative;
  max-height: 65vh;
  padding: 21px 28px;
  overflow-y: auto;
  background: #fff;
  border: 1px solid #e5ece8;
}

.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 10px;
  border-bottom: 2px solid #1a5f46;
}

.preview-brand {
  display: flex;
  align-items: center;
  gap: 7px;
}

.preview-brand > span {
  display: grid;
  width: 25px;
  height: 25px;
  place-items: center;
  color: #fff;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-body);
  background: #1a5f46;
  border-radius: 6px 6px 6px 2px;
}

.preview-brand div {
  display: flex;
  flex-direction: column;
}

.preview-brand strong {
  color: #28513e;
  font-size: var(--text-body);
}

.preview-brand small {
  color: var(--muted-light);
  font-size: var(--text-badge);
  letter-spacing: 0.5px;
}

.preview-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 7px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.doc-preview-dialog h2 {
  margin: 17px 0 16px;
  color: #1f3228;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: 21px;
  text-align: center;
  letter-spacing: 2px;
}

.preview-body {
  overflow-wrap: anywhere;
  color: #3e4e45;
  font-family: 'STSong', 'SimSun', serif;
  font-size: var(--text-body);
  line-height: 2;
  white-space: pre-line;
}

.preview-stamp {
  margin: 12px 10px 12px auto;
  display: flex;
  width: 6.5rem;
  height: 6.5rem;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: rgba(191, 54, 50, 0.62);
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-body);
  border: 2px solid rgba(191, 54, 50, 0.48);
  border-radius: 50%;
  transform: rotate(-13deg);
}

.preview-stamp span {
  margin-top: 2px;
  font-size: var(--text-badge);
}

@media (max-width: 1000px) {
  .doc-record-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .doc-bottom {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 700px) {
  .table-title {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
  }
}

.stat-foot,
.table-title__filters,
.preview-meta,
.preview-head {
  flex-wrap: wrap;
  gap: 6px;
}
@media (max-width: 600px) {
  .doc-tip__art {
    display: none;
  }
  .doc-preview-dialog {
    padding: 14px;
  }
}
</style>
