<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { userProfile } from '../data/mock'

const route = useRoute()
const router = useRouter()
const sidebarCollapsed = ref(false)
const globalSearch = ref('')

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

const breadcrumbItems = computed(() => [
  { title: '首页', path: '/' },
  { title: route.meta.group || '工作台' },
  { title: route.meta.title || '首页' }
])

function navigate(item: { path: string }) {
  router.push(item.path)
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
</script>

<template>
  <div class="app-shell" :class="{ 'sidebar-collapsed': sidebarCollapsed }">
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
          @click="sidebarCollapsed = !sidebarCollapsed"
        >
          <el-icon><component :is="sidebarCollapsed ? 'Expand' : 'Fold'" /></el-icon>
        </button>
      </div>

      <div v-show="!sidebarCollapsed" class="sidebar-section-label">工作台导航</div>
      <nav class="side-nav">
        <button
          v-for="item in menuItems"
          :key="item.key"
          type="button"
          class="side-nav__item"
          :class="{ active: route.name === item.key }"
          :title="sidebarCollapsed ? item.title : ''"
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
        <div v-show="!sidebarCollapsed" class="assistant-mini">
          <div class="assistant-mini__icon">
            <el-icon><MagicStick /></el-icon>
          </div>
          <div>
            <strong>法律问题随时问</strong>
            <span>Agent 在线 · 7×24 小时</span>
          </div>
          <el-icon class="assistant-mini__arrow"><ArrowRight /></el-icon>
        </div>
        <div class="system-status">
          <span class="system-status__dot"></span>
          <span v-show="!sidebarCollapsed">系统运行正常</span>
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
          <div class="global-search">
            <el-icon><Search /></el-icon>
            <input v-model="globalSearch" placeholder="搜索法律问题、案例..." @keyup.enter="handleSearch" />
            <kbd>⌘ K</kbd>
          </div>
          <button
            class="topbar-icon-btn"
            type="button"
            title="消息通知"
            @click="ElMessage.success('暂无新的待处理通知')"
          >
            <el-icon><Bell /></el-icon>
            <span class="notice-dot"></span>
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

      <main class="page-content">
        <router-view v-slot="{ Component }">
          <transition name="page-fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </section>
  </div>
</template>
