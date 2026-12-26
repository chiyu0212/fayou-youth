<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { contractHistory as initialHistory, sampleContract } from '../data/mock'
import { downloadHtml, escapeHtml } from '../utils/download'
import { extractDocxText } from '../utils/docx'
import { contractStore, formatContractReport } from '../utils/contractStore'
import { CONTRACT_RULE_VERSION, calculateContractRisk, contractRules, scanContract } from '../utils/contractRules'

interface ContractFinding {
  id: string | number
  level: string
  levelText?: string
  title: string
  clause: string
  risk: string
  evidence?: string
  suggestion: string
  law: string
  ruleId?: string
  matchStart?: number
  matchEnd?: number
  source?: string
  [key: string]: unknown
}

interface ContractLlmMeta {
  provider?: string
  model?: string
  time?: string
  latencyMs?: number
  [key: string]: unknown
}

interface ContractRecord {
  id: string
  name: string
  time: string
  updatedAt?: string
  risks: number
  high: number
  medium: number
  low: number
  score: number
  durationMs?: number
  rules?: number
  ruleVersion?: string
  status: string
  demo?: boolean
  findings?: ContractFinding[]
  laws?: string[]
  llmFindings?: ContractFinding[]
  llmMeta?: ContractLlmMeta | null
  [key: string]: unknown
}

interface SemanticState {
  status: 'idle' | 'loading' | 'done' | 'error'
  findings: ContractFinding[]
  warning: string
  provider: string
  model: string
  latencyMs: number
  error: string
}

const mode = ref('paste')
const contractText = ref(sampleContract)
const fileName = ref('')
const isDragging = ref(false)
const reviewing = ref(false)
const hasResult = ref(true)
const initialReview = scanContract(sampleContract)
const reviewTime = ref(formatReviewTime(new Date()))
const reviewDurationMs = ref(initialReview.elapsedMs)
// 示例记录只展示字段，不保存命中明细；本机记录来自浏览器 localStorage。
const demoHistory = initialHistory.map((item) => ({ ...item, demo: true })) as unknown as ContractRecord[]
const userRecords = ref<ContractRecord[]>(contractStore.list() as ContractRecord[])
const storagePersistent = ref(contractStore.isPersistent())
const history = computed<ContractRecord[]>(() => [...userRecords.value, ...demoHistory])
const currentRecord = ref<ContractRecord | null>(null)
const reportVisible = ref(false)
const selectedReport = ref<ContractRecord | null>(null)
const apiInfo = ref({ configured: false, provider: '', model: '' })
const semantic = ref<SemanticState>({
  status: 'idle',
  findings: [],
  warning: '',
  provider: '',
  model: '',
  latencyMs: 0,
  error: ''
})
const expandedRisk = ref<string | number | null>(initialReview.findings[0]?.id || null)

const findings = ref<ContractFinding[]>(initialReview.findings as unknown as ContractFinding[])

const riskCounts = computed(() => ({
  high: findings.value.filter((item) => item.level === 'high').length,
  medium: findings.value.filter((item) => item.level === 'medium').length,
  low: findings.value.filter((item) => item.level === 'low').length,
  total: findings.value.length
}))

const riskAssessment = computed(() => calculateContractRisk(findings.value))
const riskScore = computed(() => riskAssessment.value.score)
const ruleCount = computed(() => contractRules.length)
const ruleCategories = computed(() => [...new Set(contractRules.map((item) => item.category))])
const uniqueLawCount = computed(
  () => new Set(findings.value.flatMap((item) => item.law.split('、')).map((item) => item.trim())).size
)
const ruleVersion = CONTRACT_RULE_VERSION
const riskTitle = computed(() => {
  if (!findings.value.length) return '未命中当前规则库中的风险条款'
  return riskCounts.value.high > 0 ? '存在高风险条款' : '存在需要复核的条款'
})
const riskHeadline = computed(() => {
  if (!findings.value.length) return '规则审查完成，仍建议人工复核'
  return riskCounts.value.high > 0 ? '建议修改后再签署' : '建议核对后签署'
})

function formatReviewTime(date: Date): string {
  return date.toLocaleString('zh-CN', { hour12: false })
}

const highlightedContract = computed(() => {
  const text = contractText.value
  const ranges = findings.value
    .filter(
      (item): item is ContractFinding & { matchStart: number; matchEnd: number } =>
        Number.isInteger(item.matchStart) && Number.isInteger(item.matchEnd)
    )
    .sort((left, right) => left.matchStart - right.matchStart)
  let cursor = 0
  let result = ''

  for (const finding of ranges) {
    if (finding.matchStart < cursor || finding.matchEnd <= finding.matchStart) continue
    result += escapeHtml(text.slice(cursor, finding.matchStart))
    const evidence = escapeHtml(text.slice(finding.matchStart, finding.matchEnd))
    result += `<mark class="risk-mark risk-${finding.level}" title="${finding.levelText}：${escapeHtml(finding.title)}">${evidence}<span class="mark-index">${finding.id}</span></mark>`
    cursor = finding.matchEnd
  }

  return result + escapeHtml(text.slice(cursor))
})

const docMeta = computed(() => {
  const characters = contractText.value.replace(/\s/g, '').length
  const normalized = contractText.value.replace(/\s/g, '')
  const contractType = /租赁|出租人|承租人|房东/.test(normalized)
    ? '房屋租赁合同'
    : /劳动|用工|工资|实习/.test(normalized)
      ? '劳动 / 实习协议'
      : /借款|贷款|利息/.test(normalized)
        ? '借款合同'
        : '待识别合同'
  return {
    characters,
    estimatedPages: Math.max(1, Math.ceil(characters / 900)),
    name: fileName.value || '大学城单间租赁合同（待审查）.txt',
    contractType
  }
})

function handleModeChange(value: string) {
  mode.value = value
}

function clearContract() {
  contractText.value = ''
  contractChanged()
}

function contractChanged() {
  hasResult.value = false
}

async function loadSample() {
  contractText.value = sampleContract
  fileName.value = ''
  contractChanged()
  await nextTick()
  startReview()
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    await readContractFile(file)
  } finally {
    input.value = ''
  }
}

async function handleContractDrop(event: DragEvent) {
  isDragging.value = false
  const file = event.dataTransfer?.files?.[0]
  if (file) await readContractFile(file)
}

async function readContractFile(file: File) {
  if (file.size > 20 * 1024 * 1024) {
    ElMessage.warning('文件不能超过 20MB')
    return
  }
  const extension = file.name.split('.').pop()?.toLowerCase() || ''
  if (!['txt', 'md', 'csv', 'docx'].includes(extension)) {
    ElMessage.warning('当前本地版支持 TXT / MD / CSV / DOCX；旧版 .doc、PDF 请复制正文后粘贴审查')
    return
  }
  try {
    const text = extension === 'docx' ? extractDocxText(await file.arrayBuffer()) : await file.text()
    fileName.value = file.name
    contractText.value = text
    if (!contractText.value.trim()) {
      ElMessage.warning('文件正文为空')
      return
    }
    contractChanged()
    await nextTick()
    startReview()
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'DOCX_INVALID') {
      ElMessage.warning('Word 文件无法解析，请确认是有效的 .docx 文档，或复制正文后粘贴')
      return
    }
    if (code === 'DOCX_TOO_LARGE') {
      ElMessage.warning('Word 文档正文过大，请精简后重试或复制正文后粘贴')
      return
    }
    ElMessage.error('文件读取失败，请改试粘贴合同正文')
  }
}

function buildCurrentRecord(id?: string): ContractRecord {
  const snapshot = findings.value.map((item) => ({ ...item }))
  const risk = calculateContractRisk(snapshot)
  return {
    id: id || `HT${Date.now().toString(36).toUpperCase()}`,
    name: docMeta.value.name,
    time: reviewTime.value,
    updatedAt: formatReviewTime(new Date()),
    risks: snapshot.length,
    high: risk.counts.high,
    medium: risk.counts.medium,
    low: risk.counts.low,
    score: risk.score,
    durationMs: reviewDurationMs.value,
    rules: ruleCount.value,
    ruleVersion,
    status: '已完成',
    findings: snapshot,
    laws: [...new Set(snapshot.map((item) => item.law))]
  }
}

async function startReview() {
  if (!contractText.value.trim()) {
    ElMessage.warning('请先粘贴合同文本或上传合同文件')
    return
  }
  reviewing.value = true
  hasResult.value = false

  try {
    await nextTick()
    const result = scanContract(contractText.value)
    findings.value = result.findings as unknown as ContractFinding[]
    reviewDurationMs.value = result.elapsedMs
    reviewTime.value = formatReviewTime(new Date())
    expandedRisk.value = result.findings[0]?.id || null
    const record = buildCurrentRecord()
    const saved = contractStore.save(record)
    currentRecord.value = (saved.record as ContractRecord | undefined) || record
    semantic.value = { status: 'idle', findings: [], warning: '', provider: '', model: '', latencyMs: 0, error: '' }
    userRecords.value = saved.records as ContractRecord[]
    storagePersistent.value = saved.persisted
    hasResult.value = true
    ElMessage.success(
      saved.persisted
        ? `规则审查完成：扫描 ${result.ruleCount} 条规则，命中 ${result.findings.length} 项风险，已保存到本机记录`
        : `规则审查完成：扫描 ${result.ruleCount} 条规则，命中 ${result.findings.length} 项风险（本机存储不可用，记录仅在本次页面保留）`
    )
  } finally {
    reviewing.value = false
  }
}

function toggleRisk(id: string | number) {
  expandedRisk.value = expandedRisk.value === id ? null : id
}

function exportReport(record: ContractRecord | null) {
  if (!record) return
  if (record.demo) {
    ElMessage.warning('示例记录未保存审查明细，不能导出')
    return
  }
  downloadHtml(formatContractReport(record), `${record.name}-规则审查报告.html`, '合同规则审查报告')
  const result = contractStore.markExported(record.id)
  userRecords.value = result.records as ContractRecord[]
  storagePersistent.value = result.persisted
  ElMessage.success('规则审查报告已导出')
}

function exportCurrentReport() {
  exportReport(currentRecord.value || (hasResult.value ? buildCurrentRecord() : null))
}

function openReport(record: ContractRecord) {
  selectedReport.value = record
  reportVisible.value = true
}

function openCurrentReport() {
  selectedReport.value = currentRecord.value || buildCurrentRecord()
  reportVisible.value = true
}

async function refreshApiInfo() {
  // 离线单文件没有本地 API 服务，直接按未配置处理，避免产生被拦截的 file:// 请求。
  if (typeof window === 'undefined' || window.location.protocol.startsWith('file:')) return
  try {
    const response = await fetch('/api/health', { signal: AbortSignal.timeout(5000) })
    if (!response.ok) return
    const payload = await response.json()
    apiInfo.value = {
      configured: Boolean(payload.configured),
      provider: payload.provider || '',
      model: payload.model || ''
    }
  } catch {
    // 离线文件或服务不可用时保持未配置状态
  }
}

// 仅在用户确认后把合同文本发送给外部大模型做语义补充；结果单独标注，不混入规则命中。
async function runSemanticAnalysis() {
  if (!contractText.value.trim()) {
    ElMessage.warning('请先输入合同正文')
    return
  }
  if (!apiInfo.value.configured) {
    ElMessage.warning('未配置大模型 API，无法执行语义补充分析；本次仅保留本地规则审查结果')
    return
  }
  try {
    await ElMessageBox.confirm(
      '语义补充分析会把当前合同文本（最多前 8000 字）发送到已配置的外部大模型服务；结果由模型生成、需人工核对，不替代本地规则与律师意见。是否继续？',
      '大模型语义补充分析',
      { confirmButtonText: '确认发送并分析', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  semantic.value = { status: 'loading', findings: [], warning: '', provider: '', model: '', latencyMs: 0, error: '' }
  try {
    const response = await fetch('/api/contract/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contractText: contractText.value }),
      signal: AbortSignal.timeout(95000)
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok) throw new Error(payload?.error || `服务返回 HTTP ${response.status}`)
    const semanticFindings: ContractFinding[] = Array.isArray(payload.findings) ? payload.findings : []
    semantic.value = {
      status: 'done',
      findings: semanticFindings,
      warning: payload.warning || '',
      provider: payload.provider || apiInfo.value.provider,
      model: payload.model || apiInfo.value.model,
      latencyMs: payload.latencyMs || 0,
      error: ''
    }
    if (currentRecord.value?.id) {
      const saved = contractStore.setLlmFindings(currentRecord.value.id, semantic.value)
      userRecords.value = saved.records
      if (saved.record) currentRecord.value = saved.record
    }
    ElMessage.success(
      semanticFindings.length
        ? `语义补充分析完成：模型提示 ${semanticFindings.length} 项风险，已单独保存（需人工核对）`
        : payload.warning || '语义补充分析完成：模型未返回新增风险条目'
    )
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error))
    const message = err.name === 'AbortError' ? '请求超时' : err.message || '请求失败'
    semantic.value = {
      status: 'error',
      findings: [],
      warning: '',
      provider: '',
      model: '',
      latencyMs: 0,
      error: message
    }
    ElMessage.warning(`语义补充分析失败，已保留本地规则结果：${message}`)
  }
}

onMounted(refreshApiInfo)
</script>

<template>
  <div class="contract-page">
    <PageHeader
      title="合同 / 协议规则审查"
      subtitle="本地规则引擎逐条扫描合同原文；结果、命中位置、耗时与规则编号均可追溯"
      :show-refresh="false"
    >
      <template #extra>
        <el-button
          plain
          size="small"
          class="header-soft-btn"
          @click="ElMessage.info(`当前为本地规则库 ${ruleVersion}，共 ${ruleCount} 条规则`)"
        >
          <el-icon><DataAnalysis /></el-icon>
          规则库 {{ ruleVersion }}
        </el-button>
      </template>
    </PageHeader>

    <section class="contract-stats">
      <div class="contract-stat">
        <div class="contract-stat__icon green">
          <el-icon><DocumentChecked /></el-icon>
        </div>
        <div>
          <span>当前规则数</span><strong>{{ ruleCount }}<small>条</small></strong>
        </div>
        <i>原文逐条匹配</i>
      </div>
      <div class="contract-stat">
        <div class="contract-stat__icon red">
          <el-icon><WarningFilled /></el-icon>
        </div>
        <div>
          <span>本次命中风险</span><strong>{{ riskCounts.total }}<small>项</small></strong>
        </div>
        <i class="danger">高风险 {{ riskCounts.high }}</i>
      </div>
      <div class="contract-stat">
        <div class="contract-stat__icon blue">
          <el-icon><CircleCheck /></el-icon>
        </div>
        <div>
          <span>风险命中位置</span><strong>{{ findings.length }}<small>处</small></strong>
        </div>
        <i>可回链原文</i>
      </div>
      <div class="contract-stat">
        <div class="contract-stat__icon orange">
          <el-icon><Timer /></el-icon>
        </div>
        <div>
          <span>规则执行耗时</span><strong>{{ reviewDurationMs.toFixed(2) }}<small>ms</small></strong>
        </div>
        <i>本机实测</i>
      </div>
    </section>

    <section class="review-steps">
      <div class="review-step done">
        <span
          ><el-icon><Check /></el-icon
        ></span>
        <div><strong>输入合同</strong><small>粘贴正文或读取 TXT / MD / DOCX</small></div>
      </div>
      <i class="step-line"></i>
      <div class="review-step done">
        <span
          ><el-icon><Check /></el-icon
        ></span>
        <div><strong>原文定位</strong><small>按标点和段落提取命中句</small></div>
      </div>
      <i class="step-line"></i>
      <div class="review-step active">
        <span>3</span>
        <div>
          <strong>规则审查</strong><small>执行 {{ ruleCount }} 条本地规则</small>
        </div>
      </div>
      <i class="step-line"></i>
      <div class="review-step">
        <span>4</span>
        <div><strong>报告生成</strong><small>输出可追溯的修改建议</small></div>
      </div>
      <div class="step-side">
        <el-icon><Lock /></el-icon> 合同内容仅在本机内存中扫描
      </div>
    </section>

    <div class="review-workbench">
      <section class="panel input-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>合同文本输入</h3>
            </div>
            <p>粘贴合同正文，或上传需要审查的协议</p>
          </div>
          <span class="safe-badge"
            ><el-icon><Lock /></el-icon> 本地安全</span
          >
        </div>
        <div class="panel-body">
          <div class="input-tabs">
            <button type="button" :class="{ active: mode === 'paste' }" @click="handleModeChange('paste')">
              <el-icon><EditPen /></el-icon> 粘贴合同文本
            </button>
            <button type="button" :class="{ active: mode === 'upload' }" @click="handleModeChange('upload')">
              <el-icon><UploadFilled /></el-icon> 上传合同文件
            </button>
          </div>

          <div v-if="mode === 'paste'" class="paste-area-wrap">
            <div class="text-area-toolbar">
              <span>合同正文</span>
              <div>
                <span>{{ docMeta.characters.toLocaleString() }} 字</span>
                <span>约 {{ docMeta.estimatedPages }} 页</span>
                <button type="button" @click="loadSample">载入并重新审查示例</button>
              </div>
            </div>
            <textarea
              v-model="contractText"
              class="contract-textarea"
              placeholder="请粘贴合同或协议全文..."
              @input="contractChanged"
            ></textarea>
            <div class="textarea-footer">
              <span
                ><el-icon><InfoFilled /></el-icon> 建议粘贴完整条款，审查结果更准确</span
              >
              <span
                ><el-icon><Delete /></el-icon> <button type="button" @click="clearContract">清空文本</button></span
              >
            </div>
          </div>

          <div v-else class="upload-area">
            <label
              class="upload-dropzone"
              :class="{ 'is-dragging': isDragging }"
              @dragover.prevent="isDragging = true"
              @dragleave.prevent="isDragging = false"
              @drop.prevent="handleContractDrop"
            >
              <input type="file" accept=".txt,.md,.csv,.docx" @change="handleFileChange" />
              <div class="upload-icon">
                <el-icon><UploadFilled /></el-icon>
              </div>
              <strong>{{ fileName || '拖拽合同文件到此处，或点击上传' }}</strong>
              <p>当前直接读取 TXT / MD / DOCX；PDF 与旧版 .doc 请复制正文后粘贴</p>
              <span class="upload-btn">选择合同文件</span>
            </label>
            <div class="upload-tip">
              <div>
                <el-icon><CircleCheck /></el-icon><span>只读取文本，不上传文件</span>
              </div>
              <div>
                <el-icon><CircleCheck /></el-icon><span>不会保存合同原件</span>
              </div>
              <div>
                <el-icon><CircleCheck /></el-icon><span>读取后自动执行规则</span>
              </div>
            </div>
          </div>

          <div class="contract-file-meta">
            <div class="file-meta-icon">
              <el-icon><Document /></el-icon>
            </div>
            <div>
              <strong>{{ docMeta.name }}</strong><span
                >识别类型：{{ docMeta.contractType }} · {{ docMeta.characters.toLocaleString() }} 字</span
              >
            </div>
            <span class="tag green">{{ hasResult ? '已审查' : '待审查' }}</span>
          </div>

          <div class="review-options">
            <span>规则范围</span>
            <el-check-tag v-for="category in ruleCategories" :key="category" checked>{{ category }}</el-check-tag>
          </div>

          <el-button type="primary" class="review-button" :loading="reviewing" @click="startReview">
            <el-icon v-if="!reviewing"><Search /></el-icon>
            {{ reviewing ? '正在执行本地规则扫描...' : '开始规则审查' }}
          </el-button>

          <div class="security-note">
            <el-icon><Lock /></el-icon>
            <span>采用本地规则引擎，合同文本不会上传至第三方模型服务</span>
          </div>
        </div>
      </section>

      <section class="panel result-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>规则审查结果</h3>
            </div>
            <p>规则命中 · 原文定位 · 可追溯修改建议</p>
          </div>
          <button v-if="hasResult" type="button" class="export-report-btn" @click="exportCurrentReport">
            <el-icon><Download /></el-icon> 导出完整报告
          </button>
        </div>

        <div v-if="reviewing" class="review-loading" role="status" aria-live="polite">
          <div class="scan-document">
            <i class="scan-line"></i>
            <div class="scan-line-lines">
              <span></span><span></span><span></span><span></span><span></span><span></span>
            </div>
            <div class="scan-shield">
              <el-icon><Search /></el-icon>
            </div>
          </div>
          <strong>正在逐条执行本地规则</strong>
          <p>扫描 {{ contractRules.length }} 条规则，提取命中原文并关联法律依据</p>
          <div class="scan-progress"><i></i></div>
          <div class="scan-stages">
            <span class="done">识别合同类型</span>
            <span class="done">解析条款结构</span>
            <span class="active">识别风险点</span>
            <span>生成修改建议</span>
          </div>
        </div>

        <div v-else-if="hasResult" class="result-content">
          <div class="risk-overview">
            <div class="score-ring" :style="{ '--score': `${riskScore * 3.6}deg` }">
              <div>
                <strong>{{ riskScore }}</strong><span>规则风险分</span>
              </div>
            </div>
            <div class="score-copy">
              <span class="score-status"><i></i> {{ riskTitle }}</span>
              <h4>{{ riskHeadline }}</h4>
              <p v-if="findings.length">
                共命中 {{ riskCounts.total }} 项规则风险，其中 {{ riskCounts.high }} 项高风险条款需要优先核对。
              </p>
              <p v-else>当前文本未命中规则库中的已知风险模式；这不等于合同没有风险，仍建议人工复核。</p>
              <div class="score-meta">
                <span>审查时间 {{ reviewTime }}</span
                ><span>规则库 {{ ruleVersion }} · {{ reviewDurationMs.toFixed(2) }} ms</span>
              </div>
            </div>
            <div class="risk-counts">
              <div class="high">
                <strong>{{ riskCounts.high }}</strong><span>高风险</span>
              </div>
              <div class="medium">
                <strong>{{ riskCounts.medium }}</strong><span>中风险</span>
              </div>
              <div class="low">
                <strong>{{ riskCounts.low }}</strong><span>低风险</span>
              </div>
            </div>
          </div>

          <div class="result-tabs">
            <span class="active"
              >风险条款 <b>{{ riskCounts.total }}</b></span
            >
            <span
              >修改建议 <b>{{ riskCounts.total }}</b></span
            >
            <span
              >法律依据 <b>{{ uniqueLawCount }}</b></span
            >
            <button type="button" @click="openCurrentReport">
              <el-icon><FullScreen /></el-icon> 报告预览
            </button>
          </div>

          <div v-if="findings.length" class="risk-list">
            <article
              v-for="(risk, index) in findings"
              :key="risk.id"
              class="risk-item"
              :class="[risk.level, { expanded: expandedRisk === risk.id }]"
              @click="toggleRisk(risk.id)"
            >
              <div class="risk-item__bar"></div>
              <div class="risk-item__top">
                <span class="risk-level"><i></i> {{ risk.levelText }}</span>
                <span class="risk-category">{{ risk.category }}</span>
                <span class="risk-index">风险 {{ String(index + 1).padStart(2, '0') }}</span>
                <el-icon class="risk-chevron"><ArrowDown /></el-icon>
              </div>
              <h4>{{ risk.title }}</h4>
              <div class="risk-clause">“{{ risk.clause }}”</div>
              <div v-if="expandedRisk === risk.id" class="risk-detail">
                <div class="risk-advice">
                  <span
                    ><el-icon><EditPen /></el-icon> 修改建议</span
                  >
                  <p>{{ risk.suggestion }}</p>
                </div>
                <div class="risk-law">
                  <span
                    ><el-icon><ScaleToOriginal /></el-icon> 法律依据</span
                  >
                  <strong>{{ risk.law }} · 规则 {{ risk.ruleId }}</strong>
                </div>
              </div>
            </article>
          </div>

          <div v-else class="review-placeholder" style="min-height: 180px">
            <div class="placeholder-icon">
              <el-icon><CircleCheck /></el-icon>
            </div>
            <strong>未命中当前规则库</strong>
            <p>已执行 {{ ruleCount }} 条规则，但未发现匹配项。规则审查只覆盖已配置模式，不能替代人工法律审查。</p>
          </div>

          <div class="highlight-preview">
            <div class="highlight-preview__head">
              <span
                ><el-icon><View /></el-icon> 风险条款原文标记</span
              >
              <div><i class="high"></i>高风险 <i class="medium"></i>中风险 <i class="low"></i>低风险</div>
            </div>
            <!-- highlightedContract 由合同原文与规则命中片段经 escapeHtml 转义后拼接，仅含受控的 mark 标签 -->
            <!-- eslint-disable-next-line vue/no-v-html -->
            <div class="highlight-preview__body" v-html="highlightedContract"></div>
          </div>

          <div class="semantic-panel">
            <div class="semantic-head">
              <div>
                <strong>大模型语义补充分析（可选）</strong>
                <span v-if="apiInfo.configured"
                  >将把合同文本发送给 {{ apiInfo.provider }} /
                  {{ apiInfo.model }}，模型提示的结果单独标注、需人工核对，不并入规则命中与评分。</span
                >
                <span v-else>未配置大模型 API 或无法连接服务端，当前仅执行本地规则审查。</span>
              </div>
              <el-button
                size="small"
                type="primary"
                plain
                :loading="semantic.status === 'loading'"
                :disabled="!hasResult || !apiInfo.configured || semantic.status === 'loading'"
                @click="runSemanticAnalysis"
              >
                {{ semantic.status === 'loading' ? '正在请求模型分析...' : '语义补充分析' }}
              </el-button>
            </div>
            <p v-if="semantic.status === 'error'" class="semantic-note error">
              语义分析失败：{{ semantic.error }}（本地规则审查结果不受影响）
            </p>
            <template v-else-if="semantic.status === 'done'">
              <p v-if="!semantic.findings.length" class="semantic-note">
                {{ semantic.warning || '模型未返回新增风险条目，仍以本地规则结果为准。' }}
              </p>
              <template v-else>
                <p class="semantic-note">
                  以下 {{ semantic.findings.length }} 项由模型（{{ semantic.provider }} /
                  {{ semantic.model }}）补充生成，耗时约
                  {{ Math.round(semantic.latencyMs) }} ms；模型结果未经规则或律师核验，请逐条核对合同原文。
                </p>
                <div class="semantic-list">
                  <article
                    v-for="item in semantic.findings"
                    :key="`llm-${item.id}`"
                    class="semantic-item"
                    :class="item.level"
                  >
                    <div class="semantic-item__top">
                      <span
                        class="tag"
                        :class="item.level === 'high' ? 'red' : item.level === 'medium' ? 'orange' : 'green'"
                        >{{ item.levelText }}</span
                      >
                      <span class="tag blue">LLM 语义补充</span>
                    </div>
                    <strong>{{ item.title }}</strong>
                    <p v-if="item.clause">合同原文：{{ item.clause }}</p>
                    <p v-if="item.risk">风险说明：{{ item.risk }}</p>
                    <p>修改建议：{{ item.suggestion }}</p>
                    <p v-if="item.law">法律依据：{{ item.law }}</p>
                  </article>
                </div>
              </template>
            </template>
          </div>
        </div>

        <div v-else class="review-placeholder">
          <div class="placeholder-icon">
            <el-icon><DocumentChecked /></el-icon>
          </div>
          <strong>等待执行规则审查</strong>
          <p>粘贴合同正文或读取 TXT / MD / CSV / DOCX 文件后，点击“开始规则审查”。</p>
        </div>
      </section>
    </div>

    <section class="panel review-history">
      <div class="panel-head history-head">
        <div>
          <div class="panel-head__title">
            <span class="panel-head__accent"></span>
            <h3>审查记录</h3>
          </div>
          <p>
            本机浏览器保存的审查记录（{{
              storagePersistent ? '刷新后仍可查看' : '当前仅本次页面可用'
            }}）；带“示例”标记的为演示数据
          </p>
        </div>
        <div class="history-summary">
          <span><i class="dot green"></i> 本机记录 {{ userRecords.length }}</span>
          <span><i class="dot orange"></i> 示例 {{ demoHistory.length }}</span>
          <span><i class="dot orange"></i> 规则引擎 {{ ruleVersion }}</span>
          <el-input placeholder="搜索合同名称" size="small" style="width: 190px" clearable>
            <template #prefix
              ><el-icon><Search /></el-icon
            ></template>
          </el-input>
        </div>
      </div>
      <div class="panel-body table-wrap">
        <el-table :data="history" style="width: 100%" size="small">
          <el-table-column label="合同名称" min-width="240">
            <template #default="{ row }">
              <div class="contract-name-cell">
                <span
                  ><el-icon><Document /></el-icon
                ></span>
                <div>
                  <strong>{{ row.name }} <span v-if="row.demo" class="tag orange demo-tag">示例</span></strong
                  ><small>{{ row.id }}</small>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column prop="time" label="审查时间" width="165" />
          <el-table-column label="识别风险总数" width="150">
            <template #default="{ row }">
              <div class="risk-number">
                <strong>{{ row.risks }}</strong>
                <span
                  ><i class="high"></i>{{ row.high }} <i class="medium"></i>{{ row.medium }} <i class="low"></i
                  >{{ row.low }}</span
                >
              </div>
            </template>
          </el-table-column>
          <el-table-column label="风险等级" width="105">
            <template #default="{ row }">
              <span class="tag" :class="row.high > 0 ? 'red' : row.medium > 0 ? 'orange' : 'green'">
                {{ row.high > 0 ? '较高风险' : row.medium > 0 ? '一般风险' : '低风险' }}
              </span>
            </template>
          </el-table-column>
          <el-table-column label="综合评分" width="100">
            <template #default="{ row }">
              <div class="mini-score">
                <span :style="{ width: `${row.score}%` }"></span><em>{{ row.score }}</em>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="110" align="right">
            <template #default="{ row }">
              <button class="text-action" type="button" @click="openReport(row)">查看报告</button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </section>

    <el-dialog v-model="reportVisible" title="合同规则审查报告" width="760px">
      <div v-if="selectedReport" class="report-dialog">
        <div class="report-dialog__cover">
          <div class="report-icon">
            <el-icon><DocumentChecked /></el-icon>
          </div>
          <div>
            <h3>{{ selectedReport.name }}</h3>
            <p>审查时间：{{ selectedReport.time }} · 规则引擎 {{ ruleVersion }}</p>
          </div>
          <span class="report-score">{{ selectedReport.score }}<small>分</small></span>
        </div>
        <div class="report-overview">
          <div>
            <span>风险总数</span><strong>{{ selectedReport.risks }}</strong>
          </div>
          <div class="high">
            <span>高风险</span><strong>{{ selectedReport.high }}</strong>
          </div>
          <div class="medium">
            <span>中风险</span><strong>{{ selectedReport.medium }}</strong>
          </div>
          <div class="low">
            <span>低风险</span><strong>{{ selectedReport.low }}</strong>
          </div>
        </div>
        <div v-if="selectedReport.findings?.length" class="report-section">
          <h4><span>01</span> 命中风险明细（{{ selectedReport.findings.length }} 项）</h4>
          <div v-for="item in selectedReport.findings" :key="`${item.ruleId}-${item.id}`" class="report-suggestion">
            <strong>【{{ item.levelText }}】{{ item.title }}</strong>
            <p v-if="item.evidence">命中原文：{{ item.evidence }}</p>
            <p>修改建议：{{ item.suggestion }}</p>
            <p>法律依据：{{ item.law }} · 规则 {{ item.ruleId }}</p>
          </div>
        </div>
        <div v-else class="report-section">
          <h4><span>01</span> 风险明细</h4>
          <div class="report-suggestion">
            <strong>示例记录未保存命中明细</strong>
            <p>该条为演示数据，没有保存当次规则命中与原文定位。请在本页执行一次新的规则审查以查看完整建议。</p>
          </div>
        </div>
        <div class="report-section">
          <h4><span>02</span> 法律依据摘要</h4>
          <div v-if="selectedReport.laws?.length" class="report-laws">
            <span v-for="law in selectedReport.laws" :key="law">{{ law }}</span>
          </div>
          <p v-else class="report-suggestion">该历史示例条目未保存法律依据明细。</p>
        </div>
        <div v-if="selectedReport.llmFindings?.length" class="report-section">
          <h4><span>03</span> 大模型语义补充（需人工核对）</h4>
          <div v-for="item in selectedReport.llmFindings" :key="`llm-${item.id}`" class="report-suggestion">
            <strong>【模型提示 · {{ item.levelText }}】{{ item.title }}</strong>
            <p v-if="item.clause">合同原文：{{ item.clause }}</p>
            <p v-if="item.risk">风险说明：{{ item.risk }}</p>
            <p>修改建议：{{ item.suggestion }}</p>
            <p v-if="item.law">法律依据：{{ item.law }}</p>
          </div>
        </div>
        <div class="report-disclaimer">
          <el-icon><InfoFilled /></el-icon>
          本报告由本地规则引擎生成。风险分是规则权重计算结果，不是经司法验证的识别准确率；报告不替代专业律师意见。
        </div>
      </div>
      <template #footer>
        <el-button size="small" @click="reportVisible = false">关闭</el-button>
        <el-button size="small" type="primary" :disabled="selectedReport?.demo" @click="exportReport(selectedReport)"
          >导出报告</el-button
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
  color: var(--primary);
  font-size: var(--text-label);
  border-color: #d1e8dc;
}

.contract-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 13px;
}

.contract-stat {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 11px;
}

.contract-stat__icon {
  display: grid;
  width: 33px;
  height: 33px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 9px;
}

.contract-stat__icon.red {
  color: var(--red);
  background: var(--red-soft);
}

.contract-stat > div:nth-child(2) {
  display: flex;
  flex-direction: column;
}

.contract-stat span {
  color: var(--muted);
  font-size: var(--text-small);
}

.contract-stat strong {
  margin-top: 2px;
  color: var(--ink);
  font-size: var(--text-metric);
  line-height: 1;
}

.contract-stat strong small {
  margin-left: 2px;
  font-size: var(--text-small);
  font-weight: 400;
}

.contract-stat > i {
  align-self: flex-start;
  margin-left: auto;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
}

.contract-stat > i.danger {
  color: var(--red);
}

.review-steps {
  display: flex;
  align-items: center;
  gap: 9px;
  margin-bottom: 14px;
  padding: 11px 16px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 11px;
}

.review-step {
  display: flex;
  align-items: center;
  gap: 7px;
}

.review-step > span {
  display: grid;
  width: 21px;
  height: 21px;
  place-items: center;
  color: var(--muted-light);
  font-size: var(--text-small);
  background: #f4f7f5;
  border: 1px solid #e3eae5;
  border-radius: 50%;
}

.review-step.done > span {
  color: #fff;
  background: var(--primary);
  border-color: var(--primary);
}

.review-step.active > span {
  color: var(--primary);
  background: var(--primary-soft);
  border-color: #9bd8bc;
  box-shadow: 0 0 0 3px rgba(22, 163, 106, 0.06);
}

.review-step div {
  display: flex;
  flex-direction: column;
}

.review-step strong {
  color: #54665c;
  font-size: var(--text-small);
  font-weight: 600;
}

.review-step small {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.step-line {
  flex: 1;
  height: 1px;
  background: #e8eeea;
}

.step-side {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.review-workbench {
  display: grid;
  grid-template-columns: minmax(370px, 0.9fr) minmax(0, 1.1fr);
  gap: 14px;
  margin-bottom: 14px;
}

.input-panel,
.result-panel {
  min-height: 750px;
}

.safe-badge {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px 6px;
  color: #0e9060;
  font-size: var(--text-caption);
  background: var(--primary-soft);
  border-radius: 4px;
}

.input-tabs {
  display: flex;
  gap: 2px;
  padding: 3px;
  background: #f5f8f6;
  border-radius: 8px;
}

.input-tabs button {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-height: 2.125rem;
  color: var(--muted-light);
  font-size: var(--text-label);
  background: transparent;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}

.input-tabs button.active {
  color: #305341;
  font-weight: 600;
  background: #fff;
  box-shadow: 0 2px 7px rgba(29, 64, 46, 0.08);
}

.text-area-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 11px;
  padding: 0 2px 6px;
  color: #78877f;
  font-size: var(--text-small);
}

.text-area-toolbar > div {
  display: flex;
  gap: 9px;
  color: var(--muted-light);
}

.text-area-toolbar button {
  padding: 0;
  color: var(--primary);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.contract-textarea {
  width: 100%;
  height: 326px;
  padding: 12px;
  color: #44554c;
  font-family: 'STSong', 'SimSun', serif;
  font-size: var(--text-body);
  line-height: 1.9;
  resize: vertical;
  background: #fbfdfc;
  border: 1px solid #e4ece7;
  border-radius: 8px;
  outline: none;
}

.contract-textarea:focus {
  border-color: #9dd8bc;
  box-shadow: 0 0 0 3px rgba(22, 163, 106, 0.06);
}

.textarea-footer {
  display: flex;
  justify-content: space-between;
  padding: 7px 1px 0;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.textarea-footer span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.textarea-footer button {
  padding: 0;
  color: var(--muted-light);
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

.upload-area {
  margin-top: 11px;
}

.upload-dropzone {
  display: flex;
  height: 314px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #7e8d85;
  background: radial-gradient(circle at 50% 20%, rgba(22, 163, 106, 0.05), transparent 45%), #fbfdfc;
  border: 1px dashed #b8d9ca;
  border-radius: 9px;
  cursor: pointer;
  transition:
    background 0.2s ease,
    border-color 0.2s ease;
}

.upload-dropzone:hover,
.upload-dropzone.is-dragging {
  background: #f6fcf9;
  border-color: var(--primary);
}

.upload-dropzone input {
  display: none;
}

.upload-icon {
  display: grid;
  width: 52px;
  height: 52px;
  margin-bottom: 12px;
  place-items: center;
  color: var(--primary);
  font-size: 24px;
  background: var(--primary-soft);
  border-radius: 15px;
}

.upload-dropzone strong {
  color: #4b5f54;
  font-size: var(--text-body);
  font-weight: 500;
}

.upload-dropzone p {
  margin: 5px 0 14px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.upload-btn {
  padding: 6px 14px;
  color: var(--primary);
  font-size: var(--text-small);
  background: #fff;
  border: 1px solid #cfe8db;
  border-radius: 6px;
}

.upload-tip {
  display: flex;
  justify-content: center;
  gap: 18px;
  margin-top: 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.upload-tip div {
  display: flex;
  align-items: center;
  gap: 3px;
}

.upload-tip .el-icon {
  color: var(--primary);
}

.contract-file-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 9px 10px;
  background: #f9fbfa;
  border: 1px solid #e9efec;
  border-radius: 7px;
}

.file-meta-icon {
  display: grid;
  width: 28px;
  height: 30px;
  place-items: center;
  color: var(--blue);
  background: var(--blue-soft);
  border-radius: 5px;
}

.contract-file-meta > div:nth-child(2) {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

.contract-file-meta strong {
  overflow: hidden;
  color: #43564b;
  font-size: var(--text-small);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.contract-file-meta span:not(.tag) {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.review-options {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 11px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.review-options :deep(.el-check-tag) {
  padding: 4px 7px;
  font-size: var(--text-small);
  border-radius: 4px;
}

.review-button {
  width: 100%;
  height: 39px;
  margin-top: 13px;
  font-size: var(--text-body);
  font-weight: 600;
  box-shadow: 0 7px 16px rgba(22, 163, 106, 0.17);
}

.security-note {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  margin-top: 8px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.export-report-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  min-height: 2.125rem;
  padding: 0 8px;
  color: var(--blue);
  font-size: var(--text-label);
  background: var(--blue-soft);
  border: 1px solid #d8e6ff;
  border-radius: 6px;
  cursor: pointer;
}

.result-content {
  padding: 13px 16px 18px;
}

.risk-overview {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 13px;
  background: linear-gradient(100deg, #fff9f8, #fffdfb 58%, #fafdfb);
  border: 1px solid #f2e4e1;
  border-radius: 10px;
}

.score-ring {
  position: relative;
  display: grid;
  flex: 0 0 76px;
  width: 76px;
  height: 76px;
  place-items: center;
  background: conic-gradient(#ef7867 var(--score), #f4e9e6 0);
  border-radius: 50%;
}

.score-ring::before {
  position: absolute;
  inset: 6px;
  content: '';
  background: #fff;
  border-radius: 50%;
}

.score-ring > div {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.score-ring strong {
  color: #d94d45;
  font-size: 23px;
  line-height: 1;
}

.score-ring span {
  margin-top: 2px;
  color: #9e8c88;
  font-size: var(--text-badge);
}

.score-copy {
  flex: 1;
  min-width: 0;
}

.score-status {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #d45a4f;
  font-size: var(--text-caption);
}

.score-status i {
  width: 5px;
  height: 5px;
  background: var(--red);
  border-radius: 50%;
}

.score-copy h4 {
  margin: 4px 0 4px;
  color: #4a302d;
  font-size: var(--text-body);
  font-weight: 650;
}

.score-copy p {
  margin: 0;
  color: #765f5b;
  font-size: var(--text-caption);
  line-height: 1.5;
}

.score-meta {
  display: flex;
  gap: 10px;
  margin-top: 5px;
  color: #806e69;
  font-size: var(--text-caption);
}

.risk-counts {
  display: flex;
  gap: 5px;
}

.risk-counts div {
  display: flex;
  width: 3.25rem;
  height: 54px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 7px;
}

.risk-counts .high {
  color: #d94f46;
  background: #fff1ef;
}
.risk-counts .medium {
  color: #bd8208;
  background: #fff8e9;
}
.risk-counts .low {
  color: #119466;
  background: #edf9f3;
}

.risk-counts strong {
  font-size: 16px;
  line-height: 1;
}

.risk-counts span {
  margin-top: 4px;
  font-size: var(--text-caption);
}

.result-tabs {
  display: flex;
  align-items: center;
  gap: 17px;
  margin: 13px 1px 8px;
  border-bottom: 1px solid #edf1ef;
}

.result-tabs > span {
  padding-bottom: 8px;
  color: var(--muted-light);
  font-size: var(--text-label);
  border-bottom: 2px solid transparent;
}

.result-tabs > span.active {
  color: #2e4e3e;
  font-weight: 600;
  border-color: var(--primary);
}

.result-tabs b {
  margin-left: 2px;
  color: var(--primary);
  font-size: var(--text-caption);
}

.result-tabs button {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  padding: 0 0 8px;
  color: #75857c;
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

.risk-list {
  display: flex;
  max-height: 30rem;
  flex-direction: column;
  gap: 7px;
  padding-right: 3px;
  overflow-y: auto;
}

.risk-item {
  position: relative;
  padding: 9px 10px 9px 13px;
  cursor: pointer;
  background: #fbfcfb;
  border: 1px solid #edf1ef;
  border-radius: 7px;
  transition:
    border-color 0.18s ease,
    background 0.18s ease;
}

.risk-item:hover,
.risk-item.expanded {
  background: #fff;
  border-color: #dfe9e3;
}

.risk-item.high.expanded {
  border-color: #f3c6c1;
}

.risk-item__bar {
  position: absolute;
  top: 9px;
  bottom: 9px;
  left: 0;
  width: 3px;
  border-radius: 0 3px 3px 0;
}

.risk-item.high .risk-item__bar {
  background: var(--red);
}
.risk-item.medium .risk-item__bar {
  background: var(--orange);
}
.risk-item.low .risk-item__bar {
  background: var(--primary);
}

.risk-item__top {
  flex-wrap: wrap;
  display: flex;
  align-items: center;
  gap: 6px;
}

.risk-level {
  display: flex;
  align-items: center;
  gap: 3px;
  font-size: var(--text-small);
}

.risk-level i,
.history-summary .dot {
  width: 5px;
  height: 5px;
  background: currentColor;
  border-radius: 50%;
}

.risk-item.high .risk-level {
  color: var(--red);
}
.risk-item.medium .risk-level {
  color: #c0840d;
}
.risk-item.low .risk-level {
  color: var(--primary);
}

.risk-category,
.risk-index {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.risk-category {
  padding: 2px 4px;
  background: #f3f6f4;
  border-radius: 3px;
}

.risk-index {
  margin-left: auto;
}

.risk-chevron {
  color: var(--muted-light);
  font-size: var(--text-small);
  transition: transform 0.18s ease;
}

.risk-item.expanded .risk-chevron {
  transform: rotate(180deg);
}

.risk-item h4 {
  margin: 5px 0 4px;
  color: #3e5046;
  font-size: var(--text-body);
  font-weight: 600;
}

.risk-clause {
  padding: 5px 7px;
  overflow: hidden;
  color: var(--muted-light);
  font-family: 'STSong', 'SimSun', serif;
  font-size: var(--text-label);
  line-height: 1.55;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: #f8faf9;
  border-radius: 4px;
}

.risk-detail {
  margin-top: 7px;
  padding-top: 7px;
  border-top: 1px dashed #e8eeea;
}

.risk-advice > span,
.risk-law > span {
  display: flex;
  align-items: center;
  gap: 3px;
  color: #3b8e6c;
  font-size: var(--text-caption);
  font-weight: 600;
}

.risk-advice p {
  margin: 3px 0 6px;
  color: #65746c;
  font-size: var(--text-label);
  line-height: 1.65;
}

.risk-law {
  display: flex;
  align-items: center;
  gap: 6px;
}

.risk-law span {
  color: #7e8e85;
}

.risk-law strong {
  color: #52685b;
  font-size: var(--text-small);
  font-weight: 500;
}

.highlight-preview {
  margin-top: 11px;
  border: 1px solid #e7ede9;
  border-radius: 7px;
}

.highlight-preview__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 9px;
  color: #66776d;
  font-size: var(--text-small);
  background: #f8faf9;
  border-bottom: 1px solid #edf1ef;
}

.highlight-preview__head > span {
  display: flex;
  align-items: center;
  gap: 3px;
  font-weight: 600;
}

.highlight-preview__head > div {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted-light);
}

.highlight-preview__head i {
  width: 5px;
  height: 5px;
  margin-left: 3px;
  border-radius: 50%;
}

.highlight-preview__head i.high {
  background: var(--red);
}
.highlight-preview__head i.medium {
  background: var(--orange);
}
.highlight-preview__head i.low {
  background: var(--primary);
}

.highlight-preview__body {
  max-height: 14rem;
  padding: 9px 11px;
  overflow-y: auto;
  color: #6e7d75;
  font-family: 'STSong', 'SimSun', serif;
  font-size: var(--text-label);
  line-height: 1.9;
  white-space: pre-wrap;
}

.highlight-preview__body :deep(.risk-mark) {
  position: relative;
  padding: 1px 2px;
  color: inherit;
  border-radius: 2px;
}

.highlight-preview__body :deep(.risk-high) {
  background: #ffe2df;
  box-shadow: inset 0 -1px 0 #f7b9b3;
}
.highlight-preview__body :deep(.risk-medium) {
  background: #fff1cf;
  box-shadow: inset 0 -1px 0 #f3d589;
}
.highlight-preview__body :deep(.risk-low) {
  background: #e4f7ed;
  box-shadow: inset 0 -1px 0 #a9e0c5;
}

.mark-index {
  display: inline-grid;
  width: 22px;
  height: 22px;
  margin-left: 2px;
  place-items: center;
  color: #fff;
  font-family: var(--font);
  font-size: var(--text-badge);
  background: #d9544b;
  border-radius: 50%;
  vertical-align: 1px;
}

.review-loading,
.review-placeholder {
  display: flex;
  min-height: 610px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.scan-document {
  position: relative;
  width: 130px;
  height: 152px;
  margin-bottom: 18px;
  overflow: hidden;
  background: #f9fbfa;
  border: 1px solid #dce8e1;
  border-radius: 6px;
  box-shadow: 0 10px 24px rgba(30, 70, 50, 0.08);
}

.scan-document::before {
  display: block;
  width: 45px;
  height: 7px;
  margin: 18px auto 14px;
  content: '';
  background: #d8e5de;
  border-radius: 2px;
}

.scan-line-lines {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0 18px;
}

.scan-line-lines span {
  height: 4px;
  background: #e7eeea;
  border-radius: 2px;
}

.scan-line-lines span:nth-child(2),
.scan-line-lines span:nth-child(5) {
  width: 80%;
}

.scan-line-lines span:nth-child(3) {
  width: 92%;
}

.scan-line {
  position: absolute;
  top: 15px;
  right: 0;
  left: 0;
  z-index: 2;
  height: 1px;
  background: var(--primary);
  box-shadow: 0 0 9px rgba(22, 163, 106, 0.8);
  animation: scan 1.6s ease-in-out infinite;
}

@keyframes scan {
  0%,
  100% {
    transform: translateY(0);
    opacity: 0.5;
  }
  50% {
    transform: translateY(118px);
    opacity: 1;
  }
}

.scan-shield {
  position: absolute;
  bottom: 20px;
  left: 50%;
  display: grid;
  width: 35px;
  height: 35px;
  place-items: center;
  color: var(--primary);
  font-size: 17px;
  background: #fff;
  border: 1px solid #cfe8db;
  border-radius: 50%;
  box-shadow: 0 4px 9px rgba(22, 163, 106, 0.12);
  transform: translateX(-50%);
}

.review-loading > strong,
.review-placeholder > strong {
  color: #45584d;
  font-size: var(--text-body);
}

.review-loading > p,
.review-placeholder > p {
  margin: 5px 0 14px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.scan-progress {
  width: 260px;
  height: 3px;
  overflow: hidden;
  background: #e9f0ec;
  border-radius: 3px;
}

.scan-progress i {
  display: block;
  width: 76%;
  height: 100%;
  background: linear-gradient(90deg, #4bd49a, var(--primary));
  border-radius: 3px;
  animation: progress 1.4s ease-out;
}

@keyframes progress {
  from {
    width: 0;
  }
  to {
    width: 76%;
  }
}

.scan-stages {
  display: flex;
  gap: 12px;
  margin-top: 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.scan-stages .done {
  color: var(--primary);
}
.scan-stages .active {
  color: var(--orange);
}

.placeholder-icon {
  display: grid;
  width: 58px;
  height: 58px;
  margin-bottom: 13px;
  place-items: center;
  color: var(--muted-light);
  font-size: 26px;
  background: #f4f8f6;
  border-radius: 16px;
}

.review-placeholder p {
  max-width: 260px;
  line-height: 1.6;
  text-align: center;
}

.history-summary {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.history-summary span {
  display: flex;
  align-items: center;
  gap: 4px;
}

.history-summary .dot.green {
  color: var(--primary);
}
.history-summary .dot.orange {
  color: var(--orange);
}

.history-head {
  align-items: center;
  padding-bottom: 12px;
}

.table-wrap {
  padding-top: 0;
}

.contract-name-cell {
  display: flex;
  align-items: center;
  gap: 8px;
}

.contract-name-cell > span {
  display: grid;
  width: 27px;
  height: 29px;
  place-items: center;
  color: var(--blue);
  background: var(--blue-soft);
  border-radius: 5px;
}

.contract-name-cell > div {
  display: flex;
  flex-direction: column;
}

.contract-name-cell strong {
  color: #3e5046;
  font-size: var(--text-label);
  font-weight: 500;
}

.contract-name-cell small {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.risk-number {
  display: flex;
  align-items: center;
  gap: 6px;
}

.risk-number > strong {
  color: #3c4e44;
  font-size: var(--text-body);
}

.risk-number > span {
  display: flex;
  align-items: center;
  gap: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.risk-number i {
  width: 4px;
  height: 4px;
  margin-left: 2px;
  border-radius: 50%;
}

.risk-number i.high {
  background: var(--red);
}
.risk-number i.medium {
  background: var(--orange);
}
.risk-number i.low {
  background: var(--primary);
}

.mini-score {
  display: flex;
  align-items: center;
  gap: 5px;
}

.mini-score > span {
  position: relative;
  width: 45px;
  height: 4px;
  background: #edf2ef;
  border-radius: 4px;
}

.mini-score > span {
  background: linear-gradient(90deg, #f0a147, var(--primary));
}

.mini-score em {
  color: #607269;
  font-size: var(--text-caption);
  font-style: normal;
}

.report-dialog__cover {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 15px;
  background: linear-gradient(100deg, #f1faf5, #f9fcfb);
  border: 1px solid #dfeee6;
  border-radius: 9px;
}

.report-icon {
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  color: var(--primary);
  font-size: 18px;
  background: #fff;
  border-radius: 10px;
}

.report-dialog__cover h3 {
  margin: 0;
  color: #2f493b;
  font-size: var(--text-subhead);
}

.report-dialog__cover p {
  margin: 3px 0 0;
  color: var(--muted-light);
  font-size: var(--text-label);
}

.report-score {
  margin-left: auto;
  color: #158a5e;
  font-size: 27px;
  font-weight: 700;
}

.report-score small {
  margin-left: 2px;
  color: var(--muted-light);
  font-size: var(--text-small);
  font-weight: 400;
}

.report-overview {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
  margin: 12px 0;
}

.report-overview div {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 10px;
  background: #f8faf9;
  border-radius: 7px;
}

.report-overview span {
  color: var(--muted-light);
  font-size: var(--text-small);
}

.report-overview strong {
  margin-top: 3px;
  color: #405347;
  font-size: 18px;
}

.report-overview .high strong {
  color: var(--red);
}
.report-overview .medium strong {
  color: var(--orange);
}
.report-overview .low strong {
  color: var(--primary);
}

.report-section {
  margin-top: 15px;
}

.report-section h4 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 8px;
  color: #44594c;
  font-size: var(--text-reading);
}

.report-section h4 span {
  color: var(--primary);
  font-size: var(--text-small);
}

.report-suggestion {
  margin-bottom: 7px;
  padding: 10px 12px;
  background: #fbfcfb;
  border: 1px solid #ebf0ed;
  border-radius: 6px;
}

.report-suggestion strong {
  color: #4e6558;
  font-size: var(--text-body);
}

.report-suggestion p {
  margin: 4px 0 0;
  color: #7e8e85;
  font-size: var(--text-label);
  line-height: 1.7;
}

.report-laws {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.report-laws span {
  padding: 5px 8px;
  color: #547264;
  font-size: var(--text-label);
  background: #f3f8f5;
  border: 1px solid #e2ece6;
  border-radius: 4px;
}

.report-disclaimer {
  display: flex;
  gap: 5px;
  margin-top: 14px;
  padding: 8px 10px;
  color: #9b7c3c;
  font-size: var(--text-small);
  line-height: 1.6;
  background: #fffbf2;
  border: 1px solid #f2e6c8;
  border-radius: 6px;
}

@media (max-width: 1150px) {
  .review-workbench {
    grid-template-columns: minmax(0, 1fr);
  }

  .input-panel,
  .result-panel {
    min-height: auto;
  }

  .contract-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 800px) {
  .review-steps {
    flex-wrap: wrap;
  }

  .step-line,
  .step-side {
    display: none;
  }

  .risk-overview {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .risk-counts {
    width: 100%;
  }

  .history-head {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }
}

.text-area-toolbar,
.text-area-toolbar > div,
.review-options,
.textarea-footer,
.score-meta,
.result-tabs,
.highlight-preview__head,
.history-summary,
.report-dialog__cover,
.risk-law,
.upload-tip {
  flex-wrap: wrap;
  row-gap: 6px;
}
.review-options :deep(.el-check-tag) {
  line-height: 1.5;
}
.risk-law strong,
.risk-advice p,
.highlight-preview__body {
  overflow-wrap: anywhere;
}
.risk-item.expanded .risk-clause {
  white-space: normal;
  overflow-wrap: anywhere;
  line-height: 1.65;
}
@media (max-width: 1200px) {
  .review-steps {
    flex-wrap: wrap;
  }
  .step-side {
    flex-basis: 100%;
  }
}
@media (max-width: 700px) {
  .result-tabs {
    column-gap: 10px;
  }
  .result-content {
    padding-inline: 12px;
  }
  .report-overview {
    grid-template-columns: repeat(2, 1fr);
  }
  .risk-counts div {
    flex: 1;
  }
  .score-copy {
    flex-basis: 10rem;
  }
  .input-tabs button {
    height: auto;
    min-height: 36px;
  }
  .scan-progress {
    max-width: 100%;
  }
}
@media (max-width: 520px) {
  .contract-stat {
    padding: 12px;
    gap: 6px;
    align-content: flex-start;
  }
  .contract-stat > :last-child {
    width: 100%;
    margin-left: 0;
  }
}

.semantic-panel {
  margin-top: 12px;
  padding: 12px 14px;
  background: #fbfdfc;
  border: 1px dashed #cfe3d8;
  border-radius: 10px;
}

.semantic-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.semantic-head > div {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1 1 260px;
}

.semantic-head strong {
  color: var(--ink);
  font-size: var(--text-label);
}

.semantic-head span {
  color: var(--ink-soft);
  font-size: var(--text-small);
  line-height: 1.6;
}

.semantic-note {
  margin: 8px 0 0;
  color: var(--ink-soft);
  font-size: var(--text-small);
  line-height: 1.7;
}

.semantic-note.error {
  color: var(--red);
}

.semantic-list {
  margin-top: 8px;
  display: grid;
  gap: 8px;
}

.semantic-item {
  padding: 10px 12px;
  background: #fff;
  border: 1px solid #e6eeea;
  border-left: 3px solid var(--orange);
  border-radius: 8px;
}

.semantic-item.high {
  border-left-color: var(--red);
}
.semantic-item.low {
  border-left-color: var(--primary);
}

.semantic-item__top {
  display: flex;
  gap: 6px;
  margin-bottom: 4px;
}

.semantic-item > strong {
  display: block;
  color: var(--ink);
  font-size: var(--text-label);
  line-height: 1.5;
}

.semantic-item p {
  margin: 4px 0 0;
  color: var(--ink-soft);
  font-size: var(--text-small);
  line-height: 1.7;
  overflow-wrap: anywhere;
}
</style>
