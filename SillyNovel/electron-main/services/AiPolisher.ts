import { logger } from './Logger'

// 需要稀释的连接词列表(按长度降序排列,避免"与此同时"被"同时"部分匹配)
const CONNECTIVES: string[] = [
  '不仅如此',
  '与此同时',
  '然而',
  '总之',
  '此外',
  '另外',
  '同时',
  '因此',
  '所以',
  '不过',
  '但是',
  '可是'
]

// 模板开头(万能开头)列表
const TEMPLATE_OPENINGS: string[] = [
  '在这个寂静的夜晚',
  '夜深人静时',
  '月光洒下时',
  '夕阳西下',
  '春暖花开',
  '岁月如梭',
  '时光飞逝',
  '转眼间',
  '不知不觉中',
  '话说'
]

// 长句子阈值(中文字符数,每个汉字计 1)
const LONG_SENTENCE_THRESHOLD = 60

class AiPolisher {
  /**
   * 主入口:对文本进行 L3 后处理(去 AI 化)
   * @param text 原始文本
   * @param intensity 强度: off(关闭) / light(不处理) / medium(中等) / heavy(重度)
   * @returns { text: 处理后文本, originalText: 原始文本(用于撤销), changed: 是否有变化 }
   */
  polish(text: string, intensity: 'off' | 'light' | 'medium' | 'heavy'): {
    text: string
    originalText: string
    changed: boolean
  } {
    // originalText 始终保留为输入文本,用于后续撤销
    const originalText = text

    try {
      // C19: 'off' 档位跳过所有 L3 后处理,直接返回 LLM 原始输出
      if (intensity === 'off') {
        return { text, originalText, changed: false }
      }

      if (intensity === 'light') {
        // light 模式不进行 L3 处理,直接返回原文本
        return { text, originalText, changed: false }
      }

      // medium 和 heavy 都执行三个策略:稀释连接词 → 拆分长句 → 移除模板开头
      let polished = this.diluteConnectives(text)
      polished = this.breakLongSentences(polished)
      polished = this.removeTemplateOpenings(polished)

      if (intensity === 'heavy') {
        // heavy 模式:除上述策略外,标记对话变更需要用户确认
        // 实际的 UI 确认由 Phase 4 处理,此处仅返回 changed 以触发确认流程
        logger.info(
          'polisher',
          `heavy 模式处理完成,长度: ${originalText.length} -> ${polished.length}`
        )
        return { text: polished, originalText, changed: polished !== originalText }
      }

      const changed = polished !== originalText
      return { text: polished, originalText, changed }
    } catch (err) {
      logger.error(
        'polisher',
        `polish 失败,返回原文: ${(err as Error).message}`,
        (err as Error).stack
      )
      return { text: originalText, originalText, changed: false }
    }
  }

  /**
   * 策略 1:稀释连接词
   * 对每个连接词:50% 概率删除(及尾部空格),50% 概率替换为逗号"，"
   * 关键在于"稀释"而非"消除",因此每个连接词都有 50% 概率被修改
   */
  private diluteConnectives(text: string): string {
    // 构建正则:匹配连接词及其后的可选空格
    // 注意:长连接词在前,避免"与此同时"被"同时"部分匹配
    const pattern = new RegExp(`(${CONNECTIVES.join('|')})\\s?`, 'g')

    const before = text.length
    const result = text.replace(pattern, () => {
      if (Math.random() < 0.5) {
        return '' // 删除连接词(及尾部空格)
      }
      return '，' // 替换为逗号
    })
    logger.debug('polisher', `diluteConnectives: ${before} -> ${result.length}`)
    return result
  }

  /**
   * 策略 2:拆分长句子
   * 对超过 60 字符的句子,按逗号/分号拆分,重组为独立短句
   */
  private breakLongSentences(text: string): string {
    const before = text.length
    // 按句末标点拆分,保留标点(使用捕获组)
    // 例如:"A。B！" -> ["A", "。", "B", "！", ""]
    const sentences = text.split(/([。！？])/)
    const result: string[] = []

    for (let i = 0; i < sentences.length; i += 2) {
      const content = sentences[i] || ''
      const terminator = sentences[i + 1] || ''

      if (content.length > LONG_SENTENCE_THRESHOLD) {
        // 按"逗号/分号"拆分为多个短句
        const parts = content.split(/[，；]/).filter((p) => p.length > 0)
        if (parts.length > 1) {
          // 用句号连接,形成独立短句,末尾保留原终止标点
          result.push(parts.join('。') + terminator)
        } else {
          // 没有逗号可拆分,保持原样
          result.push(content + terminator)
        }
      } else {
        // 短句保持原样
        result.push(content + terminator)
      }
    }

    const after = result.join('')
    logger.debug('polisher', `breakLongSentences: ${before} -> ${after.length}`)
    return after
  }

  /**
   * 策略 3:移除模板开头
   * 若首句以"万能开头"起始,移除整个首句(直到第一个句号/感叹号/问号)
   */
  private removeTemplateOpenings(text: string): string {
    const before = text.length
    // 按句末标点拆分,保留标点
    const sentences = text.split(/([。！？])/)

    if (sentences.length === 0) {
      return text
    }

    const firstContent = sentences[0] || ''

    for (const opening of TEMPLATE_OPENINGS) {
      if (firstContent.startsWith(opening)) {
        // 移除首句内容及其终止标点
        sentences[0] = ''
        if (sentences.length > 1) {
          sentences[1] = ''
        }
        const after = sentences.join('')
        logger.debug(
          'polisher',
          `removeTemplateOpenings: ${before} -> ${after.length}`
        )
        return after
      }
    }

    // 首句不以模板开头起始,原样返回
    return text
  }
}

export { AiPolisher }
export const aiPolisher = new AiPolisher()
