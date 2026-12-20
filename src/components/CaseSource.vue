<script setup lang="ts">
defineProps({ item: { type: Object, required: true } })
</script>

<template>
  <aside class="case-source" aria-label="公开来源">
    <div class="source-line">
      <strong>{{ item.source.publisher }}</strong>
      <span v-if="item.source.credit">来源 {{ item.source.credit }}</span>
      <time :datetime="item.source.date">{{ item.source.date }} 发布</time>
    </div>
    <a :href="item.source.url" target="_blank" rel="noopener noreferrer" class="source-link">
      {{ item.source.title }}
      <span
        >查看原文 <el-icon><TopRight /></el-icon
      ></span>
    </a>
    <div>原文定位 · {{ item.locator }}</div>
    <div v-if="item.agency || item.docket">{{ [item.agency, item.docket].filter(Boolean).join(' · ') }}</div>
  </aside>
</template>

<style scoped>
.case-source {
  margin: 14px 0;
  padding: 12px 15px;
  font-size: var(--text-small);
  line-height: 1.75;
  color: #566e62;
  background: #f4faf7;
  border: 1px solid #dcece3;
  border-radius: 9px;
  overflow-wrap: anywhere;
}
.source-line {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
}
.source-line time {
  margin-left: auto;
}
.source-link {
  display: block;
  margin: 3px 0;
  color: #106b49;
  font-size: var(--text-label);
  font-weight: 600;
}
.source-link:hover,
.source-link:focus-visible {
  text-decoration: underline;
}
.source-link span {
  margin-left: 5px;
  white-space: nowrap;
  font-size: var(--text-caption);
}
</style>
