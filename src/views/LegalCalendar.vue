<script setup lang="ts">
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { calendarEvents } from '../data/mock'
import { calendarStore } from '../utils/calendarStore'

interface CalendarEvent {
  date: string
  title: string
  type: string
  level: string
  description?: string
  time?: string
  location?: string
  [key: string]: unknown
}

const now = new Date()
const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
const currentMonth = ref(new Date(now.getFullYear(), now.getMonth(), 1))
const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const selectedType = ref('全部节点')
const reminders = ref<string[]>(calendarStore.list())
const storagePersistent = ref(calendarStore.isPersistent())

const monthTitle = computed(
  () => `${currentMonth.value.getFullYear()} 年 ${String(currentMonth.value.getMonth() + 1).padStart(2, '0')} 月`
)

function formatDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function eventKey(event: CalendarEvent): string {
  return `${event.date}|${event.title}`
}

function isReminded(event: CalendarEvent): boolean {
  return reminders.value.includes(eventKey(event))
}

function toggleReminder(event: CalendarEvent) {
  if (!event) return
  const result = calendarStore.toggle(eventKey(event))
  reminders.value = result.keys
  ElMessage.success(
    isReminded(event) ? `已订阅「${event.title}」（仅本机记录，不发送推送）` : `已取消「${event.title}」的提醒`
  )
}

function clearReminders() {
  reminders.value = calendarStore.setKeys([]).keys
  ElMessage.success('已清空本机订阅的提醒')
}

function eventsFor(dateString: string): CalendarEvent[] {
  return (calendarEvents as CalendarEvent[]).filter((event) => event.date === dateString)
}

const calendarDays = computed(() => {
  const year = currentMonth.value.getFullYear()
  const month = currentMonth.value.getMonth()
  const firstDay = new Date(year, month, 1)
  const offset = (firstDay.getDay() + 6) % 7
  const start = new Date(year, month, 1 - offset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    const dateString = formatDate(date)
    return {
      date: dateString,
      day: date.getDate(),
      currentMonth: date.getMonth() === month,
      isToday: dateString === formatDate(today),
      isWeekend: [0, 6].includes(date.getDay()),
      events: eventsFor(dateString)
    }
  })
})

const monthPrefix = computed(
  () => `${currentMonth.value.getFullYear()}-${String(currentMonth.value.getMonth() + 1).padStart(2, '0')}`
)

const monthAllEvents = computed(() =>
  (calendarEvents as CalendarEvent[]).filter((event) => event.date.startsWith(monthPrefix.value))
)

const monthEvents = computed(() =>
  monthAllEvents.value
    .filter((event) => selectedType.value === '全部节点' || event.type === selectedType.value)
    .sort((a: CalendarEvent, b: CalendarEvent) => a.date.localeCompare(b.date))
)

const todayString = computed(() => formatDate(today))
const upcomingAll = computed(() =>
  (calendarEvents as CalendarEvent[])
    .filter((event) => event.date >= todayString.value)
    .sort((a, b) => a.date.localeCompare(b.date))
)
const upcomingEvents = computed(() => upcomingAll.value.slice(0, 3))
const nextEvent = computed(() => upcomingAll.value[0] || null)

const reminderEvents = computed(() =>
  (calendarEvents as CalendarEvent[]).filter((event) => reminders.value.includes(eventKey(event)))
)

const eventTypes = computed(() => [...new Set((calendarEvents as CalendarEvent[]).map((event) => event.type))])

const todayWeekday = computed(() => `星期${'日一二三四五六'[today.getDay()]}`)
const todayText = computed(
  () =>
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
)

const allUpcomingSubscribed = computed(
  () => upcomingAll.value.length > 0 && upcomingAll.value.every((event) => reminders.value.includes(eventKey(event)))
)

function subscribeUpcoming() {
  const upcomingKeys = upcomingAll.value.map(eventKey)
  const nextKeys = allUpcomingSubscribed.value
    ? reminders.value.filter((key) => !upcomingKeys.includes(key))
    : [...new Set([...reminders.value, ...upcomingKeys])]
  reminders.value = calendarStore.setKeys(nextKeys).keys
  ElMessage.success(allUpcomingSubscribed.value ? '已取消近期节点订阅' : '已订阅近期节点提醒（仅本机记录）')
}

function changeMonth(step: number) {
  const next = new Date(currentMonth.value)
  next.setMonth(next.getMonth() + step)
  currentMonth.value = next
}

function goToday() {
  currentMonth.value = new Date(now.getFullYear(), now.getMonth(), 1)
  ElMessage.success('已定位到当前月份')
}

function showEventDetail(event: CalendarEvent) {
  ElMessage.info(
    `${event.title} · ${event.date} ${event.time} · ${event.location}${isReminded(event) ? '（已订阅提醒）' : ''}`
  )
}
</script>

<template>
  <div class="calendar-page">
    <PageHeader
      title="法律日历"
      subtitle="浏览年度法治节点与普法活动，可订阅关注节点并保存在当前浏览器（不发送推送）"
      :show-refresh="false"
    >
      <template #extra>
        <el-button plain size="small" class="header-soft-btn" @click="goToday">
          <el-icon><Calendar /></el-icon>
          回到今天
        </el-button>
      </template>
    </PageHeader>

    <section class="calendar-banner">
      <div class="calendar-banner__date">
        <span>{{ today.getMonth() + 1 }} 月</span>
        <strong>{{ today.getDate() }}</strong>
        <small>{{ todayWeekday }}</small>
      </div>
      <div class="calendar-banner__copy">
        <div class="calendar-banner__eyebrow"><i></i> 今日日期与最近节点</div>
        <template v-if="nextEvent">
          <h2>{{ nextEvent.title }}</h2>
          <p>{{ nextEvent.date }} · {{ nextEvent.time }} · {{ nextEvent.location }}。{{ nextEvent.description }}</p>
        </template>
        <template v-else>
          <h2>近期暂无公开节点</h2>
          <p>可在下方日历中查看其他月份的法治节点与普法活动。</p>
        </template>
      </div>
      <div class="calendar-banner__meta">
        <div>
          <span>今天</span><strong>{{ todayText }}</strong>
        </div>
        <div>
          <span>已订阅提醒</span><strong>{{ reminderEvents.length }} 项</strong>
        </div>
        <div><span>提醒说明</span><strong>仅本机记录，不推送</strong></div>
      </div>
      <button v-if="nextEvent" type="button" @click="toggleReminder(nextEvent)">
        <el-icon><Bell /></el-icon> {{ isReminded(nextEvent) ? '已订阅最近节点' : '订阅最近节点提醒' }}
      </button>
    </section>

    <section class="calendar-stats">
      <div class="calendar-stat">
        <span class="calendar-stat__icon red"
          ><el-icon><Flag /></el-icon
        ></span>
        <div>
          <strong>{{ calendarEvents.length }}</strong><span>年度法治节点</span>
        </div>
        <i>{{ today.getFullYear() }}</i>
      </div>
      <div class="calendar-stat">
        <span class="calendar-stat__icon orange"
          ><el-icon><Timer /></el-icon
        ></span>
        <div>
          <strong>{{ monthAllEvents.length }}</strong><span>本月节点与活动</span>
        </div>
        <i>{{ currentMonth.getMonth() + 1 }} 月</i>
      </div>
      <div class="calendar-stat">
        <span class="calendar-stat__icon green"
          ><el-icon><Calendar /></el-icon
        ></span>
        <div>
          <strong>{{ upcomingAll.length }}</strong><span>今天起的节点</span>
        </div>
        <i>可预览</i>
      </div>
      <div class="calendar-stat">
        <span class="calendar-stat__icon blue"
          ><el-icon><Bell /></el-icon
        ></span>
        <div>
          <strong>{{ reminderEvents.length }}</strong><span>已订阅提醒</span>
        </div>
        <i>{{ storagePersistent ? '本机保存' : '仅本会话' }}</i>
      </div>
    </section>

    <div class="calendar-layout">
      <section class="panel calendar-panel">
        <header class="calendar-header">
          <div class="calendar-header__title">
            <div class="calendar-title-icon">
              <el-icon><Calendar /></el-icon>
            </div>
            <div>
              <h3>{{ monthTitle }}</h3>
              <p>法治节点 · 校园普法 · 法律时效</p>
            </div>
          </div>
          <div class="calendar-nav">
            <button type="button" aria-label="上个月" title="上个月" @click="changeMonth(-1)">
              <el-icon><ArrowLeft /></el-icon>
            </button>
            <button type="button" class="today-btn" @click="goToday">今天</button>
            <button type="button" aria-label="下个月" title="下个月" @click="changeMonth(1)">
              <el-icon><ArrowRight /></el-icon>
            </button>
            <el-select v-model="selectedType" size="small" style="width: 112px">
              <el-option label="全部节点" value="全部节点" />
              <el-option v-for="type in eventTypes" :key="type" :label="type" :value="type" />
            </el-select>
          </div>
        </header>

        <div class="calendar-weekdays">
          <span v-for="(day, index) in weekdays" :key="day" :class="{ weekend: index > 4 }">{{ day }}</span>
        </div>

        <div class="calendar-grid">
          <div
            v-for="cell in calendarDays"
            :key="cell.date"
            class="calendar-cell"
            :class="{
              muted: !cell.currentMonth,
              today: cell.isToday,
              weekend: cell.isWeekend,
              'has-event': cell.events.length
            }"
          >
            <div class="cell-head">
              <span class="cell-day">{{ cell.day }}</span>
              <span v-if="cell.isToday" class="today-label">今天</span>
              <span v-else-if="cell.events.length > 1" class="more-events">+{{ cell.events.length - 1 }}</span>
            </div>
            <el-popover
              v-for="event in cell.events.slice(0, 2)"
              :key="event.title"
              placement="bottom-start"
              :width="285"
              trigger="hover"
              :show-after="120"
            >
              <template #reference>
                <div class="calendar-event" :class="event.level" :aria-label="event.title">
                  <i></i><span>{{ event.title }}</span>
                </div>
              </template>
              <div class="event-popover">
                <div class="event-popover__head">
                  <span class="tag" :class="event.level">{{ event.type }}</span>
                  <span>{{ event.date }} · {{ event.time }}</span>
                </div>
                <h4>{{ event.title }}</h4>
                <p>{{ event.description }}</p>
                <div class="event-popover__meta">
                  <span
                    ><el-icon><Location /></el-icon> {{ event.location }}</span
                  >
                  <button type="button" @click="toggleReminder(event)">
                    {{ isReminded(event) ? '取消提醒' : '订阅提醒' }} <el-icon><Bell /></el-icon>
                  </button>
                </div>
              </div>
            </el-popover>
          </div>
        </div>

        <footer class="calendar-footer">
          <div class="calendar-legend">
            <span><i class="red"></i>重要法治节点</span>
            <span><i class="orange"></i>时效提醒</span>
            <span><i class="blue"></i>普法活动</span>
            <span><i class="green"></i>法律服务</span>
          </div>
          <div class="calendar-subscribe">
            <el-icon><Bell /></el-icon>
            <span>已订阅 {{ reminderEvents.length }} 项节点提醒（仅保存在当前浏览器，不发送推送）</span>
          </div>
        </footer>
      </section>

      <aside class="calendar-side">
        <section class="panel month-events">
          <div class="panel-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>本月重要节点</h3>
              </div>
              <p>{{ monthTitle }} · 共 {{ monthEvents.length }} 项</p>
            </div>
            <span class="month-count">{{ monthEvents.length }}</span>
          </div>
          <div class="month-event-list">
            <article v-for="event in monthEvents" :key="`${event.date}-${event.title}`" class="month-event">
              <div class="month-event__date" :class="event.level">
                <strong>{{ event.date.slice(8) }}</strong>
                <span>{{ Number(event.date.slice(5, 7)) }}月</span>
              </div>
              <div class="month-event__copy">
                <span class="tag" :class="event.level">{{ event.type }}</span>
                <h4>{{ event.title }}</h4>
                <p>
                  <el-icon><Clock /></el-icon> {{ event.time }} · {{ event.location }}
                </p>
              </div>
              <button type="button" :aria-label="`查看节点详情：${event.title}`" @click="showEventDetail(event)">
                <el-icon><ArrowRight /></el-icon>
              </button>
            </article>
            <div v-if="!monthEvents.length" class="mini-empty">本月暂无匹配节点</div>
          </div>
        </section>

        <section class="panel upcoming-panel">
          <div class="panel-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>即将开始</h3>
              </div>
              <p>近期法治活动与提醒</p>
            </div>
            <span class="live-label"><i></i> 倒计时</span>
          </div>
          <div class="upcoming-list">
            <div v-for="(event, index) in upcomingEvents" :key="event.title" class="upcoming-item">
              <span class="upcoming-index">{{ String(index + 1).padStart(2, '0') }}</span>
              <div>
                <strong>{{ event.title }}</strong>
                <span>{{ event.date.slice(5).replace('-', '月') }}日 · {{ event.time }}</span>
              </div>
              <em>{{ index === 0 ? '今日' : `${index + 1} 天后` }}</em>
            </div>
          </div>
          <button class="upcoming-more" type="button" @click="subscribeUpcoming">
            <el-icon><Bell /></el-icon> {{ allUpcomingSubscribed ? '取消近期节点订阅' : '订阅全部近期节点' }}
          </button>
        </section>
      </aside>
    </div>

    <section class="deadline-section">
      <div class="section-heading">
        <div>
          <div class="panel-head__title">
            <span class="panel-head__accent"></span>
            <h3>我订阅的提醒</h3>
          </div>
          <p>订阅记录保存在当前浏览器，不会发送短信或系统推送；清除站点数据后会丢失</p>
        </div>
        <el-button v-if="reminderEvents.length" text size="small" @click="clearReminders"
          ><el-icon><Delete /></el-icon> 清空订阅</el-button
        >
      </div>
      <div v-if="reminderEvents.length" class="deadline-grid">
        <article v-for="event in reminderEvents" :key="eventKey(event)" class="deadline-card normal">
          <div class="deadline-head">
            <span class="tag" :class="event.level">{{ event.type }}</span>
            <span>{{ event.date }} · {{ event.time }}</span>
          </div>
          <div class="deadline-body">
            <div class="deadline-icon">
              <el-icon><Bell /></el-icon>
            </div>
            <div>
              <h4>{{ event.title }}</h4>
              <p>{{ event.location }} · {{ event.description }}</p>
            </div>
          </div>
          <div class="deadline-footer">
            <span>{{ event.date }}</span>
            <button type="button" @click="toggleReminder(event)">
              取消提醒 <el-icon><Right /></el-icon>
            </button>
          </div>
        </article>
      </div>
      <div v-else class="panel">
        <el-empty description="还没有订阅提醒，点击日历中的节点或“订阅最近节点提醒”即可添加" />
      </div>
    </section>
  </div>
</template>

<style scoped>
.header-soft-btn {
  height: 35px;
  color: var(--primary);
  font-size: var(--text-label);
  border-color: #d2e8dc;
}

.calendar-banner {
  position: relative;
  display: flex;
  align-items: center;
  gap: 17px;
  margin-bottom: 13px;
  padding: 15px 20px;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 86% 20%, rgba(80, 216, 156, 0.2), transparent 25%),
    linear-gradient(110deg, #173c2d, #16583f 65%, #16734f);
  border-radius: 13px;
  box-shadow: 0 10px 22px rgba(20, 95, 65, 0.15);
}

.calendar-banner::after {
  position: absolute;
  inset: 0;
  content: '';
  opacity: 0.07;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.3) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.3) 1px, transparent 1px);
  background-size: 30px 30px;
  mask-image: linear-gradient(90deg, transparent, #000);
}

.calendar-banner__date {
  position: relative;
  z-index: 1;
  display: flex;
  width: 70px;
  height: 80px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 10px;
  backdrop-filter: blur(7px);
}

.calendar-banner__date span {
  color: #79e8b4;
  font-size: var(--text-caption);
  font-weight: 600;
  letter-spacing: 1.5px;
}

.calendar-banner__date strong {
  font-size: 29px;
  line-height: 1.1;
}

.calendar-banner__date small {
  color: rgba(230, 252, 240, 0.55);
  font-size: var(--text-caption);
}

.calendar-banner__copy {
  position: relative;
  z-index: 1;
  flex: 1;
}

.calendar-banner__eyebrow {
  display: flex;
  align-items: center;
  gap: 5px;
  color: rgba(220, 250, 233, 0.55);
  font-size: var(--text-caption);
  letter-spacing: 0.8px;
}

.calendar-banner__eyebrow i {
  width: 5px;
  height: 5px;
  background: #56e0a3;
  border-radius: 50%;
}

.calendar-banner__copy h2 {
  margin: 5px 0 3px;
  font-size: var(--text-heading);
  font-weight: 650;
}

.calendar-banner__copy p {
  max-width: 560px;
  margin: 0;
  color: rgba(229, 249, 238, 0.58);
  font-size: var(--text-label);
  line-height: 1.6;
}

.calendar-banner__meta {
  position: relative;
  z-index: 1;
  display: flex;
  gap: 19px;
  padding: 0 17px;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
}

.calendar-banner__meta div {
  display: flex;
  flex-direction: column;
}

.calendar-banner__meta span {
  color: rgba(217, 247, 230, 0.4);
  font-size: var(--text-caption);
}

.calendar-banner__meta strong {
  margin-top: 4px;
  color: #e2faed;
  font-size: var(--text-small);
  font-weight: 500;
  white-space: nowrap;
}

.calendar-banner > button {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 6px 9px;
  color: #0d6a47;
  font-size: var(--text-small);
  background: #e9fff4;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}

.calendar-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.calendar-stat {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 11px 14px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
}

.calendar-stat__icon {
  display: grid;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 8px;
}

.calendar-stat__icon.red {
  color: var(--red);
  background: var(--red-soft);
}
.calendar-stat__icon.orange {
  color: var(--orange);
  background: var(--orange-soft);
}
.calendar-stat__icon.green {
  color: var(--primary);
  background: var(--primary-soft);
}
.calendar-stat__icon.blue {
  color: var(--blue);
  background: var(--blue-soft);
}

.calendar-stat > div {
  display: flex;
  flex-direction: column;
}

.calendar-stat strong {
  color: #253c2f;
  font-size: var(--text-heading);
  line-height: 1;
}

.calendar-stat div span {
  margin-top: 3px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.calendar-stat > i {
  margin-left: auto;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-style: normal;
}

.calendar-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(300px, 0.65fr);
  gap: 14px;
  margin-bottom: 14px;
}

.calendar-panel {
  overflow: hidden;
}

.calendar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}

.calendar-header__title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.calendar-title-icon {
  display: grid;
  width: 31px;
  height: 31px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 8px;
}

.calendar-header__title h3 {
  margin: 0;
  color: #263e30;
  font-size: var(--text-subhead);
  font-weight: 650;
}

.calendar-header__title p {
  margin: 2px 0 0;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.calendar-nav {
  display: flex;
  align-items: center;
  gap: 4px;
}

.calendar-nav button {
  display: grid;
  width: 28px;
  height: 28px;
  padding: 0;
  place-items: center;
  color: #7d8c83;
  font-size: var(--text-body);
  background: #f8faf9;
  border: 1px solid #e8eeea;
  border-radius: 6px;
  cursor: pointer;
}

.calendar-nav button:hover {
  color: var(--primary);
  border-color: #cfe8db;
}

.calendar-nav button.today-btn {
  width: auto;
  padding: 0 9px;
  font-size: var(--text-small);
}

.calendar-nav :deep(.el-select__wrapper) {
  min-height: var(--el-component-size-small);
  font-size: var(--text-small);
  background: #f8faf9;
  box-shadow: 0 0 0 1px #e8eeea inset;
}

.calendar-weekdays {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  background: #fafcfb;
  border-bottom: 1px solid #edf1ef;
}

.calendar-weekdays span {
  padding: 8px 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  text-align: center;
}

.calendar-weekdays span.weekend {
  color: #d4746d;
}

.calendar-grid {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
}

.calendar-cell {
  position: relative;
  min-height: 83px;
  padding: 6px 7px;
  border-right: 1px solid #f0f4f1;
  border-bottom: 1px solid #f0f4f1;
  transition: background 0.16s ease;
}

.calendar-cell:nth-child(7n) {
  border-right: 0;
}

.calendar-cell:nth-last-child(-n + 7) {
  border-bottom: 0;
}

.calendar-cell:hover {
  background: #fbfdfc;
}

.calendar-cell.muted {
  background: #fbfcfb;
  opacity: 0.52;
}

.calendar-cell.today {
  background: linear-gradient(135deg, #f4fdf8, #fbfefc);
  box-shadow: inset 0 0 0 1px #b7e3cc;
}

.cell-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cell-day {
  display: grid;
  width: 20px;
  height: 20px;
  place-items: center;
  color: #5d6f64;
  font-size: var(--text-small);
  border-radius: 50%;
}

.calendar-cell.weekend .cell-day {
  color: #ad6a65;
}

.calendar-cell.today .cell-day {
  color: #fff;
  background: var(--primary);
  box-shadow: 0 3px 7px rgba(22, 163, 106, 0.22);
}

.today-label {
  color: var(--primary);
  font-size: var(--text-caption);
}

.more-events {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.calendar-event {
  display: flex;
  align-items: center;
  gap: 3px;
  min-width: 0;
  margin-top: 4px;
  padding: 2px 4px;
  border-radius: 3px;
  cursor: pointer;
}

.calendar-event i {
  flex: 0 0 3px;
  width: 3px;
  height: 3px;
  background: currentColor;
  border-radius: 50%;
}

.calendar-event span {
  overflow: hidden;
  font-size: var(--text-badge);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.calendar-event.red {
  color: #c8504c;
  background: #fff1f0;
}
.calendar-event.orange {
  color: #b9810f;
  background: #fff8e9;
}
.calendar-event.blue {
  color: #316ede;
  background: #f0f5ff;
}
.calendar-event.green {
  color: #158b5e;
  background: #eef9f3;
}
.calendar-event.purple {
  color: #6655cf;
  background: #f5f2ff;
}

.event-popover__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.event-popover h4 {
  margin: 8px 0 4px;
  color: #31493b;
  font-size: var(--text-body);
}

.event-popover p {
  margin: 0;
  color: #75867c;
  font-size: var(--text-label);
  line-height: 1.7;
}

.event-popover__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  padding-top: 7px;
  color: var(--muted-light);
  font-size: var(--text-small);
  border-top: 1px solid #eef2f0;
}

.event-popover__meta span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.event-popover__meta button {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  color: var(--primary);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.calendar-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 16px;
  background: #fafcfb;
  border-top: 1px solid #edf1ef;
}

.calendar-legend {
  display: flex;
  gap: 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.calendar-legend span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.calendar-legend i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
}

.calendar-legend i.red {
  background: var(--red);
}
.calendar-legend i.orange {
  background: var(--orange);
}
.calendar-legend i.blue {
  background: var(--blue);
}
.calendar-legend i.green {
  background: var(--primary);
}

.calendar-subscribe {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.calendar-side {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.month-count {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  color: var(--primary);
  font-size: var(--text-small);
  background: var(--primary-soft);
  border-radius: 50%;
}

.month-event-list {
  max-height: 384px;
  padding: 7px 14px 10px;
  overflow-y: auto;
}

.month-event {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 9px 0;
  border-bottom: 1px solid #f0f3f1;
}

.month-event:last-child {
  border-bottom: 0;
}

.month-event__date {
  display: flex;
  flex: 0 0 32px;
  width: 32px;
  height: 36px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 5px;
}

.month-event__date.red {
  color: var(--red);
  background: var(--red-soft);
}
.month-event__date.orange {
  color: #b77e0c;
  background: var(--orange-soft);
}
.month-event__date.blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.month-event__date.purple {
  color: var(--purple);
  background: var(--purple-soft);
}

.month-event__date strong {
  font-size: var(--text-heading);
  line-height: 1;
}

.month-event__date span {
  margin-top: 2px;
  font-size: var(--text-caption);
}

.month-event__copy {
  flex: 1;
  min-width: 0;
}

.month-event__copy .tag {
  min-height: 1.5rem;
  padding: 0 4px;
  font-size: var(--text-caption);
}

.month-event__copy h4 {
  margin: 4px 0 2px;
  overflow: hidden;
  color: #4b6053;
  font-size: var(--text-label);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.month-event__copy p {
  display: flex;
  align-items: center;
  gap: 2px;
  margin: 0;
  overflow: hidden;
  color: var(--muted-light);
  font-size: var(--text-caption);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.month-event > button {
  display: grid;
  width: 22px;
  height: 22px;
  margin-top: 6px;
  padding: 0;
  place-items: center;
  color: var(--muted-light);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.month-event > button:hover {
  color: var(--primary);
}

.mini-empty {
  padding: 22px 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  text-align: center;
}

.upcoming-panel {
  flex: 1;
}

.live-label {
  display: flex;
  align-items: center;
  gap: 3px;
  color: var(--primary);
  font-size: var(--text-caption);
}

.live-label i {
  width: 4px;
  height: 4px;
  background: var(--primary);
  border-radius: 50%;
  animation: blink 1.2s infinite;
}

@keyframes blink {
  50% {
    opacity: 0.25;
  }
}

.upcoming-list {
  padding: 5px 14px;
}

.upcoming-item {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 0;
  border-bottom: 1px solid #f0f3f1;
}

.upcoming-index {
  color: #c2cec7;
  font-family: Georgia, serif;
  font-size: var(--text-body);
}

.upcoming-item > div {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.upcoming-item strong {
  color: #52665a;
  font-size: var(--text-caption);
  font-weight: 600;
}

.upcoming-item div span {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.upcoming-item em {
  padding: 2px 4px;
  color: #c2820d;
  font-size: var(--text-caption);
  font-style: normal;
  background: var(--orange-soft);
  border-radius: 3px;
}

.upcoming-more {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  width: calc(100% - 28px);
  min-height: 2.125rem;
  margin: 2px 14px 12px;
  color: var(--primary);
  font-size: var(--text-small);
  background: #f3faf6;
  border: 1px solid #dfeee6;
  border-radius: 5px;
  cursor: pointer;
}

.deadline-section {
  margin-top: 2px;
}

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 9px;
}

.section-heading p {
  margin: 3px 0 0 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.deadline-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.deadline-card {
  padding: 12px 13px 10px;
  background: #fff;
  border: 1px solid var(--line);
  border-top: 2px solid var(--primary);
  border-radius: 9px;
}

.deadline-card.urgent {
  border-top-color: var(--red);
}
.deadline-card.warning {
  border-top-color: var(--orange);
}

.deadline-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.deadline-head .tag {
  min-height: 1.5rem;
  padding: 0 5px;
  font-size: var(--text-caption);
}

.deadline-head > span:last-child {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.deadline-body {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}

.deadline-icon {
  display: grid;
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 7px;
}

.deadline-card.urgent .deadline-icon {
  color: var(--red);
  background: var(--red-soft);
}
.deadline-card.warning .deadline-icon {
  color: var(--orange);
  background: var(--orange-soft);
}

.deadline-body h4 {
  margin: 0;
  color: #41564a;
  font-size: var(--text-body);
}

.deadline-body p {
  display: -webkit-box;
  margin: 3px 0 0;
  overflow: hidden;
  color: var(--muted-light);
  font-size: var(--text-caption);
  line-height: 1.6;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.deadline-progress {
  height: 3px;
  margin: 9px 0 6px;
  overflow: hidden;
  background: #edf2ef;
  border-radius: 3px;
}

.deadline-progress span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #4bd194, var(--primary));
  border-radius: 3px;
}

.deadline-card.urgent .deadline-progress span {
  background: linear-gradient(90deg, #f49a91, var(--red));
}
.deadline-card.warning .deadline-progress span {
  background: linear-gradient(90deg, #f5ca7d, var(--orange));
}

.deadline-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.deadline-footer button {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  color: var(--primary);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.deadline-card.urgent .deadline-footer button {
  color: var(--red);
}
.deadline-card.warning .deadline-footer button {
  color: #c0830d;
}

@media (max-width: 1150px) {
  .calendar-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .calendar-side {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .calendar-banner__meta {
    display: none;
  }
}

@media (max-width: 850px) {
  .calendar-stats,
  .deadline-grid,
  .calendar-side {
    grid-template-columns: minmax(0, 1fr);
  }

  .calendar-banner {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .calendar-cell {
    min-height: 72px;
    padding: 4px;
  }

  .calendar-header {
    align-items: flex-start;
    flex-direction: column;
    gap: 9px;
  }
}

.calendar-cell,
.calendar-side,
.month-events {
  min-width: 0;
}
.calendar-header,
.calendar-nav,
.calendar-footer,
.calendar-legend,
.event-popover__head,
.event-popover__meta,
.deadline-head,
.deadline-footer,
.upcoming-item {
  flex-wrap: wrap;
  row-gap: 8px;
}
.calendar-nav button {
  min-height: 32px;
}
.cell-day {
  width: 1.625rem;
  height: 1.625rem;
}
.calendar-banner__date,
.month-event__date {
  flex-shrink: 0;
}
.month-event__date {
  min-height: 48px;
}
@media (max-width: 600px) {
  .calendar-banner {
    padding: 18px;
    gap: 12px;
  }
  .calendar-banner__copy {
    flex: 1 0 100%;
    order: 1;
  }
  .calendar-banner > button {
    margin-left: auto;
  }
  .calendar-cell {
    padding: 4px 1px;
    min-height: 64px;
  }
  .cell-head {
    justify-content: center;
  }
  .calendar-event {
    justify-content: center;
    min-height: 14px;
    padding: 3px;
  }
  .calendar-event i {
    width: 6px;
    height: 6px;
    flex-basis: 6px;
  }
  .calendar-event span,
  .today-label,
  .more-events {
    display: none;
  }
  .calendar-weekdays span {
    font-size: var(--text-caption);
  }
  .month-event__copy h4,
  .month-event__copy p {
    white-space: normal;
  }
}
</style>
