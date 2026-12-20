<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { quizQuestions, userProfile } from '../data/mock'
import { downloadText } from '../utils/download'
import { quizStore } from '../utils/quizStore'

type QuizQuestion = (typeof quizQuestions)[number]

interface QuizAttempt {
  id: string
  time: string
  score: number
  total: number
  correctCount: number
  elapsedSeconds?: number
  wrong?: Array<{ questionId: string | number; selected: string[]; correct: string[] }>
  demo?: boolean
  [key: string]: unknown
}

const router = useRouter()
const attempts = ref<QuizAttempt[]>(quizStore.list() as QuizAttempt[])
const historyVisible = ref(false)

const answers = reactive<Record<string | number, string[]>>({})
const submitted = ref(false)
const remainingSeconds = ref(15 * 60)
const elapsedSeconds = ref(0)
const submittedAt = ref('')
const currentQuestion = ref<number>(1)
let timer: ReturnType<typeof setInterval> | null = null

const answeredCount = computed(() => quizQuestions.filter((question) => answers[question.id]?.length).length)
const progress = computed(() => Math.round((answeredCount.value / quizQuestions.length) * 100))

const score = computed(() =>
  quizQuestions.reduce((total, question) => {
    const selected = [...(answers[question.id] || [])].sort()
    const correct = [...question.answer].sort()
    return total + (JSON.stringify(selected) === JSON.stringify(correct) ? question.points : 0)
  }, 0)
)

const correctCount = computed(
  () =>
    quizQuestions.filter((question) => {
      const selected = [...(answers[question.id] || [])].sort()
      return JSON.stringify(selected) === JSON.stringify([...question.answer].sort())
    }).length
)

const wrongQuestions = computed(() =>
  quizQuestions.filter((question) => {
    const selected = [...(answers[question.id] || [])].sort()
    return JSON.stringify(selected) !== JSON.stringify([...question.answer].sort())
  })
)

const timeDisplay = computed(() => {
  const minutes = Math.floor(remainingSeconds.value / 60)
  const seconds = remainingSeconds.value % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})

const typeLabel: Record<string, string> = { single: '单选题', multiple: '多选题', judge: '判断题' }
const typeTone: Record<string, string> = { single: 'green', multiple: 'blue', judge: 'orange' }

const bestScore = computed(() => (attempts.value.length ? Math.max(...attempts.value.map((item) => item.score)) : null))
const recentAttempts = computed(() => attempts.value.slice(0, 3))

// 能力画像按本次作答的真实对错统计各知识点掌握率，不再使用固定百分比。
const abilityList = computed(() => {
  const groups = new Map<string, { label: string; total: number; correct: number }>()
  for (const question of quizQuestions) {
    const entry = groups.get(question.category) || { label: question.category, total: 0, correct: 0 }
    entry.total += 1
    const selected = [...(answers[question.id] || [])].sort()
    if (JSON.stringify(selected) === JSON.stringify([...question.answer].sort())) entry.correct += 1
    groups.set(question.category, entry)
  }
  return [...groups.values()].map((entry) => {
    const pct = entry.total ? Math.round((entry.correct / entry.total) * 100) : 0
    return {
      ...entry,
      pct,
      strength: pct >= 90 ? '优秀' : pct >= 70 ? '良好' : '待提升'
    }
  })
})

onMounted(() => {
  timer = setInterval(() => {
    if (remainingSeconds.value > 0) {
      remainingSeconds.value -= 1
      elapsedSeconds.value += 1
    } else if (timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }, 1000)
})

onBeforeUnmount(() => {
  if (timer !== null) clearInterval(timer)
})

function chooseOption(question: QuizQuestion, optionLabel: string) {
  if (submitted.value) return
  if (question.type === 'multiple') {
    const selected = new Set(answers[question.id] || [])
    if (selected.has(optionLabel)) selected.delete(optionLabel)
    else selected.add(optionLabel)
    answers[question.id] = [...selected]
  } else {
    answers[question.id] = [optionLabel]
  }
}

function isOptionSelected(question: QuizQuestion, optionLabel: string): boolean {
  return (answers[question.id] || []).includes(optionLabel)
}

function optionClass(question: QuizQuestion, optionLabel: string): string | Record<string, boolean> {
  if (!submitted.value) return ''
  const isCorrect = question.answer.includes(optionLabel)
  const isSelected = isOptionSelected(question, optionLabel)
  return {
    correct: isCorrect,
    wrong: isSelected && !isCorrect,
    dimmed: !isCorrect && !isSelected
  }
}

function fillDemoAnswers() {
  quizQuestions.forEach((question) => {
    answers[question.id] = [...question.answer]
  })
  ElMessage.success('已填入示例答案，可直接提交查看结果')
}

function resetQuiz() {
  quizQuestions.forEach((question) => {
    delete answers[question.id]
  })
  submitted.value = false
  remainingSeconds.value = 15 * 60
  elapsedSeconds.value = 0
  submittedAt.value = ''
  currentQuestion.value = 1
  if (timer !== null) clearInterval(timer)
  timer = setInterval(() => {
    if (remainingSeconds.value > 0) {
      remainingSeconds.value -= 1
      elapsedSeconds.value += 1
    }
  }, 1000)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function submitQuiz() {
  if (!answeredCount.value) {
    ElMessage.warning('请先作答，再提交测评')
    return
  }
  if (answeredCount.value < quizQuestions.length) {
    ElMessage.warning(`还有 ${quizQuestions.length - answeredCount.value} 道题未作答，请完成后再提交`)
    return
  }
  submitted.value = true
  submittedAt.value = new Date().toLocaleString('zh-CN', { hour12: false })
  if (timer !== null) clearInterval(timer)
  timer = null
  window.scrollTo({ top: 0, behavior: 'smooth' })
  try {
    const saved = quizStore.save({
      id: `QS${Date.now().toString(36).toUpperCase()}`,
      time: submittedAt.value,
      score: score.value,
      total: quizQuestions.length,
      correctCount: correctCount.value,
      elapsedSeconds: elapsedSeconds.value,
      wrong: wrongQuestions.value.map((question) => ({
        questionId: question.id,
        selected: [...(answers[question.id] || [])],
        correct: [...question.answer]
      }))
    })
    attempts.value = saved.records as QuizAttempt[]
    ElMessage.success(`答卷已提交：${score.value} 分，成绩已保存到本机测评档案（共 ${saved.records.length} 次）`)
  } catch {
    ElMessage.warning(`答卷已提交：${score.value} 分，但本机存储不可用，成绩未保存`)
  }
}

function downloadReport() {
  if (!submitted.value) {
    ElMessage.warning('请先提交答卷，再导出成绩单')
    return
  }
  const lines = [
    '法佑青年 · 普法测评成绩单',
    `提交时间：${submittedAt.value}`,
    `得分：${score.value} / 100`,
    `答对：${correctCount.value} / ${quizQuestions.length} 题`,
    `用时：${Math.floor(elapsedSeconds.value / 60)} 分 ${elapsedSeconds.value % 60} 秒`,
    '',
    '错题明细：'
  ]
  if (!wrongQuestions.value.length) {
    lines.push('本次全部答对，无错题。')
  } else {
    for (const question of wrongQuestions.value) {
      const selected = answers[question.id] || []
      lines.push(
        `[${typeLabel[question.type]} · ${question.category}] ${question.stem}`,
        `你的选择：${selected.length ? selected.join('、') : '未作答'}`,
        `正确答案：${question.answer.join('、')}`,
        `解析：${question.analysis}`,
        ''
      )
    }
  }
  lines.push('提示：成绩与错题仅保存在当前浏览器；本测评仅用于普法学习参考。')
  downloadText(lines.join('\n'), `普法测评成绩单-${score.value}分.txt`)
  ElMessage.success('成绩单已导出为 TXT 文件')
}

function removeAttempt(item: QuizAttempt) {
  const result = quizStore.remove(item.id)
  attempts.value = result.records as QuizAttempt[]
  ElMessage.success('本机测评记录已删除')
}

function scrollToQuestion(id: number) {
  currentQuestion.value = id
  document.getElementById(`quiz-question-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
</script>

<template>
  <div class="quiz-page">
    <PageHeader
      title="普法答题 / 普法测评"
      subtitle="用一次知识测评检验法律素养，错题解析帮你把知识真正学会"
      :show-refresh="false"
    >
      <template #extra>
        <el-button plain size="small" class="header-soft-btn" @click="historyVisible = true">
          <el-icon><DataLine /></el-icon>
          测评档案 {{ attempts.length }}
        </el-button>
      </template>
    </PageHeader>

    <template v-if="!submitted">
      <section class="quiz-banner">
        <div class="quiz-banner__copy">
          <div class="quiz-banner__label">
            <el-icon><EditPen /></el-icon> 大学生法律素养综合测评 · 本地练习
          </div>
          <h2>大学生法律素养综合测评</h2>
          <p>覆盖兼职、租房、反诈、网络权益与校园安全，完成 8 道题即可获得你的专属法律能力报告。</p>
          <div class="quiz-banner__meta">
            <span
              ><el-icon><Document /></el-icon> 8 道题</span
            >
            <span
              ><el-icon><Aim /></el-icon> 满分 100</span
            >
            <span
              ><el-icon><Timer /></el-icon> 限时 15 分钟</span
            >
            <span
              ><el-icon><Trophy /></el-icon> 成绩存本机</span
            >
          </div>
        </div>
        <div class="quiz-banner__score">
          <div class="quiz-medal">
            <el-icon><Trophy /></el-icon>
          </div>
          <div class="score-float">
            <span>历史最高</span><strong>{{ bestScore ?? '—' }}<small v-if="bestScore !== null">分</small></strong>
          </div>
          <div class="rank-float">
            <el-icon><TrendCharts /></el-icon> 已保存 {{ attempts.length }} 次测评
          </div>
        </div>
        <div class="quiz-banner__decor"><span>法</span><i></i><b></b></div>
      </section>

      <div class="quiz-layout">
        <main class="quiz-main">
          <div class="quiz-paper-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>测评题目</h3>
              </div>
              <p>请认真阅读题目，多选题需选出全部正确选项</p>
            </div>
            <div class="paper-head-actions">
              <button type="button" @click="fillDemoAnswers">
                <el-icon><MagicStick /></el-icon> 体验示例答案
              </button>
              <span>已作答 {{ answeredCount }} / {{ quizQuestions.length }}</span>
            </div>
          </div>

          <article
            v-for="(question, index) in quizQuestions"
            :id="`quiz-question-${question.id}`"
            :key="question.id"
            class="question-card"
            :class="{ answered: answers[question.id]?.length }"
          >
            <div class="question-head">
              <span class="question-index">{{ String(index + 1).padStart(2, '0') }}</span>
              <div class="question-labels">
                <span class="tag" :class="typeTone[question.type]">{{ typeLabel[question.type] }}</span>
                <span class="tag">{{ question.category }}</span>
              </div>
              <span class="question-points">{{ question.points }} 分</span>
              <span v-if="answers[question.id]?.length" class="answered-mark"
                ><el-icon><CircleCheckFilled /></el-icon> 已作答</span
              >
            </div>
            <h3>{{ question.stem }}</h3>
            <div class="option-list">
              <button
                v-for="option in question.options"
                :key="option.label"
                type="button"
                class="option-item"
                :class="[{ selected: isOptionSelected(question, option.label) }, optionClass(question, option.label)]"
                @click="chooseOption(question, option.label)"
              >
                <span class="option-letter">{{ option.label }}</span>
                <span>{{ option.text }}</span>
                <i class="option-check"
                  ><el-icon><Check /></el-icon
                ></i>
              </button>
            </div>
          </article>

          <div class="quiz-submit-bar">
            <div>
              <el-icon><InfoFilled /></el-icon><span>提交后将展示得分、法律知识掌握情况与全部错题解析</span>
            </div>
            <el-button type="primary" class="submit-quiz-btn" @click="submitQuiz">
              <el-icon><Position /></el-icon> 提交答卷
            </el-button>
          </div>
        </main>

        <aside class="quiz-side">
          <section class="panel answer-card">
            <div class="answer-card__top">
              <div class="timer-icon">
                <el-icon><Timer /></el-icon>
              </div>
              <div>
                <span>剩余答题时间</span><strong>{{ timeDisplay }}</strong>
              </div>
              <span class="timer-status"><i></i> 进行中</span>
            </div>
            <div class="answer-progress">
              <div>
                <span>答题进度</span><strong>{{ progress }}%</strong>
              </div>
              <div class="progress-bar"><span :style="{ width: `${progress}%` }"></span></div>
              <small>已完成 {{ answeredCount }} 题，共 {{ quizQuestions.length }} 题</small>
            </div>
            <div class="answer-sheet">
              <div class="sheet-title">
                <span>答题卡</span><span><i class="done"></i>已答 <i class="todo"></i>未答</span>
              </div>
              <div class="sheet-grid">
                <button
                  v-for="question in quizQuestions"
                  :key="question.id"
                  type="button"
                  :class="{ done: answers[question.id]?.length, current: currentQuestion === question.id }"
                  @click="scrollToQuestion(question.id)"
                >
                  {{ question.id }}
                </button>
              </div>
            </div>
            <el-button type="primary" class="side-submit-btn" @click="submitQuiz">提交答卷</el-button>
            <div class="save-status">
              <el-icon><CircleCheck /></el-icon> 提交后成绩保存在当前浏览器
            </div>
          </section>

          <section class="panel quiz-rule-card">
            <div class="panel-head">
              <div>
                <div class="panel-head__title">
                  <span class="panel-head__accent"></span>
                  <h3>测评说明</h3>
                </div>
                <p>请在安静环境下独立完成</p>
              </div>
            </div>
            <div class="rule-list">
              <div>
                <span>01</span>
                <p>单选与判断题仅有一个正确选项，多选题需全部选对才得分。</p>
              </div>
              <div>
                <span>02</span>
                <p>测评过程中可以随时回看并修改答案，提交后不可更改。</p>
              </div>
              <div>
                <span>03</span>
                <p>提交后会生成本次得分、错题解析并记入本机测评档案；成绩仅保存在当前浏览器。</p>
              </div>
            </div>
          </section>

          <section class="panel ranking-card">
            <div class="panel-head">
              <div>
                <div class="panel-head__title">
                  <span class="panel-head__accent"></span>
                  <h3>我的最近测评</h3>
                </div>
                <p>仅显示当前浏览器保存的记录，不构成公开排行榜</p>
              </div>
              <el-icon class="ranking-cup"><Trophy /></el-icon>
            </div>
            <div v-if="recentAttempts.length" class="ranking-list">
              <div v-for="(item, index) in recentAttempts" :key="item.id">
                <span class="rank-no" :class="index === 0 ? 'gold' : index === 1 ? 'silver' : 'bronze'">{{
                  index + 1
                }}</span>
                <span class="rank-avatar me">{{ userProfile.realName[0] }}</span>
                <strong>{{ item.time.slice(5) }}</strong>
                <em>{{ item.score }} 分</em>
              </div>
            </div>
            <p v-else class="mini-empty">暂无本机测评记录</p>
          </section>
        </aside>
      </div>
    </template>

    <template v-else>
      <section class="result-banner">
        <div class="result-confetti"></div>
        <div class="result-score-ring">
          <div>
            <strong>{{ score }}</strong><span>总得分</span>
          </div>
        </div>
        <div class="result-copy">
          <div class="result-label">
            <el-icon><CircleCheckFilled /></el-icon> 测评已完成 · {{ submittedAt }}
          </div>
          <h2>
            {{
              score >= 90
                ? '法律素养优秀，继续保持！'
                : score >= 70
                  ? '基础扎实，再巩固一下会更好'
                  : '已迈出学习第一步，继续加油'
            }}
          </h2>
          <p>
            你本次答对 {{ correctCount }} / {{ quizQuestions.length }} 题，正确率
            {{ Math.round((correctCount / quizQuestions.length) * 100) }}%。本次成绩已记入本机测评档案（共
            {{ attempts.length }} 次）。
          </p>
          <div class="result-actions">
            <el-button type="primary" size="small" @click="resetQuiz"
              ><el-icon><RefreshRight /></el-icon> 再测一次</el-button
            >
            <el-button plain size="small" @click="downloadReport"
              ><el-icon><Download /></el-icon> 导出成绩单</el-button
            >
          </div>
        </div>
        <div class="result-stats">
          <div>
            <span>答对题目</span><strong>{{ correctCount }}<small>题</small></strong>
          </div>
          <div>
            <span>答错题目</span><strong class="red">{{ wrongQuestions.length }}<small>题</small></strong>
          </div>
          <div>
            <span>用时</span
            ><strong
              >{{ Math.floor(elapsedSeconds / 60) }}<small>分</small>{{ elapsedSeconds % 60 }}<small>秒</small></strong
            >
          </div>
          <div>
            <span>历史最高</span><strong>{{ bestScore ?? '—' }}<small v-if="bestScore !== null">分</small></strong>
          </div>
        </div>
      </section>

      <div class="result-content-grid">
        <main>
          <section class="panel wrong-analysis">
            <div class="panel-head">
              <div>
                <div class="panel-head__title">
                  <span class="panel-head__accent"></span>
                  <h3>错题解析</h3>
                </div>
                <p>针对未掌握的知识点，结合法律依据逐题复盘</p>
              </div>
              <span class="wrong-count">{{ wrongQuestions.length }} 道错题</span>
            </div>
            <div v-if="wrongQuestions.length" class="wrong-list">
              <article v-for="(question, index) in wrongQuestions" :key="question.id" class="wrong-item">
                <div class="wrong-head">
                  <span class="question-index">{{ String(index + 1).padStart(2, '0') }}</span>
                  <span class="tag red">{{ typeLabel[question.type] }}</span>
                  <span class="tag">{{ question.category }}</span>
                  <span class="wrong-points">-{{ question.points }} 分</span>
                </div>
                <h4>{{ question.stem }}</h4>
                <div class="review-options">
                  <div
                    v-for="option in question.options"
                    :key="option.label"
                    class="review-option"
                    :class="optionClass(question, option.label)"
                  >
                    <span class="option-letter">{{ option.label }}</span>
                    <span>{{ option.text }}</span>
                    <em v-if="question.answer.includes(option.label)">正确答案</em>
                    <em v-else-if="isOptionSelected(question, option.label)" class="wrong-label">你的选择</em>
                  </div>
                </div>
                <div class="analysis-box">
                  <span class="analysis-icon"
                    ><el-icon><Opportunity /></el-icon
                  ></span>
                  <div>
                    <strong>解析</strong>
                    <p>{{ question.analysis }}</p>
                  </div>
                </div>
                <div class="knowledge-link">
                  <span
                    ><el-icon><Reading /></el-icon> 相关知识点：{{ question.category }}</span
                  >
                  <button type="button" @click="router.push('/knowledge')">
                    去学习 <el-icon><Right /></el-icon>
                  </button>
                </div>
              </article>
            </div>
            <div v-else class="all-correct">
              <div class="all-correct-icon">
                <el-icon><Trophy /></el-icon>
              </div>
              <h3>全部答对，法律知识掌握得很好！</h3>
              <p>本次全部答对，可以点击“再测一次”继续巩固。</p>
              <el-button type="primary" size="small" @click="resetQuiz">再测一次</el-button>
            </div>
          </section>
        </main>

        <aside class="result-side">
          <section class="panel ability-card">
            <div class="panel-head">
              <div>
                <div class="panel-head__title">
                  <span class="panel-head__accent"></span>
                  <h3>能力画像</h3>
                </div>
                <p>本次答题维度掌握情况</p>
              </div>
            </div>
            <div class="ability-list">
              <div v-for="item in abilityList" :key="item.label" class="ability-item">
                <div>
                  <span>{{ item.label }}（{{ item.correct }}/{{ item.total }}）</span
                  ><strong>{{ item.strength }}</strong>
                </div>
                <div class="ability-bar"><span :style="{ width: `${item.pct}%` }"></span></div>
              </div>
            </div>
          </section>
          <section class="panel recommend-card">
            <div class="recommend-head">
              <span class="tag green">为你推荐</span><el-icon><MagicStick /></el-icon>
            </div>
            <h3>根据错题，再学 3 分钟</h3>
            <p>推荐阅读《兼职被拖欠工资，大学生可以这样维权》和《租房签约前的 10 分钟检查清单》。</p>
            <button type="button" @click="router.push('/knowledge')">
              去普法知识库 <el-icon><Right /></el-icon>
            </button>
          </section>
          <section class="panel share-card">
            <div class="share-medal">
              <el-icon><Medal /></el-icon>
            </div>
            <div>
              <strong>本机测评档案</strong
              ><span>已完成 {{ attempts.length }} 次测评 · 最高 {{ bestScore ?? '—' }} 分</span>
            </div>
            <button type="button" @click="historyVisible = true">查看档案</button>
          </section>
        </aside>
      </div>
    </template>

    <el-dialog v-model="historyVisible" title="本机测评档案" width="640px">
      <div v-if="attempts.length" class="attempt-list">
        <div v-for="item in attempts" :key="item.id" class="attempt-row">
          <div>
            <strong>{{ item.score }} 分</strong>
            <span
              >答对 {{ item.correctCount }} / {{ item.total }} · 错 {{ item.wrong?.length || 0 }} 题 · 用时
              {{ Math.floor((item.elapsedSeconds || 0) / 60) }} 分 {{ (item.elapsedSeconds || 0) % 60 }} 秒</span
            >
          </div>
          <div class="attempt-meta">
            <small>{{ item.time }}</small>
            <button type="button" class="text-action danger" @click="removeAttempt(item)">删除</button>
          </div>
        </div>
      </div>
      <el-empty v-else description="还没有本机测评记录，完成一次测评后会保存在这里" />
      <template #footer>
        <span class="attempt-note">仅保存在当前浏览器 localStorage，不上传服务器</span>
        <el-button size="small" @click="historyVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.header-soft-btn {
  height: 35px;
  color: var(--primary);
  font-size: var(--text-label);
  border-color: #d1e7db;
}

.quiz-banner {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 154px;
  margin-bottom: 14px;
  padding: 21px 28px;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 83% 10%, rgba(89, 229, 163, 0.22), transparent 24%),
    linear-gradient(110deg, #153c2d, #16573e 60%, #13714d);
  border-radius: 15px;
  box-shadow: 0 12px 27px rgba(20, 92, 63, 0.16);
}

.quiz-banner::before {
  position: absolute;
  inset: 0;
  content: '';
  opacity: 0.1;
  background-image:
    linear-gradient(rgba(255, 255, 255, 0.2) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.2) 1px, transparent 1px);
  background-size: 25px 25px;
  mask-image: linear-gradient(90deg, transparent 25%, #000);
}

.quiz-banner__copy {
  position: relative;
  z-index: 2;
}

.quiz-banner__label {
  display: flex;
  align-items: center;
  gap: 4px;
  color: rgba(228, 252, 238, 0.55);
  font-size: var(--text-caption);
  letter-spacing: 0.5px;
}

.quiz-banner h2 {
  margin: 7px 0 5px;
  font-size: var(--text-hero);
  font-weight: 650;
  letter-spacing: 0.3px;
}

.quiz-banner p {
  max-width: 620px;
  margin: 0;
  color: rgba(228, 250, 239, 0.57);
  font-size: var(--text-label);
  line-height: 1.6;
}

.quiz-banner__meta {
  display: flex;
  gap: 13px;
  margin-top: 11px;
}

.quiz-banner__meta span {
  display: flex;
  align-items: center;
  gap: 3px;
  color: rgba(227, 251, 238, 0.62);
  font-size: var(--text-caption);
}

.quiz-banner__score {
  position: relative;
  z-index: 2;
  display: flex;
  width: 210px;
  height: 110px;
  align-items: center;
  justify-content: center;
}

.quiz-medal {
  display: grid;
  width: 60px;
  height: 60px;
  place-items: center;
  color: #f6d58e;
  font-size: 30px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(246, 213, 142, 0.25);
  border-radius: 50%;
  box-shadow: 0 0 0 8px rgba(255, 255, 255, 0.035);
}

.score-float {
  position: absolute;
  top: 0;
  right: 9px;
  display: flex;
  flex-direction: column;
  padding: 7px 10px;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.13);
  border-radius: 7px;
  backdrop-filter: blur(5px);
}

.score-float span {
  color: rgba(233, 252, 241, 0.47);
  font-size: var(--text-caption);
}

.score-float strong {
  color: #f9e4af;
  font-size: 16px;
}

.score-float strong small {
  margin-left: 1px;
  font-size: var(--text-caption);
}

.rank-float {
  position: absolute;
  right: 0;
  bottom: 4px;
  left: 30px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 4px 7px;
  color: rgba(230, 255, 242, 0.65);
  font-size: var(--text-caption);
  background: rgba(255, 255, 255, 0.08);
  border-radius: 4px;
}

.quiz-banner__decor span {
  position: absolute;
  top: 15px;
  right: 245px;
  color: rgba(120, 233, 178, 0.06);
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: 100px;
}

.quiz-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.52fr) minmax(290px, 0.48fr);
  gap: 14px;
  align-items: start;
}

.quiz-main {
  min-width: 0;
}

.quiz-paper-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  padding: 0 2px;
}

.quiz-paper-head p {
  margin: 3px 0 0 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.paper-head-actions {
  display: flex;
  align-items: center;
  gap: 9px;
}

.paper-head-actions button {
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 5px 8px;
  color: var(--primary);
  font-size: var(--text-caption);
  background: #f3faf6;
  border: 1px solid #dfeee6;
  border-radius: 5px;
  cursor: pointer;
}

.paper-head-actions span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.question-card {
  position: relative;
  margin-bottom: 10px;
  padding: 14px 16px 15px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 10px;
  box-shadow: 0 4px 15px rgba(21, 49, 36, 0.03);
  scroll-margin-top: 80px;
}

.question-card::before {
  position: absolute;
  top: 14px;
  bottom: 14px;
  left: -1px;
  width: 2px;
  content: '';
  background: #e8eeea;
  border-radius: 0 2px 2px 0;
}

.question-card.answered::before {
  background: var(--primary);
}

.question-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.question-index {
  color: #c1ccc5;
  font-family: Georgia, serif;
  font-size: var(--text-body);
  font-weight: 700;
}

.question-labels {
  display: flex;
  gap: 4px;
}

.question-labels .tag {
  min-height: 1.5rem;
  padding: 0 5px;
  font-size: var(--text-caption);
}

.question-points {
  margin-left: auto;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.answered-mark {
  display: flex;
  align-items: center;
  gap: 2px;
  color: var(--primary);
  font-size: var(--text-caption);
}

.question-card h3 {
  margin: 8px 0 10px;
  color: #354b3d;
  font-size: var(--text-reading);
  font-weight: 550;
  line-height: 1.7;
}

.option-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.option-item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  color: #65766c;
  font-size: var(--text-body);
  text-align: left;
  background: #fbfcfb;
  border: 1px solid #edf1ef;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.16s ease;
}

.option-item:hover {
  background: #f8fcf9;
  border-color: #b9e2ce;
}

.option-item.selected {
  color: #265c43;
  background: #effaf4;
  border-color: #88d1ae;
  box-shadow: inset 0 0 0 1px rgba(22, 163, 106, 0.08);
}

.option-letter {
  display: grid;
  flex: 0 0 19px;
  width: 19px;
  height: 19px;
  place-items: center;
  color: var(--muted-light);
  font-size: var(--text-caption);
  background: #fff;
  border: 1px solid #e1e9e4;
  border-radius: 50%;
}

.option-item.selected .option-letter {
  color: #fff;
  background: var(--primary);
  border-color: var(--primary);
}

.option-check {
  display: none;
  margin-left: auto;
  color: var(--primary);
}

.option-item.selected .option-check {
  display: flex;
}

.quiz-submit-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 12px 14px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 9px;
}

.quiz-submit-bar > div {
  display: flex;
  align-items: center;
  gap: 4px;
  color: var(--muted-light);
  font-size: var(--text-label);
}

.submit-quiz-btn {
  height: 34px;
  padding: 0 18px;
  font-size: var(--text-body);
  font-weight: 600;
  box-shadow: 0 6px 14px rgba(22, 163, 106, 0.17);
}

.quiz-side {
  position: sticky;
  top: 80px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.answer-card {
  padding: 14px;
}

.answer-card__top {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 11px;
  border-bottom: 1px solid #edf1ef;
}

.timer-icon {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  color: var(--orange);
  background: var(--orange-soft);
  border-radius: 8px;
}

.answer-card__top > div:nth-child(2) {
  display: flex;
  flex-direction: column;
}

.answer-card__top span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.answer-card__top strong {
  margin-top: 1px;
  color: #354d3f;
  font-size: 18px;
  letter-spacing: 0.5px;
}

.timer-status {
  display: flex;
  align-items: center;
  gap: 3px;
  margin-left: auto;
  padding: 3px 5px;
  color: var(--primary) !important;
  font-size: var(--text-caption) !important;
  background: var(--primary-soft);
  border-radius: 3px;
}

.timer-status i {
  width: 4px;
  height: 4px;
  background: var(--primary);
  border-radius: 50%;
  animation: blink 1.2s infinite;
}

@keyframes blink {
  50% {
    opacity: 0.2;
  }
}

.answer-progress {
  padding: 11px 0;
}

.answer-progress > div:first-child {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #7c8b82;
  font-size: var(--text-caption);
}

.answer-progress strong {
  color: var(--primary);
  font-size: var(--text-label);
}

.progress-bar {
  height: 5px;
  margin: 6px 0 5px;
  overflow: hidden;
  background: #edf2ef;
  border-radius: 4px;
}

.progress-bar span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #4bd194, var(--primary));
  border-radius: 4px;
  transition: width 0.25s ease;
}

.answer-progress small {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.answer-sheet {
  padding: 9px 0 11px;
  border-top: 1px solid #f0f3f1;
}

.sheet-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #6e7f75;
  font-size: var(--text-caption);
}

.sheet-title > span:last-child {
  display: flex;
  align-items: center;
  gap: 3px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.sheet-title i {
  width: 5px;
  height: 5px;
  border-radius: 50%;
}

.sheet-title i.done {
  background: var(--primary);
}
.sheet-title i.todo {
  background: #e0e8e3;
}

.sheet-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 5px;
  margin-top: 8px;
}

.sheet-grid button {
  height: 25px;
  padding: 0;
  color: var(--muted-light);
  font-size: var(--text-caption);
  background: #f6f9f7;
  border: 1px solid #e8eeea;
  border-radius: 4px;
  cursor: pointer;
}

.sheet-grid button.done {
  color: #fff;
  background: var(--primary);
  border-color: var(--primary);
}

.sheet-grid button.current {
  box-shadow: 0 0 0 2px rgba(22, 163, 106, 0.16);
}

.side-submit-btn {
  width: 100%;
  height: 32px;
  font-size: var(--text-label);
}

.save-status {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  margin-top: 7px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.quiz-rule-card,
.ranking-card {
  padding-bottom: 11px;
}

.rule-list {
  padding: 6px 15px 0;
}

.rule-list > div {
  display: flex;
  gap: 6px;
  margin-bottom: 8px;
}

.rule-list span {
  color: var(--primary);
  font-family: Georgia, serif;
  font-size: var(--text-label);
  font-weight: 700;
}

.rule-list p {
  margin: 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  line-height: 1.65;
}

.ranking-cup {
  color: #d3a33f;
  font-size: 16px;
}

.ranking-list {
  padding: 5px 14px 0;
}

.ranking-list > div {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 0;
  border-bottom: 1px solid #f2f5f3;
}

.ranking-list > div:last-child {
  border-bottom: 0;
}

.rank-no {
  display: grid;
  width: 17px;
  height: 17px;
  place-items: center;
  color: var(--muted-light);
  font-size: var(--text-caption);
  background: #f5f8f6;
  border-radius: 4px;
}

.rank-no.gold {
  color: #a46e04;
  background: #fff4d9;
}
.rank-no.silver {
  color: #66798b;
  background: #eef3f7;
}
.rank-no.bronze {
  color: #966f51;
  background: #fbf1e8;
}

.rank-avatar {
  display: grid;
  width: 20px;
  height: 20px;
  place-items: center;
  color: #fff;
  font-size: var(--text-caption);
  background: #658a77;
  border-radius: 50%;
}

.rank-avatar.me {
  background: var(--primary);
}

.ranking-list strong {
  color: #5b6d62;
  font-size: var(--text-label);
  font-weight: 500;
}

.ranking-list em {
  margin-left: auto;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-style: normal;
}

.ranking-list .self-rank {
  margin-top: 2px;
  padding: 6px;
  background: #f3faf6;
  border-radius: 4px;
  border-bottom: 0;
}

.result-banner {
  position: relative;
  display: flex;
  align-items: center;
  gap: 17px;
  min-height: 172px;
  margin-bottom: 14px;
  padding: 22px 27px;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 85% 20%, rgba(255, 220, 132, 0.18), transparent 25%),
    linear-gradient(110deg, #173e2d, #1a6044 67%, #177b54);
  border-radius: 15px;
  box-shadow: 0 12px 28px rgba(18, 93, 63, 0.17);
}

.result-confetti {
  position: absolute;
  inset: 0;
  opacity: 0.12;
  background-image: radial-gradient(#adf1d0 1px, transparent 1px), radial-gradient(#f6dfae 1px, transparent 1px);
  background-position:
    0 0,
    13px 13px;
  background-size: 24px 24px;
}

.result-score-ring {
  position: relative;
  z-index: 1;
  display: grid;
  flex: 0 0 108px;
  width: 108px;
  height: 108px;
  place-items: center;
  background: conic-gradient(#68e5ac 0deg, #f4cf79 300deg, rgba(255, 255, 255, 0.12) 300deg);
  border-radius: 50%;
}

.result-score-ring::before {
  position: absolute;
  inset: 7px;
  content: '';
  background: #1a5940;
  border-radius: 50%;
}

.result-score-ring > div {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.result-score-ring strong {
  color: #fff2c8;
  font-size: 38px;
  line-height: 1;
  letter-spacing: -2px;
}

.result-score-ring span {
  margin-top: 3px;
  color: rgba(231, 254, 241, 0.55);
  font-size: var(--text-caption);
}

.result-copy {
  position: relative;
  z-index: 1;
  flex: 1;
}

.result-label {
  display: flex;
  align-items: center;
  gap: 3px;
  color: #baf5d7;
  font-size: var(--text-label);
  line-height: 1.5;
}

.result-copy h2 {
  margin: 7px 0 5px;
  font-size: var(--text-metric);
  font-weight: 650;
}

.result-copy p {
  margin: 0;
  color: rgba(230, 252, 240, 0.86);
  font-size: var(--text-label);
}

.result-actions {
  display: flex;
  gap: 7px;
  margin-top: 12px;
}

.result-actions .el-button {
  min-height: 2.125rem;
  font-size: var(--text-label);
}

.result-actions .el-button--primary {
  color: #0c6a48;
  background: #e8fff4;
  border-color: #e8fff4;
}

.result-actions .el-button.is-plain {
  color: #dff9eb;
  background: transparent;
  border-color: rgba(223, 249, 235, 0.26);
}

.result-stats {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1px;
  width: 230px;
  overflow: hidden;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.11);
  border-radius: 9px;
}

.result-stats div {
  display: flex;
  min-height: 53px;
  flex-direction: column;
  justify-content: center;
  padding: 7px 11px;
  background: rgba(255, 255, 255, 0.035);
}

.result-stats span {
  color: rgba(229, 252, 240, 0.8);
  font-size: var(--text-caption);
}

.result-stats strong {
  margin-top: 2px;
  color: #f6f0d9;
  font-size: var(--text-heading);
  line-height: 1;
}

.result-stats strong.red {
  color: #ffc0b8;
}

.result-stats strong small {
  margin: 0 1px;
  color: rgba(244, 253, 248, 0.8);
  font-size: var(--text-caption);
  font-weight: 400;
}

.result-content-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(285px, 0.5fr);
  gap: 14px;
  align-items: start;
}

.wrong-analysis {
  padding-bottom: 15px;
}

.wrong-count {
  padding: 3px 7px;
  color: var(--red);
  font-size: var(--text-caption);
  background: var(--red-soft);
  border-radius: 4px;
}

.wrong-list {
  padding: 10px 17px 0;
}

.wrong-item {
  margin-bottom: 10px;
  padding: 11px 12px;
  background: #fcfdfc;
  border: 1px solid #edf1ef;
  border-radius: 8px;
}

.wrong-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.wrong-head .tag {
  min-height: 1.5rem;
  padding: 0 5px;
  font-size: var(--text-caption);
}

.wrong-points {
  margin-left: auto;
  color: var(--red);
  font-size: var(--text-caption);
}

.wrong-item h4 {
  margin: 7px 0 8px;
  color: #3a4f43;
  font-size: var(--text-body);
  line-height: 1.7;
}

.review-options {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.review-option {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  color: #738279;
  font-size: var(--text-label);
  background: #f8faf9;
  border: 1px solid #edf1ef;
  border-radius: 5px;
}

.review-option.correct {
  color: #2b6c4d;
  background: #effaf4;
  border-color: #b9e5d0;
}

.review-option.wrong {
  color: #b64c47;
  background: #fff4f3;
  border-color: #f4cbc7;
}

.review-option .option-letter {
  flex: 0 0 17px;
  width: 17px;
  height: 17px;
  font-size: var(--text-caption);
}

.review-option.correct .option-letter {
  color: #fff;
  background: var(--primary);
  border-color: var(--primary);
}

.review-option.wrong .option-letter {
  color: #fff;
  background: var(--red);
  border-color: var(--red);
}

.review-option em {
  margin-left: auto;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
}

.review-option em.wrong-label {
  color: var(--red);
}

.analysis-box {
  display: flex;
  gap: 7px;
  margin-top: 8px;
  padding: 8px 9px;
  background: #fffaf0;
  border: 1px solid #f3e7ca;
  border-radius: 5px;
}

.analysis-icon {
  color: #c18b1d;
  font-size: var(--text-body);
}

.analysis-box strong {
  color: #8e6a27;
  font-size: var(--text-caption);
}

.analysis-box p {
  margin: 2px 0 0;
  color: #8b795a;
  font-size: var(--text-body);
  line-height: 1.7;
}

.knowledge-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 7px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.knowledge-link > span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.knowledge-link button {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  color: var(--primary);
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

.all-correct {
  display: flex;
  min-height: 360px;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.all-correct-icon {
  display: grid;
  width: 65px;
  height: 65px;
  margin-bottom: 12px;
  place-items: center;
  color: #c2942f;
  font-size: 30px;
  background: #fff8e9;
  border-radius: 50%;
}

.all-correct h3 {
  margin: 0;
  color: #3d5547;
  font-size: var(--text-body);
}

.all-correct p {
  margin: 5px 0 12px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.result-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ability-list {
  padding: 6px 16px 13px;
}

.ability-item {
  margin-bottom: 10px;
}

.ability-item > div:first-child {
  display: flex;
  justify-content: space-between;
  color: #65766c;
  font-size: var(--text-label);
}

.ability-item strong {
  color: var(--primary);
  font-size: var(--text-caption);
  font-weight: 500;
}

.ability-bar {
  height: 4px;
  margin-top: 5px;
  overflow: hidden;
  background: #edf2ef;
  border-radius: 4px;
}

.ability-bar span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #7cdcb8, var(--primary));
  border-radius: 4px;
}

.recommend-card {
  position: relative;
  padding: 15px;
  overflow: hidden;
  background: linear-gradient(120deg, #f2faf6, #fbfdfc);
  border-color: #deeee6;
}

.recommend-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.recommend-head .tag {
  min-height: 1.5rem;
  padding: 0 5px;
  font-size: var(--text-caption);
}

.recommend-head .el-icon {
  color: #c7ded2;
  font-size: 22px;
}

.recommend-card h3 {
  margin: 9px 0 4px;
  color: #355144;
  font-size: var(--text-reading);
}

.recommend-card p {
  margin: 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  line-height: 1.7;
}

.recommend-card button {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 8px;
  padding: 0;
  color: var(--primary);
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

.share-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 12px;
  background: #fffaf1;
  border-color: #f0e4ca;
}

.share-medal {
  display: grid;
  width: 31px;
  height: 31px;
  place-items: center;
  color: #c19128;
  font-size: 17px;
  background: #fff;
  border-radius: 50%;
}

.share-card > div:nth-child(2) {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.share-card strong {
  color: #695232;
  font-size: var(--text-small);
}

.share-card span {
  margin-top: 2px;
  color: #9c896b;
  font-size: var(--text-caption);
}

.share-card button {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 4px 6px;
  color: #a77a1a;
  font-size: var(--text-caption);
  background: #fff;
  border: 1px solid #ecdbb8;
  border-radius: 4px;
  cursor: pointer;
}

@media (max-width: 1050px) {
  .quiz-layout,
  .result-content-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .quiz-side {
    position: static;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .answer-card {
    grid-row: span 2;
  }
}

@media (max-width: 800px) {
  .quiz-banner,
  .result-banner {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .quiz-banner__score {
    display: none;
  }

  .result-stats {
    width: 100%;
  }

  .quiz-side {
    grid-template-columns: minmax(0, 1fr);
  }

  .answer-card {
    grid-row: auto;
  }

  .quiz-submit-bar {
    align-items: flex-start;
    flex-direction: column;
  }
}

.quiz-banner__meta,
.quiz-paper-head,
.question-head,
.question-labels,
.paper-head-actions,
.result-actions,
.answer-card__top,
.wrong-head,
.knowledge-link {
  flex-wrap: wrap;
  row-gap: 8px;
}
.option-item,
.review-option {
  line-height: 1.6;
}
.sheet-grid button {
  min-height: 32px;
}
@media (max-width: 600px) {
  .result-copy {
    flex-basis: 100%;
  }
  .quiz-banner {
    padding: 18px;
  }
}

.attempt-list {
  max-height: 380px;
  overflow-y: auto;
}

.attempt-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 4px;
  border-bottom: 1px solid #eef3f0;
}

.attempt-row > div:first-child {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.attempt-row strong {
  color: var(--primary);
  font-size: var(--text-reading);
}

.attempt-row span {
  color: var(--muted-light);
  font-size: var(--text-small);
}

.attempt-meta {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.attempt-note {
  margin-right: 12px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.mini-empty {
  margin: 0;
  padding: 14px 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  text-align: center;
}
</style>
