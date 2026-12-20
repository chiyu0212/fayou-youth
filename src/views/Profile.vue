<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import PageHeader from '../components/PageHeader.vue'
import { userProfile } from '../data/mock'
import { legalCases } from '../data/casebook.ts'
import { consultationStore } from '../utils/consultationStore'
import { contractStore } from '../utils/contractStore'
import { documentStore } from '../utils/documentStore'
import { learningStore } from '../utils/learningStore'
import { profileStore } from '../utils/profileStore'
import { quizStore } from '../utils/quizStore'

const router = useRouter()
const defaults = {
  ...userProfile,
  avatar: '',
  notifyEmail: true,
  notifyRisk: true,
  notifyActivity: false
}
const loaded = profileStore.load(defaults)
const form = reactive({ ...loaded.profile })
const avatarInput = ref<HTMLInputElement | null>(null)
const avatarUrl = ref(loaded.profile.avatar || '')
const saving = ref(false)
const genderOptions = ['男', '女', '其他', '不愿透露']
const notifyEmail = ref(loaded.profile.notifyEmail)
const notifyRisk = ref(loaded.profile.notifyRisk)
const notifyActivity = ref(loaded.profile.notifyActivity)

const completion = computed(() => {
  const required = [form.account, form.realName, form.gender, form.email, form.phone]
  return Math.round((required.filter(Boolean).length / required.length) * 100)
})

const lessonTotal = legalCases.length
const localStats = computed(() => {
  const attempts = quizStore.list()
  return {
    consultations: consultationStore.list().length,
    contracts: contractStore.list().length,
    documents: documentStore.list().length,
    lessons: learningStore.list().length,
    attemptCount: attempts.length,
    bestScore: attempts.length ? Math.max(...attempts.map((item) => item.score)) : null
  }
})

const progressPct = computed(() => Math.round((localStats.value.lessons / Math.max(1, lessonTotal)) * 100))

function parseTime(text: unknown) {
  const value = Date.parse(String(text || '').replace(/\//g, '-'))
  return Number.isNaN(value) ? 0 : value
}

// 最近足迹由当前浏览器保存的咨询、文书、合同与测评记录汇总，不再使用固定示例。
const activityLog = computed(() => {
  const items = []
  for (const record of consultationStore.list().slice(0, 5)) {
    items.push({ type: '咨询', title: record.title, time: record.time, tone: 'blue' })
  }
  for (const record of documentStore.list().slice(0, 5)) {
    items.push({
      type: '文书',
      title: `《${record.name}》${record.status}`,
      time: record.updatedAt || record.time,
      tone: 'orange'
    })
  }
  for (const record of contractStore.list().slice(0, 5)) {
    items.push({
      type: '审查',
      title: `审查「${record.name}」，命中 ${record.risks} 项风险`,
      time: record.updatedAt || record.time,
      tone: 'green'
    })
  }
  for (const record of quizStore.list().slice(0, 5)) {
    items.push({ type: '测评', title: `普法测评 ${record.score} 分`, time: record.time, tone: 'purple' })
  }
  return items.sort((left, right) => parseTime(right.time) - parseTime(left.time)).slice(0, 5)
})

function queryName(queryString: string, callback: (items: Array<{ value: string }>) => void) {
  const query = (queryString || '').trim().toLowerCase()
  const value = form.realName || userProfile.realName
  callback(query && value.toLowerCase().includes(query) ? [{ value }] : [])
}

function triggerAvatarUpload() {
  avatarInput.value?.click()
}

function handleAvatarChange(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  const allowed = ['image/jpeg', 'image/png']
  if (!allowed.includes(file.type)) {
    ElMessage.warning('仅支持 JPG、PNG 格式的图片')
    return
  }
  if (file.size > 2 * 1024 * 1024) {
    ElMessage.warning('图片大小不能超过 2MB')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    if (typeof reader.result !== 'string' || reader.result.length > 700000) {
      ElMessage.warning('图片过大，请选择更小的头像图片')
      return
    }
    avatarUrl.value = reader.result
    ElMessage.success('头像已更新，点击“保存修改”后生效')
  }
  reader.readAsDataURL(file)
}

function saveProfile() {
  if (!form.account.trim()) {
    ElMessage.warning('账号名称不能为空')
    return
  }
  if (!form.realName.trim()) {
    ElMessage.warning('请填写显示名称')
    return
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
    ElMessage.warning('请输入有效的电子邮箱')
    return
  }
  saving.value = true
  try {
    const result = profileStore.save(
      {
        ...form,
        avatar: avatarUrl.value,
        notifyEmail: notifyEmail.value,
        notifyRisk: notifyRisk.value,
        notifyActivity: notifyActivity.value
      },
      defaults
    )
    Object.assign(form, result.profile)
    avatarUrl.value = result.profile.avatar
    if (result.persisted) {
      ElMessage.success('个人信息已保存到当前浏览器（未上传服务器）')
    } else {
      ElMessage.warning('当前浏览器本地存储不可用，资料仅在本次页面会话保留')
    }
  } finally {
    saving.value = false
  }
}

function resetForm() {
  const current = profileStore.load(defaults).profile
  Object.assign(form, current)
  avatarUrl.value = current.avatar
  notifyEmail.value = current.notifyEmail
  notifyRisk.value = current.notifyRisk
  notifyActivity.value = current.notifyActivity
  ElMessage.info('已恢复为上次保存的资料')
}
</script>

<template>
  <div class="profile-page">
    <PageHeader
      title="个人中心"
      subtitle="资料仅保存在当前浏览器，未接入账号系统；初始为虚构演示资料，请勿填写真实敏感信息"
      :show-refresh="false"
    >
      <template #extra>
        <el-button
          plain
          size="small"
          class="header-soft-btn"
          @click="ElMessage.info('当前为本地演示版本，未接入账号登录、密码与验证系统')"
        >
          <el-icon><Lock /></el-icon>
          账号说明
        </el-button>
      </template>
    </PageHeader>

    <section class="profile-hero">
      <div class="profile-hero__pattern"></div>
      <div class="profile-hero__identity">
        <div class="profile-avatar-wrap">
          <div class="profile-avatar">
            <img v-if="avatarUrl" :src="avatarUrl" alt="用户头像" />
            <span v-else>{{ form.realName.slice(0, 1) }}</span>
          </div>
          <button type="button" class="avatar-camera" title="更换头像" @click="triggerAvatarUpload">
            <el-icon><CameraFilled /></el-icon>
          </button>
          <input ref="avatarInput" type="file" accept="image/jpeg,image/png" @change="handleAvatarChange" />
        </div>
        <div class="profile-hero__copy">
          <div class="profile-name-row">
            <h2>{{ form.realName }}</h2>
            <span class="verified-badge"
              ><el-icon><CircleCheckFilled /></el-icon> 本机演示资料</span
            >
          </div>
          <p>{{ form.school }}</p>
          <div class="profile-meta">
            <span
              ><el-icon><User /></el-icon> {{ form.account }}</span
            >
            <span
              ><el-icon><Calendar /></el-icon> 资料保存在当前浏览器</span
            >
            <span
              ><el-icon><Location /></el-icon> {{ form.school }}</span
            >
          </div>
        </div>
      </div>
      <div class="profile-hero__completion">
        <div class="completion-ring" :style="{ '--progress': `${completion * 3.6}deg` }">
          <div>
            <strong>{{ completion }}%</strong><span>资料完整度</span>
          </div>
        </div>
        <div>
          <strong>{{ completion === 100 ? '个人资料已完善' : '个人资料完善中' }}</strong>
          <p>完整资料有助于获得更精准的普法推荐</p>
        </div>
      </div>
      <el-button type="primary" class="profile-save-top" :loading="saving" @click="saveProfile">
        <el-icon v-if="!saving"><Select /></el-icon>
        {{ saving ? '保存中...' : '保存修改' }}
      </el-button>
    </section>

    <div class="profile-layout">
      <main class="profile-main">
        <section class="panel profile-form-panel">
          <div class="panel-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>基本信息</h3>
              </div>
              <p>用于个性化法律服务和记录归属，请确保信息真实有效</p>
            </div>
            <span class="info-status"
              ><el-icon><CircleCheck /></el-icon> 保存于当前浏览器</span
            >
          </div>
          <div class="panel-body">
            <div class="avatar-section">
              <div class="avatar-preview large">
                <img v-if="avatarUrl" :src="avatarUrl" alt="头像预览" />
                <span v-else>{{ form.realName.slice(0, 1) }}</span>
              </div>
              <div class="avatar-upload-copy">
                <div><strong>头像预览</strong><span class="tag green">本地预览</span></div>
                <p>支持 JPG、PNG 格式，文件大小不超过 2MB，仅保存在当前浏览器</p>
                <div>
                  <el-button size="small" plain @click="triggerAvatarUpload"
                    ><el-icon><Upload /></el-icon> 选择图片</el-button
                  >
                  <button v-if="avatarUrl" type="button" class="reset-avatar" @click="avatarUrl = ''">
                    恢复默认头像
                  </button>
                </div>
              </div>
              <div class="avatar-tip">
                <el-icon><InfoFilled /></el-icon>
                <span>头像仅写入本机浏览器存储，不会上传服务器。</span>
              </div>
            </div>

            <div class="form-section-head"><span>01</span><strong>账号与身份</strong><i></i></div>
            <el-form :model="form" label-position="top" class="profile-form">
              <div class="form-grid">
                <el-form-item label="账号名称">
                  <el-input v-model="form.account" placeholder="请输入账号名称">
                    <template #prefix
                      ><el-icon><User /></el-icon
                    ></template>
                    <template #suffix
                      ><el-icon class="input-ok"><CircleCheckFilled /></el-icon
                    ></template>
                  </el-input>
                </el-form-item>
                <el-form-item label="真实姓名">
                  <el-autocomplete
                    v-model="form.realName"
                    :fetch-suggestions="queryName"
                    placeholder="请输入真实姓名"
                    clearable
                    style="width: 100%"
                  >
                    <template #prefix
                      ><el-icon><Postcard /></el-icon
                    ></template>
                    <template #default="{ item }">
                      <div class="name-suggestion">
                        <span class="history-icon"
                          ><el-icon><Clock /></el-icon
                        ></span>
                        <span>{{ item.value }}</span>
                        <em>历史记录</em>
                      </div>
                    </template>
                  </el-autocomplete>
                  <div class="field-hint">
                    <el-icon><Clock /></el-icon> 仅保存当前填写的名称，不保留其他历史姓名
                  </div>
                </el-form-item>
                <el-form-item label="性别">
                  <el-select v-model="form.gender" placeholder="请选择性别">
                    <el-option v-for="option in genderOptions" :key="option" :label="option" :value="option" />
                  </el-select>
                </el-form-item>
                <el-form-item label="电子邮箱">
                  <el-input v-model="form.email" placeholder="请输入常用电子邮箱">
                    <template #prefix
                      ><el-icon><Message /></el-icon
                    ></template>
                  </el-input>
                </el-form-item>
                <el-form-item label="手机号码">
                  <el-input v-model="form.phone" placeholder="请输入手机号码">
                    <template #prefix
                      ><el-icon><Iphone /></el-icon
                    ></template>
                    <template #suffix><span class="verify-text">本地</span></template>
                  </el-input>
                </el-form-item>
                <el-form-item label="用户角色">
                  <el-input v-model="form.role" disabled>
                    <template #prefix
                      ><el-icon><Avatar /></el-icon
                    ></template>
                  </el-input>
                </el-form-item>
                <el-form-item label="注册时间">
                  <el-input v-model="form.registerTime" disabled>
                    <template #prefix
                      ><el-icon><Calendar /></el-icon
                    ></template>
                  </el-input>
                </el-form-item>
                <el-form-item label="学号 / 工号">
                  <el-input v-model="form.studentId" disabled>
                    <template #prefix
                      ><el-icon><School /></el-icon
                    ></template>
                  </el-input>
                </el-form-item>
              </div>
            </el-form>

            <div class="form-section-head"><span>02</span><strong>个人简介</strong><i></i></div>
            <el-input
              v-model="form.bio"
              type="textarea"
              :rows="3"
              maxlength="120"
              show-word-limit
              placeholder="介绍一下你自己..."
            />

            <div class="form-actions">
              <div class="form-actions__hint">
                <el-icon><Lock /></el-icon> 资料只写入当前浏览器 localStorage，未加密，请勿填写真实敏感信息
              </div>
              <div>
                <el-button size="small" @click="resetForm">取消修改</el-button>
                <el-button type="primary" size="small" :loading="saving" @click="saveProfile">
                  <el-icon v-if="!saving"><Select /></el-icon> 保存修改
                </el-button>
              </div>
            </div>
          </div>
        </section>

        <section class="profile-stat-grid">
          <div class="profile-stat-card blue">
            <div class="profile-stat-card__top">
              <span class="profile-stat-icon"
                ><el-icon><ChatDotRound /></el-icon
              ></span>
              <span class="profile-stat-label">全部咨询</span>
              <span class="profile-stat-trend">本机</span>
            </div>
            <div class="profile-stat-main">
              <strong>{{ localStats.consultations }}<small>次</small></strong>
            </div>
            <div class="profile-stat-foot">
              <span>保存在当前浏览器的咨询记录</span
              ><button type="button" @click="router.push('/consult-records')">
                查看记录 <el-icon><Right /></el-icon>
              </button>
            </div>
          </div>
          <div class="profile-stat-card red">
            <div class="profile-stat-card__top">
              <span class="profile-stat-icon"
                ><el-icon><DocumentChecked /></el-icon
              ></span>
              <span class="profile-stat-label">合同审查</span>
              <span class="profile-stat-trend">本机</span>
            </div>
            <div class="profile-stat-main">
              <strong>{{ localStats.contracts }}<small>次</small></strong>
            </div>
            <div class="profile-stat-foot">
              <span>保存在当前浏览器的审查记录</span
              ><button type="button" @click="router.push('/contract-records')">
                查看报告 <el-icon><Right /></el-icon>
              </button>
            </div>
          </div>
          <div class="profile-stat-card green">
            <div class="profile-stat-card__top">
              <span class="profile-stat-icon"
                ><el-icon><Aim /></el-icon
              ></span>
              <span class="profile-stat-label">普法测评</span>
              <span class="profile-stat-trend">共 {{ localStats.attemptCount }} 次</span>
            </div>
            <div class="profile-stat-main">
              <strong>{{ localStats.bestScore ?? '—' }}<small v-if="localStats.bestScore !== null">分</small></strong>
            </div>
            <div class="profile-stat-foot">
              <span>本机测评最高分</span
              ><button type="button" @click="router.push('/quiz')">
                继续答题 <el-icon><Right /></el-icon>
              </button>
            </div>
          </div>
        </section>
      </main>

      <aside class="profile-side">
        <section class="panel learning-card">
          <div class="learning-card__head">
            <div class="learning-icon">
              <el-icon><Reading /></el-icon>
            </div>
            <div><strong>我的学习档案</strong><span>由本机学习与测评记录统计</span></div>
            <span class="learning-level">本机</span>
          </div>
          <div class="learning-progress">
            <div>
              <span>已学课堂 {{ localStats.lessons }} / {{ lessonTotal }} 节</span
              ><strong>{{ localStats.attemptCount }}<small>次测评</small></strong>
            </div>
            <div class="learning-bar"><span :style="{ width: `${progressPct}%` }"></span></div>
          </div>
          <div class="learning-data">
            <div>
              <strong>{{ localStats.lessons }}</strong><span>已学课堂</span>
            </div>
            <div>
              <strong>{{ localStats.attemptCount }}</strong><span>测评完成</span>
            </div>
            <div>
              <strong>{{ localStats.bestScore ?? '—' }}</strong><span>最高分</span>
            </div>
          </div>
          <button type="button" @click="router.push('/classroom')">
            去普法小课堂 <el-icon><Right /></el-icon>
          </button>
        </section>

        <section class="panel security-card">
          <div class="panel-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>本地保存说明</h3>
              </div>
              <p>当前版本未接入账号系统与服务器存储</p>
            </div>
            <span class="security-score">本地保存</span>
          </div>
          <div class="security-list">
            <div>
              <span class="security-icon green"
                ><el-icon><Lock /></el-icon
              ></span>
              <div><strong>账号登录</strong><small>未接入登录、密码或身份验证</small></div>
              <span class="bound">未接入</span>
            </div>
            <div>
              <span class="security-icon blue"
                ><el-icon><Iphone /></el-icon
              ></span>
              <div>
                <strong>手机号码</strong><small>{{ form.phone || '未填写' }}（仅本地展示，未短信验证）</small>
              </div>
              <span class="bound">本地</span>
            </div>
            <div>
              <span class="security-icon orange"
                ><el-icon><Message /></el-icon
              ></span>
              <div>
                <strong>电子邮箱</strong><small>{{ form.email || '未填写' }}（仅本地展示，未邮件验证）</small>
              </div>
              <span class="bound">本地</span>
            </div>
            <div>
              <span class="security-icon purple"
                ><el-icon><Key /></el-icon
              ></span>
              <div><strong>存储位置</strong><small>资料保存在当前浏览器 localStorage，未加密</small></div>
              <span class="bound">本机</span>
            </div>
          </div>
        </section>

        <section class="panel notify-card">
          <div class="panel-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>消息偏好</h3>
              </div>
              <p>仅保存开关偏好，未接入真实短信或邮件推送</p>
            </div>
          </div>
          <div class="notify-list">
            <div><span>风险预警提醒</span><el-switch v-model="notifyRisk" size="small" /></div>
            <div><span>咨询回复邮件</span><el-switch v-model="notifyEmail" size="small" /></div>
            <div><span>普法活动通知</span><el-switch v-model="notifyActivity" size="small" /></div>
          </div>
        </section>

        <section class="panel activity-log">
          <div class="panel-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>最近足迹</h3>
              </div>
              <p>由本机咨询、文书、合同审查与测评记录汇总</p>
            </div>
            <button type="button" class="more-link" @click="router.push('/consult-records')">咨询记录</button>
          </div>
          <div v-if="activityLog.length" class="activity-log-list">
            <div v-for="item in activityLog" :key="`${item.type}-${item.time}-${item.title}`" class="activity-log-item">
              <span class="log-dot" :class="item.tone"></span>
              <div>
                <span class="log-type">{{ item.type }}</span><strong>{{ item.title }}</strong
                ><small>{{ item.time }}</small>
              </div>
            </div>
          </div>
          <p v-else class="profile-empty-log">
            暂无本机操作记录；在 Agent 咨询、生成文书、审查合同或完成测评后会显示在这里。
          </p>
        </section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.header-soft-btn {
  height: 35px;
  color: var(--primary);
  font-size: var(--text-label);
  border-color: #d2e8dc;
}

.profile-hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 17px;
  min-height: 152px;
  margin-bottom: 14px;
  padding: 23px 26px;
  overflow: hidden;
  color: #fff;
  background:
    radial-gradient(circle at 74% 25%, rgba(105, 236, 170, 0.18), transparent 23%),
    linear-gradient(105deg, #153e2d, #195a3f 62%, #18724e);
  border-radius: 15px;
  box-shadow: 0 12px 28px rgba(19, 88, 60, 0.16);
}

.profile-hero__pattern {
  position: absolute;
  inset: 0;
  opacity: 0.12;
  background-image: radial-gradient(#b7f6d5 1px, transparent 1px);
  background-size: 20px 20px;
  mask-image: linear-gradient(90deg, transparent 30%, #000);
}

.profile-hero__identity {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 15px;
  flex: 1;
}

.profile-avatar-wrap {
  position: relative;
}

.profile-avatar {
  display: grid;
  width: 82px;
  height: 82px;
  overflow: hidden;
  place-items: center;
  color: #eafff4;
  font-size: 32px;
  font-weight: 600;
  background: linear-gradient(145deg, #4bd99c, #14815a);
  border: 3px solid rgba(255, 255, 255, 0.21);
  border-radius: 20px;
  box-shadow: 0 8px 22px rgba(0, 36, 22, 0.2);
}

.profile-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-camera {
  position: absolute;
  right: -4px;
  bottom: -4px;
  display: grid;
  width: 26px;
  height: 26px;
  padding: 0;
  place-items: center;
  color: #0c6d49;
  font-size: var(--text-body);
  background: #e9fff4;
  border: 2px solid #1b5d42;
  border-radius: 50%;
  cursor: pointer;
}

.profile-avatar-wrap input {
  display: none;
}

.profile-hero__copy {
  min-width: 0;
}

.profile-name-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.profile-name-row h2 {
  margin: 0;
  font-size: var(--text-banner);
  font-weight: 650;
  letter-spacing: 0.5px;
}

.verified-badge {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px 6px;
  color: #d9ffec;
  font-size: var(--text-caption);
  background: rgba(89, 231, 164, 0.12);
  border: 1px solid rgba(89, 231, 164, 0.18);
  border-radius: 20px;
}

.profile-hero__copy > p {
  margin: 4px 0 9px;
  color: rgba(226, 251, 238, 0.85);
  font-size: var(--text-small);
}

.profile-meta {
  display: flex;
  gap: 13px;
  color: rgba(227, 250, 238, 0.8);
  font-size: var(--text-caption);
  flex-wrap: wrap;
}

.profile-meta span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.profile-hero__completion {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 18px;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
}

.completion-ring {
  position: relative;
  display: grid;
  width: 62px;
  height: 62px;
  place-items: center;
  background: conic-gradient(#75e9b8 var(--progress), rgba(255, 255, 255, 0.11) 0);
  border-radius: 50%;
}

.completion-ring::before {
  position: absolute;
  inset: 5px;
  content: '';
  background: #1d5b40;
  border-radius: 50%;
}

.completion-ring > div {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.completion-ring strong {
  font-size: var(--text-body);
}

.completion-ring span {
  color: rgba(224, 251, 237, 0.48);
  font-size: var(--text-badge);
}

.profile-hero__completion > div:last-child {
  display: flex;
  flex-direction: column;
}

.profile-hero__completion > div:last-child strong {
  color: #e7fff2;
  font-size: var(--text-body);
  font-weight: 500;
}

.profile-hero__completion > div:last-child p {
  max-width: 150px;
  margin: 3px 0 0;
  color: rgba(226, 250, 238, 0.43);
  font-size: var(--text-caption);
  line-height: 1.5;
}

.profile-save-top {
  position: relative;
  z-index: 1;
  min-height: 2.125rem;
  padding: 0 13px;
  color: #0b6746;
  font-size: var(--text-label);
  background: #eafff4;
  border-color: #eafff4;
}

.profile-save-top:hover {
  color: #075738;
  background: #d9ffeb;
  border-color: #d9ffeb;
}

.profile-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(295px, 0.55fr);
  gap: 14px;
  align-items: start;
}

.profile-main {
  min-width: 0;
}

.profile-form-panel {
  margin-bottom: 13px;
}

.info-status {
  display: flex;
  align-items: center;
  gap: 3px;
  color: var(--primary);
  font-size: var(--text-caption);
}

.avatar-section {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 12px 13px;
  background: linear-gradient(90deg, #f6fbf8, #fbfdfc);
  border: 1px solid #e7f0eb;
  border-radius: 8px;
}

.avatar-preview.large {
  display: grid;
  flex: 0 0 66px;
  width: 66px;
  height: 66px;
  overflow: hidden;
  place-items: center;
  color: #fff;
  font-size: 25px;
  font-weight: 600;
  background: linear-gradient(145deg, #48cf96, #17815a);
  border: 2px solid #fff;
  border-radius: 17px;
  box-shadow: 0 5px 13px rgba(22, 123, 82, 0.15);
}

.avatar-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.avatar-upload-copy {
  display: flex;
  flex-direction: column;
}

.avatar-upload-copy > div:first-child {
  display: flex;
  align-items: center;
  gap: 6px;
}

.avatar-upload-copy strong {
  color: #3f5548;
  font-size: var(--text-label);
}

.avatar-upload-copy .tag {
  min-height: 1.5rem;
  padding: 0 4px;
  font-size: var(--text-caption);
}

.avatar-upload-copy p {
  margin: 3px 0 7px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.avatar-upload-copy > div:last-child {
  display: flex;
  align-items: center;
  gap: 8px;
}

.avatar-upload-copy .el-button {
  min-height: 2.125rem;
  font-size: var(--text-small);
}

.reset-avatar {
  padding: 0;
  color: var(--muted-light);
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

.avatar-tip {
  display: flex;
  max-width: 215px;
  gap: 4px;
  margin-left: auto;
  padding: 7px 8px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  line-height: 1.5;
  background: #fff;
  border: 1px solid #ebf0ed;
  border-radius: 5px;
}

.avatar-tip .el-icon {
  flex: 0 0 auto;
  color: var(--primary);
  margin-top: 1px;
}

.form-section-head {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 17px 0 10px;
}

.form-section-head span {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  color: var(--primary);
  font-size: var(--text-caption);
  background: var(--primary-soft);
  border-radius: 4px;
}

.form-section-head strong {
  color: #4a5e51;
  font-size: var(--text-body);
  font-weight: 600;
}

.form-section-head i {
  flex: 1;
  height: 1px;
  background: #eef2f0;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 13px;
}

.profile-form :deep(.el-form-item) {
  margin-bottom: 12px;
}

.profile-form :deep(.el-form-item__label) {
  min-height: 1.5rem;
  padding-bottom: 3px;
  color: #607168;
  font-size: var(--text-label);
}

.profile-form :deep(.el-input__wrapper),
.profile-form :deep(.el-select__wrapper) {
  min-height: 35px;
  font-size: var(--text-label);
  background: #fbfdfc;
  box-shadow: 0 0 0 1px #e6ede9 inset;
}

.profile-form :deep(.el-input__wrapper.is-focus),
.profile-form :deep(.el-select__wrapper.is-focused) {
  box-shadow:
    0 0 0 1px #94d4b8 inset,
    0 0 0 3px rgba(22, 163, 106, 0.06);
}

.profile-form :deep(.el-input.is-disabled .el-input__wrapper) {
  background: #f7f9f8;
  box-shadow: 0 0 0 1px #edf1ef inset;
}

.profile-form :deep(.el-input.is-disabled .el-input__inner) {
  color: var(--muted-light);
  -webkit-text-fill-color: #909d96;
}

.input-ok {
  color: var(--primary);
  font-size: var(--text-body);
}

.verify-text {
  padding: 2px 4px;
  color: var(--primary);
  font-size: var(--text-caption);
  background: var(--primary-soft);
  border-radius: 3px;
}

.field-hint {
  display: flex;
  align-items: center;
  gap: 2px;
  margin-top: 4px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.name-suggestion {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--text-label);
}

.history-icon {
  display: grid;
  width: 18px;
  height: 18px;
  place-items: center;
  color: var(--muted-light);
  font-size: var(--text-small);
  background: #f2f6f4;
  border-radius: 4px;
}

.name-suggestion em {
  margin-left: auto;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-style: normal;
}

.profile-form-panel textarea {
  font-size: var(--text-body);
}

.form-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 15px;
  padding-top: 12px;
  border-top: 1px solid #eff3f0;
}

.form-actions__hint {
  display: flex;
  align-items: center;
  gap: 3px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.form-actions > div:last-child {
  display: flex;
  gap: 6px;
}

.form-actions .el-button {
  min-height: 2.125rem;
  font-size: var(--text-label);
}

.profile-side {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.learning-card {
  padding: 14px;
  overflow: hidden;
  background: radial-gradient(circle at 100% 0, rgba(37, 187, 122, 0.09), transparent 35%), #fff;
}

.learning-card__head {
  display: flex;
  align-items: center;
  gap: 7px;
}

.learning-icon {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: 8px;
}

.learning-card__head > div:nth-child(2) {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.learning-card__head strong {
  color: #354e40;
  font-size: var(--text-body);
}

.learning-card__head span {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.learning-level {
  padding: 3px 6px;
  color: #b37a08;
  font-size: var(--text-caption);
  background: #fff6e2;
  border: 1px solid #f3e5c3;
  border-radius: 4px;
}

.learning-progress {
  margin-top: 12px;
}

.learning-progress > div:first-child {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.learning-progress strong {
  color: #2c5842;
  font-size: var(--text-body);
}

.learning-progress strong small {
  margin-left: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-weight: 400;
}

.learning-bar {
  height: 4px;
  margin-top: 5px;
  overflow: hidden;
  background: #eaf3ee;
  border-radius: 3px;
}

.learning-bar span {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, #5cd9a3, var(--primary));
  border-radius: 3px;
}

.learning-data {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  margin-top: 12px;
  padding: 9px 0;
  background: #f8fbf9;
  border-radius: 6px;
}

.learning-data div {
  display: flex;
  flex-direction: column;
  align-items: center;
  border-right: 1px solid #e8efeb;
}

.learning-data div:last-child {
  border-right: 0;
}

.learning-data strong {
  color: #314f3f;
  font-size: var(--text-heading);
}

.learning-data span {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.learning-card > button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 100%;
  min-height: 2.125rem;
  margin-top: 10px;
  color: var(--primary);
  font-size: var(--text-small);
  background: #f3faf6;
  border: 1px solid #dfeee6;
  border-radius: 5px;
  cursor: pointer;
}

.security-score {
  padding: 3px 6px;
  color: var(--primary);
  font-size: var(--text-caption);
  background: var(--primary-soft);
  border-radius: 3px;
}

.security-list {
  padding: 4px 15px 12px;
}

.security-list > div {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 0;
  border-bottom: 1px solid #f1f4f2;
}

.security-list > div:last-child {
  border-bottom: 0;
}

.security-icon {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  border-radius: 6px;
}

.security-icon.green {
  color: var(--primary);
  background: var(--primary-soft);
}
.security-icon.blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.security-icon.orange {
  color: var(--orange);
  background: var(--orange-soft);
}
.security-icon.purple {
  color: var(--purple);
  background: var(--purple-soft);
}

.security-list > div > div {
  display: flex;
  flex: 1;
  flex-direction: column;
}

.security-list strong {
  color: #53665a;
  font-size: var(--text-label);
  font-weight: 500;
}

.security-list small {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.security-list button {
  padding: 0;
  color: var(--primary);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.bound {
  color: var(--primary);
  font-size: var(--text-caption);
}

.notify-list {
  padding: 4px 15px 12px;
}

.notify-list > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 7px 0;
  color: #66786e;
  font-size: var(--text-label);
  border-bottom: 1px solid #f2f5f3;
}

.notify-list > div:last-child {
  border-bottom: 0;
}

.more-link {
  padding: 0;
  color: var(--primary);
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

.activity-log-list {
  padding: 4px 15px 12px;
}

.activity-log-item {
  display: flex;
  gap: 7px;
  padding: 7px 0;
}

.log-dot {
  flex: 0 0 5px;
  width: 5px;
  height: 5px;
  margin-top: 7px;
  border-radius: 50%;
}

.log-dot.blue {
  background: var(--blue);
}
.log-dot.green {
  background: var(--primary);
}
.log-dot.orange {
  background: var(--orange);
}
.log-dot.purple {
  background: var(--purple);
}

.activity-log-item > div {
  display: flex;
  flex-direction: column;
}

.log-type {
  color: var(--muted-light);
  font-size: var(--text-badge);
}

.activity-log-item strong {
  margin-top: 2px;
  color: #5b6c62;
  font-size: var(--text-small);
  font-weight: 500;
  line-height: 1.5;
}

.activity-log-item small {
  margin-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.profile-stat-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.profile-stat-card {
  --stat-color: var(--blue);
  --stat-soft: var(--blue-soft);
  padding: 14px 15px;
  background: #fff;
  border: 1px solid var(--line);
  border-top: 2px solid var(--stat-color);
  border-radius: 10px;
  box-shadow: 0 4px 14px rgba(21, 49, 36, 0.035);
}

.profile-stat-card.red {
  --stat-color: var(--red);
  --stat-soft: var(--red-soft);
}
.profile-stat-card.green {
  --stat-color: var(--primary);
  --stat-soft: var(--primary-soft);
}

.profile-stat-card__top {
  display: flex;
  align-items: center;
  gap: 5px;
}

.profile-stat-icon {
  display: grid;
  width: 25px;
  height: 25px;
  place-items: center;
  color: var(--stat-color);
  background: var(--stat-soft);
  border-radius: 6px;
}

.profile-stat-label {
  color: var(--muted-light);
  font-size: var(--text-label);
}

.profile-stat-trend {
  margin-left: auto;
  color: var(--stat-color);
  font-size: var(--text-caption);
}

.profile-stat-main {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-top: 8px;
}

.profile-stat-main strong {
  color: #2a4034;
  font-size: 25px;
  line-height: 1;
  letter-spacing: -0.5px;
}

.profile-stat-main small {
  margin-left: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-weight: 400;
}

.mini-chart {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 25px;
}

.mini-chart i {
  display: block;
  width: 4px;
  background: var(--stat-color);
  border-radius: 2px;
  opacity: 0.72;
}

.mini-chart i:nth-child(1) {
  height: 6px;
}
.mini-chart i:nth-child(2) {
  height: 9px;
}
.mini-chart i:nth-child(3) {
  height: 8px;
}
.mini-chart i:nth-child(4) {
  height: 13px;
}
.mini-chart i:nth-child(5) {
  height: 11px;
}
.mini-chart i:nth-child(6) {
  height: 17px;
}
.mini-chart i:nth-child(7) {
  height: 15px;
}
.mini-chart i:nth-child(8) {
  height: 23px;
  opacity: 1;
}

.profile-stat-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid #f0f3f1;
}

.profile-stat-foot span {
  color: #75857c;
  font-size: var(--text-caption);
}

.profile-stat-foot button {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  color: var(--stat-color);
  font-size: var(--text-caption);
  background: none;
  border: 0;
  cursor: pointer;
}

@media (max-width: 1100px) {
  .profile-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .profile-side {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .profile-hero__completion {
    display: none;
  }
}

@media (max-width: 800px) {
  .profile-hero {
    align-items: flex-start;
    flex-wrap: wrap;
  }

  .profile-save-top {
    margin-left: 97px;
  }

  .avatar-tip {
    display: none;
  }

  .form-grid,
  .profile-side,
  .profile-stat-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

.profile-hero,
.profile-meta,
.profile-name-row,
.avatar-section,
.form-actions,
.form-actions > div,
.profile-stat-foot {
  flex-wrap: wrap;
  row-gap: 8px;
}
.profile-form :deep(.el-form-item__label) {
  height: auto;
}
@media (max-width: 700px) {
  .profile-hero {
    padding: 18px;
  }
  .profile-hero__identity {
    min-width: 0;
    flex-basis: 100%;
    flex-wrap: wrap;
  }
  .profile-meta span {
    overflow-wrap: anywhere;
  }
  .profile-save-top {
    margin-left: 0;
  }
}

.profile-empty-log {
  margin: 0;
  padding: 10px 2px;
  color: var(--muted-light);
  font-size: var(--text-small);
  line-height: 1.7;
}
</style>
