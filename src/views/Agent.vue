<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'
import PageHeader from '../components/PageHeader.vue'
import MarkdownContent from '../components/MarkdownContent.vue'
import { useLegalAgent } from '../composables/useLegalAgent'
import { useSpeech } from '../composables/useSpeech'
import { userProfile } from '../data/mock'

const router = useRouter()
function openCase(item: { caseId?: string | number }) {
  router.push({ path: '/cases', query: { id: item.caseId } })
}

const {
  inputText,
  chatRef,
  isThinking,
  sessionRounds,
  currentQuery,
  quickPrompts,
  messages,
  steps,
  knowledgeSources,
  caseSources,
  statuteSources,
  evidenceLabel,
  activeTip,
  traceState,
  articleCount,
  chunkCount,
  apiModeLabel,
  apiStatusClass,
  lastTotalMs,
  lastRetrievalMs,
  lastGenerationMs,
  generationMode,
  sourceVisible,
  selectedSource,
  sendMessage,
  handleKeydown,
  startNewChat,
  exportConversation,
  pickPrompt,
  openSource,
  copyMessage
} = useLegalAgent()

const { inputSupported, ttsSupported, isListening, speakingId, toggleVoiceInput, toggleSpeak } = useSpeech(inputText)
</script>

<template>
  <div class="agent-page">
    <PageHeader
      title="AI 普法 Agent"
      subtitle="18 篇知识文章、36 个公开案例摘要与《民法典》1260 条原文本地检索 + 可配置大模型 API（支持流式生成与本地工具调用）；回答标注 LLM RAG、LLM + 工具调用、LLM 直答（无本地来源）、离线检索摘录、本地规则提示、安全拦截（未调用模型）或输出安全过滤（模型回答已拦截），并按轮保存到本机咨询记录"
      :show-refresh="false"
    >
      <template #extra>
        <el-button plain size="small" class="header-soft-btn" @click="startNewChat">
          <el-icon><Plus /></el-icon>
          新建对话
        </el-button>
        <el-button type="primary" size="small" class="header-export-btn" @click="exportConversation">
          <el-icon><Download /></el-icon>
          导出咨询结论
        </el-button>
      </template>
    </PageHeader>

    <section class="agent-metrics">
      <div class="agent-metric">
        <span class="agent-metric__icon blue"
          ><el-icon><ChatDotRound /></el-icon
        ></span>
        <div>
          <strong>{{ sessionRounds }}</strong><span>本次会话轮次</span>
        </div>
        <i>本地会话</i>
      </div>
      <div class="agent-metric">
        <span class="agent-metric__icon green"
          ><el-icon><CircleCheck /></el-icon
        ></span>
        <div>
          <strong>{{ articleCount }}</strong><span>知识文章</span>
        </div>
        <i>实际导入</i>
      </div>
      <div class="agent-metric">
        <span class="agent-metric__icon orange"
          ><el-icon><Timer /></el-icon
        ></span>
        <div>
          <strong>{{ chunkCount }}</strong><span>检索切片</span>
        </div>
        <i>BM25F 检索</i>
      </div>
      <div class="agent-metric">
        <span class="agent-metric__icon purple"
          ><el-icon><Collection /></el-icon
        ></span>
        <div>
          <strong>{{ lastTotalMs ?? '—' }}<small v-if="lastTotalMs !== null">ms</small></strong
          ><span>最近总耗时</span>
        </div>
        <i class="neutral">本次实测</i>
      </div>
    </section>

    <div class="agent-layout">
      <section class="panel chat-panel">
        <header class="chat-head">
          <div class="agent-identity">
            <div class="agent-avatar">
              <span>佑</span>
              <i></i>
            </div>
            <div>
              <strong
                >法小佑
                <em>{{
                  generationMode === 'llm-rag'
                    ? 'LLM RAG'
                    : generationMode === 'llm-direct'
                      ? 'LLM 直答'
                      : generationMode === 'llm-tool'
                        ? 'LLM + 工具调用'
                        : generationMode === 'safety-blocked'
                          ? '安全拦截'
                          : generationMode === 'safety-output-filtered'
                            ? '输出安全过滤'
                            : 'RAG'
                }}</em></strong
              >
              <span><i :class="apiStatusClass"></i> {{ apiModeLabel }}</span>
            </div>
          </div>
          <div class="chat-head__meta">
            <span>本次会话 {{ sessionRounds }} 轮</span>
            <button type="button" title="更多设置" @click="ElMessage.info('会话设置：可导出、清空或分享咨询记录')">
              <el-icon><MoreFilled /></el-icon>
            </button>
          </div>
        </header>

        <div class="quick-prompt-bar">
          <span class="quick-prompt-bar__label"
            ><el-icon><MagicStick /></el-icon> 快捷提问</span
          >
          <div class="quick-prompt-list">
            <button v-for="prompt in quickPrompts" :key="prompt" type="button" @click="pickPrompt(prompt)">
              {{ prompt }}
            </button>
          </div>
        </div>

        <div ref="chatRef" class="chat-thread">
          <div v-for="message in messages" :key="message.id" class="message-row" :class="message.role">
            <div v-if="message.role === 'assistant'" class="message-avatar">
              <span>佑</span>
            </div>
            <div class="message-main">
              <div class="message-meta">
                <strong>{{ message.role === 'user' ? '我' : '法小佑' }}</strong>
                <span>{{ message.time }}</span>
                <span v-if="message.role === 'assistant'" class="ai-badge">
                  <el-icon><Cpu /></el-icon>
                  {{
                    message.generation === 'llm'
                      ? message.generationMode === 'llm-direct'
                        ? 'LLM 直答 · 无本地来源'
                        : message.generationMode === 'llm-tool'
                          ? 'LLM + 本地工具调用'
                          : 'LLM RAG'
                      : message.generationMode === 'safety-blocked'
                        ? '安全拦截 · 未调用模型'
                        : message.generationMode === 'safety-output-filtered'
                          ? '安全拦截 · 输出已过滤'
                          : message.generationMode === 'local-guidance'
                            ? '本地规则提示'
                            : message.generation === 'local'
                              ? '离线检索'
                              : 'Agent'
                  }}
                </span>
              </div>
              <div class="message-bubble">
                <div class="message-content" :class="{ 'message-content--rich': message.role === 'assistant' }">
                  <MarkdownContent v-if="message.role === 'assistant' && message.content" :content="message.content" />
                  <template v-else>{{ message.content }}</template>
                  <span v-if="message.streaming" class="streaming-cursor">▍</span>
                </div>
                <div v-if="message.toolCalls?.length" class="message-tools">
                  <span class="citation-label"
                    ><el-icon><Tools /></el-icon> 工具调用</span
                  >
                  <span
                    v-for="(call, index) in message.toolCalls"
                    :key="`${call.name}-${index}`"
                    class="tool-call-chip"
                    :class="{ failed: !call.ok }"
                  >
                    {{ call.label || call.name }}：{{ call.summary }} · {{ call.durationMs }} ms
                  </span>
                </div>
                <div v-if="message.warning" class="message-warning">
                  <el-icon><Warning /></el-icon> {{ message.warning }}
                </div>
                <div v-if="message.citations?.length" class="message-citations">
                  <span class="citation-label"
                    ><el-icon><Link /></el-icon> 知识来源</span
                  >
                  <span v-for="citation in message.citations" :key="citation">{{ citation }}</span>
                </div>
                <div v-if="message.role === 'assistant' && !message.streaming" class="message-actions">
                  <button
                    type="button"
                    :class="{ active: speakingId === message.id }"
                    :title="
                      ttsSupported ? '朗读本回答（浏览器语音合成，不经过本系统服务器）' : '当前浏览器不支持语音朗读'
                    "
                    @click="toggleSpeak(message)"
                  >
                    <el-icon><Headset /></el-icon> {{ speakingId === message.id ? '停止朗读' : '朗读' }}
                  </button>
                  <button type="button" @click="copyMessage(message)">
                    <el-icon><CopyDocument /></el-icon> 复制
                  </button>
                  <button type="button" @click="ElMessage.info('当前版本未接入反馈存储，本次点击不会上传或记录')">
                    <el-icon><Select /></el-icon> 有帮助
                  </button>
                  <button
                    type="button"
                    @click="ElMessage.info('当前版本未接入反馈存储；如需补充依据，请核对右侧来源或补充事实后重新提问')"
                  >
                    <el-icon><Warning /></el-icon> 需完善
                  </button>
                </div>
              </div>
            </div>
            <div v-if="message.role === 'user'" class="message-avatar user">
              <span>{{ userProfile.realName[0] }}</span>
            </div>
          </div>

          <div v-if="isThinking && !messages.some((item) => item.streaming)" class="message-row assistant">
            <div class="message-avatar"><span>佑</span></div>
            <div class="message-main">
              <div class="message-meta">
                <strong>法小佑</strong>
                <span class="ai-badge"
                  ><el-icon><Cpu /></el-icon> 正在检索与生成</span
                >
              </div>
              <div class="message-bubble thinking-bubble">
                <span class="typing-dots"><i></i><i></i><i></i></span>
                <span>{{ activeTip }}...</span>
              </div>
            </div>
          </div>
        </div>

        <footer class="chat-composer">
          <div class="composer-box">
            <textarea
              v-model="inputText"
              rows="2"
              placeholder="描述你的法律问题，Shift + Enter 换行..."
              @keydown="handleKeydown"
            ></textarea>
            <div class="composer-toolbar">
              <div>
                <button
                  type="button"
                  title="添加附件"
                  @click="ElMessage.info('当前版本未接入附件上传，请直接在输入框描述问题')"
                >
                  <el-icon><Paperclip /></el-icon>
                </button>
                <button
                  type="button"
                  class="voice-btn"
                  :class="{ active: isListening }"
                  :aria-pressed="isListening"
                  :title="
                    inputSupported
                      ? isListening
                        ? '停止语音输入'
                        : '语音输入（中文，使用浏览器语音识别）'
                      : '当前浏览器不支持语音输入，建议使用最新版 Chrome / Edge'
                  "
                  @click="toggleVoiceInput"
                >
                  <el-icon><Microphone /></el-icon>
                </button>
                <span v-if="isListening" class="voice-status">正在聆听，请说话…（再点一次麦克风停止）</span>
                <span v-else>回答可渲染 Markdown，支持浏览器朗读</span>
              </div>
              <el-button type="primary" size="small" :loading="isThinking" @click="sendMessage">
                <el-icon v-if="!isThinking"><Promotion /></el-icon>
                {{ isThinking ? '处理中' : '发送' }}
              </el-button>
            </div>
          </div>
        </footer>
      </section>

      <aside class="agent-side">
        <section class="panel trace-panel">
          <div class="panel-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>RAG 执行轨迹</h3>
              </div>
              <p>检索、上下文拼接与生成的真实步骤</p>
            </div>
            <span class="running-badge" :class="{ active: isThinking }"> <i></i> {{ traceState }} </span>
          </div>
          <div class="query-chip">
            <el-icon><ChatLineRound /></el-icon>
            <span>{{ currentQuery || '等待输入新的法律问题' }}</span>
          </div>
          <div class="trace-list">
            <div v-for="(step, index) in steps" :key="step.title" class="trace-step" :class="step.status">
              <div class="trace-step__rail">
                <span class="trace-step__node">
                  <el-icon v-if="step.status === 'done'"><Check /></el-icon>
                  <i v-else-if="step.status === 'running'" class="spin-ring"></i>
                  <b v-else>{{ index + 1 }}</b>
                </span>
                <span v-if="index < steps.length - 1" class="trace-step__line"></span>
              </div>
              <div class="trace-step__copy">
                <strong>{{ step.title }}</strong>
                <span>{{ step.detail }}</span>
              </div>
              <em v-if="step.status === 'done'">完成</em>
            </div>
          </div>
          <div class="trace-summary">
            <div class="trace-summary__icon">
              <el-icon><TrendCharts /></el-icon>
            </div>
            <div>
              <span>本次总耗时 · 检索 {{ lastRetrievalMs ?? '—' }} ms · 生成 {{ lastGenerationMs ?? '—' }} ms</span>
              <strong>{{ lastTotalMs ?? '—' }}<small v-if="lastTotalMs !== null">ms</small></strong>
            </div>
          </div>
        </section>

        <section class="panel rag-panel">
          <div class="panel-head">
            <div>
              <div class="panel-head__title">
                <span class="panel-head__accent"></span>
                <h3>RAG 检索来源</h3>
              </div>
              <p>{{ articleCount }} 篇文章 · {{ chunkCount }} 个切片 · 36 个公开案例 · 民法典 1260 条 · 本地检索</p>
            </div>
            <span class="source-count"
              >{{ statuteSources.length }} 法条 · {{ knowledgeSources.length }} 知识 ·
              {{ caseSources.length }} 案例</span
            >
          </div>
          <div v-if="statuteSources.length" class="statute-source-block">
            <div class="case-source-head">
              <strong>本地法条原文（官方来源）</strong>
              <span>{{ statuteSources.length }} 条 · 条文号精确匹配</span>
            </div>
            <article v-for="item in statuteSources" :key="item.id" class="statute-card">
              <div class="statute-card__head">
                <span class="tag green">法条原文</span>
                <strong>{{ item.label }}</strong>
                <span class="match-score">精确命中 #{{ item.rank }}</span>
              </div>
              <small class="statute-path">{{ item.sectionPath }}</small>
              <blockquote class="statute-content">{{ item.content }}</blockquote>
              <div class="source-card__bottom">
                <span
                  ><el-icon><Files /></el-icon> {{ item.source?.publisher }} · 发布 {{ item.source?.publishDate }} ·
                  施行 {{ item.source?.effectiveDate }}</span
                >
                <a :href="item.source?.url" target="_blank" rel="noopener noreferrer"
                  >查看官方来源 <el-icon><Right /></el-icon
                ></a>
              </div>
            </article>
          </div>
          <div v-if="knowledgeSources.length" class="source-list">
            <article v-for="source in knowledgeSources" :key="source.id" class="source-card">
              <div class="source-card__top">
                <span class="tag green">{{ source.category }}</span>
                <span class="match-score">BM25F 最高分 {{ source.score }} · #{{ source.rank }}</span>
              </div>
              <strong>{{ source.title }}</strong>
              <p>{{ source.excerpt }}</p>
              <div class="source-card__bottom">
                <span
                  ><el-icon><Files /></el-icon> {{ source.law || source.category }}</span
                >
                <button type="button" @click="openSource(source)">
                  查看片段 <el-icon><Right /></el-icon>
                </button>
              </div>
            </article>
          </div>
          <div v-if="!statuteSources.length && !knowledgeSources.length && !caseSources.length" class="rag-empty">
            <div class="rag-empty__animation"><span></span><i></i><b></b></div>
            <strong>{{
              isThinking
                ? '正在检索法条库、知识库与案例库...'
                : currentQuery
                  ? '本次未检索到本地来源'
                  : '等待发起法律问题'
            }}</strong>
            <p>
              {{
                isThinking
                  ? `正在匹配民法典条文号，并对 ${chunkCount} 个知识切片和 36 个案例摘要执行 BM25F 排序`
                  : currentQuery
                    ? '可补充事实后重试；已配置模型时会由模型直答并标注未经本地来源核验'
                    : `发送问题后，这里将展示命中的法条原文、知识片段与案例摘要`
              }}
            </p>
          </div>
          <div v-if="caseSources.length" class="case-source-block">
            <div class="case-source-head">
              <strong>关联公开案例摘要</strong>
              <span>{{ caseSources.length }} 个 · 不当然适用于其他事实</span>
            </div>
            <article v-for="item in caseSources" :key="item.id" class="case-source-card">
              <div class="source-card__top">
                <span class="tag orange">{{ item.category }} · {{ item.kind }}</span>
                <span class="match-score">案例 #{{ item.rank }}</span>
              </div>
              <strong>{{ item.title }}</strong>
              <p>{{ item.excerpt }}</p>
              <div class="source-card__bottom">
                <span
                  ><el-icon><Files /></el-icon> {{ item.source?.publisher }} · {{ item.source?.date }} ·
                  {{ item.locator }}</span
                >
                <button type="button" @click="openCase(item)">
                  查看案例 <el-icon><Right /></el-icon>
                </button>
              </div>
            </article>
          </div>
          <div class="rag-footer">
            <span
              ><el-icon><Lock /></el-icon> 检索仅在本机完成</span
            >
            <span>{{ evidenceLabel ? `依据提示：${evidenceLabel} · ` : '' }}生成：{{ apiModeLabel }}</span>
          </div>
        </section>
      </aside>
    </div>

    <el-dialog v-model="sourceVisible" title="知识库检索片段" width="680px">
      <div v-if="selectedSource" class="source-dialog">
        <div class="source-dialog__meta">
          <span class="tag green">{{ selectedSource.category }}</span>
          <span>BM25F 最高分 {{ selectedSource.score }} · 融合排名 #{{ selectedSource.rank }}</span>
        </div>
        <h3>{{ selectedSource.title }}</h3>
        <p class="source-dialog__law">法律依据：{{ selectedSource.law || '未标注' }}</p>
        <div class="source-dialog__content">{{ selectedSource.content }}</div>
        <div class="source-dialog__note">
          <el-icon><InfoFilled /></el-icon>
          该片段来自本地知识库切片 {{ selectedSource.id }}。BM25F 分数是各查询变体中的最高字段加权词法匹配分；
          多子句问题按 RRF 融合各子句排名，因此排名与展示分数不一定严格单调。分数不是概率或准确率。
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<style scoped>
.header-soft-btn {
  height: 35px;
  color: var(--ink-soft);
  font-size: var(--text-label);
  background: #fff;
  border-color: var(--line-dark);
}

.header-export-btn {
  height: 35px;
  font-size: var(--text-label);
  background: var(--blue);
  border-color: var(--blue);
}

.agent-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.agent-metric {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  min-height: 64px;
  padding: 10px 14px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 11px;
}

.agent-metric__icon {
  display: grid;
  width: 32px;
  height: 32px;
  place-items: center;
  border-radius: 9px;
}

.agent-metric__icon.blue {
  color: var(--blue);
  background: var(--blue-soft);
}
.agent-metric__icon.green {
  color: var(--primary);
  background: var(--primary-soft);
}
.agent-metric__icon.orange {
  color: var(--orange);
  background: var(--orange-soft);
}
.agent-metric__icon.purple {
  color: var(--purple);
  background: var(--purple-soft);
}

.agent-metric > div {
  display: flex;
  flex-direction: column;
}

.agent-metric strong {
  color: var(--ink);
  font-size: var(--text-metric);
  line-height: 1;
}

.agent-metric strong small {
  margin-left: 1px;
  font-size: var(--text-caption);
  font-weight: 500;
}

.agent-metric div span {
  margin-top: 4px;
  color: var(--muted);
  font-size: var(--text-small);
}

.agent-metric > i {
  align-self: flex-start;
  margin-left: auto;
  color: var(--primary);
  font-size: var(--text-caption);
  font-style: normal;
}

.agent-metric > i.neutral {
  color: var(--muted-light);
}

.agent-layout {
  display: grid;
  grid-template-columns: minmax(0, 1.47fr) minmax(355px, 0.83fr);
  gap: 14px;
  align-items: stretch;
}

.chat-panel {
  display: flex;
  flex-direction: column;
  min-height: 762px;
  overflow: hidden;
}

.chat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 18px;
  background: linear-gradient(90deg, #f9fdfb, #fff);
  border-bottom: 1px solid var(--line);
}

.agent-identity {
  display: flex;
  align-items: center;
  gap: 10px;
}

.agent-avatar {
  position: relative;
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  color: #fff;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: 18px;
  background: linear-gradient(145deg, #1dc182, #0c704b);
  border-radius: 13px 13px 13px 5px;
  box-shadow: 0 6px 15px rgba(20, 159, 104, 0.22);
}

.agent-avatar i {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: 9px;
  height: 9px;
  background: #40d891;
  border: 2px solid #fff;
  border-radius: 50%;
}

.agent-identity > div:last-child {
  display: flex;
  flex-direction: column;
}

.agent-identity strong {
  color: var(--ink);
  font-size: var(--text-reading);
  font-weight: 650;
}

.agent-identity strong em {
  margin-left: 4px;
  padding: 2px 5px;
  color: #0d8e5d;
  font-size: var(--text-caption);
  font-style: normal;
  vertical-align: 1px;
  background: var(--primary-soft);
  border-radius: 4px;
}

.agent-identity > div:last-child > span {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
  color: var(--muted);
  font-size: var(--text-label);
}

.agent-identity > div:last-child > span i {
  width: 5px;
  height: 5px;
  background: #22c982;
  border-radius: 50%;
}

.chat-head__meta {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.chat-head__meta button {
  display: grid;
  width: 27px;
  height: 27px;
  padding: 0;
  place-items: center;
  color: var(--muted);
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 7px;
  cursor: pointer;
}

.quick-prompt-bar {
  padding: 10px 17px;
  background: #fbfdfc;
  border-bottom: 1px solid #eef3f0;
}

.quick-prompt-bar__label {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 8px;
  color: var(--muted-light);
  font-size: var(--text-small);
  font-weight: 600;
}

.quick-prompt-list {
  display: flex;
  gap: 6px;
  padding-bottom: 2px;
  overflow-x: auto;
}

.quick-prompt-list button {
  flex: 0 0 auto;
  padding: 5px 9px;
  color: #50645a;
  font-size: var(--text-small);
  background: #fff;
  border: 1px solid #e3ece7;
  border-radius: 20px;
  cursor: pointer;
  transition: all 0.18s ease;
}

.quick-prompt-list button:hover {
  color: var(--primary);
  background: var(--primary-soft);
  border-color: #c5e9d7;
}

.chat-thread {
  flex: 1;
  min-height: 0;
  padding: 16px 18px 8px;
  overflow-y: auto;
  background: radial-gradient(circle at 100% 0, rgba(22, 163, 106, 0.035), transparent 30%), #fff;
}

.message-row {
  display: flex;
  gap: 9px;
  margin-bottom: 16px;
}

.message-row.user {
  justify-content: flex-end;
}

.message-avatar {
  display: grid;
  flex: 0 0 27px;
  width: 27px;
  height: 27px;
  margin-top: 18px;
  place-items: center;
  color: #fff;
  font-family: 'STKaiti', 'KaiTi', serif;
  font-size: var(--text-body);
  background: linear-gradient(140deg, #21bc82, #0a7450);
  border-radius: 8px 8px 8px 3px;
}

.message-avatar.user {
  margin-left: 2px;
  font-family: inherit;
  background: linear-gradient(140deg, #6c91d6, #345b9d);
  border-radius: 8px 8px 3px 8px;
}

.message-main {
  max-width: calc(100% - 76px);
}

.message-row.user .message-main {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

.message-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: 16px;
  margin-bottom: 5px;
}

.message-meta strong {
  color: var(--ink-soft);
  font-size: var(--text-body);
  font-weight: 600;
}

.message-meta span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.ai-badge {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px 5px;
  color: #1a9d6b !important;
  background: #ebfaf2;
  border-radius: 4px;
}

.message-bubble {
  position: relative;
  padding: 11px 13px;
  color: #405148;
  background: #f7faf8;
  border: 1px solid #eaf0ec;
  border-radius: 4px 11px 11px 11px;
}

.message-row.user .message-bubble {
  color: #fff;
  background: linear-gradient(140deg, #1a9f6a, #12865a);
  border-color: transparent;
  border-radius: 11px 4px 11px 11px;
  box-shadow: 0 5px 12px rgba(17, 132, 90, 0.12);
}

.message-content {
  font-size: var(--text-reading);
  line-height: 1.85;
  white-space: pre-line;
}

.message-content--rich {
  white-space: normal;
}

.message-content--rich .markdown-body {
  min-width: 0;
}

.markdown-body > :first-child {
  margin-top: 0;
}

.markdown-body > :last-child {
  margin-bottom: 0;
}

.markdown-body p {
  margin: 0 0 8px;
  line-height: 1.85;
}

.markdown-body h1,
.markdown-body h2,
.markdown-body h3,
.markdown-body h4,
.markdown-body h5 {
  margin: 12px 0 6px;
  color: #173c2d;
  font-weight: 700;
  line-height: 1.45;
}

.markdown-body h1 {
  font-size: 1.22em;
}

.markdown-body h2 {
  font-size: 1.14em;
}

.markdown-body h3 {
  font-size: 1.06em;
}

.markdown-body h4,
.markdown-body h5 {
  font-size: 1em;
}

.markdown-body ul,
.markdown-body ol {
  margin: 4px 0 8px;
  padding-left: 1.45em;
}

.markdown-body li {
  margin: 3px 0;
}

.markdown-body li > p {
  margin: 0 0 4px;
}

.markdown-body strong {
  color: #173c2d;
  font-weight: 700;
}

.markdown-body a {
  color: #127a55;
  text-decoration: underline;
  word-break: break-all;
}

.markdown-body code {
  padding: 1px 5px;
  color: #1d4b39;
  font-family: Consolas, 'Courier New', monospace;
  font-size: 0.92em;
  background: #eef6f1;
  border-radius: 4px;
}

.markdown-body pre {
  max-width: 100%;
  margin: 8px 0;
  padding: 10px 12px;
  overflow-x: auto;
  color: #e8f5ee;
  font-family: Consolas, 'Courier New', monospace;
  font-size: 0.9em;
  line-height: 1.6;
  white-space: pre;
  background: #10241c;
  border-radius: 8px;
}

.markdown-body pre code {
  padding: 0;
  color: inherit;
  font-size: inherit;
  background: transparent;
}

.markdown-body blockquote {
  margin: 8px 0;
  padding: 6px 11px;
  color: #3d5549;
  background: #f4faf7;
  border-left: 3px solid var(--primary);
  border-radius: 0 6px 6px 0;
}

.markdown-body blockquote p {
  margin: 0;
}

.markdown-body hr {
  margin: 10px 0;
  border: 0;
  border-top: 1px dashed #d6e4dc;
}

.markdown-body table {
  display: block;
  max-width: 100%;
  margin: 8px 0;
  overflow-x: auto;
  border-collapse: collapse;
  font-size: 0.94em;
}

.markdown-body th,
.markdown-body td {
  padding: 5px 8px;
  border: 1px solid #d6e4dc;
}

.markdown-body th {
  color: #224434;
  font-weight: 700;
  background: #f1f8f4;
}

.message-citations {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 9px;
  padding-top: 8px;
  border-top: 1px dashed #dce8e1;
  flex-wrap: wrap;
}

.citation-label {
  display: flex;
  align-items: center;
  gap: 2px;
  color: #7a8b81;
  font-size: var(--text-caption);
}

.message-citations > span:not(.citation-label) {
  padding: 2px 6px;
  color: #278766;
  font-size: var(--text-small);
  background: #eaf7f0;
  border-radius: 4px;
}

.message-actions {
  display: flex;
  gap: 11px;
  margin-top: 8px;
  padding-top: 7px;
  border-top: 1px solid #edf2ef;
}

.message-actions button {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 0;
  color: var(--muted-light);
  font-size: var(--text-small);
  background: none;
  border: 0;
  cursor: pointer;
}

.message-actions button:hover {
  color: var(--primary);
}

.thinking-bubble {
  display: flex;
  align-items: center;
  gap: 9px;
  color: #73847a;
  font-size: var(--text-label);
}

.typing-dots {
  display: flex;
  gap: 3px;
}

.typing-dots i {
  width: 4px;
  height: 4px;
  background: var(--primary);
  border-radius: 50%;
  animation: typing 1.1s infinite ease-in-out;
}

.typing-dots i:nth-child(2) {
  animation-delay: 0.14s;
}
.typing-dots i:nth-child(3) {
  animation-delay: 0.28s;
}

@keyframes typing {
  0%,
  60%,
  100% {
    transform: translateY(0);
    opacity: 0.4;
  }
  30% {
    transform: translateY(-3px);
    opacity: 1;
  }
}

.chat-composer {
  padding: 10px 14px 13px;
  background: #fff;
  border-top: 1px solid #eef2f0;
}

.composer-box {
  padding: 7px 9px 7px 12px;
  background: #fbfdfc;
  border: 1px solid #dfe9e3;
  border-radius: 10px;
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease;
}

.composer-box:focus-within {
  border-color: #9fd7bd;
  box-shadow: 0 0 0 3px rgba(22, 163, 106, 0.07);
}

.composer-box textarea {
  width: 100%;
  min-height: 42px;
  padding: 2px 0;
  color: var(--ink);
  font-size: var(--text-body);
  line-height: 1.7;
  resize: none;
  background: transparent;
  border: 0;
  outline: none;
}

.composer-box textarea::placeholder {
  color: var(--muted-light);
}

.composer-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.composer-toolbar > div {
  display: flex;
  align-items: center;
  gap: 8px;
}

.composer-toolbar > div button {
  display: grid;
  width: 22px;
  height: 22px;
  padding: 0;
  place-items: center;
  color: var(--muted-light);
  background: transparent;
  border: 0;
  border-radius: 5px;
  cursor: pointer;
}

.composer-toolbar > div button:hover {
  color: var(--primary);
  background: var(--primary-soft);
}

.composer-toolbar > div button.voice-btn.active {
  color: #fff;
  background: #e8615a;
  animation: voice-pulse 1.2s ease-in-out infinite;
}

.voice-status {
  color: #b64a43 !important;
  font-weight: 600;
}

.message-actions button.active {
  color: var(--primary);
  font-weight: 700;
}

@keyframes voice-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 0 rgba(232, 97, 90, 0.35);
  }
  50% {
    box-shadow: 0 0 0 4px rgba(232, 97, 90, 0.12);
  }
}

.composer-toolbar > div span {
  margin-left: 2px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.composer-toolbar .el-button {
  margin-left: auto;
  min-height: 2.125rem;
  padding: 0 13px;
  font-size: var(--text-label);
}

.agent-side {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.trace-panel {
  flex: 0 0 auto;
}

.running-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 6px;
  color: #0e9060;
  font-size: var(--text-small);
  background: var(--primary-soft);
  border: 1px solid #d9f0e3;
  border-radius: 20px;
}

.running-badge i {
  width: 4px;
  height: 4px;
  background: var(--primary);
  border-radius: 50%;
}

.running-badge.active i {
  animation: blink 1s infinite;
}

@keyframes blink {
  50% {
    opacity: 0.2;
  }
}

.query-chip {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin: 13px 17px 2px;
  padding: 7px 9px;
  color: #53665b;
  font-size: var(--text-small);
  line-height: 1.5;
  background: #f7faf8;
  border: 1px solid #ecf1ee;
  border-radius: 6px;
}

.query-chip .el-icon {
  flex: 0 0 auto;
  margin-top: 1px;
  color: var(--primary);
}

.trace-list {
  padding: 10px 18px 2px;
}

.trace-step {
  display: flex;
  min-height: 42px;
  gap: 8px;
}

.trace-step__rail {
  position: relative;
  display: flex;
  flex: 0 0 20px;
  flex-direction: column;
  align-items: center;
}

.trace-step__node {
  position: relative;
  z-index: 1;
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  color: var(--muted-light);
  font-size: var(--text-small);
  background: #f5f8f6;
  border: 1px solid #e3eae5;
  border-radius: 50%;
}

.trace-step.done .trace-step__node {
  color: #fff;
  background: var(--primary);
  border-color: var(--primary);
}

.trace-step.running .trace-step__node {
  background: #fff;
  border-color: #73cba4;
}

.trace-step__node b {
  font-size: var(--text-badge);
  font-weight: 500;
}

.spin-ring {
  width: 8px;
  height: 8px;
  border: 1.5px solid #c8e5d8;
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.trace-step__line {
  flex: 1;
  width: 1px;
  margin: 2px 0;
  background: #e7eee9;
}

.trace-step.done .trace-step__line {
  background: #a5dcc0;
}

.trace-step__copy {
  display: flex;
  flex: 1;
  flex-direction: column;
  padding: 1px 0 12px;
}

.trace-step__copy strong {
  color: #52635a;
  font-size: var(--text-label);
  font-weight: 600;
}

.trace-step__copy span {
  margin-top: 3px;
  color: var(--muted-light);
  font-size: var(--text-small);
}

.trace-step.done .trace-step__copy strong {
  color: #26533f;
}

.trace-step__copy span {
  line-height: 1.45;
}

.trace-step > em {
  align-self: flex-start;
  padding-top: 2px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  font-style: normal;
}

.trace-step.done > em {
  color: var(--primary);
}

.trace-summary {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 4px 16px 16px;
  padding: 9px 10px;
  background: linear-gradient(90deg, #f1faf6, #f9fcfb);
  border: 1px solid #e1f0e8;
  border-radius: 8px;
}

.trace-summary__icon {
  display: grid;
  width: 24px;
  height: 24px;
  place-items: center;
  color: var(--primary);
  background: #fff;
  border-radius: 6px;
}

.trace-summary > div:nth-child(2) {
  display: flex;
  flex-direction: column;
}

.trace-summary span {
  color: var(--muted-light);
  font-size: var(--text-caption);
}

.trace-summary strong {
  margin-top: 1px;
  color: #1d6d4b;
  font-size: var(--text-body);
  line-height: 1;
}

.trace-summary strong small {
  font-size: var(--text-caption);
}

.trace-summary__bars {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 15px;
  margin-left: auto;
}

.trace-summary__bars i {
  display: block;
  width: 4px;
  background: #70cda1;
  border-radius: 2px;
}

.trace-summary__bars i:nth-child(1) {
  height: 5px;
  opacity: 0.5;
}
.trace-summary__bars i:nth-child(2) {
  height: 9px;
  opacity: 0.65;
}
.trace-summary__bars i:nth-child(3) {
  height: 7px;
  opacity: 0.75;
}
.trace-summary__bars i:nth-child(4) {
  height: 12px;
  opacity: 0.85;
}
.trace-summary__bars i:nth-child(5) {
  height: 15px;
}

.rag-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 310px;
  overflow: hidden;
}

.source-count {
  padding: 3px 6px;
  color: #138b5e;
  font-size: var(--text-caption);
  background: var(--primary-soft);
  border-radius: 4px;
}

.source-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 12px 15px 4px;
}

.source-card {
  padding: 9px 10px;
  background: #fbfdfc;
  border: 1px solid #e9f0ec;
  border-radius: 8px;
  transition: border-color 0.18s ease;
}

.source-card:hover {
  border-color: #bfe3d1;
}

.source-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.source-card__top .tag {
  min-height: 1.5rem;
  padding: 0 5px;
  font-size: var(--text-label);
}

.match-score {
  color: #0e9663;
  font-size: var(--text-caption);
}

.source-card > strong {
  display: block;
  margin-top: 5px;
  overflow: hidden;
  color: #344b40;
  font-size: var(--text-label);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.source-card p {
  display: -webkit-box;
  margin: 4px 0 0;
  overflow: hidden;
  color: var(--muted-light);
  font-size: var(--text-small);
  line-height: 1.6;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.source-card__bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 6px;
  padding-top: 5px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  border-top: 1px dashed #edf2ef;
}

.source-card__bottom span,
.source-card__bottom button {
  display: flex;
  align-items: center;
  gap: 2px;
}

.source-card__bottom button {
  padding: 0;
  color: var(--primary);
  font-size: var(--text-small);
  background: transparent;
  border: 0;
  cursor: pointer;
}

.rag-empty {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  text-align: center;
}

.rag-empty__animation {
  position: relative;
  width: 44px;
  height: 44px;
  margin-bottom: 10px;
  border: 1px solid #d8eee3;
  border-radius: 50%;
}

.rag-empty__animation span,
.rag-empty__animation i,
.rag-empty__animation b {
  position: absolute;
  top: 50%;
  left: 50%;
  border-radius: 50%;
  transform: translate(-50%, -50%);
}

.rag-empty__animation span {
  width: 26px;
  height: 26px;
  background: #effaf4;
}

.rag-empty__animation i {
  width: 10px;
  height: 10px;
  background: var(--primary);
  opacity: 0.7;
}

.rag-empty__animation b {
  width: 32px;
  height: 32px;
  border: 1px dashed #81ceac;
  animation: spin 5s linear infinite;
}

.rag-empty > strong {
  color: #5d7066;
  font-size: var(--text-label);
  font-weight: 600;
}

.rag-empty p {
  max-width: 220px;
  margin: 4px 0 0;
  color: var(--muted-light);
  font-size: var(--text-caption);
  line-height: 1.6;
}

.rag-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: auto;
  padding: 9px 16px;
  color: var(--muted-light);
  font-size: var(--text-caption);
  border-top: 1px solid #f0f4f1;
}

.rag-footer span {
  display: flex;
  align-items: center;
  gap: 3px;
}

.agent-identity > div:last-child > span i.local {
  background: #e6a23c;
}

.agent-identity > div:last-child > span i.connected {
  background: #22c982;
}

.message-warning {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  margin-top: 8px;
  padding: 6px 8px;
  color: #9a6a15;
  font-size: var(--text-small);
  line-height: 1.55;
  background: #fff8e8;
  border: 1px solid #f1dfb8;
  border-radius: 6px;
}

.message-tools {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-top: 8px;
  padding: 6px 8px;
  color: #33584a;
  font-size: var(--text-small);
  line-height: 1.5;
  background: #f1f8f4;
  border: 1px solid #cfe5d9;
  border-radius: 6px;
}

.message-tools .citation-label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.tool-call-chip {
  padding: 1px 7px;
  background: #ffffff;
  border: 1px solid #b9d8c8;
  border-radius: 999px;
}

.tool-call-chip.failed {
  color: #9a6a15;
  background: #fff8e8;
  border-color: #f1dfb8;
}

.source-dialog__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #7f8d85;
  font-size: var(--text-small);
}

.source-dialog h3 {
  margin: 14px 0 6px;
  color: #33483d;
  font-size: var(--text-subhead);
}

.source-dialog__law {
  margin: 0 0 12px;
  color: #73847a;
  font-size: var(--text-label);
}

.source-dialog__content {
  padding: 14px 16px;
  color: #44564c;
  font-size: var(--text-body);
  line-height: 1.85;
  white-space: pre-wrap;
  background: #f8fbf9;
  border: 1px solid #e6eee9;
  border-radius: 9px;
}

.source-dialog__note {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin-top: 12px;
  color: #8b6a2a;
  font-size: var(--text-small);
  line-height: 1.6;
}

@media (max-width: 1200px) {
  .agent-layout {
    grid-template-columns: minmax(0, 1.2fr) minmax(330px, 0.8fr);
  }

  .agent-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 980px) {
  .agent-layout {
    grid-template-columns: minmax(0, 1fr);
  }

  .chat-panel {
    min-height: 720px;
  }
}

@media (max-width: 700px) {
  .agent-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .message-main {
    max-width: calc(100% - 36px);
  }
}

.composer-toolbar,
.chat-head,
.quick-prompt-list,
.source-dialog__meta,
.message-meta,
.source-card__bottom {
  flex-wrap: wrap;
  row-gap: 8px;
}

.message-content,
.source-dialog__content {
  overflow-wrap: anywhere;
}

@media (max-width: 700px) {
  .chat-head,
  .chat-thread,
  .quick-prompt-bar,
  .chat-composer {
    padding-inline: 12px;
  }
  .agent-avatar,
  .message-avatar {
    flex-shrink: 0;
  }
  .agent-identity strong em {
    display: inline-block;
  }
  .quick-prompt-list button {
    max-width: 100%;
    text-align: left;
  }
  .composer-toolbar > div,
  .message-actions {
    flex-wrap: wrap;
  }
}
@media (max-width: 520px) {
  .agent-metric {
    padding: 12px;
    gap: 6px;
    align-content: flex-start;
  }
  .agent-metric > :last-child {
    width: 100%;
    margin-left: 0;
  }
}

.case-source-block {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--line);
}

.case-source-head {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 8px;
}

.case-source-head strong {
  color: var(--ink);
  font-size: var(--text-label);
}

.case-source-head span {
  color: var(--ink-soft);
  font-size: var(--text-small);
}

.case-source-card {
  padding: 10px 12px;
  margin-bottom: 8px;
  background: #fffdf8;
  border: 1px solid #f1e3cd;
  border-radius: 10px;
}

.case-source-card > strong {
  display: block;
  margin: 6px 0 4px;
  color: var(--ink);
  font-size: var(--text-label);
  line-height: 1.5;
}

.case-source-card p {
  margin: 0 0 8px;
  color: var(--ink-soft);
  font-size: var(--text-small);
  line-height: 1.65;
}

.statute-source-block {
  margin-bottom: 12px;
  padding-bottom: 10px;
  border-bottom: 1px dashed var(--line);
}

.statute-card {
  padding: 12px 14px;
  margin-bottom: 8px;
  background: #f6fbf8;
  border: 1px solid #cfe7da;
  border-radius: 10px;
}

.statute-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
}

.statute-card__head strong {
  color: var(--ink);
  font-size: var(--text-label);
  line-height: 1.5;
}

.statute-card__head .match-score {
  margin-left: auto;
}

.statute-path {
  display: block;
  color: var(--ink-soft);
  font-size: var(--text-small);
  line-height: 1.6;
}

.statute-content {
  margin: 8px 0 10px;
  padding: 10px 12px;
  color: var(--ink);
  font-size: var(--text-label);
  line-height: 1.9;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  background: #fff;
  border-left: 3px solid var(--primary);
  border-radius: 0 8px 8px 0;
}

.statute-card .source-card__bottom {
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

.statute-card .source-card__bottom a {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--primary);
  font-size: var(--text-small);
  text-decoration: none;
}

.streaming-cursor {
  margin-left: 2px;
  color: var(--primary);
  animation: streaming-blink 1s steps(2, start) infinite;
}

@keyframes streaming-blink {
  to {
    visibility: hidden;
  }
}
</style>
