import MarkdownIt from 'markdown-it'
import DOMPurify from 'dompurify'

// 模型回答只作为 Markdown 文本解析：禁止内嵌 HTML，链接统一新窗口打开，输出再经 DOMPurify 白名单清洗。
const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true
})

const defaultLinkOpen = md.renderer.rules.link_open
md.renderer.rules.link_open = (tokens, index, options, env, self) => {
  const token = tokens[index]
  token?.attrSet('target', '_blank')
  token?.attrSet('rel', 'noopener noreferrer')
  return defaultLinkOpen ? defaultLinkOpen(tokens, index, options, env, self) : self.renderToken(tokens, index, options)
}

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'em',
  'del',
  's',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'a',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td'
]

export function renderMarkdown(source: unknown): string {
  const text = typeof source === 'string' ? source : String(source ?? '')
  if (!text.trim()) return ''
  // 本应用只在浏览器中展示回答；无 DOM 环境（例如未来的服务端预渲染）不返回未经清洗的 HTML。
  if (typeof window === 'undefined') return ''
  const html = md.render(text)
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR: ['href', 'title', 'target', 'rel'],
    ADD_ATTR: ['target']
  })
}
