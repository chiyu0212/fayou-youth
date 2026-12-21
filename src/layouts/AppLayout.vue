<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { userProfile } from '../data/mock'

const route = useRoute()
const router = useRouter()
const sidebarCollapsed = ref(false)
const compactNav = ref(false)
const globalSearch = ref('')
const searchInput = ref<HTMLInputElement | null>(null)
const serviceStatus = ref<'checking' | 'online' | 'offline'>('checking')
const searchShortcut = /Mac|iPhone|iPad/.test(typeof navigator === 'undefined' ? '' : navigator.platform)
  ? '⌘ K'
  : 'Ctrl K'
function handleNavMediaChange(event: MediaQueryListEvent) {
  compactNav.value = event.matches
}
const serviceStatusLabel = computed(() =>
  serviceStatus.value === 'online'
    ? '服务运行正常'
    : serviceStatus.value === 'offline'
      ? '离线本地模式'
      : '正在检查服务'
)

const menuItems = [
  { path: '/', title: '首页', icon: 'HomeFilled', key: 'dashboard' },
  { path: '/knowledge', title: '普法知识库', icon: 'Reading', key: 'knowledge' },
  { path: '/agent', title: 'AI普法Agent', icon: 'ChatDotRound', key: 'agent', badge: 'AI' },
  { path: '/document', title: '法律文书生成', icon: 'Document', key: 'document' },
  { path: '/contract', title: '合同/协议智能审查', icon: 'DocumentChecked', key: 'contract' },
  { path: '/cases', title: '典型法律案例库', icon: 'Collection', key: 'cases' },
  { path: '/risk', title: '大学生法律风险预警', icon: 'WarningFilled', key: 'risk', dot: true },
  { path: '/classroom', title: '普法小课堂', icon: 'VideoPlay', key: 'classroom' },
  { path: '/calendar', title: '法律日历', icon: 'Calendar', key: 'calendar' },
  { path: '/consult-records', title: '法律咨询记录', icon: 'Service', key: 'consult-records' },
  { path: '/document-records', title: '文书生成记录', icon: 'Files', key: 'document-records' },
  { path: '/contract-records', title: '合同审查记录', icon: 'Tickets', key: 'contract-records' },
  { path: '/quiz', title: '普法答题/普法测评', icon: 'EditPen', key: 'quiz' },
  { path: '/profile', title: '个人中心', icon: 'User', key: 'profile' }
]

const iconOnly = computed(() => sidebarCollapsed.value || compactNav.value)
const breadcrumbItems = computed(() => [
  { title: '首页', path: '/' },
  { title: route.meta.group || '工作台' },
  { title: route.meta.title || '首页' }
])

function navigate(item: { path: string }) {
  router.push(item.path)
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    searchInput.value?.focus()
    searchInput.value?.select()
  }
}

function focusMain() {
  document.getElementById('main-content')?.focus()
}

function handleSearch() {
  const value = globalSearch.value.trim()
  if (!value) {
    ElMessage.info('请输入法律问题、案例或文书关键词')
    return
  }
  router.push({ path: '/agent', query: { q: value } })
}

function goProfile() {
  router.push('/profile')
}

let navMedia: MediaQueryList | null = null

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeydown)
  navMedia = window.matchMedia('(max-width: 980px)')
  compactNav.value = navMedia.matches
  navMedia.addEventListener('change', handleNavMediaChange)
  if (window.location.protocol === 'file:') {
    serviceStatus.value = 'offline'
    return
  }
  fetch('/api/health', { signal: AbortSignal.timeout(5000) })
    .then((response) => {
      if (!response.ok) throw new Error('health check failed')
      return response.json()
    })
    .then(() => {
      serviceStatus.value = 'online'
    })
    .catch(() => {
      serviceStatus.value = 'offline'
    })
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeydown)
  navMedia?.removeEventListener('change', handleNavMediaChange)
})
</script>

<template>
  <div class="app-shell" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
    <button type="button" class="skip-link" @click="focusMain">跳到主要内容</button>
    <aside class="sidebar">
      <div class="brand">
        <div class="brand__mark">
          <span>法</span>
          <i></i>
        </div>
        <div v-show="!sidebarCollapsed" class="brand__copy">
          <strong>法佑青年</strong>
          <small>大学生普法 Agent</small>
        </div>
        <button
          class="collapse-btn"
          type="button"
          :aria-label="sidebarCollapsed ? '展开菜单' : '收起菜单'"
          :aria-expanded="!sidebarCollapsed"
          @click="sidebarCollapsed = !sidebarCollapsed"
        >
          <el-icon><component :is="sidebarCollapsed ? 'Expand' : 'Fold'" /></el-icon>
        </button>
      </div>

      <div v-show="!sidebarCollapsed" class="sidebar-section-label">工作台导航</div>
      <nav class="side-nav" aria-label="工作台导航">
        <button
          v-for="item in menuItems"
          :key="item.key"
          type="button"
          class="side-nav__item"
          :class="{ active: route.name === item.key }"
          :title="iconOnly ? item.title : ''"
          :aria-label="item.title"
          @click="navigate(item)"
        >
          <span class="side-nav__icon"
            ><el-icon><component :is="item.icon" /></el-icon
          ></span>
          <span v-show="!sidebarCollapsed" class="side-nav__text">{{ item.title }}</span>
          <span v-if="item.badge && !sidebarCollapsed" class="side-nav__badge">{{ item.badge }}</span>
          <span v-if="item.dot" class="side-nav__dot"></span>
        </button>
      </nav>

      <div class="sidebar-footer">
        <button v-show="!sidebarCollapsed" type="button" class="assistant-mini" @click="router.push('/agent')">
          <div class="assistant-mini__icon">
            <el-icon><MagicStick /></el-icon>
          </div>
          <div>
            <strong>法律问题随时问</strong>
            <span>进入 AI 普法 Agent</span>
          </div>
          <el-icon class="assistant-mini__arrow"><ArrowRight /></el-icon>
        </button>
        <div class="system-status" :class="`is-${serviceStatus}`">
          <span class="system-status__dot"></span>
          <span v-show="!sidebarCollapsed">{{ serviceStatusLabel }}</span>
        </div>
      </div>
    </aside>

    <section class="app-main">
      <header class="topbar">
        <el-breadcrumb separator="/">
          <el-breadcrumb-item v-for="(item, index) in breadcrumbItems" :key="`${item.title}-${index}`">
            <span v-if="index === 0" class="breadcrumb-home" @click="router.push('/')">{{ item.title }}</span>
            <span v-else :class="{ 'breadcrumb-current': index === breadcrumbItems.length - 1 }">{{ item.title }}</span>
          </el-breadcrumb-item>
        </el-breadcrumb>

        <div class="topbar__right">
          <div class="global-search" role="search">
            <el-icon><Search /></el-icon>
            <input
              ref="searchInput"
              v-model="globalSearch"
              aria-label="搜索法律问题、案例或文书关键词"
              placeholder="搜索法律问题、案例..."
              autocomplete="off"
              @keyup.enter="handleSearch"
              @keyup.esc="globalSearch = ''"
            />
            <kbd>{{ searchShortcut }}</kbd>
          </div>
          <button
            class="topbar-icon-btn"
            type="button"
            title="消息通知"
            aria-label="消息通知"
            @click="ElMessage.info('当前为本地演示版，暂未接入消息通知')"
          >
            <el-icon><Bell /></el-icon>
          </button>
          <div class="topbar-divider"></div>
          <button class="user-entry" type="button" @click="goProfile">
            <el-avatar :size="34" class="user-avatar">{{ userProfile.realName[0] }}</el-avatar>
            <span class="user-entry__copy">
              <strong>{{ userProfile.realName }}</strong>
              <small>演示账号</small>
            </span>
            <el-icon><ArrowDown /></el-icon>
          </button>
        </div>
      </header>

      <main id="main-content" class="page-content" tabindex="-1">
        <router-view v-slot="{ Component }">
          <transition name="page-fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </section>
  </div>
</template>
