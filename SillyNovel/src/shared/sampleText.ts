/**
 * D11: 将风格卡示例文本解析为 user/assistant 对话消息数组
 * 解析规则:
 *   - 按"用户:"/"助理:"或"User:"/"Assistant:"前缀拆分(支持中英文,冒号支持中英文全角/半角)
 *   - 没有前缀的段落默认归为 assistant
 * @param sampleText 风格示例文本
 * @returns 解析后的对话消息数组(供 few-shot 注入)
 */
export function sampleTextToMessages(
  sampleText: string
): Array<{ role: 'user' | 'assistant'; content: string }> {
  // 空文本直接返回空数组
  if (!sampleText || typeof sampleText !== 'string' || sampleText.trim() === '') {
    return []
  }
  // 匹配行首的角色前缀:用户/User/助理/Assistant,后跟冒号(中英文均可)和可选空格
  const prefixRegex = /^(用户|User|助理|Assistant)\s*[:：]\s*/
  const messages: Array<{ role: 'user' | 'assistant'; content: string }> = []
  // 无前缀的段落默认归为 assistant
  let currentRole: 'user' | 'assistant' = 'assistant'
  let currentLines: string[] = []

  // 将累积的行 flush 为一条消息
  const flush = () => {
    if (currentLines.length > 0) {
      const content = currentLines.join('\n').trim()
      if (content) {
        messages.push({ role: currentRole, content })
      }
      currentLines = []
    }
  }

  const lines = sampleText.split(/\r?\n/)
  for (const line of lines) {
    const match = line.match(prefixRegex)
    if (match) {
      // 匹配到前缀,先 flush 之前累积的内容
      flush()
      // 根据前缀判断角色(用户/User → user,助理/Assistant → assistant)
      const prefix = match[1].toLowerCase()
      currentRole = prefix === '用户' || prefix === 'user' ? 'user' : 'assistant'
      // 前缀之后的文本作为当前消息的第一行
      const rest = line.slice(match[0].length)
      if (rest) currentLines.push(rest)
    } else {
      // 无前缀的行归入当前角色
      currentLines.push(line)
    }
  }
  flush()
  return messages
}
