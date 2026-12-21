<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { knowledgeArticles, knowledgeCategoryCounts } from '../data/mock'

type KnowledgeArticle = (typeof knowledgeArticles)[number]

const categories = ['全部', ...Object.keys(knowledgeCategoryCounts)]
const categoryCounts: Record<string, number> = knowledgeCategoryCounts
const tagCount = new Set(knowledgeArticles.flatMap((article) => article.tags)).size
const categoryIcons: Record<string, string> = {
  民法典: 'Notebook',
  劳动法: 'Suitcase',
  房屋租赁: 'House',
  学生维权: 'UserFilled',
  网络侵权: 'Monitor',
  知识产权: 'Medal',
  刑法: 'Warning',
  行政法: 'OfficeBuilding'
}
const categoryTone: Record<string, string> = {
  民法典: 'green',
  劳动法: 'blue',
  房屋租赁: 'orange',
  学生维权: 'cyan',
  网络侵权: 'purple',
  知识产权: 'red',
  刑法: 'red',
  行政法: 'blue'
}

const searchKeyword = ref('')
const category = ref('全部')
const sortBy = ref('最相关')
const currentPage = ref(1)
const pageSize = 9
const KNOWLEDGE_FAVORITES_KEY = 'fayou.knowledgeFavorites.v1'
const validArticleIds = new Set(knowledgeArticles.map((article) => article.id))

function loadFavorites() {
  try {
    const raw = JSON.parse(localStorage.getItem(KNOWLEDGE_FAVORITES_KEY) || '[]')
    if (!Array.isArray(raw)) return new Set<string | number>()
    return new Set<string | number>(raw.filter((id): id is string | number => validArticleIds.has(id)))
  } catch {
    return new Set<string | number>()
  }
}

// 知识收藏只保存在当前浏览器，不再预置虚假的“我的收藏”。
const favorites = ref<Set<string | number>>(loadFavorites())
const selectedArticle = ref<KnowledgeArticle | null>(null)
const detailVisible = ref(false)

const filteredArticles = computed(() => {
  const keyword = searchKeyword.value.trim().toLowerCase()
  let result = knowledgeArticles.filter((article) => {
    const matchCategory = category.value === '全部' || article.category === category.value
    const matchKeyword =
      !keyword ||
      [article.title, article.summary, article.law, ...article.tags].join(' ').toLowerCase().includes(keyword)
    return matchCategory && matchKeyword
  })
  if (sortBy.value === '最新发布') result = [...result].sort((a, b) => b.date.localeCompare(a.date))
  if (sortBy.value === '阅读最多') result = [...result].sort((a, b) => b.readCount - a.readCount)
  return result
})

const pagedArticles = computed(() => {
  const start = (currentPage.value - 1) * pageSize
  return filteredArticles.value.slice(start, start + pageSize)
})

watch([searchKeyword, category, sortBy], () => {
  currentPage.value = 1
})

function selectCategory(value: string) {
  category.value = value
}

function toggleFavorite(article: KnowledgeArticle) {
  const next = new Set(favorites.value)
  let added = false
  if (next.has(article.id)) {
    next.delete(article.id)
  } else {
    next.add(article.id)
    added = true
  }
  favorites.value = next
  let persisted = true
  try {
    localStorage.setItem(KNOWLEDGE_FAVORITES_KEY, JSON.stringify([...next]))
  } catch {
    persisted = false
  }
  if (!persisted) {
    ElMessage.warning(added ? '本地存储不可用，收藏仅在本次页面会话保留' : '已取消收藏（本机存储不可用）')
    return
  }
  if (added) ElMessage.success('已收藏到本机知识夹')
  else ElMessage.info('已取消收藏')
}

function openArticle(article: KnowledgeArticle) {
  selectedArticle.value = article
  detailVisible.value = true
}

function resetFilters() {
  searchKeyword.value = ''
  category.value = '全部'
  sortBy.value = '最相关'
}
</script>

<template>
  <div class="knowledge-page">
    <PageHeader title="普法知识库" subtitle="按场景查找普法文章和相关法律依据，阅读量为演示数据" :show-refresh="false">
      <template #extra>
        <el-button plain size="small" class="subtle-button">
          <el-icon><StarFilled /></el-icon>
          我的收藏 {{ favorites.size }}
        </el-button>
      </template>
    </PageHeader>

    <section class="knowledge-hero">
      <div class="knowledge-hero__left">
        <div class="hero-badge">
          <el-icon><Reading /></el-icon> 法律知识中心
        </div>
        <h2>让每一条法律知识<br /><em>都能被青年用得上</em></h2>
        <p>从校园生活、就业兼职到网络权益，按场景查找你关心的问题。</p>
        <div class="knowledge-hero__stats">
          <div>
            <strong>{{ knowledgeArticles.length }}</strong><span>知识条目</span>
          </div>
          <div>
            <strong>{{ categories.length - 1 }}</strong><span>法律分类</span>
          </div>
          <div>
            <strong>{{ tagCount }}</strong><span>知识标签</span>
          </div>
        </div>
      </div>
      <div class="knowledge-hero__right" aria-hidden="true">
        <div class="book-stack">
          <div class="book book-a"><span>民</span><i>民法典</i></div>
          <div class="book book-b"><span>劳</span><i>劳动法</i></div>
          <div class="book book-c"><span>权</span><i>知识产权</i></div>
        </div>
        <div class="hero-seal">法</div>
        <div class="hero-line line-a"></div>
        <div class="hero-line line-b"></div>
      </div>
    </section>

    <section class="category-overview">
      <button
        v-for="item in categories.slice(1)"
        :key="item"
        type="button"
        class="category-tile"
        :class="{ active: category === item }"
        @click="selectCategory(item)"
      >
        <span class="category-tile__icon"
          ><el-icon><component :is="categoryIcons[item]" /></el-icon
        ></span>
        <span class="category-tile__copy">
          <strong>{{ item }}</strong>
          <small>{{ categoryCounts[item] }} 条知识</small>
        </span>
        <el-icon class="category-tile__arrow"><ArrowRight /></el-icon>
      </button>
    </section>

    <div class="toolbar">
      <div class="toolbar__left">
        <el-input v-model="searchKeyword" placeholder="搜索条文标题、关键词或法律依据" clearable style="width: 290px">
          <template #prefix
            ><el-icon><Search /></el-icon
          ></template>
        </el-input>
        <el-select v-model="category" style="width: 130px">
          <el-option
            v-for="item in categories"
            :key="item"
            :label="item === '全部' ? '全部分类' : item"
            :value="item"
          />
        </el-select>
        <el-select v-model="sortBy" style="width: 115px">
          <el-option label="最相关" value="最相关" />
          <el-option label="最新发布" value="最新发布" />
          <el-option label="阅读最多" value="阅读最多" />
        </el-select>
      </div>
      <div class="toolbar__right">
        <span class="result-count"
          >共找到 <b>{{ filteredArticles.length }}</b> 条知识</span
        >
        <el-button text size="small" @click="resetFilters">
          <el-icon><RefreshLeft /></el-icon> 重置
        </el-button>
      </div>
    </div>

    <div class="filter-pills article-pills">
      <span class="pills-label">热门标签</span>
      <button
        class="filter-pill"
        :class="{ active: category === '全部' }"
        type="button"
        @click="selectCategory('全部')"
      >
        全部知识
      </button>
      <button
        v-for="item in ['兼职维权', '租房避坑', '反诈防骗', '图片版权']"
        :key="item"
        class="filter-pill"
        type="button"
        @click="searchKeyword = item"
      >
        # {{ item }}
      </button>
    </div>

    <div v-if="pagedArticles.length" class="card-grid knowledge-grid">
      <article
        v-for="(article, index) in pagedArticles"
        :key="article.id"
        class="content-card article-card"
        :class="`article-card--${categoryTone[article.category]}`"
        @click="openArticle(article)"
      >
        <div class="article-card__topline"></div>
        <div class="content-card__top">
          <span class="tag" :class="categoryTone[article.category]">{{ article.category }}</span>
          <button
            type="button"
            class="icon-action"
            :class="{ active: favorites.has(article.id) }"
            :title="favorites.has(article.id) ? '取消收藏' : '收藏'"
            @click.stop="toggleFavorite(article)"
          >
            <el-icon><StarFilled v-if="favorites.has(article.id)" /><Star v-else /></el-icon>
          </button>
        </div>
        <div class="article-index">0{{ (currentPage - 1) * pageSize + index + 1 }}</div>
        <h3>{{ article.title }}</h3>
        <p>{{ article.summary }}</p>
        <div class="content-card__tags">
          <span v-for="tag in article.tags" :key="tag" class="tag">{{ tag }}</span>
        </div>
        <div class="law-source">
          <el-icon><Document /></el-icon>
          <span>{{ article.law }}</span>
        </div>
        <div class="content-card__footer">
          <span
            ><el-icon><View /></el-icon> {{ article.readCount.toLocaleString() }} 阅读</span
          >
          <button
            type="button"
            class="card-read-btn"
            :aria-label="`阅读全文：${article.title}`"
            @click.stop="openArticle(article)"
          >
            {{ article.date }} · 阅读全文 <el-icon><Right /></el-icon>
          </button>
        </div>
      </article>
    </div>

    <div v-else class="panel empty-hint">
      <el-empty description="没有找到相关知识，试试其他关键词吧">
        <el-button type="primary" size="small" @click="resetFilters">重置筛选</el-button>
      </el-empty>
    </div>

    <div class="pagination-bar">
      <span
        >当前显示 {{ (currentPage - 1) * pageSize + 1 }} -
        {{ Math.min(currentPage * pageSize, filteredArticles.length) }} 条，共 {{ filteredArticles.length }} 条</span
      >
      <el-pagination
        v-model:current-page="currentPage"
        :page-size="pageSize"
        :total="filteredArticles.length"
        layout="prev, pager, next"
        background
        small
      />
    </div>

    <el-dialog v-model="detailVisible" :title="selectedArticle?.title" width="720px" class="article-dialog">
      <div v-if="selectedArticle" class="article-detail">
        <div class="article-detail__meta">
          <span class="tag" :class="categoryTone[selectedArticle.category]">{{ selectedArticle.category }}</span>
          <span>{{ selectedArticle.law }}</span>
          <span>更新于 {{ selectedArticle.date }}</span>
          <span
            ><el-icon><View /></el-icon> {{ selectedArticle.readCount.toLocaleString() }}</span
          >
        </div>
        <div class="article-detail__lead">{{ selectedArticle.summary }}</div>
        <div class="article-detail__content">{{ selectedArticle.content }}</div>
        <div class="article-detail__notice">
          <el-icon><InfoFilled /></el-icon>
          <span>本内容由法佑青年知识库整理，仅作普法学习参考。具体案件建议结合完整证据材料咨询专业法律人士。</span>
        </div>
        <div class="article-detail__tags">
          <span v-for="tag in selectedArticle.tags" :key="tag" class="tag green"># {{ tag }}</span>
        </div>
      </div>
      <template #footer>
        <el-button size="small" @click="detailVisible = false">关闭</el-button>
        <el-button size="small" type="primary" @click="selectedArticle && toggleFavorite(selectedArticle)">
          <el-icon><StarFilled v-if="selectedArticle && favorites.has(selectedArticle.id)" /><Star v-else /></el-icon>
          {{ selectedArticle && favorites.has(selectedArticle.id) ? '已收藏' : '收藏条文' }}
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.subtle-button {
  height: 35px;
  color: var(--primary);
  font-size: var(--text-label);
  background: #fff;
  border-color: #d8e9df;
  border-radius: 8px;
}

.knowledge-hero {
  position: relative;
  display: flex;
  min-height: 184px;
  margin-bottom: 15px;
  padding: 26px 30px;
  overflow: hidden;
  background: linear-gradient(90deg, #f1fbf6 0%, #f8fcfa 56%, #eef9f3 100%);
  border: 1px solid #dceee4;
  border-radius: 16px;
}

.knowledge-hero::after {
  position: absolute;
  inset: 0 0 0 52%;
  content: '';
  opacity: 0.4;
  background-image: radial-gradient(#b8dcc9 1px, transparent 1px);
  background-size: 17px 17px;
}

.knowledge-hero__left {
  width: calc(100% - 260px);
  position: relative;
  z-index: 2;
  max-width: 580px;
}

.hero-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  color: #0d865a;
  font-size: var(--text-small);
  background: rgba(22, 163, 106, 0.08);
  border: 1px solid #d4eddf;
  border-radius: 20px;
}

.knowledge-hero h2 {
  margin: 10px 0 8px;
  color: #17362a;
  font-family: 'STKaiti', 'KaiTi', 'PingFang SC', sans-serif;
  font-size: var(--text-title);
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: 0.6px;
}

.knowledge-hero h2 em {
  color: var(--primary);
  font-style: normal;
}

.knowledge-hero p {
  margin: 0;
  color: #72847a;
  font-size: var(--text-label);
}

.knowledge-hero__stats {
  display: flex;
  gap: 30px;
  margin-top: 18px;
}

.knowledge-hero__stats div {
  display: flex;
  flex-direction: column;
}

.knowledge-hero__stats strong {
  color: #154b35;
  font-size: var(--text-metric);
  line-height: 1;
}

.knowledge-hero__stats span {
  margin-top: 4px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.knowledge-hero__right {
  position: absolute;
  top: 0;
  right: 0;
  z-index: 2;
  width: 35%;
  height: 100%;
}

.book-stack {
  position: absolute;
  right: 100px;
  bottom: 22px;
  width: 160px;
  height: 130px;
}

.book {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 135px;
  height: 38px;
  padding: 0 13px;
  overflow: hidden;
  color: #fff;
  background: #1c9a68;
  border-radius: 6px 12px 12px 6px;
  box-shadow: 0 8px 18px rgba(15, 89, 60, 0.14);
  transform: rotate(-4deg);
}

.book span {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  color: #1a835b;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-body);
  background: rgba(255, 255, 255, 0.9);
  border-radius: 50%;
}

.book i {
  color: rgba(255, 255, 255, 0.8);
  font-size: var(--text-badge);
  font-style: normal;
}

.book-a {
  top: 32px;
  left: 21px;
  background: #277f66;
  transform: rotate(5deg);
}
.book-b {
  top: 66px;
  left: 4px;
  background: #16a36a;
  transform: rotate(-4deg);
}
.book-c {
  top: 98px;
  left: 30px;
  background: #c29c54;
  transform: rotate(2deg);
}

.hero-seal {
  position: absolute;
  top: 30px;
  right: 35px;
  display: grid;
  width: 64px;
  height: 64px;
  place-items: center;
  color: rgba(26, 126, 88, 0.25);
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: 42px;
  border: 2px solid rgba(26, 126, 88, 0.18);
  border-radius: 50%;
  transform: rotate(-12deg);
}

.hero-line {
  position: absolute;
  right: -30px;
  width: 270px;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(22, 163, 106, 0.12));
  transform: rotate(-20deg);
}

.line-a {
  top: 40px;
}
.line-b {
  top: 134px;
}

.category-overview {
  display: grid;
  grid-template-columns: repeat(8, minmax(0, 1fr));
  gap: 9px;
  margin-bottom: 15px;
}

.category-tile {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 10px 9px;
  text-align: left;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.category-tile:hover,
.category-tile.active {
  background: #f5fcf8;
  border-color: #bfe6d2;
  transform: translateY(-1px);
}

.category-tile__icon {
  display: grid;
  flex: 0 0 28px;
  width: 28px;
  height: 28px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 8px;
}

.category-tile__copy {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.category-tile__copy strong {
  overflow: hidden;
  color: var(--ink-soft);
  font-size: var(--text-label);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.category-tile__copy small {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.category-tile__arrow {
  margin-left: auto;
  color: #bdc7c1;
  font-size: var(--text-body);
}

.result-count {
  color: var(--muted);
  font-size: var(--text-small);
}

.result-count b {
  color: var(--primary);
}

.article-pills {
  margin: -4px 0 14px;
}

.pills-label {
  margin-right: 2px;
  color: var(--muted-light);
  font-size: var(--text-label);
}

.knowledge-grid {
  row-gap: 14px;
}

.article-card {
  min-height: 248px;
}

.article-card--green {
  --article-tone: #16a36a;
}
.article-card--blue {
  --article-tone: #3277f6;
}
.article-card--orange {
  --article-tone: #e99a16;
}
.article-card--cyan {
  --article-tone: #14a9b7;
}
.article-card--purple {
  --article-tone: #7c6ce7;
}
.article-card--red {
  --article-tone: #ef5350;
}

.article-card__topline {
  position: absolute;
  top: 0;
  left: 17px;
  width: 32px;
  height: 2px;
  background: var(--article-tone, var(--primary));
  border-radius: 0 0 2px 2px;
}

.article-index {
  position: absolute;
  top: 39px;
  right: 17px;
  color: #edf3ef;
  font-family: Georgia, serif;
  font-size: 33px;
  font-weight: 700;
  line-height: 1;
  pointer-events: none;
}

.article-card h3 {
  position: relative;
  z-index: 1;
  max-width: 84%;
  min-height: 39px;
}

.article-card p {
  -webkit-line-clamp: 2;
}

.law-source {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 10px;
  padding: 7px 8px;
  overflow: hidden;
  color: #7e8c85;
  font-size: var(--text-caption);
  background: #f8faf9;
  border-radius: 6px;
}

.law-source span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.content-card__footer > span,
.card-read-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.card-read-btn {
  padding: 6px 2px;
  margin: -6px -2px;
  color: var(--primary-deep);
  font-size: inherit;
  background: none;
  border: 0;
  border-radius: 4px;
  cursor: pointer;
}

.card-read-btn:hover {
  text-decoration: underline;
}

.article-detail__meta {
  display: flex;
  align-items: center;
  gap: 11px;
  padding-bottom: 14px;
  color: var(--muted);
  font-size: var(--text-small);
  border-bottom: 1px solid var(--line);
}

.article-detail__meta > span:not(.tag) {
  display: flex;
  align-items: center;
  gap: 3px;
}

.article-detail__lead {
  margin: 16px 0;
  padding: 13px 15px;
  color: #476156;
  font-size: var(--text-body);
  line-height: 1.9;
  background: #f3faf6;
  border-left: 3px solid var(--primary);
  border-radius: 0 8px 8px 0;
}

.article-detail__content {
  color: #48574f;
  font-size: var(--text-reading);
  line-height: 2;
  white-space: pre-line;
}

.article-detail__notice {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  margin-top: 18px;
  padding: 10px 12px;
  color: #987021;
  font-size: var(--text-caption);
  line-height: 1.7;
  background: #fffaf0;
  border: 1px solid #f7e8c4;
  border-radius: 7px;
}

.article-detail__tags {
  display: flex;
  gap: 6px;
  margin-top: 14px;
}

.article-dialog :deep(.el-dialog__body) {
  max-height: 67vh;
  overflow-y: auto;
}

@media (max-width: 1630px) {
  .category-overview {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 800px) {
  .category-overview {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.article-detail__meta,
.article-detail__tags,
.knowledge-hero__stats,
.content-card__footer {
  flex-wrap: wrap;
  row-gap: 8px;
}
.knowledge-hero p {
  line-height: 1.7;
}
@media (max-width: 800px) {
  .knowledge-hero__right,
  .category-tile__arrow {
    display: none;
  }
  .category-tile__copy strong {
    white-space: normal;
  }
  .knowledge-hero {
    padding: 20px;
  }
  .knowledge-hero__left {
    width: 100%;
  }
}
</style>
