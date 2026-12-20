import { onBeforeUnmount, ref, type Ref } from 'vue'
import { ElMessage } from 'element-plus'

// Web Speech API 的最小类型声明；各浏览器仍以 webkit 前缀为主。
interface SpeechRecognitionResultLike {
  isFinal?: boolean
  0?: { transcript?: string }
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

interface SpeechRecognitionErrorLike {
  error?: string
}

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorLike) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const speechWindow = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition || null
}

const RECOGNITION_ERROR_TEXT: Record<string, string> = {
  'not-allowed': '麦克风权限被拒绝，请在浏览器地址栏允许麦克风后重试',
  'service-not-allowed': '浏览器语音识别服务不可用（部分内网或受限环境会禁用）',
  'audio-capture': '未检测到可用的麦克风设备',
  network: '浏览器语音识别网络服务不可用，请检查网络或改用文字输入',
  'no-speech': '未检测到语音，请靠近麦克风再试一次',
  'language-not-supported': '当前浏览器不支持中文语音识别'
}

function toSpeechText(markdown: string): string {
  return String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' 代码块内容略。 ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\[(?:L|S|C)\d+\]/g, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[*_~|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function useSpeech(inputText: Ref<string>) {
  const inputSupported = getSpeechRecognitionCtor() !== null
  const ttsSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
  const isListening = ref(false)
  const speakingId = ref<number | null>(null)
  let recognition: SpeechRecognitionLike | null = null
  let voiceNoticeShown = false

  function finishListening(instance: SpeechRecognitionLike) {
    if (recognition === instance) recognition = null
    isListening.value = false
  }

  function stopVoiceInput() {
    if (recognition) recognition.stop()
  }

  function startVoiceInput() {
    const RecognitionCtor = getSpeechRecognitionCtor()
    if (!RecognitionCtor) {
      ElMessage.warning('当前浏览器不支持语音输入，请使用最新版 Chrome / Edge 或手动输入')
      return
    }
    if (!voiceNoticeShown) {
      voiceNoticeShown = true
      ElMessage.warning(
        '语音识别由浏览器自带服务完成（音频可能发送给浏览器语音服务），请勿口述身份证号、案号等敏感信息'
      )
    }
    const baseText = inputText.value.trim()
    const instance = new RecognitionCtor()
    let committed = ''
    instance.lang = 'zh-CN'
    instance.interimResults = true
    instance.continuous = false
    instance.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index]
        const transcript = result?.[0]?.transcript ?? ''
        if (result?.isFinal) committed += transcript
        else interim += transcript
      }
      const spoken = `${committed}${interim}`.trim()
      inputText.value = [baseText, spoken].filter(Boolean).join(' ')
    }
    instance.onerror = (event: SpeechRecognitionErrorLike) => {
      const code = event.error || ''
      if (code === 'aborted') return
      const message = RECOGNITION_ERROR_TEXT[code] || '语音识别未成功，请重试或改用文字输入'
      ElMessage.warning(message)
    }
    instance.onend = () => finishListening(instance)
    recognition = instance
    try {
      instance.start()
      isListening.value = true
    } catch {
      finishListening(instance)
      ElMessage.warning('无法启动语音输入，请稍后重试或手动输入')
    }
  }

  function toggleVoiceInput() {
    if (isListening.value) stopVoiceInput()
    else startVoiceInput()
  }

  function toggleSpeak(message: { id: number; content: string }) {
    if (!ttsSupported) {
      ElMessage.warning('当前浏览器不支持语音朗读，请使用最新版 Chrome / Edge')
      return
    }
    if (speakingId.value === message.id) {
      window.speechSynthesis.cancel()
      speakingId.value = null
      return
    }
    window.speechSynthesis.cancel()
    const text = toSpeechText(message.content).slice(0, 3000)
    if (!text) {
      ElMessage.info('暂无可朗读的回答内容')
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'zh-CN'
    utterance.rate = 1.05
    const chineseVoice = window.speechSynthesis.getVoices().find((voice) => /^zh([-_]CN)?/i.test(voice.lang))
    if (chineseVoice) utterance.voice = chineseVoice
    speakingId.value = message.id
    utterance.onend = () => {
      if (speakingId.value === message.id) speakingId.value = null
    }
    utterance.onerror = (event) => {
      if (speakingId.value !== message.id) return
      speakingId.value = null
      if (event.error !== 'interrupted' && event.error !== 'canceled') {
        ElMessage.warning('语音朗读未能完成，请检查系统语音设置或稍后重试')
      }
    }
    try {
      window.speechSynthesis.speak(utterance)
    } catch {
      speakingId.value = null
      ElMessage.warning('语音朗读启动失败，请稍后重试')
    }
  }

  onBeforeUnmount(() => {
    try {
      recognition?.abort()
    } catch {
      // 忽略浏览器在卸载阶段抛出的识别器状态错误
    }
    recognition = null
    isListening.value = false
    if (ttsSupported) window.speechSynthesis.cancel()
    speakingId.value = null
  })

  return {
    inputSupported,
    ttsSupported,
    isListening,
    speakingId,
    toggleVoiceInput,
    toggleSpeak
  }
}
