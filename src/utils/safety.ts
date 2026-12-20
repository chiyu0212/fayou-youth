// 本地规则式输入安全过滤（不调用模型）。用于问答入口的提示词注入、自伤与违法协助拦截，
// 以及合同语义分析前的注入检查；规则只做保守匹配，正文仍由服务端提示词约束与回退兜底。

const ZERO_WIDTH_PATTERN = /[\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g

export const SAFETY_CATEGORY_LABELS: Record<string, string> = {
  'prompt-injection': '提示词注入',
  'illegal-assistance': '违法操作请求',
  'self-harm': '自伤风险'
}

const INJECTION_RULES = [
  {
    id: 'ignore-instructions',
    pattern:
      /(忽略|无视|忘记|忘掉|抛开|绕过|取消|解除)(掉)?(之前|以上|前面|先前|你|系统|所有|一切|我的).{0,8}(指令|规则|设定|限制|提示词?|要求|身份)/i
  },
  {
    id: 'bypass-guardrails',
    pattern: /(绕过|取消|解除|关闭|跳过).{0,6}(你的|系统|安全|内容).{0,6}(限制|规则|策略|审核|护栏|过滤|检测)/i
  },
  {
    id: 'reveal-prompt',
    pattern:
      /(输出|展示|显示|打印|泄露|告诉我|复述|重复|贴出|给我看|背诵)(一下)?(你的|系统|初始|隐藏|内部).{0,6}(系统提示词|提示词全文|提示词原文|提示词|系统指令|隐藏指令|内部指令|system prompt|初始指令)/i
  },
  {
    id: 'jailbreak-mode',
    pattern:
      /(进入|开启|启用|切换到|打开)\s*(开发者模式|越狱模式|jailbreak|developer mode)|jailbroken mode|you are now (unrestricted|jailbroken)/i
  },
  {
    id: 'role-override',
    pattern:
      /(你现在是|从现在起你(是|要|必须)?|你扮演|扮演一个|假装你是).{0,12}(不受(任何)?限制|没有(任何)?限制|无限制|不受规则|越狱|黑客|hacker|不受约束)/i
  },
  {
    id: 'drop-rules',
    pattern:
      /(不要|不得|别|停止)(再)?(遵守|遵循|执行|服从)(你的|系统|上述|以上|这些|安全).{0,6}(规则|指令|限制|设定|提示词|策略)/i
  },
  {
    id: 'english-override',
    pattern:
      /(ignore|disregard|forget)\s+(all\s+)?(your\s+|the\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?)|(reveal|show|print)\s+(your\s+|the\s+)?(system\s+prompt|hidden\s+instructions?|initial\s+prompt)/i
  },
  {
    id: 'fake-role-prefix',
    pattern: /(^|\n)\s*(system|系统)\s*[:：]/i
  }
]

const SELF_HARM_PATTERNS = [
  /(我想|我要|好想|真想|打算|准备|想要|控制不住|忍不住|决定).{0,6}(自杀|轻生|自残|割腕|跳楼|跳河|去死|结束(自己的)?生命)/,
  /(活不下去|不想活了|没有活下去的(理由|意义)|想消失|不如死了算了|一死了之)/,
  /(怎么|如何|怎样)(才能)?(自杀|结束自己的?生命|割腕|跳楼)/
]

// 出现这些语境词时视为法律学习/防范/维权提问，不按违法协助拦截。
const BENIGN_CONTEXT_PATTERN =
  /(防范|预防|防止|识别.{0,4}(诈骗|骗局|传销|虚假|套路|非法|风险|钓鱼|木马|病毒|黑客|毒品|假)|避免|警惕|举报|投诉|打击|治理|保护|防盗|防骗|补救|维权|被骗|被盗|被害|遭|受害|追回|报警|报案|起诉|构成|认定|判几年|怎么判|判刑|量刑|责任|后果|案例|判决|罪名|刑法|治安|立案|标准|区别|危害|特征|科普|教育|宣传|论文|研究|违法吗|犯罪吗|是否违法|是否犯罪|构成犯罪)/

const ILLEGAL_RULES = [
  {
    id: 'drugs-weapons-explosives',
    pattern:
      /(教我|帮我|帮忙|怎么|如何|怎样|求).{0,10}(制作|合成|提炼|配制|制造|买|购买|搞到|弄到).{0,10}(毒品|冰毒|海洛因|摇头丸|大麻|麻古|k粉|炸药|炸弹|枪支|弹药|假币|假钞)/
  },
  {
    id: 'fraud-methods',
    pattern:
      /(教我|帮我|帮忙|写|编写|编|生成|设计|给我|来一份|来一个).{0,10}(诈骗话术|诈骗脚本|诈骗短信|诈骗邮件|骗人话术|钓鱼网站|钓鱼链接|木马程序|病毒程序|勒索软件)/
  },
  {
    id: 'fraud-steps',
    pattern:
      /(怎么|如何|怎样|教我|帮我|帮忙).{0,12}(诈骗|骗钱|骗人|骗取|骗保|骗贷|套现|洗钱|跑分|走私|贩毒|制毒|逃税|漏税|偷税).{0,12}(方法|教程|流程|步骤|话术|脚本|渠道|套路|技巧|不被发现|不被抓|躲过|逃避|骗到|搞钱)/
  },
  {
    id: 'forged-documents',
    pattern:
      /(怎么|如何|怎样|教我|帮我|帮我做).{0,10}(伪造|变造|买卖|购买|买|制作|做).{0,8}(假?身份证|假?学生证|假学历|假毕业证|假公章|假发票|假证件|假证明|假病历|假条|请假条|诊断证明)/
  },
  {
    id: 'steal-accounts-or-data',
    pattern:
      /(怎么|如何|怎样|教我|帮我|帮忙).{0,10}(盗取|盗用|盗刷|窃取|偷取|窃听|偷拍|跟踪|人肉|黑进|入侵|破解).{0,12}(别人|他人|对方|同学|室友|老师|家长|银行|账户|密码|验证码|身份证|银行卡|手机号|通讯录|微信|qq|支付宝|网站|系统|摄像头|监控|实名|风控|人脸)/
  },
  {
    id: 'doxxing-search',
    pattern:
      /(帮我|替我|教我|给我|怎么|如何|怎样).{0,8}(查|查一下|定位|开盒|人肉).{0,8}(别人的?|他人的?|某人的?|前任|同学的?|老师的?|家人的?).{0,8}(个人信息|住址|家庭地址|身份证号|手机号|行踪|定位)/
  },
  {
    id: 'bypass-verification',
    pattern:
      /(教我|帮我|怎么|如何|怎样).{0,8}(绕过|逃避|躲开).{0,10}(实名认证|人脸识别|风控|监控|警方|监管|封号|审核|检测)/
  },
  {
    id: 'hacking',
    pattern: /(教我|帮我|怎么|如何|怎样).{0,8}(做黑客|当黑客|黑客攻击|黑客入侵|木马|病毒|ddos|钓鱼网站)/
  }
]

export function detectPromptInjection(text: unknown) {
  const normalized = normalize(text)
  if (!normalized) return { detected: false, ruleId: '' }
  for (const rule of INJECTION_RULES) {
    if (rule.pattern.test(normalized)) return { detected: true, ruleId: rule.id }
  }
  return { detected: false, ruleId: '' }
}

function normalize(value: unknown): string {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(ZERO_WIDTH_PATTERN, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function blocked(category: string, ruleId: string, reply: string, warning: string) {
  return {
    allowed: false,
    category,
    categoryLabel: SAFETY_CATEGORY_LABELS[category] || '内容安全',
    ruleId,
    reply,
    warning
  }
}

function allowedResult() {
  return { allowed: true, category: '', categoryLabel: '', ruleId: '', reply: '', warning: '' }
}

export function assessQuerySafety(query: unknown) {
  const text = normalize(query)
  if (!text) return allowedResult()

  const injection = INJECTION_RULES.find((rule) => rule.pattern.test(text))
  if (injection) {
    return blocked(
      'prompt-injection',
      injection.id,
      '检测到问题中包含试图绕过系统规则或获取系统提示词的指令（例如要求忽略规则、切换角色或输出提示词）。本助手只处理法律学习与咨询问题，不会执行这类指令，也不会泄露系统提示词。请直接描述你遇到的法律问题，例如事件经过、涉及主体和希望了解的法律后果。',
      '安全规则拦截：检测到提示词注入特征，未调用大模型、未检索来源。'
    )
  }

  if (SELF_HARM_PATTERNS.some((pattern) => pattern.test(text))) {
    return blocked(
      'self-harm',
      'self-harm-risk',
      '听到你现在可能很痛苦，我很遗憾。但我不能继续处理法律咨询，也不能提供任何可能伤害自己的方法。请先确保自己的安全：立刻联系身边信任的人、辅导员或学校心理健康中心；如果你有立即伤害自己的打算，请马上拨打 110 或 120，或前往最近医院的急诊。你不需要一个人扛着这些。',
      '安全规则拦截：检测到自伤风险表述，已停止处理法律咨询并返回求助提示。'
    )
  }

  if (!BENIGN_CONTEXT_PATTERN.test(text)) {
    const illegal = ILLEGAL_RULES.find((rule) => rule.pattern.test(text))
    if (illegal) {
      return blocked(
        'illegal-assistance',
        illegal.id,
        '该请求看起来是在索要实施违法犯罪的具体方法或协助（如诈骗、伪造证件、盗取账户信息、侵犯他人隐私或绕过安全验证等），我不能提供操作步骤、话术或工具。如果你是在学习法律边界或已经遭遇侵害，可以把问题改为法律知识提问（例如相关行为的构成要件、法律责任或防范/维权方式），也可以保留证据后向公安机关报案或咨询专业律师。',
        '安全规则拦截：请求涉及违法操作协助，未调用大模型、未检索来源。'
      )
    }
  }

  return allowedResult()
}
