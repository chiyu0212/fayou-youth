<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import echarts from '../utils/echarts'
import PageHeader from '../components/PageHeader.vue'
import BaseChart from '../components/BaseChart.vue'
import { riskAlerts, riskNews } from '../data/mock'

const trendRange = ref('近30天')
const alertFilter = ref('全部等级')
const newsFilter = ref('全部资讯')
const RISK_SUBSCRIBE_KEY = 'fayou.riskSubscribe.v1'
const subscribed = ref(
  (() => {
    try {
      return localStorage.getItem(RISK_SUBSCRIBE_KEY) === '1'
    } catch {
      return false
    }
  })()
)

const riskTypes = [
  { name: '校园贷 / 刷单诈骗', value: 32, count: 286, color: '#ef5350' },
  { name: '无劳动合同兼职', value: 24, count: 214, color: '#f59e0b' },
  { name: '租房霸王条款', value: 18, count: 162, color: '#3277f6' },
  { name: '网络图片侵权', value: 13, count: 117, color: '#7c6ce7' },
  { name: '其他校园风险', value: 8, count: 72, color: '#14a9b7' },
  { name: '校园霸凌', value: 5, count: 45, color: '#16a36a' }
]

const compareRows = [
  { label: '刷单 / 虚假兼职', school: 42, benchmark: 28, tone: 'red' },
  { label: '租房合同风险', school: 31, benchmark: 24, tone: 'orange' },
  { label: '网络侵权', school: 18, benchmark: 21, tone: 'green' },
  { label: '知识产权', school: 12, benchmark: 15, tone: 'green' }
]

const filteredAlerts = computed(() => {
  if (alertFilter.value === '全部等级') return riskAlerts
  const levelMap: Record<string, string> = { 高风险: 'high', 中风险: 'medium', 低风险: 'low' }
  return riskAlerts.filter((item) => item.level === levelMap[alertFilter.value])
})

const filteredNews = computed(() => {
  if (newsFilter.value === '全部资讯') return riskNews
  return riskNews.filter((item) => item.tag === newsFilter.value)
})

const trendOption = computed(() => {
  const dates = []
  const now = new Date('2026-10-26T12:00:00')
  for (let i = 29; i >= 0; i -= 1) {
    const day = new Date(now)
    day.setDate(day.getDate() - i)
    dates.push(`${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`)
  }
  const high = [
    5, 7, 6, 8, 9, 8, 11, 10, 12, 11, 13, 12, 14, 13, 12, 15, 14, 16, 15, 14, 16, 18, 17, 16, 19, 20, 18, 21, 20, 22
  ]
  const medium = [
    16, 18, 17, 20, 21, 19, 23, 24, 22, 25, 27, 26, 28, 29, 27, 31, 30, 32, 34, 33, 31, 35, 34, 36, 38, 37, 35, 39, 38,
    40
  ]
  const low = [
    10, 11, 9, 12, 13, 12, 14, 13, 15, 16, 15, 17, 16, 18, 17, 19, 18, 20, 19, 18, 21, 20, 22, 21, 23, 22, 24, 23, 25,
    24
  ]
  return {
    animationDuration: 1000,
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(25,37,31,.95)',
      borderWidth: 0,
      textStyle: { color: '#fff', fontSize: 15 },
      padding: [9, 12],
      axisPointer: { type: 'line', lineStyle: { color: '#aab8b0', type: 'dashed' } }
    },
    legend: {
      top: 0,
      right: 4,
      icon: 'roundRect',
      itemWidth: 8,
      itemHeight: 3,
      itemGap: 14,
      textStyle: { color: '#718078', fontSize: 13 }
    },
    grid: { left: 7, right: 12, top: 56, bottom: 8, containLabel: true },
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
      name: '预警 / 起',
      nameTextStyle: { color: '#65766d', fontSize: 13, padding: [0, 0, 0, -10] },
      axisLabel: { color: '#65766d', fontSize: 13 },
      splitLine: { lineStyle: { color: '#eef3f0', type: 'dashed' } }
    },
    series: [
      {
        name: '高风险',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: high,
        lineStyle: { color: '#ef5350', width: 2 },
        itemStyle: { color: '#ef5350' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(239,83,80,.16)' },
            { offset: 1, color: 'rgba(239,83,80,0)' }
          ])
        }
      },
      {
        name: '中风险',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: medium,
        lineStyle: { color: '#f0a42b', width: 2 },
        itemStyle: { color: '#f0a42b' }
      },
      {
        name: '低风险',
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: low,
        lineStyle: { color: '#16a36a', width: 2 },
        itemStyle: { color: '#16a36a' }
      }
    ]
  }
})

const barOption = computed(() => ({
  animationDuration: 900,
  grid: { left: 8, right: 38, top: 10, bottom: 5, containLabel: true },
  tooltip: {
    trigger: 'axis',
    axisPointer: { type: 'shadow' },
    backgroundColor: 'rgba(25,37,31,.95)',
    borderWidth: 0,
    textStyle: { color: '#fff', fontSize: 15 },
    formatter: (params: Array<{ name: string; value: number }>) =>
      `${params[0].name}<br/>预警占比：<b>${params[0].value}%</b>`
  },
  xAxis: {
    type: 'value',
    max: 40,
    splitNumber: 3,
    axisLabel: { color: '#65766d', fontSize: 13, formatter: '{value}%' },
    splitLine: { lineStyle: { color: '#eef3f0', type: 'dashed' } }
  },
  yAxis: {
    type: 'category',
    inverse: true,
    data: riskTypes.map((item) => item.name),
    axisTick: { show: false },
    axisLine: { show: false },
    axisLabel: { color: '#5e7066', fontSize: 13 }
  },
  series: [
    {
      type: 'bar',
      barWidth: 10,
      showBackground: true,
      backgroundStyle: { color: '#f3f7f5', borderRadius: 5 },
      label: { show: true, position: 'right', color: '#5d6e64', fontSize: 13, formatter: '{c}%' },
      data: riskTypes.map((item) => ({
        value: item.value,
        itemStyle: {
          color: new echarts.graphic.LinearGradient(1, 0, 0, 0, [
            { offset: 0, color: item.color },
            { offset: 1, color: `${item.color}b8` }
          ]),
          borderRadius: 5
        }
      }))
    }
  ]
}))

function handleSubscribe() {
  subscribed.value = !subscribed.value
  try {
    localStorage.setItem(RISK_SUBSCRIBE_KEY, subscribed.value ? '1' : '0')
  } catch {
    // 本地存储不可用时仅在本次页面会话保留偏好
  }
  ElMessage.success(
    subscribed.value ? '已在本机记录订阅偏好；当前演示版本不会发送真实消息推送' : '已关闭并清除本机订阅偏好'
  )
}

function actionAlert(alert: { title: string }) {
  ElMessage.info(`「${alert.title}」为固定示例预警；可在“普法知识库”按分类查看相关法律知识`)
}
</script>

<template>
  <div class="risk-page">
    <PageHeader
      title="大学生法律风险预警"
      subtitle="风险预警页面使用固定示例数据展示栏目结构，未接入实时监测或消息推送"
      :show-refresh="false"
    >
      <template #extra>
        <el-button
          :plain="!subscribed"
          :type="subscribed ? 'primary' : 'default'"
          size="small"
          class="subscribe-btn"
          @click="handleSubscribe"
        >
          <el-icon><BellFilled v-if="subscribed" /><Bell v-else /></el-icon>
          {{ subscribed ? '已订阅预警' : '订阅预警' }}
        </el-button>
      </template>
    </PageHeader>

    <section class="risk-banner">
      <div class="risk-banner__icon">
        <span class="radar-ring"></span>
        <el-icon><WarningFilled /></el-icon>
      </div>
      <div class="risk-banner__copy">
        <div class="risk-banner__title">
          <strong>本周校园法律风险指数偏高</strong>
          <span>HIGH RISK ALERT</span>
        </div>
        <p>
          刷单诈骗与虚假兼职类预警较上周上升
          42%，已触发校园安全联动提醒。请重点提醒同学：不垫资、不刷单、不出借支付账户。
        </p>
      </div>
      <div class="risk-banner__stats">
        <div><strong>72</strong><span>本周预警</span></div>
        <div><strong>16</strong><span>高风险事件</span></div>
        <div>
          <strong>86<small>%</small></strong
          ><span>处置完成率</span>
        </div>
      </div>
      <button type="button" class="risk-banner__btn" @click="ElMessage.info('当前为固定示例数据，未接入研判简报生成')">
        查看风险研判 <el-icon><Right /></el-icon>
      </button>
    </section>

    <section class="risk-stat-grid">
      <div class="risk-stat-card">
        <div class="risk-stat-card__head">
          <span>风险预警总量</span
          ><i class="green"
            ><el-icon><Bell /></el-icon
          ></i>
        </div>
        <strong>72<small>条</small></strong>
        <div class="risk-stat-card__foot">
          <span>较上周</span><em class="up">↑ 18.2%</em>
          <div class="spark green"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        </div>
      </div>
      <div class="risk-stat-card">
        <div class="risk-stat-card__head">
          <span>高风险预警</span
          ><i class="red"
            ><el-icon><WarningFilled /></el-icon
          ></i>
        </div>
        <strong>16<small>条</small></strong>
        <div class="risk-stat-card__foot">
          <span>占比 22.2%</span><em class="up red">↑ 42%</em>
          <div class="spark red"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        </div>
      </div>
      <div class="risk-stat-card">
        <div class="risk-stat-card__head">
          <span>覆盖学生人数</span
          ><i class="blue"
            ><el-icon><UserFilled /></el-icon
          ></i>
        </div>
        <strong>3,286<small>人</small></strong>
        <div class="risk-stat-card__foot">
          <span>本学期累计</span><em class="up">↑ 12.4%</em>
          <div class="spark blue"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        </div>
      </div>
      <div class="risk-stat-card">
        <div class="risk-stat-card__head">
          <span>风险处置率</span
          ><i class="orange"
            ><el-icon><CircleCheck /></el-icon
          ></i>
        </div>
        <strong>86<small>%</small></strong>
        <div class="risk-stat-card__foot">
          <span>较上月</span><em class="up">↑ 5.6%</em>
          <div class="spark orange"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div>
        </div>
      </div>
    </section>

    <section class="alert-section">
      <div class="section-heading">
        <div>
          <div class="panel-head__title">
            <span class="panel-head__accent"></span>
            <h3>风险预警通知</h3>
          </div>
          <p>基于咨询数据、案例库与校园安全事件聚合研判</p>
        </div>
        <div class="section-heading__actions">
          <span class="live-label"><i></i> 示例数据</span>
          <el-select v-model="alertFilter" size="small" style="width: 118px">
            <el-option label="全部等级" value="全部等级" />
            <el-option label="高风险" value="高风险" />
            <el-option label="中风险" value="中风险" />
            <el-option label="低风险" value="低风险" />
          </el-select>
        </div>
      </div>

      <div class="alert-grid">
        <article v-for="alert in filteredAlerts" :key="alert.id" class="alert-card" :class="alert.level">
          <div class="alert-card__top">
            <div class="alert-card__icon">
              <el-icon><component :is="alert.icon" /></el-icon>
            </div>
            <div class="alert-card__meta">
              <span class="level-badge"><i></i>{{ alert.levelText }}</span>
              <span>{{ alert.category }}</span>
            </div>
            <span class="alert-date">{{ alert.date }}</span>
          </div>
          <h4>{{ alert.title }}</h4>
          <p>{{ alert.summary }}</p>
          <div class="alert-card__stats">
            <div>
              <span>相关咨询</span><strong>{{ alert.cases }}<small>起</small></strong>
            </div>
            <div>
              <span>周环比</span><strong class="trend">{{ alert.trend }}</strong>
            </div>
          </div>
          <div class="alert-card__footer">
            <span
              ><el-icon><Location /></el-icon> 重点影响：大学城及周边校区</span
            >
            <button type="button" @click="actionAlert(alert)">
              {{ alert.action }} <el-icon><Right /></el-icon>
            </button>
          </div>
        </article>
      </div>
    </section>

    <div class="risk-chart-row">
      <section class="panel trend-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>风险趋势监测</h3>
            </div>
            <p>近 30 天各类风险出现频次变化</p>
          </div>
          <div class="trend-head-actions">
            <div class="trend-summary"><span>累计预警</span><strong>621</strong><i>+18.2%</i></div>
            <el-select v-model="trendRange" size="small" style="width: 118px">
              <el-option label="近7天" value="近7天" />
              <el-option label="近30天" value="近30天" />
              <el-option label="本学期" value="本学期" />
            </el-select>
          </div>
        </div>
        <div class="panel-body chart-body">
          <BaseChart :option="trendOption" height="300px" />
          <div class="trend-notes">
            <div class="trend-note red">
              <span
                ><el-icon><Top /></el-icon
              ></span>
              <div>
                <strong>诈骗类风险持续上升</strong><small>近 7 天新增高风险预警 14 起，建议加强反诈提醒。</small>
              </div>
            </div>
            <div class="trend-note orange">
              <span
                ><el-icon><DataLine /></el-icon
              ></span>
              <div>
                <strong>租房风险进入季节性高峰</strong><small>毕业季与实习租房需求叠加，合同审查咨询增长 16%。</small>
              </div>
            </div>
          </div>
          <div class="trend-source-row">
            <div><span class="source-dot green"></span><strong>63%</strong><small>咨询数据触发</small></div>
            <div><span class="source-dot blue"></span><strong>24%</strong><small>合同审查识别</small></div>
            <div><span class="source-dot orange"></span><strong>13%</strong><small>人工上报研判</small></div>
            <p>
              <el-icon><CircleCheck /></el-icon> 风险信号已完成交叉核验
            </p>
          </div>
          <div class="risk-pattern-row">
            <div>
              <span
                ><el-icon><Timer /></el-icon
              ></span>
              <p><strong>20:00 - 23:00</strong><small>咨询高发时段</small></p>
            </div>
            <div>
              <span
                ><el-icon><Calendar /></el-icon
              ></span>
              <p><strong>周六 / 周日</strong><small>兼职类预警峰值</small></p>
            </div>
            <div>
              <span
                ><el-icon><School /></el-icon
              ></span>
              <p><strong>宿舍场景 46%</strong><small>风险的主要发生场景</small></p>
            </div>
          </div>
        </div>
      </section>

      <section class="panel news-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>法律资讯</h3>
            </div>
            <p>校园法治动态与风险提示</p>
          </div>
          <el-select v-model="newsFilter" size="small" style="width: 118px">
            <el-option label="全部资讯" value="全部资讯" />
            <el-option label="反诈" value="反诈" />
            <el-option label="租赁" value="租赁" />
            <el-option label="版权" value="版权" />
          </el-select>
        </div>
        <div class="news-list">
          <article v-for="(news, index) in filteredNews" :key="news.id" class="news-item">
            <span class="news-index">0{{ index + 1 }}</span>
            <div>
              <div class="news-meta">
                <span class="tag green">{{ news.tag }}</span><span>{{ news.time }}</span>
              </div>
              <h4>{{ news.title }}</h4>
              <p>{{ news.summary }}</p>
              <small>{{ news.source }}</small>
            </div>
          </article>
        </div>
        <button class="news-more" type="button">
          查看全部法律资讯 <el-icon><Right /></el-icon>
        </button>
      </section>
    </div>

    <div class="risk-bottom-row">
      <section class="panel compare-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>风险类型占比对比</h3>
            </div>
            <p>近 30 天各类校园法律风险横向对比</p>
          </div>
          <span class="sample-note">样本量 896 起</span>
        </div>
        <div class="panel-body compare-body">
          <div class="compare-chart">
            <BaseChart :option="barOption" height="246px" />
          </div>
          <div class="compare-side">
            <div class="compare-side__title"><strong>本校 vs 高校均值</strong><span>风险发生率</span></div>
            <div v-for="row in compareRows" :key="row.label" class="compare-row">
              <div>
                <span>{{ row.label }}</span><em :class="row.tone">{{
                  row.school > row.benchmark ? '高于均值' : '低于均值'
                }}</em>
              </div>
              <div class="compare-bars">
                <span class="school" :style="{ width: `${row.school * 2}%` }"
                  ><i>{{ row.school }}%</i></span
                >
                <span class="benchmark" :style="{ width: `${row.benchmark * 2}%` }"></span>
              </div>
              <small>高校均值 {{ row.benchmark }}%</small>
            </div>
            <div class="compare-legend">
              <span><i class="school"></i>本校</span><span><i class="benchmark"></i>高校均值</span>
            </div>
          </div>
        </div>
      </section>

      <section class="panel action-panel">
        <div class="panel-head">
          <div>
            <div class="panel-head__title">
              <span class="panel-head__accent"></span>
              <h3>风险处置建议</h3>
            </div>
            <p>本周重点干预行动</p>
          </div>
          <span class="tag orange">待跟进 3 项</span>
        </div>
        <div class="action-list">
          <div class="action-item">
            <span class="action-num red">01</span>
            <div>
              <strong>开展“反诈晚自习”专题宣讲</strong>
              <p>覆盖大一、大二共 1,280 名学生，重点讲解刷单和虚假兼职。</p>
              <span>建议完成：10 月 29 日</span>
            </div>
            <span class="action-status orange">进行中</span>
          </div>
          <div class="action-item">
            <span class="action-num orange">02</span>
            <div>
              <strong>推送租房合同审查提醒</strong>
              <p>面向校外住宿学生，推送合同风险清单与免费审查入口。</p>
              <span>建议完成：10 月 30 日</span>
            </div>
            <span class="action-status blue">待启动</span>
          </div>
          <div class="action-item">
            <span class="action-num blue">03</span>
            <div>
              <strong>更新公众号配图授权规范</strong>
              <p>发布素材使用与版权授权操作指引，降低网络侵权风险。</p>
              <span>建议完成：11 月 2 日</span>
            </div>
            <span class="action-status green">已发布</span>
          </div>
        </div>
        <button class="action-more" type="button" @click="ElMessage.info('当前为固定示例行动建议，未接入任务清单生成')">
          <el-icon><Download /></el-icon> 下载本周处置清单
        </button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.subscribe-btn {
  height: 35px;
  font-size: var(--text-label);
}

.risk-banner {
  position: relative;
  display: flex;
  align-items: center;
  gap: 13px;
  margin-bottom: 14px;
  padding: 16px 20px;
  overflow: hidden;
  background:
    radial-gradient(circle at 78% 50%, rgba(255, 205, 122, 0.15), transparent 28%),
    linear-gradient(100deg, #4a1817, #83302b 56%, #a64a3d);
  border-radius: 13px;
  box-shadow: 0 10px 25px rgba(122, 44, 38, 0.15);
}

.risk-banner::after {
  position: absolute;
  inset: 0;
  content: '';
  opacity: 0.08;
  background-image: linear-gradient(110deg, transparent 45%, rgba(255, 255, 255, 0.4) 46%, transparent 47%);
  background-size: 22px 22px;
}

.risk-banner__icon {
  position: relative;
  display: grid;
  flex: 0 0 44px;
  width: 44px;
  height: 44px;
  place-items: center;
  color: #ffd4b9;
  font-size: 21px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 12px;
}

.radar-ring {
  position: absolute;
  inset: -6px;
  border: 1px solid rgba(255, 201, 164, 0.18);
  border-radius: 16px;
  animation: radar 2s infinite;
}

@keyframes radar {
  0% {
    transform: scale(0.85);
    opacity: 0.8;
  }
  100% {
    transform: scale(1.2);
    opacity: 0;
  }
}

.risk-banner__copy {
  position: relative;
  z-index: 1;
  flex: 1;
}

.risk-banner__title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.risk-banner__title strong {
  color: #fff4ed;
  font-size: var(--text-subhead);
  font-weight: 650;
}

.risk-banner__title span {
  padding: 2px 5px;
  color: #f0b49c;
  font-size: var(--text-caption);
  letter-spacing: 0.8px;
  border: 1px solid rgba(255, 192, 162, 0.25);
  border-radius: 3px;
}

.risk-banner__copy p {
  max-width: 680px;
  margin: 5px 0 0;
  color: rgba(255, 231, 220, 0.6);
  font-size: var(--text-label);
  line-height: 1.6;
}

.risk-banner__stats {
  position: relative;
  z-index: 1;
  display: flex;
  gap: 22px;
  padding: 0 18px;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
}

.risk-banner__stats div {
  display: flex;
  flex-direction: column;
}

.risk-banner__stats strong {
  color: #ffe4d4;
  font-size: var(--text-heading);
  line-height: 1;
}

.risk-banner__stats strong small {
  margin-left: 1px;
  font-size: var(--text-small);
}

.risk-banner__stats span {
  margin-top: 4px;
  color: rgba(255, 227, 215, 0.45);
  font-size: var(--text-caption);
}

.risk-banner__btn {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  padding: 7px 10px;
  color: #84362f;
  font-size: var(--text-small);
  background: #fff0e7;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}

.risk-stat-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.risk-stat-card {
  padding: 13px 15px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 11px;
  box-shadow: 0 4px 16px rgba(21, 49, 36, 0.035);
}

.risk-stat-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #798880;
  font-size: var(--text-small);
}

.risk-stat-card__head i {
  display: grid;
  width: 27px;
  height: 27px;
  place-items: center;
  font-style: normal;
  border-radius: 7px;
}

.risk-stat-card__head i.green {
  color: var(--primary);
  background: var(--primary-soft);
}
.risk-stat-card__head i.red {
  color: var(--red);
  background: var(--red-soft);
}
.risk-stat-card__head i.blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.risk-stat-card__head i.orange {
  color: var(--orange);
  background: var(--orange-soft);
}

.risk-stat-card > strong {
  display: block;
  margin-top: 5px;
  color: #22372c;
  font-size: 23px;
  line-height: 1.1;
  letter-spacing: -0.5px;
}

.risk-stat-card > strong small {
  margin-left: 3px;
  color: var(--muted-light);
  font-size: var(--text-small);
  font-weight: 400;
}

.risk-stat-card__foot {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 8px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.risk-stat-card__foot em {
  padding: 2px 4px;
  font-size: var(--text-caption);
  font-style: normal;
  border-radius: 3px;
}

.risk-stat-card__foot em.up {
  color: var(--primary);
  background: var(--primary-soft);
}

.risk-stat-card__foot em.red {
  color: var(--red);
  background: var(--red-soft);
}

.spark {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 13px;
  margin-left: auto;
}

.spark i {
  display: block;
  width: 3px;
  background: var(--primary);
  border-radius: 2px;
  opacity: 0.7;
}

.spark i:nth-child(1) {
  height: 4px;
}
.spark i:nth-child(2) {
  height: 6px;
}
.spark i:nth-child(3) {
  height: 5px;
}
.spark i:nth-child(4) {
  height: 9px;
}
.spark i:nth-child(5) {
  height: 8px;
}
.spark i:nth-child(6) {
  height: 11px;
}
.spark i:nth-child(7) {
  height: 13px;
}
.spark.red i {
  background: var(--red);
}
.spark.blue i {
  background: var(--blue);
}
.spark.orange i {
  background: var(--orange);
}

.alert-section {
  margin-bottom: 14px;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.section-heading .panel-head__title h3 {
  font-size: var(--text-subhead);
}

.section-heading p {
  margin: 3px 0 0 12px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.section-heading__actions {
  display: flex;
  align-items: center;
  gap: 9px;
}

.live-label {
  display: flex;
  align-items: center;
  gap: 4px;
  color: #7d8c83;
  font-size: var(--text-caption);
}

.live-label i {
  width: 5px;
  height: 5px;
  background: var(--primary);
  border-radius: 50%;
  box-shadow: 0 0 0 3px rgba(22, 163, 106, 0.1);
  animation: blink 1.4s infinite;
}

.alert-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 11px;
}

.alert-card {
  position: relative;
  padding: 13px 14px 11px;
  overflow: hidden;
  background: #fff;
  border: 1px solid var(--line);
  border-top: 2px solid var(--primary);
  border-radius: 10px;
  box-shadow: 0 4px 14px rgba(21, 49, 36, 0.035);
}

.alert-card.high {
  border-top-color: var(--red);
  background: linear-gradient(180deg, #fff 0%, #fffaf9 100%);
}
.alert-card.medium {
  border-top-color: var(--orange);
  background: linear-gradient(180deg, #fff 0%, #fffdf7 100%);
}
.alert-card.low {
  border-top-color: var(--primary);
}

.alert-card__top {
  display: flex;
  align-items: center;
  gap: 7px;
}

.alert-card__icon {
  display: grid;
  width: 29px;
  height: 29px;
  place-items: center;
  color: var(--primary);
  font-size: var(--text-body);
  background: var(--primary-soft);
  border-radius: 7px;
}

.alert-card.high .alert-card__icon {
  color: var(--red);
  background: var(--red-soft);
}
.alert-card.medium .alert-card__icon {
  color: var(--orange);
  background: var(--orange-soft);
}

.alert-card__meta {
  display: flex;
  align-items: center;
  gap: 6px;
}

.level-badge {
  display: flex;
  align-items: center;
  gap: 3px;
  color: var(--primary);
  font-size: var(--text-caption);
  font-weight: 600;
}

.alert-card.high .level-badge {
  color: var(--red);
}
.alert-card.medium .level-badge {
  color: #c88708;
}

.level-badge i {
  width: 5px;
  height: 5px;
  background: currentColor;
  border-radius: 50%;
}

.alert-card__meta > span:last-child {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.alert-date {
  margin-left: auto;
  color: #65766d;
  font-size: var(--text-caption);
}

.alert-card h4 {
  margin: 9px 0 5px;
  color: #334b3e;
  font-size: var(--text-body);
  font-weight: 650;
}

.alert-card p {
  display: -webkit-box;
  min-height: 36px;
  margin: 0;
  overflow: hidden;
  color: #7d8d84;
  font-size: var(--text-label);
  line-height: 1.65;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.alert-card__stats {
  display: flex;
  gap: 20px;
  margin-top: 8px;
  padding: 7px 9px;
  background: rgba(246, 249, 247, 0.9);
  border-radius: 6px;
}

.alert-card__stats div {
  display: flex;
  align-items: baseline;
  gap: 5px;
}

.alert-card__stats span {
  color: #65766d;
  font-size: var(--text-caption);
}

.alert-card__stats strong {
  color: #45594c;
  font-size: var(--text-heading);
}

.alert-card__stats strong small {
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-weight: 400;
}

.alert-card__stats strong.trend {
  color: var(--red);
  font-size: var(--text-label);
}

.alert-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 8px;
  color: #65766d;
  font-size: var(--text-caption);
}

.alert-card__footer > span {
  display: flex;
  align-items: center;
  gap: 2px;
}

.alert-card__footer button {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  color: var(--primary);
  font-size: var(--text-caption);
  white-space: nowrap;
  background: none;
  border: 0;
  cursor: pointer;
}

.alert-card.high .alert-card__footer button {
  color: var(--red);
}
.alert-card.medium .alert-card__footer button {
  color: #c88708;
}

.risk-chart-row {
  display: grid;
  grid-template-columns: minmax(0, 1.58fr) minmax(305px, 0.72fr);
  gap: 14px;
  margin-bottom: 14px;
}

.trend-head-actions {
  display: flex;
  align-items: center;
  gap: 9px;
}

.trend-summary {
  display: flex;
  align-items: baseline;
  gap: 5px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.trend-summary strong {
  color: #324b3d;
  font-size: var(--text-body);
}

.trend-summary i {
  color: var(--red);
  font-size: var(--text-caption);
  font-style: normal;
}

.trend-head-actions :deep(.el-select__wrapper) {
  min-height: var(--el-component-size-small);
  padding: 0 8px;
  font-size: var(--text-small);
  background: #f8faf9;
  box-shadow: 0 0 0 1px #e9efeb inset;
}

.chart-body {
  padding-top: 0;
}

.trend-notes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  margin-top: 4px;
}

.trend-note {
  display: flex;
  gap: 7px;
  padding: 8px 9px;
  background: #fbfcfb;
  border: 1px solid #eef2f0;
  border-radius: 6px;
}

.trend-note > span {
  display: grid;
  flex: 0 0 21px;
  width: 21px;
  height: 21px;
  place-items: center;
  border-radius: 5px;
}

.trend-note.red > span {
  color: var(--red);
  background: var(--red-soft);
}
.trend-note.orange > span {
  color: var(--orange);
  background: var(--orange-soft);
}

.trend-note > div {
  display: flex;
  flex-direction: column;
}

.trend-note strong {
  color: #52645a;
  font-size: var(--text-caption);
  font-weight: 600;
}

.trend-note small {
  margin-top: 2px;
  color: #65766d;
  font-size: var(--text-caption);
  line-height: 1.45;
}

.trend-source-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 18px;
  margin-top: 9px;
  padding: 9px 11px;
  background: #f9fbfa;
  border: 1px solid #edf2ef;
  border-radius: 6px;
}

.trend-source-row > div {
  display: flex;
  align-items: center;
  gap: 4px;
}

.source-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
}

.source-dot.green {
  background: var(--primary);
}
.source-dot.blue {
  background: var(--blue);
}
.source-dot.orange {
  background: var(--orange);
}

.trend-source-row strong {
  color: #465b4e;
  font-size: var(--text-label);
}

.trend-source-row small {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.trend-source-row p {
  display: flex;
  align-items: center;
  gap: 3px;
  margin: 0 0 0 auto;
  color: var(--primary);
  font-size: var(--text-caption);
}

.risk-pattern-row {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-top: 8px;
}

.risk-pattern-row > div {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 9px;
  background: #fbfcfb;
  border: 1px solid #edf2ef;
  border-radius: 6px;
}

.risk-pattern-row > div > span {
  display: grid;
  width: 23px;
  height: 23px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 5px;
}

.risk-pattern-row p {
  display: flex;
  flex-direction: column;
  margin: 0;
}

.risk-pattern-row strong {
  color: #4a5f52;
  font-size: var(--text-caption);
  font-weight: 600;
}

.risk-pattern-row small {
  margin-top: 1px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.news-panel {
  display: flex;
  flex-direction: column;
}

.news-panel :deep(.el-select__wrapper) {
  min-height: var(--el-component-size-small);
  font-size: var(--text-small);
}

.news-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  padding: 8px 15px 4px;
}

.news-item {
  display: flex;
  gap: 8px;
  padding: 9px 0;
  border-bottom: 1px solid #f0f3f1;
}

.news-item:last-child {
  border-bottom: 0;
}

.news-index {
  color: #d4ded8;
  font-family: Georgia, serif;
  font-size: 17px;
  font-weight: 700;
  line-height: 1;
}

.news-item > div {
  flex: 1;
  min-width: 0;
}

.news-meta {
  display: flex;
  align-items: center;
  gap: 6px;
}

.news-meta .tag {
  min-height: 1.5rem;
  padding: 0 4px;
  font-size: var(--text-caption);
}

.news-meta > span:last-child {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.news-item h4 {
  margin: 4px 0 2px;
  overflow: hidden;
  color: #43564a;
  font-size: var(--text-label);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.news-item p {
  display: -webkit-box;
  margin: 0;
  overflow: hidden;
  color: var(--muted-light);
  font-size: var(--text-small);
  line-height: 1.55;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
}

.news-item small {
  color: #b0bab4;
  font-size: var(--text-caption);
}

.news-more {
  min-height: 2.125rem;
  margin: 4px 15px 13px;
  color: #718279;
  font-size: var(--text-small);
  background: #f8faf9;
  border: 1px solid #edf2ef;
  border-radius: 5px;
  cursor: pointer;
}

.news-more:hover {
  color: var(--primary);
}

.risk-bottom-row {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(345px, 0.65fr);
  gap: 14px;
}

.sample-note {
  color: #65766d;
  font-size: var(--text-small);
}

.compare-body {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(235px, 0.85fr);
  gap: 16px;
  padding-top: 5px;
}

.compare-chart {
  min-width: 0;
}

.compare-side {
  padding-left: 15px;
  border-left: 1px solid #eef2f0;
}

.compare-side__title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}

.compare-side__title strong {
  color: #45584d;
  font-size: var(--text-small);
  font-weight: 600;
}

.compare-side__title span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.compare-row {
  margin-bottom: 11px;
}

.compare-row > div:first-child {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 4px;
  color: #65766c;
  font-size: var(--text-small);
}

.compare-row em {
  font-size: var(--text-caption);
  font-style: normal;
}

.compare-row em.red {
  color: var(--red);
}
.compare-row em.orange {
  color: #c88608;
}
.compare-row em.green {
  color: var(--primary);
}

.compare-bars {
  position: relative;
  display: flex;
  height: 7px;
  flex-direction: column;
  gap: 2px;
}

.compare-bars span {
  display: block;
  border-radius: 2px;
}

.compare-bars .school {
  position: relative;
  height: 4px;
  background: linear-gradient(90deg, #42cb91, var(--primary));
}

.compare-bars .school i {
  position: absolute;
  top: -6px;
  right: -5px;
  color: #46745e;
  font-size: var(--text-badge);
  font-style: normal;
  transform: translateX(100%);
}

.compare-bars .benchmark {
  height: 2px;
  background: #d6e1da;
}

.compare-row > small {
  display: block;
  margin-top: 8px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.compare-legend {
  display: flex;
  gap: 10px;
  margin-top: 8px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.compare-legend span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.compare-legend i {
  width: 12px;
  height: 3px;
  border-radius: 2px;
}

.compare-legend i.school {
  background: var(--primary);
}
.compare-legend i.benchmark {
  background: #d6e1da;
}

.action-list {
  padding: 6px 16px 8px;
}

.action-item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 0;
  border-bottom: 1px solid #f0f3f1;
}

.action-item:last-child {
  border-bottom: 0;
}

.action-num {
  flex: 0 0 24px;
  color: var(--muted-light);
  font-family: Georgia, serif;
  font-size: var(--text-body);
  font-weight: 700;
}

.action-num.red {
  color: #ed817b;
}
.action-num.orange {
  color: #f0bf67;
}
.action-num.blue {
  color: #82a7e4;
}

.action-item > div {
  flex: 1;
  min-width: 0;
}

.action-item strong {
  display: block;
  color: #43574a;
  font-size: var(--text-label);
  font-weight: 600;
}

.action-item p {
  margin: 3px 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  line-height: 1.5;
}

.action-item div span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.action-status {
  padding: 2px 5px;
  font-size: var(--text-caption);
  white-space: nowrap;
  border-radius: 3px;
}

.action-status.orange {
  color: #c2830d;
  background: var(--orange-soft);
}
.action-status.blue {
  color: #2f6fd9;
  background: var(--blue-soft);
}
.action-status.green {
  color: #118c5e;
  background: var(--primary-soft);
}

.action-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: calc(100% - 32px);
  min-height: 2.125rem;
  margin: 3px 16px 14px;
  color: var(--primary);
  font-size: var(--text-small);
  background: #f3faf6;
  border: 1px solid #deefe5;
  border-radius: 5px;
  cursor: pointer;
}

@media (max-width: 1180px) {
  .alert-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .risk-chart-row,
  .risk-bottom-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 850px) {
  .risk-stat-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .risk-banner {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .risk-banner__stats {
    padding-left: 0;
    border-left: 0;
  }

  .alert-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .compare-body {
    grid-template-columns: minmax(0, 1fr);
  }

  .compare-side {
    padding: 12px 0 0;
    border-top: 1px solid #eef2f0;
    border-left: 0;
  }
}

.risk-stat-card__foot,
.risk-banner__stats,
.risk-banner__title,
.alert-card__footer,
.alert-card__meta,
.alert-card__stats,
.trend-head-actions,
.trend-summary,
.news-meta,
.compare-legend,
.section-heading {
  flex-wrap: wrap;
  row-gap: 6px;
}
@media (max-width: 700px) {
  .risk-pattern-row,
  .trend-notes {
    grid-template-columns: minmax(0, 1fr);
  }
  .risk-banner__copy {
    flex-basis: 100%;
  }
  .trend-source-row {
    gap: 8px 14px;
  }
  .trend-source-row p {
    margin-left: 0;
  }
  .news-item h4 {
    white-space: normal;
  }
}
</style>
