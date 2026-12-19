<script setup>
import { ref } from 'vue'
import { ElMessage } from 'element-plus'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  showRefresh: { type: Boolean, default: true },
  refreshText: { type: String, default: '刷新' }
})

const emit = defineEmits(['refresh'])
const loading = ref(false)

async function handleRefresh() {
  if (loading.value) return
  loading.value = true
  try {
    await new Promise((resolve) => setTimeout(resolve, 650))
    emit('refresh')
    ElMessage.success('数据已更新至最新')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="page-heading">
    <div class="page-heading__copy">
      <div class="page-heading__eyebrow">
        <span class="pulse-dot"></span>
        法佑青年 · 智慧普法平台
      </div>
      <h1>{{ title }}</h1>
      <p v-if="subtitle">{{ subtitle }}</p>
    </div>
    <div class="page-heading__actions">
      <slot name="extra"></slot>
      <el-button
        v-if="showRefresh"
        type="primary"
        :loading="loading"
        class="refresh-button"
        @click="handleRefresh"
      >
        <el-icon><Refresh /></el-icon>
        {{ refreshText }}
      </el-button>
    </div>
  </div>
</template>
