<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import echarts from '../utils/echarts'
import BaseChart from '../components/BaseChart.vue'
import PageHeader from '../components/PageHeader.vue'
import StatCard from '../components/StatCard.vue'
import chinaMap from '../assets/china.json'
import { campusPoints, knowledgeArticles, knowledgeCategoryCounts, userProfile } from '../data/mock'
import { consultationModeLabel, consultationStore } from '../utils/consultationStore'
import { contractStore } from '../utils/contractStore'
import { documentStore } from '../utils/documentStore'
import { profileStore } from '../utils/profileStore'
import { quizStore } from '../utils/quizStore'

echarts.registerMap('china', chinaMap as unknown as Parameters<typeof echarts.registerMap>[1])

interface DashboardStats {
  consultations: Array<{
    id: string
    title: string
    time: string
    category?: string
    generationMode?: string
    modeLabel?: string
  }>
  documents: Array<{ id: string; name: string; time: string; updatedAt?: string; status: string }>
  contracts: Array<{ id: string; name: string; time: string; updatedAt?: string; risks: number }>
  attempts: Array<{ id: string; score: number; time: string; correctCount: number; total: number }>
}

interface ActivityItem {
  id: string
  type: string
  typeTone: string
  title: string
  time: string
  status: string
  sort: number
}

const router = useRouter()
const timeRange = ref('近30天')
const activityRange = ref('全部动态')

const localStats = ref<DashboardStats>({ consultations: [], documents: [], contracts: [], attempts: [] })
const localProfile = ref(profileStore.load({ ...userProfile }).profile)
const displayName = computed(() => localProfile.value.realName || userProfile.realName)
const greetingName = computed(() => {
  const name = displayName.value
  return name.endsWith('同学') ? name : `${name}同学`
})

function refreshLocalStats() {
  localStats.value = {
    consultations: consultationStore.list() as DashboardStats['consultations'],
    documents: documentStore.list() as DashboardStats['documents'],
    contracts: contractStore.list() as DashboardStats['contracts'],
    attempts: quizStore.list() as DashboardStats['attempts']
  }
  localProfile.value = profileStore.load({ ...userProfile }).profile
}
onMounted(refreshLocalStats)

const statCards = computed(() => {
  const attempts = localStats.value.attempts
  const bestScore = attempts.length ? Math.max(...attempts.map((item) => item.score)) : null
  return [
    {
      label: '本机法律咨询',
      value: localStats.value.consultations.length,
      unit: '次',
      icon: 'ChatDotRound',
      tone: 'blue',
      description: '保存在当前浏览器的 Agent 问答'
    },
    {
      label: '本机文书生成',
      value: localStats.value.documents.length,
      unit: '份',
      icon: 'Document',
      tone: 'green',
      description: '当前浏览器的文书生成记录'
    },
    {
      label: '本机合同审查',
      value: localStats.value.contracts.length,
      unit: '份',
      icon: 'DocumentChecked',
      tone: 'orange',
      description: '本地规则审查保存的记录'
    },
    {
      label: '普法测评完成',
      value: attempts.length,
      unit: '次',
      icon: 'Aim',
      tone: 'red',
      description: bestScore === null ? '暂无测评记录' : `本机最高 ${bestScore} 分`
    },
    {
      label: '普法知识库条目',
      value: knowledgeArticles.length,
      unit: '条',
      icon: 'Reading',
      tone: 'purple',
      description: `覆盖 ${Object.keys(knowledgeCategoryCounts).length} 个法律分类`
    }
  ]
})

const lineDays = computed(
  () => (({ 今日: 1, 近7天: 7, 近30天: 30, 本学期: 120 }) as Record<string, number>)[timeRange.value] || 30
)

// 按本机咨询记录的真实保存日期统计，不做任何平滑或补造数据。
const lineData = computed(() => {
  const days = lineDays.value
  const counts = new Map<string, number>()
  for (const record of localStats.value.consultations) {
    const day = String(record.time || '').slice(0, 10)
    if (day) counts.set(day, (counts.get(day) || 0) + 1)
  }
  const dates: string[] = []
  const values: number[] = []
  const end = new Date()
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = new Date(end.getFullYear(), end.getMonth(), end.getDate() - i)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    dates.push(
      days <= 7
        ? `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
        : `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    )
    values.push(counts.get(key) || 0)
  }
  return { dates, values }
})

const periodConsultCount = computed(() => lineData.value.values.reduce((sum, value) => sum + value, 0))

const lineOption = computed(() => {
  const { dates, values } = lineData.value
  return {
    animationDuration: 900,
    grid: { left: 10, right: 16, top: 34, bottom: 8, containLabel: true },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(20,37,31,.94)',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 15 },
      padding: [9, 12],
      axisPointer: { type: 'line', lineStyle: { color: '#9cc9b4', type: 'dashed' } },
      formatter: (params: Array<{ axisValue?: string; value?: number }>) =>
        `${params[0]?.axisValue ?? ''}<br/><b style="font-size:15px">${params[0]?.value ?? 0}</b> 次本机咨询`
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: dates,
      axisLine: { lineStyle: { color: '#e8eeea' } },
      axisTick: { show: false },
      axisLabel: { color: '#65766d', fontSize: 13, interval: 'auto', hideOverlap: true }
    },
    yAxis: {
      type: 'value',
      splitNumber: 4,
      axisLabel: { color: '#65766d', fontSize: 13 },
      splitLine: { lineStyle: { color: '#eef3f0', type: 'dashed' } }
    },
    series: [
      {
        name: '咨询量',
        type: 'line',
        smooth: 0.35,
        symbol: 'circle',
        symbolSize: 5,
        showSymbol: false,
        data: values,
        lineStyle: { width: 2.5, color: '#16a36a' },
        itemStyle: { color: '#16a36a', borderColor: '#fff', borderWidth: 2 },
        emphasis: { scale: 1.4 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(22,163,106,.22)' },
            { offset: 1, color: 'rgba(22,163,106,.015)' }
          ])
        }
      }
    ]
  }
})

const PIE_COLORS = ['#16a36a', '#3c8ee8', '#f0a13a', '#8b6fe8', '#e8615a', '#37b3b3', '#d673b8', '#93b44a']

const pieStats = computed(() => {
  const counts = new Map<string, number>()
  for (const record of localStats.value.consultations) {
    const category = record.category || '综合法律咨询'
    counts.set(category, (counts.get(category) || 0) + 1)
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, value], index) => ({ name, value, color: PIE_COLORS[index % PIE_COLORS.length] }))
})

const pieOption = computed(() => ({
  animationDuration: 900,
  color: pieStats.value.map((item) => item.color),
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(20,37,31,.94)',
    borderWidth: 0,
    textStyle: { color: '#fff', fontSize: 15 },
    formatter: '{b}<br/>{c} 次本机咨询（{d}%）'
  },
  legend: {
    type: 'scroll',
    icon: 'circle',
    itemWidth: 7,
    itemHeight: 7,
    itemGap: 13,
    textStyle: { color: '#66756d', fontSize: 13 },
    formatter: (name: string) => {
      const item = pieStats.value.find((entry) => entry.name === name)
      return `${name}  ${item?.value ?? 0} 次`
    }
  },
  series: [
    {
      name: '咨询分类',
      type: 'pie',
      avoidLabelOverlap: true,
      itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 5 },
      label: { show: false },
      emphasis: {
        scaleSize: 5,
        label: { show: true, fontSize: 15, fontWeight: 600, color: '#17231e', formatter: '{d}%' }
      },
      data: pieStats.value.map(({ name, value }) => ({ name, value }))
    }
  ],
  title: {
    text: String(localStats.value.consultations.length),
    subtext: '本机咨询',
    textAlign: 'center',
    textStyle: { color: '#17231e', fontSize: 23 },
    subtextStyle: { color: '#65766d', fontSize: 13 },
    itemGap: 5,
    padding: 0
  },
  media: [
    {
      query: { maxWidth: 359 },
      option: {
        title: { left: '50%', top: 80 },
        series: [{ center: ['50%', 102], radius: [55, 82] }],
        legend: { orient: 'horizontal', left: 'center', top: 212, width: '92%', right: 'auto' }
      }
    },
    {
      option: {
        title: { left: '29%', top: 109 },
        series: [{ center: ['29%', '50%'], radius: [60, 86] }],
        legend: { orient: 'vertical', right: 2, top: 'center', left: 'auto', width: 'auto' }
      }
    }
  ]
}))

const mapOption = computed(() => ({
  animationDuration: 1000,
  tooltip: {
    trigger: 'item',
    backgroundColor: 'rgba(20,37,31,.95)',
    borderWidth: 0,
    padding: [11, 14],
    textStyle: { color: '#fff', fontSize: 15 },
    formatter: (params: { seriesType?: string; name?: string }) => {
      if (params.seriesType !== 'effectScatter') return params.name ?? ''
      const point = campusPoints.find((item) => item.name === params.name)
      if (!point) return params.name ?? ''
      return `<b style="font-size:15px">${point.name}</b><br/><span style="color:#a9c9b9">${point.city} · 演示点位（非实时数据）</span>`
    }
  },
  geo: {
    map: 'china',
    roam: false,
    zoom: 1.16,
    left: 5,
    right: 5,
    top: 24,
    bottom: 0,
    itemStyle: {
      areaColor: '#eef5f1',
      borderColor: '#c9dcd2',
      borderWidth: 0.8,
      shadowColor: 'rgba(22,163,106,.08)',
      shadowBlur: 14
    },
    emphasis: {
      itemStyle: { areaColor: '#e2f2ea', borderColor: '#6dbda0' },
      label: { show: false }
    },
    select: { disabled: true }
  },
  series: [
    {
      name: '法律服务点',
      type: 'effectScatter',
      coordinateSystem: 'geo',
      data: campusPoints,
      symbolSize: (value: number[]) => Math.max(6, value[2] / 8),
      rippleEffect: { brushType: 'stroke', scale: 3, period: 4 },
      itemStyle: {
        color: (params: { data?: { risk?: string } }) => {
          if (params.data?.risk === '中风险') return '#f4ae37'
          return '#13a46b'
        },
        shadowBlur: 8,
        shadowColor: 'rgba(22,163,106,.35)'
      },
      emphasis: { scale: 1.5 }
    }
  ]
}))

function parseTime(text: unknown): number {
  const value = Date.parse(String(text || '').replace(/\//g, '-'))
  return Number.isNaN(value) ? 0 : value
}

// 最近动态只汇总当前浏览器保存的真实业务记录。
const recentActivities = computed(() => {
  const items: ActivityItem[] = []
  for (const record of localStats.value.consultations) {
    items.push({
      id: `zx-${record.id}`,
      type: '法律咨询',
      typeTone: 'blue',
      title: record.title,
      time: record.time,
      status: record.modeLabel || consultationModeLabel(record.generationMode),
      sort: parseTime(record.time)
    })
  }
  for (const record of localStats.value.documents) {
    items.push({
      id: `ws-${record.id}`,
      type: '文书生成',
      typeTone: 'orange',
      title: record.name,
      time: record.updatedAt || record.time,
      status: record.status,
      sort: parseTime(record.updatedAt || record.time)
    })
  }
  for (const record of localStats.value.contracts) {
    items.push({
      id: `ht-${record.id}`,
      type: '合同审查',
      typeTone: 'green',
      title: record.name,
      time: record.updatedAt || record.time,
      status: `命中 ${record.risks} 项`,
      sort: parseTime(record.updatedAt || record.time)
    })
  }
  for (const record of localStats.value.attempts) {
    items.push({
      id: `qs-${record.id}`,
      type: '普法测评',
      typeTone: 'purple',
      title: `普法测评 ${record.score} 分`,
      time: record.time,
      status: `答对 ${record.correctCount}/${record.total}`,
      sort: parseTime(record.time)
    })
  }
  return items.sort((left, right) => right.sort - left.sort).slice(0, 6)
})

const filteredDynamics = computed(() => {
  if (activityRange.value === '咨询动态') return recentActivities.value.filter((item) => item.type === '法律咨询')
  if (activityRange.value === '文书与审查')
    return recentActivities.value.filter((item) => ['文书生成', '合同审查'].includes(item.type))
  if (activityRange.value === '测评动态') return recentActivities.value.filter((item) => item.type === '普法测评')
  return recentActivities.value
})

function goToAgent() {
  router.push('/agent')
}

function goToRisk() {
  router.push('/risk')
}
</script>

<template>
  <div class="dashboard-page">
    <PageHeader
      title="首页"
      subtitle="统计与最近动态来自当前浏览器保存的本机记录；校园点位地图为固定演示数据"
      @refresh="refreshLocalStats"
    >
      <template #extra>
        <el-select v-model="timeRange" size="small" style="width: 120px">
          <el-option label="今日" value="今日" />
          <el-option label="近7天" value="近7天" />
          <el-option label="近30天" value="近30天" />
          <el-option label="本学期" value="本学期" />
        </el-select>
      </template>
    </PageHeader>

    <section class="welcome-banner">
      <div class="welcome-banner__content">
        <div class="welcome-banner__eyebrow"><span></span> YOUTH LEGAL GUARD</div>
        <h2>法治护航青春，AI 让法律触手可及</h2>
        <p>你好，{{ greetingName }}。可以从兼职、租房或网络权益问题开始咨询，也可以浏览风险提示。</p>
        <div class="welcome-banner__actions">
          <el-button type="primary" size="small" @click="goToAgent">
            <el-icon><ChatDotRound /></el-icon>
            向 Agent 咨询
          </el-button>
          <button class="banner-text-btn" type="button" @click="goToRisk">
            查看风险预警 <el-icon><Right /></el-icon>
          </button>
        </div>
      </div>
      <div class="welcome-banner__art" aria-hidden="true">
        <div class="art-shield">
          <el-icon><School /></el-icon>
        </div>
        <div class="art-ring ring-one"></div>
        <div class="art-ring ring-two"></div>
        <div class="art-point point-one"><span></span>兼职维权</div>
        <div class="art-point point-two"><span></span>反诈预警</div>
        <div class="art-point point-three"><span></span>合同审查</div>
      </div>
    </section>

    <div class="stat-grid">
      <StatCard v-for="item in statCards" :key="item.label" v-bind="item" />
    </div>

    <div class="section-grid two-col dashboard-charts">
      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>本机咨询量趋势</h3>
            </div>
            <p>近 {{ lineDays }} 天本机咨询次数（按保存时间统计）· 单位：次</p>
          </div>
          <div class="chart-summary">
            <span>区间内本机咨询</span>
            <strong>{{ periodConsultCount }}</strong>
          </div>
        </div>
        <div class="panel-body chart-body">
          <BaseChart :option="lineOption" height="262px" />
        </div>
      </section>

      <section class="panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>咨询分类占比</h3>
            </div>
            <p>按本机咨询记录检索到的知识分类汇总</p>
          </div>
        </div>
        <div class="panel-body chart-body">
          <BaseChart :option="pieOption" height="262px" />
        </div>
      </section>
    </div>

    <div class="section-grid dashboard-bottom">
      <section class="panel map-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>校园法律服务点位示意（演示）</h3>
            </div>
            <p>以下点位为固定演示数据，不代表真实服务点或实时咨询量</p>
          </div>
          <div class="map-legend">
            <span><i class="normal"></i>演示点位</span>
            <em>演示点位 {{ campusPoints.length }}</em>
          </div>
        </div>
        <div class="map-wrap">
          <BaseChart :option="mapOption" height="338px" />
          <div class="map-tip">
            <el-icon><Pointer /></el-icon>
            地图点位为固定演示数据，不随本机记录变化
          </div>
        </div>
      </section>

      <section class="panel dynamics-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>最近动态</h3>
            </div>
            <p>由本机咨询、文书、合同与测评记录汇总</p>
          </div>
          <el-select v-model="activityRange" class="mini-select" size="small" style="width: 125px">
            <el-option label="全部动态" value="全部动态" />
            <el-option label="咨询动态" value="咨询动态" />
            <el-option label="文书与审查" value="文书与审查" />
            <el-option label="测评动态" value="测评动态" />
          </el-select>
        </div>
        <div v-if="!filteredDynamics.length" class="panel-empty">
          暂无本机动态；在 Agent 咨询、生成文书、审查合同或完成测评后会显示在这里。
        </div>
        <div v-else class="activity-list">
          <div v-for="item in filteredDynamics" :key="item.id" class="activity-item">
            <span class="activity-item__mark" :class="item.typeTone"></span>
            <div class="activity-item__body">
              <strong>{{ item.title }}</strong>
              <div>
                <span class="tag" :class="item.typeTone">{{ item.type }}</span>
                <span>{{ item.time }}</span>
              </div>
            </div>
            <span class="activity-item__status">{{ item.status }}</span>
          </div>
        </div>
        <button class="panel-more" type="button" @click="router.push('/consult-records')">
          查看全部服务记录 <el-icon><Right /></el-icon>
        </button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.welcome-banner {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 146px;
  margin-bottom: 15px;
  padding: 24px 30px;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 84% 10%, rgba(78, 228, 159, 0.28), transparent 27%),
    linear-gradient(112deg, #153a2c 0%, #14583e 58%, #11744e 100%);
  border-radius: 16px;
  box-shadow: 0 12px 28px rgba(20, 89, 62, 0.16);
}

.welcome-banner::before {
  position: absolute;
  inset: 0;
  content: '';
  opacity: 0.15;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.13) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.13) 1px, transparent 1px);
  background-size: 28px 28px;
  mask-image: linear-gradient(90deg, transparent 10%, #000 100%);
}

.welcome-banner__content {
  position: relative;
  z-index: 2;
}

.welcome-banner__eyebrow {
  display: flex;
  align-items: center;
  gap: 7px;
  color: rgba(228, 255, 240, 0.5);
  font-size: var(--text-small);
  font-weight: 700;
  letter-spacing: 1.6px;
}

.welcome-banner__eyebrow span {
  width: 15px;
  height: 1px;
  background: #5ae5a4;
}

.welcome-banner h2 {
  margin: 10px 0 7px;
  font-size: var(--text-banner);
  font-weight: 650;
  letter-spacing: 0.4px;
}

.welcome-banner p {
  margin: 0;
  color: rgba(233, 252, 242, 0.85);
  font-size: var(--text-label);
}

.welcome-banner__actions {
  display: flex;
  align-items: center;
  gap: 18px;
  margin-top: 17px;
}

.welcome-banner__actions .el-button {
  padding: 0 15px;
  color: #0a6847;
  font-size: var(--text-label);
  font-weight: 600;
  background: #fff;
  border-color: #fff;
}

.welcome-banner__actions .el-button:hover {
  color: #075a3c;
  background: #eafff4;
  border-color: #eafff4;
}

.banner-text-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0;
  color: rgba(234, 255, 244, 0.7);
  font-size: var(--text-label);
  background: transparent;
  border: 0;
  cursor: pointer;
}

.banner-text-btn:hover {
  color: #fff;
}

.welcome-banner__art {
  position: absolute;
  top: 0;
  right: 34px;
  width: 330px;
  height: 100%;
}

.art-shield {
  position: absolute;
  top: 35px;
  left: 126px;
  display: grid;
  width: 66px;
  height: 72px;
  place-items: center;
  color: rgba(234, 255, 245, 0.92);
  font-size: 28px;
  background: linear-gradient(145deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.04));
  border: 1px solid rgba(255, 255, 255, 0.17);
  border-radius: 23px 23px 30px 30px;
  box-shadow: 0 15px 30px rgba(1, 33, 21, 0.17);
  backdrop-filter: blur(6px);
}

.art-ring {
  position: absolute;
  border: 1px solid rgba(126, 240, 184, 0.18);
  border-radius: 50%;
}

.ring-one {
  top: 11px;
  left: 86px;
  width: 145px;
  height: 145px;
}

.ring-two {
  top: -1px;
  left: 74px;
  width: 168px;
  height: 168px;
  border-style: dashed;
}

.art-point {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 9px;
  color: rgba(240, 255, 248, 0.72);
  font-size: var(--text-caption);
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 20px;
  backdrop-filter: blur(5px);
}

.art-point span {
  width: 4px;
  height: 4px;
  background: #65edaf;
  border-radius: 50%;
}

.point-one {
  top: 23px;
  left: 16px;
}
.point-two {
  top: 68px;
  right: 2px;
}
.point-three {
  bottom: 15px;
  left: 34px;
}

.chart-summary {
  display: flex;
  align-items: center;
  gap: 7px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.chart-summary strong {
  color: var(--ink);
  font-size: var(--text-heading);
}

.chart-summary i {
  padding: 2px 5px;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
  background: var(--primary-soft);
  border-radius: 4px;
}

.chart-body {
  padding-top: 0;
}

.mini-select :deep(.el-select__wrapper) {
  min-height: var(--el-component-size-small);
  padding: 0 8px;
  font-size: var(--text-label);
  background: #f8faf9;
  box-shadow: 0 0 0 1px #ecf1ee inset;
}

.dashboard-bottom {
  grid-template-columns: minmax(0, 1.65fr) minmax(310px, 0.85fr);
  margin-top: 15px;
}

.map-legend {
  display: flex;
  align-items: center;
  gap: 13px;
  padding-top: 3px;
  color: var(--muted);
  font-size: var(--text-small);
}

.map-legend span {
  display: flex;
  align-items: center;
  gap: 4px;
}

.map-legend i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.map-legend i.normal {
  background: var(--primary);
}
.map-legend i.warn {
  background: var(--orange);
}
.map-legend em {
  padding: 3px 7px;
  color: var(--primary);
  font-style: normal;
  background: var(--primary-soft);
  border-radius: 4px;
}

.map-wrap {
  position: relative;
  padding: 0 8px 3px;
}

.map-float-card {
  position: absolute;
  top: 12px;
  left: 16px;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 11px;
  background: rgba(255, 255, 255, 0.92);
  border: 1px solid #e4ede8;
  border-radius: 10px;
  box-shadow: 0 8px 18px rgba(24, 58, 41, 0.08);
  backdrop-filter: blur(8px);
}

.map-float-card__icon {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 8px;
}

.map-float-card div:nth-child(2) {
  display: flex;
  flex-direction: column;
}

.map-float-card span {
  color: var(--muted);
  font-size: var(--text-small);
}

.map-float-card strong {
  margin-top: 2px;
  color: var(--ink);
  font-size: 16px;
}

.map-float-card strong small {
  margin-left: 2px;
  color: var(--muted);
  font-size: var(--text-small);
  font-weight: 400;
}

.map-float-card i {
  align-self: flex-start;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
}

.map-tip {
  position: absolute;
  right: 18px;
  bottom: 13px;
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.activity-list {
  padding: 8px 16px 4px;
}

.activity-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 3px;
  border-bottom: 1px solid #f1f4f2;
}

.activity-item:last-child {
  border-bottom: 0;
}

.activity-item__mark {
  flex: 0 0 5px;
  width: 5px;
  height: 5px;
  margin-top: 5px;
  background: var(--primary);
  border-radius: 50%;
  box-shadow: 0 0 0 3px rgba(22, 163, 106, 0.09);
}

.activity-item__mark.blue {
  background: var(--blue);
  box-shadow: 0 0 0 3px rgba(50, 119, 246, 0.09);
}
.activity-item__mark.red {
  background: var(--red);
  box-shadow: 0 0 0 3px rgba(239, 83, 80, 0.09);
}
.activity-item__mark.orange {
  background: var(--orange);
  box-shadow: 0 0 0 3px rgba(245, 158, 11, 0.09);
}
.activity-item__mark.purple {
  background: var(--purple);
  box-shadow: 0 0 0 3px rgba(124, 108, 231, 0.09);
}
.activity-item__mark.cyan {
  background: var(--cyan);
  box-shadow: 0 0 0 3px rgba(20, 169, 183, 0.09);
}

.activity-item__body {
  flex: 1;
  min-width: 0;
}

.activity-item__body strong {
  display: block;
  overflow: hidden;
  color: var(--ink-soft);
  font-size: var(--text-body);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.activity-item__body > div {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 5px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.activity-item__body .tag {
  min-height: 1.5rem;
  padding: 0 5px;
  font-size: var(--text-caption);
}

.activity-item__status {
  padding-top: 7px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  white-space: nowrap;
}

.panel-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: calc(100% - 32px);
  height: 31px;
  margin: 5px 16px 14px;
  color: #708078;
  font-size: var(--text-label);
  background: #f8faf9;
  border: 1px solid #edf2ef;
  border-radius: 7px;
  cursor: pointer;
}

.panel-more:hover {
  color: var(--primary);
  border-color: #cae9d9;
}

@media (max-width: 980px) {
  .dashboard-bottom {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 700px) {
  .welcome-banner {
    padding: 18px;
  }

  .welcome-banner h2 {
    font-size: var(--text-metric);
  }
}

.welcome-banner__content {
  max-width: calc(100% - 320px);
}
.welcome-banner p {
  line-height: 1.7;
}
.welcome-banner__actions,
.map-legend,
.chart-summary,
.activity-item__body > div {
  flex-wrap: wrap;
  row-gap: 6px;
}
.dashboard-charts {
  grid-template-columns: minmax(0, 1.6fr) minmax(405px, 1fr);
}
@media (max-width: 1100px) {
  .welcome-banner__art {
    display: none;
  }
  .welcome-banner__content {
    max-width: none;
  }
  .dashboard-charts {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 700px) {
  .map-float-card {
    position: static;
    margin: 0 12px 12px;
  }
  .map-tip {
    position: static;
    margin: 12px;
  }
}

.panel-empty {
  padding: 18px 4px;
  color: var(--muted-light);
  font-size: var(--text-small);
  line-height: 1.8;
}
</style>
