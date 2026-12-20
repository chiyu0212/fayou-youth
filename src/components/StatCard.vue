<script setup lang="ts">
defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], required: true },
  unit: { type: String, default: '' },
  trend: { type: String, default: '' },
  trendType: { type: String, default: 'up' },
  icon: { type: String, default: 'DataLine' },
  tone: { type: String, default: 'green' },
  description: { type: String, default: '' }
})
</script>

<template>
  <div class="stat-card" :class="`stat-card--${tone}`">
    <div class="stat-card__top">
      <span class="stat-card__icon">
        <el-icon><component :is="icon" /></el-icon>
      </span>
      <span v-if="trend" class="stat-card__trend" :class="{ down: trendType === 'down', flat: trendType === 'flat' }">
        <el-icon v-if="trendType === 'up'"><Top /></el-icon>
        <el-icon v-else-if="trendType === 'down'"><Bottom /></el-icon>
        {{ trend }}
      </span>
    </div>
    <div class="stat-card__value">
      {{ value }}<small v-if="unit">{{ unit }}</small>
    </div>
    <div class="stat-card__label">{{ label }}</div>
    <div v-if="description" class="stat-card__description">{{ description }}</div>
  </div>
</template>
