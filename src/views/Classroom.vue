<script setup lang="ts">
import { ref } from 'vue'
import PageHeader from '../components/PageHeader.vue'
import CaseSource from '../components/CaseSource.vue'
import { legalCases, sourceCount } from '../data/casebook.ts'
import { useCasebook, type CasebookItem } from '../utils/useCasebook.ts'
import { learningStore } from '../utils/learningStore.ts'

const meta: Record<string, [string, string]> = {
  反诈: ['WarningFilled', 'red'],
  劳动权益: ['Suitcase', 'green'],
  租房: ['House', 'orange'],
  网络权益: ['Monitor', 'purple'],
  知识产权: ['Medal', 'blue'],
  消费维权: ['ShoppingCart', 'orange'],
  校园安全: ['School', 'cyan'],
  就业: ['Briefcase', 'blue'],
  个人信息: ['Lock', 'purple'],
  社会实践: ['UserFilled', 'green'],
  学业权益: ['Notebook', 'blue']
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
} = useCasebook((item) => item.lesson.topic, 'fayou.lessonFavorites')
const featured = (legalCases.find((item) => item.id === 5) ?? legalCases[0]) as CasebookItem
const choice = ref<boolean | 'skip' | null>(null)
const lessonIds = legalCases.map((item) => item.id)
const completed = ref<Array<string | number>>(learningStore.list(lessonIds))

function toggleCompleted(item: CasebookItem) {
  if (!item) return
  completed.value = learningStore.toggle(item.id, lessonIds).ids
}
</script>

<template>
  <div class="classroom-page">
    <PageHeader
      title="普法小课堂"
      subtitle="每课一个真实案例，先做判断，再对照处理结果，把学到的方法用在生活里"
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
          <el-icon><Notebook /></el-icon> {{ favoritesOnly ? '返回全部课堂' : `学习清单 ${favorites.size}` }}
        </el-button>
      </template>
    </PageHeader>
    <section class="classroom-hero">
      <div class="classroom-hero__left">
        <div class="hero-live"><i></i> 推荐课堂 · {{ featured.lesson.topic }}</div>
        <h2>{{ featured.lesson.question }}</h2>
        <p>{{ featured.story }}</p>
        <div class="hero-actions">
          <el-button type="primary" size="small" @click="open(featured)"
            ><el-icon><Reading /></el-icon> 开始学习</el-button
          >
          <span>{{ featured.source.publisher }} · {{ featured.locator.split(' · ')[0] }}</span>
        </div>
      </div>
      <div class="classroom-hero__right">
        <div class="lesson-visual" aria-hidden="true">
          <div class="lesson-shape shape-a"></div>
          <div class="lesson-shape shape-b"></div>
          <div class="lesson-icon">
            <el-icon><Reading /></el-icon>
          </div>
          <span class="lesson-float float-a"
            ><el-icon><CircleCheck /></el-icon> 案例判断</span
          >
          <span class="lesson-float float-b"
            ><el-icon><Document /></el-icon> 原文核对</span
          >
          <span class="lesson-float float-c"
            ><el-icon><EditPen /></el-icon> 课后练习</span
          >
        </div>
        <div class="learning-overview">
          <div>
            <strong>{{ legalCases.length }}</strong><span>案例课堂</span>
          </div>
          <div>
            <strong>{{ categories.length - 1 }}</strong><span>学习主题</span>
          </div>
          <div>
            <strong>{{ sourceCount }}</strong><span>公开原文</span>
          </div>
        </div>
      </div>
    </section>
    <div class="classroom-toolbar">
      <div class="classroom-categories">
        <button
          v-for="item in categories"
          :key="item"
          type="button"
          class="filter-pill"
          :class="{ active: category === item }"
          :aria-pressed="category === item"
          @click="category = item"
        >
          {{ item === '全部' ? '全部课堂' : item }}
        </button>
      </div>
      <el-input v-model="keyword" placeholder="搜索课堂、案情或出处" clearable style="width: min(230px, 100%)">
        <template #prefix
          ><el-icon><Search /></el-icon
        ></template>
      </el-input>
    </div>
    <div class="lesson-count">
      <span
        >{{ favoritesOnly ? '学习清单 · ' : '' }}{{ category }} · 共 {{ filtered.length }} 节课 · 已学
        {{ completed.length }} / {{ legalCases.length }} 节</span
      >
      <el-button text size="small" @click="resetFilters"
        ><el-icon><RefreshLeft /></el-icon> 重置</el-button
      >
    </div>
    <div class="classroom-grid">
      <article v-for="item in paged" :key="item.id" class="lesson-card" @click="open(item)">
        <div class="lesson-card__visual" :class="meta[item.lesson.topic][1]">
          <div class="lesson-card__pattern"></div>
          <span class="lesson-card__category">{{ item.lesson.topic }}</span>
          <div class="lesson-card__icon">
            <el-icon><component :is="meta[item.lesson.topic][0]" /></el-icon>
          </div>
          <span class="lesson-card__index">{{ String(item.id).padStart(2, '0') }}</span>
          <div class="lesson-card__duration">
            <el-icon><Reading /></el-icon> 案例研读 · 1 道判断题
          </div>
        </div>
        <div class="lesson-card__body">
          <h3>
            <button type="button" :aria-label="`学习课堂：${item.lesson.question}`" @click.stop="open(item)">
              {{ item.lesson.question }}
            </button>
          </h3>
          <p>{{ item.story }}</p>
          <div class="lesson-card__footer">
            <div class="lesson-author">
              <div>
                <strong>{{ item.source.publisher }}</strong><small>{{ item.source.date }} 发布</small>
              </div>
            </div>
            <span v-if="completed.includes(item.id)" class="tag green">已学</span>
            <button
              type="button"
              class="icon-action"
              :class="{ active: favorites.has(item.id) }"
              aria-label="加入学习清单"
              :aria-pressed="favorites.has(item.id)"
              @click.stop="toggleFavorite(item)"
            >
              <el-icon><StarFilled v-if="favorites.has(item.id)" /><Star v-else /></el-icon>
            </button>
          </div>
        </div>
      </article>
    </div>
    <div v-if="!paged.length" class="panel empty-hint">
      <el-empty description="暂无匹配的课堂"
        ><el-button type="primary" size="small" @click="resetFilters">查看全部</el-button></el-empty
      >
    </div>
    <div class="pagination-bar">
      <span>第 {{ page }} 页 · 每节课都可回看对应案例</span>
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
      :title="selected?.lesson.question"
      width="min(740px, 96vw)"
      top="4vh"
      @open="choice = null"
      @closed="clearLink"
    >
      <div v-if="selected" class="lesson-detail">
        <div class="lesson-detail__content">
          <h4>{{ selected.lesson.topic }} · 案情回顾</h4>
          <p>{{ selected.story }}</p>
          <div class="quiz-actions">
            <el-button
              v-for="value in [true, false]"
              :key="String(value)"
              :type="choice === value ? 'primary' : 'default'"
              :aria-pressed="choice === value"
              @click="choice = value"
              >{{ value ? '是' : '否' }}</el-button
            >
            <el-button text @click="choice = 'skip'">直接看解析</el-button>
          </div>
          <div v-if="choice !== null" class="lesson-analysis" aria-live="polite">
            <h4>
              {{ choice === 'skip' ? '参考答案' : choice === selected.lesson.answer ? '答对了' : '再想一想' }} ·
              {{ selected.lesson.answer ? '是' : '否' }}
            </h4>
            <p>{{ selected.lesson.why }}</p>
            <h4>实际处理 · {{ selected.kind }}</h4>
            <p>{{ selected.result }}</p>
            <h4>行动建议</h4>
            <p>{{ selected.insight }}</p>
            <div class="lesson-task"><strong>课后练习</strong> {{ selected.lesson.task }}</div>
          </div>
        </div>
        <CaseSource :item="selected" />
        <div class="lesson-detail__notice">
          案情和结果根据公开资料整理。判断题、解析与练习由本站编写，仅供学习。查看原文需联网。
        </div>
      </div>
      <template #footer>
        <div class="lesson-buttons">
          <el-button size="small" @click="selected && toggleFavorite(selected)">{{
            selected && favorites.has(selected.id) ? '移出清单' : '加入清单'
          }}</el-button>
          <el-button
            size="small"
            :type="selected && completed.includes(selected.id) ? 'default' : 'primary'"
            @click="selected && toggleCompleted(selected)"
            >{{ selected && completed.includes(selected.id) ? '取消已学' : '标记已学' }}</el-button
          >
          <el-button size="small" @click="selected && $router.push({ name: 'cases', query: { id: selected.id } })"
            >查看对应案例</el-button
          >
          <el-button size="small" type="primary" @click="visible = false">关闭</el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.header-soft-btn {
  height: 35px;
  color: var(--primary);
  font-size: var(--text-label);
  border-color: #d3e9dd;
}

.classroom-hero {
  display: grid;
  grid-template-columns: 1.2fr 0.8fr;
  min-height: 225px;
  margin-bottom: 14px;
  overflow: hidden;
  background:
    radial-gradient(circle at 10% 50%, rgba(23, 171, 111, 0.12), transparent 30%),
    linear-gradient(105deg, #f0faf5, #fbfdfc 60%, #ecf8f1);
  border: 1px solid #dbece3;
  border-radius: 16px;
}

.classroom-hero__left {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 25px 29px;
}

.hero-live {
  display: flex;
  align-items: center;
  gap: 5px;
  color: #138b5d;
  font-size: var(--text-small);
  font-weight: 600;
}

.hero-live i {
  width: 5px;
  height: 5px;
  background: var(--primary);
  border-radius: 50%;
  box-shadow: 0 0 0 3px rgba(22, 163, 106, 0.1);
}

.classroom-hero h2 {
  margin: 10px 0 7px;
  color: #18382b;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-banner);
  line-height: 1.35;
  letter-spacing: 0.4px;
}

.classroom-hero h2 em {
  color: var(--primary);
  font-style: normal;
}

.classroom-hero__left > p {
  margin: 0;
  color: #75877d;
  font-size: var(--text-body);
}

.hero-actions {
  display: flex;
  align-items: center;
  gap: 13px;
  margin-top: 15px;
}

.hero-actions .el-button {
  padding: 0 13px;
  font-size: var(--text-label);
}

.hero-actions > span {
  display: flex;
  align-items: center;
  gap: 3px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.classroom-hero__right {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  padding: 14px 20px 15px;
  overflow: hidden;
}

.lesson-visual {
  position: absolute;
  top: -8px;
  right: 12px;
  width: 300px;
  height: 170px;
}

.lesson-shape {
  position: absolute;
  border-radius: 50%;
}

.shape-a {
  top: 18px;
  right: 76px;
  width: 115px;
  height: 115px;
  background: rgba(22, 163, 106, 0.09);
  border: 1px solid rgba(22, 163, 106, 0.11);
}

.shape-b {
  top: 39px;
  right: 97px;
  width: 74px;
  height: 74px;
  border: 1px dashed rgba(22, 163, 106, 0.24);
}

.lesson-icon {
  position: absolute;
  top: 49px;
  right: 114px;
  display: grid;
  width: 41px;
  height: 41px;
  place-items: center;
  color: #fff;
  font-size: 20px;
  background: linear-gradient(145deg, #24b97c, #0d7751);
  border-radius: 12px 12px 12px 4px;
  box-shadow: 0 9px 20px rgba(27, 157, 103, 0.25);
}

.lesson-float {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 4px 7px;
  color: #4d7662;
  font-size: var(--text-caption);
  background: rgba(255, 255, 255, 0.86);
  border: 1px solid #dcece4;
  border-radius: 14px;
  box-shadow: 0 5px 12px rgba(25, 70, 47, 0.05);
}

.lesson-float .el-icon {
  color: var(--primary);
}

.float-a {
  top: 25px;
  right: 2px;
}
.float-b {
  top: 94px;
  right: 18px;
}
.float-c {
  top: 61px;
  right: 205px;
}

.learning-overview {
  position: relative;
  z-index: 2;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  padding: 9px 10px;
  background: rgba(255, 255, 255, 0.66);
  border: 1px solid rgba(214, 232, 222, 0.9);
  border-radius: 9px;
  backdrop-filter: blur(7px);
}

.learning-overview div {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.learning-overview strong {
  color: #28513e;
  font-size: var(--text-subhead);
  line-height: 1;
}

.learning-overview strong small {
  font-size: var(--text-body);
}

.learning-overview span {
  margin-top: 3px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.classroom-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 11px;
  padding: 9px 12px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 9px;
}

.classroom-categories {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}

.classroom-categories .filter-pill {
  padding: 5px 7px;
  font-size: var(--text-label);
}

.classroom-toolbar :deep(.el-input__wrapper) {
  min-height: 30px;
  background: #f8faf9;
  box-shadow: 0 0 0 1px #ebf0ed inset;
}

.classroom-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.lesson-card {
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

.lesson-card:hover,
.lesson-card:focus-within {
  transform: translateY(-3px);
  border-color: #cfe6d9;
  box-shadow: var(--shadow-hover);
}

.lesson-card:active {
  transform: translateY(-1px);
}

.lesson-card__visual {
  position: relative;
  height: 91px;
  overflow: hidden;
  background: linear-gradient(115deg, #276f55, #2ba678);
}

.lesson-card__visual.red {
  background: linear-gradient(115deg, #83332f, #cb6259);
}
.lesson-card__visual.orange {
  background: linear-gradient(115deg, #8e6324, #d49a39);
}
.lesson-card__visual.blue {
  background: linear-gradient(115deg, #285c99, #4e89cc);
}
.lesson-card__visual.purple {
  background: linear-gradient(115deg, #514793, #7b6dcc);
}
.lesson-card__visual.cyan {
  background: linear-gradient(115deg, #196e75, #28a6af);
}
.lesson-card__visual.green {
  background: linear-gradient(115deg, #276f55, #2ba678);
}

.lesson-card__pattern {
  position: absolute;
  inset: 0;
  opacity: 0.18;
  background-image: radial-gradient(#fff 1px, transparent 1px);
  background-size: 15px 15px;
}

.lesson-card__category {
  position: absolute;
  top: 12px;
  left: 13px;
  padding: 3px 6px;
  color: rgba(255, 255, 255, 0.76);
  font-size: var(--text-caption);
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.11);
  border-radius: 3px;
  backdrop-filter: blur(4px);
}

.lesson-card__icon {
  position: absolute;
  right: 18px;
  bottom: 12px;
  display: grid;
  width: 38px;
  height: 38px;
  place-items: center;
  color: rgba(255, 255, 255, 0.85);
  font-size: 21px;
  background: rgba(255, 255, 255, 0.11);
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 10px;
}

.lesson-card__index {
  position: absolute;
  right: 73px;
  bottom: 14px;
  color: rgba(255, 255, 255, 0.14);
  font-family: Georgia, serif;
  font-size: 34px;
  font-weight: 700;
  line-height: 1;
}

.lesson-card__duration {
  position: absolute;
  bottom: 11px;
  left: 13px;
  display: flex;
  align-items: center;
  gap: 3px;
  color: rgba(255, 255, 255, 0.86);
  font-size: var(--text-caption);
}

.lesson-card__body {
  padding: 12px 14px 11px;
}

.lesson-card h3 {
  min-height: 3.1em;
  text-wrap: pretty;
  margin: 8px 0 6px;
  color: #2c4235;
  font-size: var(--text-subhead);
  font-weight: 650;
  line-height: 1.55;
}

.lesson-card p {
  display: -webkit-box;
  min-height: 67px;
  margin: 0;
  overflow: hidden;
  color: #566b60;
  font-size: var(--text-body);
  line-height: 1.7;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
}

.lesson-card__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 10px;
  padding-top: 9px;
  border-top: 1px solid #f0f3f1;
}

.lesson-author {
  display: flex;
  align-items: center;
  gap: 5px;
}

.lesson-author div {
  display: flex;
  flex-direction: column;
}

.lesson-author strong {
  color: #65746c;
  font-size: var(--text-small);
  font-weight: 500;
}

.lesson-author small {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 1px;
  color: #607568;
  font-size: var(--text-caption);
}

.lesson-card__footer .icon-action {
  width: 30px;
  height: 30px;
  font-size: var(--text-small);
}

@media (max-width: 1210px) {
  .classroom-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 800px) {
  .classroom-hero {
    grid-template-columns: minmax(0, 1fr);
  }

  .classroom-hero__right {
    min-height: auto;
  }

  .lesson-visual {
    display: none;
  }

  .classroom-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .classroom-toolbar {
    align-items: flex-start;
    flex-direction: column;
  }
}
.pagination-bar :deep(.el-pagination) {
  max-width: 100%;
  overflow-x: auto;
}
@media (max-width: 700px) {
  .pagination-bar {
    padding: 12px 6px;
  }
  .pagination-bar :deep(.el-pagination.is-background *) {
    margin-inline: 1px;
  }
}
.lesson-count,
.quiz-actions,
.lesson-buttons,
.pagination-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.lesson-count {
  justify-content: space-between;
  color: #607568;
  font-size: var(--text-small);
  margin: 0 3px 10px;
}
.lesson-buttons {
  justify-content: flex-end;
}
.lesson-buttons .el-button,
.quiz-actions .el-button {
  margin-left: 0;
}
.lesson-card h3 button {
  padding: 0;
  text-align: left;
  font-size: inherit;
  line-height: inherit;
  font-weight: inherit;
  cursor: pointer;
  border: 0;
  background: transparent;
}
.lesson-card,
.lesson-card__body {
  display: flex;
  flex-direction: column;
}
.lesson-card__body {
  flex: 1;
}
.lesson-card__footer {
  margin-top: auto;
}
.lesson-card p {
  margin-bottom: 12px;
}
.lesson-author strong {
  color: #385947;
  font-size: var(--text-small);
}
.classroom-hero__left > p {
  color: #536d60;
  line-height: 1.8;
}
.hero-actions,
.classroom-toolbar {
  flex-wrap: wrap;
}
.hero-actions > span,
.learning-overview span {
  color: #536c5e;
}
.classroom-categories {
  flex: 1 1 30rem;
}
.lesson-detail__content {
  font-size: var(--text-reading);
  line-height: 1.8;
  color: #3e5749;
}
.lesson-detail__content p {
  margin: 4px 0 12px;
}
.lesson-detail__content h4 {
  margin: 0;
  font-size: var(--text-subhead);
  color: #126847;
}
.lesson-analysis,
.lesson-task {
  margin-top: 14px;
  padding: 12px 14px;
  border-radius: 8px;
  background: #f7faf9;
}
.lesson-task {
  color: #704d17;
  background: #fff7e6;
}
.lesson-detail__notice {
  font-size: var(--text-small);
  color: #66766d;
  line-height: 1.65;
}
@media (max-width: 800px) {
  .classroom-hero__left {
    padding: 18px;
  }
  .classroom-hero__right {
    padding: 0 14px 14px;
  }
  .classroom-hero h2 {
    font-size: var(--text-metric);
  }
  .classroom-categories .filter-pill {
    font-size: var(--text-label);
    padding: 5px 7px;
  }
}

@media (max-width: 800px) {
  .classroom-categories {
    flex: auto;
  }
}
</style>
