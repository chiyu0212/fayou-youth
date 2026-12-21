<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { userProfile } from '../data/mock'
import { downloadHtml } from '../utils/download'
import { documentStore, nextDocumentVersion } from '../utils/documentStore'

const templates = [
  {
    value: 'labor',
    title: '兼职劳务维权申请书',
    short: '劳务报酬 · 欠薪维权',
    icon: 'Suitcase',
    color: 'green',
    department: '劳动保障监察部门',
    request: '请求依法督促被申请人足额支付拖欠的兼职劳动报酬，并依法保障申请人的合法权益。',
    basis: '《中华人民共和国劳动法》第五十条、《中华人民共和国民法典》第五百七十九条'
  },
  {
    value: 'rent',
    title: '租房纠纷协商函',
    short: '押金退还 · 合同履行',
    icon: 'House',
    color: 'blue',
    department: '房屋出租方',
    request: '请求贵方在收到本函后三日内就押金退还及合同履行问题作出明确答复。',
    basis: '《中华人民共和国民法典》第七百零三条、第七百一十二条、第五百七十七条'
  },
  {
    value: 'network',
    title: '网络侵权投诉通知书',
    short: '肖像权 · 名誉权 · 版权',
    icon: 'Monitor',
    color: 'purple',
    department: '平台内容安全中心',
    request: '请求贵平台依法删除侵权内容、断开相关链接，并采取必要措施防止侵权内容继续传播。',
    basis: '《中华人民共和国民法典》第一千零一十九条、第一千零二十四条'
  },
  {
    value: 'defense',
    title: '简易答辩书',
    short: '民事纠纷 · 应诉答辩',
    icon: 'Document',
    color: 'orange',
    department: '人民法院',
    request: '请求贵院依法查明事实，驳回原告对答辩人的不实或不合理诉讼请求，依法维护答辩人的合法权益。',
    basis: '《中华人民共和国民事诉讼法》第六十七条、第一百二十八条'
  },
  {
    value: 'mediation',
    title: '人民调解申请书',
    short: '纠纷调解 · 协商解决',
    icon: 'Connection',
    color: 'cyan',
    department: '街道人民调解委员会',
    request: '请求人民调解委员会依法受理本申请，组织双方进行调解，促成纠纷妥善解决。',
    basis: '《中华人民共和国人民调解法》第十七条、第二十三条'
  }
]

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

const route = useRoute()
const router = useRouter()
const form = ref({
  template: 'labor',
  name: userProfile.realName,
  school: '明德大学法学院',
  phone: userProfile.phone,
  counterpart: '青禾奶茶店（大学城店）',
  eventDate: '2026-09-28',
  amount: '1008',
  request: '要求对方在 3 日内支付剩余两周兼职工资，并补齐相应的考勤及工作记录。',
  description:
    '本人于 2026 年 9 月 1 日至 9 月 28 日在青禾奶茶店兼职，双方口头约定时薪 18 元，每日工作约 6 小时。离职时店方以“试用期未通过”为由，拒绝支付 9 月 15 日至 9 月 28 日共计 1008 元工资。本人保存有微信排班记录、工作群聊天记录、工服照片及此前工资转账记录。'
})

const selectedTemplate = computed(() => templates.find((item) => item.value === form.value.template) || templates[0])
const documentTitle = ref(selectedTemplate.value.title)
const documentSubtitle = ref(selectedTemplate.value.short)
const documentText = ref('')
const generatedAt = ref(new Date().toLocaleString('zh-CN', { hour12: false }))
const previewVisible = ref(false)
const previewTitle = ref('')
const previewContent = ref('')
const history = ref(documentStore.list())
const storagePersistent = ref(documentStore.isPersistent())
const editingId = ref('')
const activeHistoryFilter = ref('全部')
const historyKeyword = ref('')
const editVisible = ref(false)
const editContent = ref('')

const filteredHistory = computed(() => {
  const keyword = historyKeyword.value.trim().toLowerCase()
  return history.value.filter((item) => {
    const statusMatch = activeHistoryFilter.value === '全部' || item.status === activeHistoryFilter.value
    const keywordMatch = !keyword || [item.name, item.id, item.type].join(' ').toLowerCase().includes(keyword)
    return statusMatch && keywordMatch
  })
})

onMounted(() => {
  const recordId = typeof route.query.record === 'string' ? route.query.record : ''
  if (!recordId) return
  const record = documentStore.get(recordId)
  if (!record) {
    ElMessage.warning('未在本机找到该文书，可能已被删除或保存在其他浏览器')
    return
  }
  editingId.value = record.id
  if (record.form) {
    form.value = {
      ...form.value,
      ...record.form,
      template: record.template || record.form.template || form.value.template
    }
  } else if (record.template) {
    form.value.template = record.template
  }
  documentTitle.value = record.name
  documentSubtitle.value = record.type
  documentText.value = record.content
  generatedAt.value = record.updatedAt || record.time
  ElMessage.success('已载入本机记录，修改后可再次保存')
})

function composeDocument() {
  const data = form.value
  const template = selectedTemplate.value
  const eventDate = data.eventDate || '____年__月__日'
  const amountText = data.amount ? `人民币 ${data.amount} 元` : '相应款项'
  const dateText = new Date().toLocaleDateString('zh-CN')

  if (template.value === 'labor') {
    return `申请人：${data.name}\n所在学校：${data.school}\n联系电话：${data.phone}\n被申请人：${data.counterpart}\n\n申请事项\n1. 请求依法督促被申请人支付拖欠的兼职劳动报酬 ${amountText}；\n2. 请求依法核查被申请人兼职用工及工资支付情况；\n3. 请求依法维护申请人的合法劳动权益。\n\n事实与理由\n申请人于 ${eventDate} 前后在被申请人处从事兼职工作。工作期间，申请人接受被申请人的排班管理，按约定时间到岗并完成相应工作任务，双方已实际履行用工关系。\n\n${data.description}\n\n申请人多次与被申请人沟通工资支付事宜，但对方至今未予足额支付。为维护自身合法权益，现依法提出申请，请予受理。\n\n具体请求\n${data.request}\n\n法律依据\n${template.basis}。\n\n此致\n${template.department}\n\n申请人：${data.name}\n日期：${dateText}\n\n附件：1. 微信排班及沟通记录；2. 工作群聊天记录；3. 工服/工作场景照片；4. 历史工资转账记录。`
  }

  if (template.value === 'rent') {
    return `致：${data.counterpart}\n\n关于房屋租赁合同履行及押金退还事宜的协商函\n\n本人${data.name}，系${data.school}学生。本人于 ${eventDate} 与贵方就房屋租赁事宜建立合同关系，现就合同履行中的相关问题函告如下：\n\n一、基本事实\n${data.description}\n\n二、本人主张\n${data.request}\n\n三、法律依据\n${template.basis}。出租人应当按照约定交付租赁物并保持其符合约定用途；承租人按照约定方法使用租赁物造成损耗的，不承担赔偿责任。\n\n四、协商请求\n请贵方于收到本函之日起三日内与本人联系，就上述事项提出明确处理方案。逾期未答复或协商不成的，本人将依法向有关部门投诉或向人民法院提起诉讼，以维护自身合法权益。\n\n联系电话：${data.phone}\n\n函告人：${data.name}\n日期：${dateText}`
  }

  if (template.value === 'network') {
    return `致：${data.counterpart}内容安全中心\n\n网络侵权投诉通知书\n\n投诉人：${data.name}\n所在学校：${data.school}\n联系电话：${data.phone}\n\n一、投诉事项\n本人发现贵平台存在涉嫌侵害本人合法权益的内容。相关发布账号、链接及侵权内容信息详见事实说明。现依据相关法律规定，向贵平台提出投诉。\n\n二、事实说明\n${data.description}\n\n三、具体请求\n1. ${data.request}\n2. 请贵平台依法保存相关发布记录，并在处理完成后向投诉人反馈结果；\n3. 对涉嫌违法的内容，建议依法向有关部门报告。\n\n四、权利依据\n${template.basis}。网络服务提供者接到权利人通知后，应及时采取删除、屏蔽、断开链接等必要措施。\n\n投诉人声明：本人保证上述投诉事实真实，愿承担因不实投诉产生的法律责任。\n\n投诉人：${data.name}\n日期：${dateText}\n附件：侵权页面截图、账号信息、发布时间及传播数据。`
  }

  if (template.value === 'defense') {
    return `答辩人：${data.name}\n所在学校：${data.school}\n联系电话：${data.phone}\n被答辩人：${data.counterpart}\n\n答辩事项\n答辩人因与${data.counterpart}相关民事纠纷一案，现依法提出答辩如下：\n\n一、关于案件事实\n${data.description}\n\n二、答辩意见\n1. 被答辩人主张的部分事实缺乏证据支持，答辩人不予认可；\n2. 被答辩人主张的金额及责任范围缺乏充分法律依据；\n3. ${data.request}\n\n三、法律依据\n${template.basis}。当事人对自己提出的主张，有责任提供证据。\n\n综上所述，请贵院在查明事实的基础上，依法公正审理并支持答辩人的合理意见。\n\n此致\n${template.department}\n\n答辩人：${data.name}\n日期：${dateText}`
  }

  return `申请人：${data.name}\n所在学校：${data.school}\n联系电话：${data.phone}\n被申请人：${data.counterpart}\n\n调解申请事项\n${template.request}\n\n纠纷基本情况\n${data.description}\n\n申请人的调解请求\n${data.request}\n\n法律依据\n${template.basis}。人民调解委员会调解民间纠纷，应当在当事人自愿、平等的基础上进行。\n\n申请人希望通过人民调解方式友好解决本次纠纷，愿意在合法、合理范围内进行协商。请贵会依法受理并组织调解。\n\n此致\n${template.department}\n\n申请人：${data.name}\n日期：${dateText}`
}

documentText.value = composeDocument()

function generateDocument() {
  if (!form.value.name || !form.value.description) {
    ElMessage.warning('请先填写申请人姓名和事件详细描述')
    return
  }
  documentTitle.value = selectedTemplate.value.title
  documentSubtitle.value = selectedTemplate.value.short
  documentText.value = composeDocument()
  generatedAt.value = new Date().toLocaleString('zh-CN', { hour12: false })
  ElMessage.success('已按所选模板生成文书，请核对内容')
}

function showPreview() {
  previewTitle.value = documentTitle.value
  previewContent.value = documentText.value
  previewVisible.value = true
}

function exportDocument(title: string, content: string) {
  downloadHtml(content, title + '.html', title)
  ElMessage.success('已导出可打印的 HTML 文件')
}

function saveToRecords() {
  if (!documentText.value.trim()) {
    ElMessage.warning('请先生成或编辑文书内容')
    return
  }
  const existing = editingId.value ? documentStore.get(editingId.value) : null
  const now = new Date().toLocaleString('zh-CN', { hour12: false })
  const record = {
    id: existing?.id || `WS${Date.now().toString(36).toUpperCase()}`,
    name: documentTitle.value || selectedTemplate.value.title,
    type: documentSubtitle.value,
    content: documentText.value,
    time: existing?.time || now,
    updatedAt: now,
    status: '已生成',
    version: existing ? nextDocumentVersion(existing.version) : 'V1.0',
    template: form.value.template,
    form: { ...form.value }
  }
  const result = documentStore.save(record)
  history.value = result.records
  editingId.value = record.id
  storagePersistent.value = result.persisted
  if (result.persisted) {
    ElMessage.success(existing ? `已更新本机记录（${record.version}）` : '已保存到本机记录，刷新后仍可查看')
  } else {
    ElMessage.warning('浏览器本地存储不可用，记录仅在本次页面会话保留')
  }
}

function openEditDocument() {
  if (!documentText.value.trim()) {
    ElMessage.warning('请先生成文书，再修改正文')
    return
  }
  editContent.value = documentText.value
  editVisible.value = true
}

function confirmEditDocument() {
  if (!editContent.value.trim()) {
    ElMessage.warning('文书正文不能为空')
    return
  }
  documentText.value = editContent.value
  generatedAt.value = new Date().toLocaleString('zh-CN', { hour12: false })
  editVisible.value = false
  ElMessage.success('正文已修改，请预览核对并保存到本机记录')
}

function openRecord(record: DocumentRecord) {
  if (!record.content) {
    ElMessage.warning('该记录没有保存正文')
    return
  }
  previewTitle.value = record.name
  previewContent.value = record.content
  previewVisible.value = true
}

function downloadRecord(record: DocumentRecord) {
  if (!record.content) {
    ElMessage.warning('该记录没有保存正文，不能导出')
    return
  }
  downloadHtml(record.content, `${record.name}-${record.id}.html`, record.name)
  const result = documentStore.markStatus(record.id, '已下载')
  history.value = result.records
  storagePersistent.value = result.persisted
  ElMessage.success('已导出可打印的 HTML 文件')
}

async function deleteRecord(record: DocumentRecord) {
  try {
    await ElMessageBox.confirm(`确定删除“${record.name}”吗？删除后不可恢复。`, '删除文书', {
      confirmButtonText: '确认删除',
      cancelButtonText: '取消',
      type: 'warning'
    })
    const result = documentStore.remove(record.id)
    history.value = result.records
    storagePersistent.value = result.persisted
    if (editingId.value === record.id) editingId.value = ''
    ElMessage.success(result.persisted ? '本机文书记录已删除' : '当前会话记录已删除（本机存储不可用）')
  } catch {
    // 用户取消删除
  }
}
</script>

<template>
  <div class="document-page">
    <PageHeader
      title="法律文书生成"
      subtitle="按模板在本机生成草稿，不调用大模型。请核对个人信息、事实和法律依据。"
      :show-refresh="false"
    >
      <template #extra>
        <el-button plain size="small" class="header-record-btn" @click="router.push('/document-records')">
          <el-icon><Files /></el-icon>
          本机记录 {{ history.length }}
        </el-button>
      </template>
    </PageHeader>

    <section class="document-stats">
      <div class="document-stat">
        <span class="document-stat__icon green"
          ><el-icon><DocumentAdd /></el-icon
        ></span>
        <div>
          <strong>{{ history.length }}</strong><span>本机记录</span>
        </div>
        <i>{{ storagePersistent ? '已持久化' : '仅本会话' }}</i>
      </div>
      <div class="document-stat">
        <span class="document-stat__icon blue"
          ><el-icon><MagicStick /></el-icon
        ></span>
        <div>
          <strong>{{ history.filter((item) => item.content).length }}</strong><span>含正文</span>
        </div>
        <i>可导出</i>
      </div>
      <div class="document-stat">
        <span class="document-stat__icon orange"
          ><el-icon><Timer /></el-icon
        ></span>
        <div>
          <strong>{{ history.filter((item) => item.status === '已下载').length }}</strong><span>已下载</span>
        </div>
        <i>HTML</i>
      </div>
      <div class="document-stat">
        <span class="document-stat__icon purple"
          ><el-icon><DocumentChecked /></el-icon
        ></span>
        <div>
          <strong>{{ templates.length }}</strong><span>可用文书模板</span>
        </div>
        <i>本地</i>
      </div>
    </section>

    <div class="document-workspace">
      <section class="panel form-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>文书信息填写</h3>
            </div>
            <p>选择模板，补充当事人信息和事件经过</p>
          </div>
          <span class="step-badge">STEP 01</span>
        </div>
        <div class="panel-body">
          <div class="template-selector">
            <label>选择文书模板</label>
            <el-select v-model="form.template" size="default" style="width: 100%">
              <el-option v-for="item in templates" :key="item.value" :label="item.title" :value="item.value">
                <div class="template-option">
                  <span class="template-option__icon" :class="item.color"
                    ><el-icon><component :is="item.icon" /></el-icon
                  ></span>
                  <span
                    ><strong>{{ item.title }}</strong
                    ><small>{{ item.short }}</small></span
                  >
                </div>
              </el-option>
            </el-select>
            <div class="selected-template-tip">
              <span class="template-tip__icon" :class="selectedTemplate.color"
                ><el-icon><component :is="selectedTemplate.icon" /></el-icon
              ></span>
              <div>
                <strong>{{ selectedTemplate.title }}</strong>
                <small>适用场景：{{ selectedTemplate.short }} · 受理主体：{{ selectedTemplate.department }}</small>
              </div>
              <span class="ai-ready"><i></i> 本地模板</span>
            </div>
          </div>

          <el-form :model="form" label-position="top" class="document-form">
            <div class="form-section-title"><span>01</span> 申请人信息</div>
            <div class="form-row">
              <el-form-item label="申请人姓名" required>
                <el-input v-model="form.name" placeholder="请输入真实姓名" />
              </el-form-item>
              <el-form-item label="所在学校 / 院系">
                <el-input v-model="form.school" placeholder="例如：明德大学法学院" />
              </el-form-item>
            </div>
            <div class="form-row">
              <el-form-item label="联系电话">
                <el-input v-model="form.phone" placeholder="请输入有效联系方式" />
              </el-form-item>
              <el-form-item label="对方名称 / 单位">
                <el-input v-model="form.counterpart" placeholder="请输入对方姓名或单位名称" />
              </el-form-item>
            </div>

            <div class="form-section-title"><span>02</span> 事件信息</div>
            <div class="form-row">
              <el-form-item label="事件发生日期">
                <el-date-picker
                  v-model="form.eventDate"
                  type="date"
                  value-format="YYYY-MM-DD"
                  placeholder="选择日期"
                  style="width: 100%"
                />
              </el-form-item>
              <el-form-item label="涉及金额（元）">
                <el-input v-model="form.amount" placeholder="如无金额可留空">
                  <template #prefix><span class="rmb">¥</span></template>
                </el-input>
              </el-form-item>
            </div>
            <el-form-item label="诉求 / 希望达到的结果">
              <el-input
                v-model="form.request"
                type="textarea"
                :rows="2"
                placeholder="请简要说明希望对方承担的责任或采取的行动"
              />
            </el-form-item>
            <el-form-item label="事件详细描述" required>
              <el-input
                v-model="form.description"
                type="textarea"
                :rows="5"
                maxlength="1000"
                show-word-limit
                placeholder="请按时间顺序描述事件经过，包括约定内容、履行情况、争议焦点和相关证据..."
              />
            </el-form-item>
          </el-form>

          <div class="privacy-tip">
            <el-icon><Lock /></el-icon>
            <span>当事人信息仅用于本地文书生成，演示环境不会上传至外部服务器。</span>
          </div>

          <el-button type="primary" class="generate-button" @click="generateDocument">
            <el-icon><MagicStick /></el-icon>
            按模板生成文书
          </el-button>
        </div>
      </section>

      <section class="panel preview-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>生成预览</h3>
            </div>
            <p>修改表单后，请重新生成预览</p>
          </div>
          <div class="preview-actions">
            <button type="button" @click="openEditDocument">
              <el-icon><EditPen /></el-icon> 编辑正文
            </button>
            <button type="button" @click="showPreview">
              <el-icon><FullScreen /></el-icon> 预览
            </button>
            <button type="button" @click="exportDocument(documentTitle, documentText)">
              <el-icon><Download /></el-icon> 导出 HTML
            </button>
            <button type="button" class="primary" @click="saveToRecords">
              <el-icon><FolderAdd /></el-icon> {{ editingId ? '更新保存' : '保存' }}
            </button>
          </div>
        </div>
        <div class="preview-canvas">
          <article class="paper-preview">
            <div class="paper-watermark">法佑青年</div>
            <header class="paper-header">
              <div class="paper-logo"><span>法</span></div>
              <div><strong>法佑青年 · 法律文书服务中心</strong><small>FAYOU YOUTH LEGAL DOCUMENT CENTER</small></div>
              <em>本地模板</em>
            </header>
            <div class="paper-meta">
              <span>文书草稿 · 请核对</span>
              <span>生成时间：{{ generatedAt }}</span>
            </div>
            <h1>{{ documentTitle }}</h1>
            <div class="paper-subtitle">—— {{ documentSubtitle }} ——</div>
            <div class="paper-body">{{ documentText }}</div>
            <div class="paper-stamp">法佑青年<span>文书辅助专用章</span></div>
            <footer class="paper-footer">
              <span>本文书使用本地模板生成，仅供参考</span>
              <span>第 1 页 / 共 1 页</span>
            </footer>
          </article>
        </div>
      </section>
    </div>

    <section class="panel history-panel">
      <div class="panel-head history-head">
        <div>
          <div class="panel-head__title">
            <span class="panel-head__accent"></span>
            <h3>历史文书列表</h3>
          </div>
          <p>含示例记录，本次保存的正文仅在当前页面可用</p>
        </div>
        <div class="history-filters">
          <button
            v-for="item in ['全部', '已生成', '已下载', '草稿']"
            :key="item"
            type="button"
            class="filter-pill"
            :class="{ active: activeHistoryFilter === item }"
            @click="activeHistoryFilter = item"
          >
            {{ item }}
          </button>
          <el-input v-model="historyKeyword" placeholder="搜索文书名称" size="small" style="width: 180px" clearable>
            <template #prefix
              ><el-icon><Search /></el-icon
            ></template>
          </el-input>
        </div>
      </div>
      <div class="panel-body table-wrap">
        <el-table :data="filteredHistory" style="width: 100%" size="small">
          <el-table-column label="文书名称" min-width="215">
            <template #default="{ row }">
              <div class="document-name-cell">
                <span class="document-file-icon"
                  ><el-icon><Document /></el-icon
                ></span>
                <div>
                  <strong>{{ row.name }}</strong><small>{{ row.id }} · {{ row.version }}</small>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="type" label="文书类型" width="120" />
          <el-table-column prop="time" label="创建时间" width="165" />
          <el-table-column label="状态" width="90">
            <template #default="{ row }"
              ><span class="dot-tag" :class="row.statusTone">{{ row.status }}</span></template
            >
          </el-table-column>
          <el-table-column label="操作" width="190" align="right">
            <template #default="{ row }">
              <div class="row-actions">
                <button class="text-action" type="button" @click="openRecord(row)">查看</button>
                <button class="text-action" type="button" @click="downloadRecord(row)">下载</button>
                <button class="text-action danger" type="button" @click="deleteRecord(row)">删除</button>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </section>

    <el-dialog v-model="editVisible" title="编辑文书正文" width="760px" class="document-dialog">
      <p class="edit-document-tip">可直接修改下方正文。请核对当事人姓名、时间、金额和事实表述，确认无误后保存。</p>
      <el-input
        v-model="editContent"
        type="textarea"
        :rows="16"
        maxlength="20000"
        show-word-limit
        class="edit-document-input"
      />
      <template #footer>
        <el-button size="small" @click="editVisible = false">取消</el-button>
        <el-button size="small" type="primary" @click="confirmEditDocument">应用修改</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="previewVisible" title="法律文书预览" width="760px" class="document-dialog">
      <div class="dialog-document">
        <div class="dialog-document__head">
          <div><strong>法佑青年 · 法律文书服务中心</strong><span>本地模板 · 仅供普法参考</span></div>
          <span class="tag green">文书预览</span>
        </div>
        <h2>{{ previewTitle }}</h2>
        <div class="dialog-document__body">{{ previewContent }}</div>
      </div>
      <template #footer>
        <el-button size="small" @click="previewVisible = false">关闭</el-button>
        <el-button size="small" type="primary" @click="exportDocument(previewTitle, previewContent)"
          ><el-icon><Download /></el-icon> 导出 HTML</el-button
        >
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.edit-document-tip {
  margin: 0 0 10px;
  color: var(--ink-soft);
  font-size: var(--text-small);
  line-height: 1.7;
}

.edit-document-input :deep(textarea) {
  font-family: inherit;
  line-height: 1.8;
}

.header-record-btn {
  height: 35px;
  color: var(--primary);
  font-size: var(--text-label);
  border-color: #d4e9df;
}

.document-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.document-stat {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 11px;
}

.document-stat__icon {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border-radius: 9px;
}

.document-stat__icon.green {
  color: var(--primary);
  background: var(--primary-soft);
}
.document-stat__icon.blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.document-stat__icon.orange {
  color: var(--orange);
  background: var(--orange-soft);
}
.document-stat__icon.purple {
  color: var(--purple);
  background: var(--purple-soft);
}

.document-stat > div {
  display: flex;
  flex-direction: column;
}

.document-stat strong {
  color: var(--ink);
  font-size: var(--text-metric);
  line-height: 1;
}

.document-stat strong small {
  margin-left: 2px;
  color: var(--muted);
  font-size: var(--text-small);
  font-weight: 400;
}

.document-stat div span {
  margin-top: 4px;
  color: var(--muted);
  font-size: var(--text-small);
}

.document-stat > i {
  align-self: flex-start;
  margin-left: auto;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
}

.document-workspace {
  display: grid;
  grid-template-columns: minmax(440px, 0.9fr) minmax(0, 1.1fr);
  gap: 14px;
  margin-bottom: 14px;
}

.form-panel,
.preview-panel {
  min-height: 730px;
}

.step-badge {
  padding: 3px 7px;
  color: #7e8f86;
  font-size: var(--text-caption);
  letter-spacing: 0.8px;
  background: #f6f9f7;
  border: 1px solid #e9efeb;
  border-radius: 4px;
}

.template-selector > label {
  display: block;
  margin-bottom: 7px;
  color: var(--ink-soft);
  font-size: var(--text-label);
  font-weight: 500;
}

.template-selector :deep(.el-select__wrapper) {
  min-height: 38px;
}

.template-option {
  display: flex;
  align-items: center;
  gap: 7px;
}

.template-option__icon {
  display: grid;
  width: 20px;
  height: 20px;
  place-items: center;
  border-radius: 5px;
}

.template-option__icon.green {
  color: var(--primary);
  background: var(--primary-soft);
}
.template-option__icon.blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.template-option__icon.orange {
  color: var(--orange);
  background: var(--orange-soft);
}
.template-option__icon.purple {
  color: var(--purple);
  background: var(--purple-soft);
}
.template-option__icon.cyan {
  color: var(--cyan);
  background: var(--cyan-soft);
}

.template-option > span:last-child {
  display: flex;
  flex-direction: column;
}

.template-option strong {
  font-size: var(--text-label);
  font-weight: 500;
}

.template-option small {
  color: var(--muted-light);
  font-size: var(--text-small);
}

.selected-template-tip {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 9px;
  background: linear-gradient(90deg, #f6fcf9, #fbfdfc);
  border: 1px solid #e3f0e8;
  border-radius: 7px;
}

.template-tip__icon {
  display: grid;
  flex: 0 0 27px;
  width: 27px;
  height: 27px;
  place-items: center;
  color: var(--primary);
  background: #fff;
  border-radius: 7px;
}

.selected-template-tip > div {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.selected-template-tip strong {
  color: #345342;
  font-size: var(--text-label);
  font-weight: 600;
}

.selected-template-tip small {
  margin-top: 2px;
  overflow: hidden;
  color: var(--muted-light);
  font-size: var(--text-caption);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-ready {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  padding: 3px 6px;
  color: #0d9663;
  font-size: var(--text-caption);
  white-space: nowrap;
  background: #eaf8f1;
  border-radius: 4px;
}

.ai-ready i {
  width: 4px;
  height: 4px;
  background: var(--primary);
  border-radius: 50%;
}

.document-form {
  margin-top: 13px;
}

.form-section-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 9px 0 9px;
  padding-bottom: 7px;
  color: #44574d;
  font-size: var(--text-body);
  font-weight: 600;
  border-bottom: 1px solid #eff3f1;
}

.form-section-title span {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  color: var(--primary);
  font-size: var(--text-caption);
  background: var(--primary-soft);
  border-radius: 4px;
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.document-form :deep(.el-form-item) {
  margin-bottom: 11px;
}

.document-form :deep(.el-form-item__label) {
  min-height: 1.5rem;
  padding-bottom: 3px;
  font-size: var(--text-label);
}

.document-form :deep(.el-input__wrapper),
.document-form :deep(.el-textarea__inner) {
  font-size: var(--text-body);
  background: #fbfdfc;
  box-shadow: 0 0 0 1px #e7eeea inset;
}

.rmb {
  color: var(--muted-light);
  font-size: var(--text-label);
}

.privacy-tip {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 2px 0 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.generate-button {
  width: 100%;
  height: 40px;
  font-size: var(--text-body);
  font-weight: 600;
  border-radius: 8px;
  box-shadow: 0 7px 17px rgba(22, 163, 106, 0.17);
}

.preview-actions {
  display: flex;
  gap: 5px;
}

.preview-actions button {
  display: flex;
  align-items: center;
  gap: 3px;
  min-height: 2.125rem;
  padding: 0 8px;
  color: #65756c;
  font-size: var(--text-label);
  background: #f8faf9;
  border: 1px solid #e8eeea;
  border-radius: 6px;
  cursor: pointer;
}

.preview-actions button:hover,
.preview-actions button.primary {
  color: var(--primary);
  background: #f1fbf5;
  border-color: #cce9da;
}

.preview-canvas {
  position: relative;
  height: 660px;
  margin: 14px 16px 16px;
  padding: 18px 16px;
  overflow-y: auto;
  background:
    linear-gradient(90deg, rgba(238, 244, 240, 0.5) 1px, transparent 1px),
    linear-gradient(rgba(238, 244, 240, 0.5) 1px, transparent 1px), #f0f4f1;
  background-size: 16px 16px;
  border: 1px solid #e6ede8;
  border-radius: 10px;
}

.paper-preview {
  position: relative;
  min-height: 610px;
  padding: 24px 30px 20px;
  overflow: hidden;
  background: #fff;
  border: 1px solid #e6ebe8;
  border-radius: 3px;
  box-shadow: 0 12px 30px rgba(35, 66, 50, 0.1);
}

.paper-watermark {
  position: absolute;
  top: 180px;
  left: 50%;
  color: rgba(22, 163, 106, 0.035);
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: 86px;
  font-weight: 700;
  white-space: nowrap;
  transform: translateX(-50%) rotate(-18deg);
  pointer-events: none;
}

.paper-header {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 12px;
  border-bottom: 2px solid #175e45;
}

.paper-logo {
  display: grid;
  width: 27px;
  height: 27px;
  place-items: center;
  color: #fff;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-body);
  background: #175e45;
  border-radius: 7px 7px 7px 2px;
}

.paper-header > div:nth-child(2) {
  display: flex;
  flex-direction: column;
}

.paper-header strong {
  color: #1a4938;
  font-size: var(--text-body);
  font-weight: 600;
  letter-spacing: 0.5px;
}

.paper-header small {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-badge);
  letter-spacing: 0.6px;
}

.paper-header em {
  margin-left: auto;
  padding: 3px 6px;
  color: #54826e;
  font-size: var(--text-caption);
  font-style: normal;
  border: 1px solid #d4e4db;
  border-radius: 3px;
}

.paper-meta {
  display: flex;
  justify-content: space-between;
  margin-top: 8px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.paper-preview h1 {
  margin: 20px 0 4px;
  color: #1a2a22;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-metric);
  text-align: center;
  letter-spacing: 3px;
}

.paper-subtitle {
  margin-bottom: 15px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  text-align: center;
  letter-spacing: 1px;
}

.paper-body {
  color: #38483f;
  font-family: 'STSong', 'SimSun', serif;
  font-size: var(--text-body);
  line-height: 2.05;
  white-space: pre-line;
}

.paper-stamp {
  margin: 12px 10px 12px auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 6.5rem;
  height: 6.5rem;
  color: rgba(196, 49, 49, 0.68);
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-body);
  font-weight: 600;
  border: 2px solid rgba(196, 49, 49, 0.55);
  border-radius: 50%;
  transform: rotate(-12deg);
}

.paper-stamp span {
  margin-top: 2px;
  font-size: var(--text-badge);
  letter-spacing: 0.5px;
}

.paper-footer {
  margin-top: 20px;
  display: flex;
  justify-content: space-between;
  padding-top: 8px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  border-top: 1px solid #edf1ef;
}

.history-panel {
  overflow: hidden;
}

.history-head {
  align-items: center;
  padding-bottom: 13px;
}

.history-filters {
  display: flex;
  align-items: center;
  gap: 6px;
}

.history-filters .filter-pill {
  padding: 5px 9px;
  font-size: var(--text-small);
}

.table-wrap {
  padding-top: 0;
}

.document-name-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.document-file-icon {
  display: grid;
  width: 27px;
  height: 30px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 5px;
}

.document-name-cell > div {
  display: flex;
  flex-direction: column;
}

.document-name-cell strong {
  color: #3c4e44;
  font-size: var(--text-label);
  font-weight: 500;
}

.document-name-cell small {
  margin-top: 3px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.row-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

.dialog-document {
  max-height: 65vh;
  padding: 22px 30px;
  overflow-y: auto;
  background: #fff;
  border: 1px solid #e7ece9;
  box-shadow: 0 8px 25px rgba(35, 66, 50, 0.06);
}

.dialog-document__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 2px solid #175e45;
}

.dialog-document__head > div {
  display: flex;
  flex-direction: column;
}

.dialog-document__head strong {
  color: #1a4938;
  font-size: var(--text-reading);
}

.dialog-document__head span {
  margin-top: 3px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.dialog-document h2 {
  margin: 20px 0;
  color: #1f3027;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: 22px;
  text-align: center;
  letter-spacing: 2px;
}

.dialog-document__body {
  color: #3e4c44;
  font-family: 'STSong', 'SimSun', serif;
  font-size: var(--text-body);
  line-height: 2.1;
  white-space: pre-line;
}

@media (max-width: 1200px) {
  .document-workspace {
    grid-template-columns: minmax(0, 1fr);
  }

  .form-panel,
  .preview-panel {
    min-height: auto;
  }

  .preview-canvas {
    height: 600px;
  }
}

@media (max-width: 800px) {
  .document-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .form-row {
    grid-template-columns: minmax(0, 1fr);
    gap: 0;
  }

  .history-head {
    align-items: flex-start;
    flex-direction: column;
  }

  .history-filters {
    flex-wrap: wrap;
  }
}

.preview-actions,
.paper-header,
.paper-meta,
.paper-footer,
.history-filters,
.dialog-document__head {
  flex-wrap: wrap;
  row-gap: 6px;
}
.paper-body,
.dialog-document__body {
  overflow-wrap: anywhere;
}
.selected-template-tip small {
  white-space: normal;
  line-height: 1.5;
}
@media (max-width: 700px) {
  .preview-canvas {
    margin: 12px 8px;
    padding: 8px;
  }
  .paper-preview {
    padding: 16px 12px;
  }
  .paper-watermark {
    font-size: 3rem;
  }
  .paper-header em {
    margin-left: 0;
  }
  .selected-template-tip {
    flex-wrap: wrap;
  }
  .dialog-document {
    padding: 14px;
  }
}
@media (max-width: 520px) {
  .document-stat {
    padding: 12px;
    gap: 6px;
    align-content: flex-start;
  }
  .document-stat > :last-child {
    width: 100%;
    margin-left: 0;
  }
}
</style>
