<script setup lang="ts">
import { ref } from 'vue'
import PageHeader from '../components/PageHeader.vue'
import CaseSource from '../components/CaseSource.vue'
import { legalCases, sourceCount } from '../data/casebook.ts'
import { useCasebook } from '../utils/useCasebook.ts'

const meta: Record<string, [string, string]> = {
  校园纠纷: ['School', 'blue'],
  兼职劳务: ['Suitcase', 'green'],
  网络侵权: ['Monitor', 'purple'],
  房屋租赁: ['House', 'orange'],
  知识产权纠纷: ['Medal', 'blue'],
  反诈防骗: ['WarningFilled', 'red'],
  消费维权: ['ShoppingCart', 'orange']
}
const {
  category,
  categories,
  page,
  pageSize,
  keyword,
  favorites,
  favoritesOnly,
  selected,
  visible,
  filtered,
  paged,
  open,
  clearLink,
  resetFilters,
  toggleFavorite
} = useCasebook((item) => item.category, 'fayou.caseFavorites')
const featured = legalCases[0]
const detailTab = ref('全部内容')
</script>

<template>
  <div class="cases-page">
    <PageHeader
      title="典型法律案例库"
      subtitle="从校园纠纷到毕业租房，查看案情、处理结果与公开出处"
      :show-refresh="false"
    >
      <template #extra>
        <el-button
          plain
          size="small"
          class="header-soft-btn"
          :aria-pressed="favoritesOnly"
          @click="favoritesOnly = !favoritesOnly"
        >
          <el-icon><StarFilled /></el-icon> {{ favoritesOnly ? '返回全部' : `案例收藏 ${favorites.size}` }}
        </el-button>
      </template>
    </PageHeader>
    <section class="case-hero">
      <div class="case-hero__copy">
        <div class="case-hero__tag">
          <el-icon><Collection /></el-icon> 以案释法
        </div>
        <h2>从真实案例中<br />读懂校园里的<em>法律边界</em></h2>
        <p>依据法院、检察机关及政务平台等公开资料编写。日期为原文发布日期，办案机关和案号以原文披露为准。</p>
        <div class="case-hero__stats">
          <div>
            <strong>{{ legalCases.length }}</strong><span>收录案例</span>
          </div>
          <div>
            <strong>{{ categories.length - 1 }}</strong><span>案例分类</span>
          </div>
          <div>
            <strong>{{ sourceCount }}</strong><span>公开原文</span>
          </div>
        </div>
      </div>
      <div class="case-hero__featured">
        <div class="featured-head">
          <span><i></i> 精选案例</span><em>{{ featured.kind }}</em>
        </div>
        <h3>{{ featured.title }}</h3>
        <p>{{ featured.story }}</p>
        <div class="featured-meta">
          <span
            ><el-icon><OfficeBuilding /></el-icon> {{ featured.source.publisher }}</span
          >
          <span>{{ featured.source.date }} 发布</span>
        </div>
        <button type="button" @click="open(featured)">
          查看处理结果 <el-icon><Right /></el-icon>
        </button>
        <div class="featured-gavel">
          <el-icon><ScaleToOriginal /></el-icon>
        </div>
      </div>
    </section>
    <section class="case-categories">
      <button
        v-for="item in categories"
        :key="item"
        type="button"
        class="case-category"
        :class="{ active: category === item }"
        :aria-pressed="category === item"
        @click="category = item"
      >
        <span class="case-category__icon"
          ><el-icon><component :is="meta[item]?.[0] || 'Grid'" /></el-icon
        ></span>
        <div>
          <strong>{{ item === '全部' ? '全部案例' : item }}</strong>
          <span
            >{{
              item === '全部' ? legalCases.length : legalCases.filter((entry) => entry.category === item).length
            }}
            个案例</span
          >
        </div>
      </button>
    </section>
    <div class="toolbar">
      <div class="toolbar__left">
        <el-input
          v-model="keyword"
          placeholder="搜索案情、案号、办案机关或出处"
          clearable
          style="width: 320px; max-width: 100%"
        >
          <template #prefix
            ><el-icon><Search /></el-icon
          ></template>
        </el-input>
        <el-select v-model="favoritesOnly" aria-label="收藏筛选" style="width: 118px">
          <el-option label="全部案例" :value="false" />
          <el-option label="我的收藏" :value="true" />
        </el-select>
      </div>
      <div class="toolbar__right">
        <span class="result-count">共 {{ filtered.length }} 个案例</span>
        <el-button text size="small" @click="resetFilters"
          ><el-icon><RefreshLeft /></el-icon> 重置</el-button
        >
      </div>
    </div>
    <div v-if="paged.length" class="case-grid">
      <article v-for="item in paged" :key="item.id" class="case-card" @click="open(item)">
        <div class="case-card__banner" :class="meta[item.category][1]">
          <div class="case-card__pattern"></div>
          <div class="case-card__icon">
            <el-icon><component :is="meta[item.category][0]" /></el-icon>
          </div>
          <span class="case-card__number">CASE {{ String(item.id).padStart(3, '0') }}</span>
          <span class="case-card__category">{{ item.category }}</span>
        </div>
        <div class="case-card__body">
          <div class="case-card__meta">
            <span
              ><el-icon><OfficeBuilding /></el-icon> {{ item.source.publisher }}</span
            >
            <span>{{ item.source.date }} 发布</span>
          </div>
          <h3>{{ item.title }}</h3>
          <p>{{ item.story }}</p>
          <div class="case-tags">
            <span v-for="tag in item.tags" :key="tag" class="tag">{{ tag }}</span>
          </div>
          <div class="case-card__footer">
            <span class="case-verdict"
              ><el-icon><Document /></el-icon> {{ item.kind }}</span
            >
            <div>
              <button
                type="button"
                class="icon-action"
                :class="{ active: favorites.has(item.id) }"
                aria-label="收藏案例"
                :aria-pressed="favorites.has(item.id)"
                @click.stop="toggleFavorite(item)"
              >
                <el-icon><StarFilled v-if="favorites.has(item.id)" /><Star v-else /></el-icon>
              </button>
              <button
                type="button"
                class="read-case-btn"
                :aria-label="`查看详情 ${item.title}`"
                @click.stop="open(item)"
              >
                查看详情 <el-icon><Right /></el-icon>
              </button>
            </div>
          </div>
        </div>
      </article>
    </div>
    <div v-else class="panel empty-hint">
      <el-empty description="暂无匹配案例"
        ><el-button type="primary" size="small" @click="resetFilters">清除筛选</el-button></el-empty
      >
    </div>
    <div class="pagination-bar">
      <span>第 {{ page }} 页 · 案例摘要可离线阅读，查看原文需联网</span>
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="filtered.length"
        layout="prev, pager, next"
        background
        size="small"
      />
    </div>
    <el-dialog
      v-model="visible"
      :title="selected?.title"
      width="min(760px, 96vw)"
      top="5vh"
      class="case-dialog"
      @open="detailTab = '全部内容'"
      @closed="clearLink"
    >
      <div v-if="selected" class="case-detail">
        <div class="detail-meta">
          <span class="tag" :class="meta[selected.category][1]">{{ selected.category }}</span>
          <strong>{{ selected.kind }}</strong>
          <el-button text size="small" @click="toggleFavorite(selected)">
            <el-icon><StarFilled v-if="favorites.has(selected.id)" /><Star v-else /></el-icon>
            {{ favorites.has(selected.id) ? '取消收藏' : '收藏案例' }}
          </el-button>
        </div>
        <CaseSource :item="selected" />
        <div class="case-detail__tabs">
          <button
            v-for="tab in ['全部内容', '案情经过', '处理结果', '法律启示']"
            :key="tab"
            type="button"
            :class="{ active: detailTab === tab }"
            :aria-pressed="detailTab === tab"
            @click="detailTab = tab"
          >
            {{ tab }}
          </button>
        </div>
        <div class="case-detail__content">
          <section v-if="['全部内容', '案情经过'].includes(detailTab)" class="case-section">
            <h4>
              <span
                ><el-icon><Document /></el-icon
              ></span>
              案情经过
            </h4>
            <div class="case-text">{{ selected.story }}</div>
          </section>
          <section v-if="['全部内容', '处理结果'].includes(detailTab)" class="case-section">
            <h4>
              <span
                ><el-icon><Stamp /></el-icon
              ></span>
              处理结果 · {{ selected.kind }}
            </h4>
            <div class="case-result case-text">{{ selected.result }}</div>
          </section>
          <section v-if="['全部内容', '法律启示'].includes(detailTab)" class="case-section">
            <h4>
              <span
                ><el-icon><Opportunity /></el-icon
              ></span>
              法律启示 · 学习建议
            </h4>
            <div class="case-insight">
              <el-icon><Sunny /></el-icon>
              <p>{{ selected.insight }}</p>
            </div>
          </section>
        </div>
        <div class="case-disclaimer">
          案情与结果为公开材料摘要，学习建议由本站整理。个案处理取决于事实、证据及当时适用的规则。
        </div>
      </div>
      <template #footer>
        <el-button size="small" @click="visible = false">关闭</el-button>
        <el-button
          size="small"
          type="primary"
          @click="selected && $router.push({ name: 'classroom', query: { id: selected.id } })"
          >进入配套课堂 <el-icon><Right /></el-icon
        ></el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.header-soft-btn {
  height: 35px;
  color: #d28b0d;
  font-size: var(--text-label);
  background: #fffdf8;
  border-color: #f1e2c2;
}

.case-hero {
  display: grid;
  grid-template-columns: 1fr minmax(340px, 0.8fr);
  gap: 18px;
  margin-bottom: 14px;
  padding: 25px 29px;
  overflow: hidden;
  background:
    radial-gradient(circle at 15% 50%, rgba(21, 159, 104, 0.08), transparent 30%),
    linear-gradient(100deg, #f3faf6, #fbfdfc 56%, #f1f9f4);
  border: 1px solid #dfede5;
  border-radius: 16px;
}

.case-hero__copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.case-hero__tag {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 5px;
  padding: 4px 8px;
  color: #17895d;
  font-size: var(--text-small);
  background: rgba(22, 163, 106, 0.08);
  border: 1px solid #d5ebdf;
  border-radius: 20px;
}

.case-hero h2 {
  margin: 10px 0 7px;
  color: #18372a;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-banner);
  line-height: 1.3;
  letter-spacing: 0.5px;
}

.case-hero h2 em {
  color: var(--primary);
  font-style: normal;
}

.case-hero__copy > p {
  max-width: 580px;
  margin: 0;
  color: #75867d;
  font-size: var(--text-body);
  line-height: 1.7;
}

.case-hero__stats {
  display: flex;
  gap: 26px;
  margin-top: 15px;
}

.case-hero__stats div {
  display: flex;
  flex-direction: column;
}

.case-hero__stats strong {
  color: #20523b;
  font-size: var(--text-metric);
  line-height: 1;
}

.case-hero__stats span {
  margin-top: 4px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.case-hero__featured {
  position: relative;
  padding: 16px 19px;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 90% 20%, rgba(95, 232, 165, 0.22), transparent 25%),
    linear-gradient(130deg, #173b2c, #165b40);
  border-radius: 12px;
  box-shadow: 0 12px 25px rgba(21, 92, 63, 0.17);
}

.featured-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.featured-head span {
  display: flex;
  align-items: center;
  gap: 5px;
  color: rgba(232, 255, 242, 0.68);
  font-size: var(--text-small);
}

.featured-head span i {
  width: 5px;
  height: 5px;
  background: #5ce3a2;
  border-radius: 50%;
}

.featured-head em {
  padding: 2px 6px;
  color: #e4ca8c;
  font-size: var(--text-caption);
  font-style: normal;
  border: 1px solid rgba(228, 202, 140, 0.3);
  border-radius: 3px;
}

.case-hero__featured h3 {
  position: relative;
  z-index: 1;
  max-width: 86%;
  margin: 11px 0 5px;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-heading);
  font-weight: 600;
  line-height: 1.5;
}

.case-hero__featured > p {
  position: relative;
  z-index: 1;
  max-width: 96%;
  margin: 0;
  color: rgba(228, 249, 238, 0.86);
  font-size: var(--text-label);
  line-height: 1.65;
}

.featured-meta {
  display: flex;
  gap: 12px;
  margin-top: 8px;
  color: rgba(227, 247, 237, 0.8);
  font-size: var(--text-small);
}

.featured-meta span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.case-hero__featured > button {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 9px;
  padding: 0;
  color: #8aefbd;
  font-size: var(--text-label);
  background: none;
  border: 0;
  cursor: pointer;
}

.featured-gavel {
  position: absolute;
  right: 20px;
  bottom: 10px;
  color: rgba(167, 239, 204, 0.08);
  font-size: 70px;
  transform: rotate(-15deg);
}

.case-categories {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 9px;
  margin-bottom: 14px;
}

.case-category {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 10px;
  text-align: left;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 9px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.case-category:hover,
.case-category.active {
  background: #f4fbf7;
  border-color: #bce4d1;
}

.case-category__icon {
  display: grid;
  width: 27px;
  height: 27px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 7px;
}

.case-category div {
  display: flex;
  flex-direction: column;
}

.case-category strong {
  color: #44584c;
  font-size: var(--text-label);
  font-weight: 600;
}

.case-category div span {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.result-count {
  color: var(--muted);
  font-size: var(--text-small);
}

.case-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.case-card {
  overflow: hidden;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  box-shadow: 0 4px 16px rgba(21, 49, 36, 0.035);
  cursor: pointer;
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease,
    border-color 0.2s ease;
}

.case-card:hover,
.case-card:focus-within {
  transform: translateY(-3px);
  border-color: #cfe6d9;
  box-shadow: var(--shadow-hover);
}

.case-card__banner {
  position: relative;
  height: 74px;
  overflow: hidden;
  background: linear-gradient(120deg, #1b6b4d, #269d6c);
}

.case-card__banner.blue {
  background: linear-gradient(120deg, #255a9d, #4385cf);
}
.case-card__banner.purple {
  background: linear-gradient(120deg, #51449b, #7969cf);
}
.case-card__banner.orange {
  background: linear-gradient(120deg, #9b6921, #d99e3c);
}
.case-card__banner.red {
  background: linear-gradient(120deg, #8e3633, #ce625b);
}

.case-card__pattern {
  position: absolute;
  inset: 0;
  opacity: 0.22;
  background-image: linear-gradient(
    45deg,
    transparent 48%,
    rgba(255, 255, 255, 0.2) 49%,
    rgba(255, 255, 255, 0.2) 51%,
    transparent 52%
  );
  background-size: 18px 18px;
}

.case-card__icon {
  position: absolute;
  top: 16px;
  left: 17px;
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  color: #fff;
  font-size: 17px;
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 9px;
  backdrop-filter: blur(4px);
}

.case-card__number {
  position: absolute;
  top: 15px;
  right: 16px;
  color: rgba(255, 255, 255, 0.76);
  font-family: Georgia, serif;
  font-size: var(--text-caption);
  letter-spacing: 1px;
}

.case-card__category {
  position: absolute;
  right: 15px;
  bottom: 10px;
  padding: 3px 7px;
  color: rgba(255, 255, 255, 0.7);
  font-size: var(--text-caption);
  background: rgba(255, 255, 255, 0.1);
  border-radius: 3px;
}

.case-card__body {
  padding: 13px 15px 12px;
}

.case-card__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #62776b;
  font-size: var(--text-caption);
}

.case-card__meta span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.case-card h3 {
  min-height: 3.1em;
  text-wrap: pretty;
  margin: 9px 0 7px;
  color: #263d31;
  font-size: var(--text-subhead);
  font-weight: 650;
  line-height: 1.55;
}

.case-card p {
  display: -webkit-box;
  min-height: 71px;
  margin: 0;
  overflow: hidden;
  color: #586e61;
  font-size: var(--text-body);
  line-height: 1.8;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.case-tags {
  display: flex;
  gap: 4px;
  margin-top: 9px;
  flex-wrap: wrap;
}

.case-tags .tag {
  min-height: 1.5rem;
  padding: 0 5px;
  font-size: var(--text-caption);
}

.case-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid #f0f3f1;
}

.case-verdict {
  display: flex;
  align-items: center;
  gap: 3px;
  color: #6f9180;
  font-size: var(--text-caption);
}

.case-card__footer > div {
  display: flex;
  align-items: center;
  gap: 6px;
}

.case-card__footer .icon-action {
  width: 30px;
  height: 30px;
  font-size: var(--text-small);
}

.read-case-btn {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 2px;
  margin: -6px -2px;
  color: var(--primary-deep);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.case-detail__tabs {
  display: flex;
  gap: 20px;
  margin-top: 16px;
  border-bottom: 1px solid var(--line);
}

.case-detail__tabs button {
  padding: 0 0 8px;
  color: var(--muted-light);
  font-size: var(--text-label);
  background: none;
  border: 0;
  border-bottom: 2px solid transparent;
  cursor: pointer;
}

.case-detail__tabs button.active {
  color: #2d4f3d;
  font-weight: 600;
  border-color: var(--primary);
}

.case-detail__content {
  padding-top: 14px;
}

.case-section {
  margin-bottom: 17px;
}

.case-section h4 {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 7px;
  color: #354d40;
  font-size: var(--text-reading);
}

.case-section h4 span {
  display: grid;
  width: 20px;
  height: 20px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 5px;
}

.case-text {
  color: #415a4d;
  font-size: var(--text-reading);
  line-height: 1.9;
  white-space: pre-line;
}

.case-result {
  padding: 11px 13px;
  background: #f7fbf9;
  border: 1px solid #e7f1eb;
  border-radius: 7px;
}

.case-insight {
  display: flex;
  gap: 8px;
  padding: 10px 12px;
  color: #725f31;
  background: #fffaf0;
  border: 1px solid #f4e7c7;
  border-radius: 7px;
}

.case-insight .el-icon {
  margin-top: 2px;
  font-size: var(--text-body);
}

.case-insight p {
  margin: 0;
  font-size: var(--text-body);
  line-height: 1.8;
}

.case-disclaimer {
  display: flex;
  gap: 5px;
  padding: 8px 10px;
  color: #9b8a65;
  font-size: var(--text-small);
  line-height: 1.6;
  background: #fffbf3;
  border-radius: 5px;
}

@media (max-width: 1210px) {
  .case-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .case-categories {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 800px) {
  .case-hero {
    grid-template-columns: minmax(0, 1fr);
  }

  .case-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
.detail-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.detail-meta .el-button {
  margin-left: auto;
}
.case-card__meta,
.featured-meta,
.pagination-bar {
  flex-wrap: wrap;
  gap: 5px 10px;
}

.case-card__body,
.case-card {
  display: flex;
  flex-direction: column;
}
.case-card__body {
  flex: 1;
}
.case-tags {
  margin-top: auto;
  padding-top: 9px;
}
.case-card__footer > div {
  flex-shrink: 0;
}
.case-category div span,
.case-hero__stats span {
  color: #5d7366;
}
.featured-gavel {
  pointer-events: none;
}
.case-hero__copy,
.case-hero__featured,
.toolbar__left {
  min-width: 0;
}
.toolbar__left {
  flex: 1;
}
.toolbar__right {
  flex-shrink: 0;
}
.pagination-bar :deep(.el-pagination) {
  max-width: 100%;
  overflow-x: auto;
}
@media (max-width: 700px) {
  .toolbar__left {
    flex: auto;
  }
  .pagination-bar {
    padding: 12px 6px;
  }
  .pagination-bar :deep(.el-pagination.is-background *) {
    margin-inline: 1px;
  }
}
@media (max-width: 800px) {
  .case-hero h2 {
    font-size: clamp(1.25rem, 5vw, 1.5rem);
  }
  .case-hero {
    padding: 16px;
  }
  .case-category {
    padding: 8px 5px;
    gap: 4px;
  }
  .case-category strong {
    font-size: var(--text-label);
  }
  .case-detail__tabs {
    justify-content: space-between;
    gap: 4px;
  }
  .case-hero__stats {
    justify-content: space-between;
    gap: 4px;
  }
}

.case-detail__tabs,
.case-card__footer,
.featured-head {
  flex-wrap: wrap;
  row-gap: 8px;
}
.case-category__icon {
  flex-shrink: 0;
}
</style>
