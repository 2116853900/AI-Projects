import { describe, it, expect } from 'vitest'
import {
  generateRules,
  scanText,
  extractNumber,
  findMatches,
  getParagraphNumber,
  splitDialogue,
} from '../services/styleChecker'
import type { NarrativeConstraint } from '../stores/style'

// 完整叙事约束指纹：应生成全部 8 类检测规则
const FULL_NC: NarrativeConstraint = {
  '描写精度边界': '心理描写被完全避免；日常动作禁止精确修饰',
  '情感呈现禁区': '情感渲染被禁止；只能通过生理反应呈现',
  '对话沉默规则': '单句对白通常简短，对白长度不超过30字；至少有一次用沉默回应',
  '高潮收束克制': '避免情感总结；避免宁静意象',
}

// 含多种过度痕迹的测试文本
const VIOLATION_TEXT =
  '他感到一阵愤怒涌上心头，心中充满了绝望。他拿起杯子，发出了约二十分贝的声响。' +
  '"你怎么能这样对我？我真的很痛苦，我很害怕。"他说。' +
  '她回答："我也不知道该怎么办，这件事情让我非常悲伤，我觉得我们之间已经没有希望了，从此一切都结束了。"' +
  '夕阳西下，钟声响起，一切归于平静。'

// 克制文本（《镜子》风格）：应无误报
const RESTRAINED_TEXT =
  '他放下杯子，指尖在桌面上停了一下。\n\n' +
  '"走了。"他说。\n\n' +
  '她没说话，只是把钥匙推过去。\n\n' +
  '他站起来，拿起外套。门关上的声音很轻。\n\n' +
  '走廊的灯亮着。他在楼梯口站了一会儿，然后往下走。'

// ============================================================
// generateRules
// ============================================================
describe('generateRules', () => {
  it('nc 为 undefined 时返回空数组', () => {
    expect(generateRules(undefined)).toEqual([])
  })

  it('字段为"不适用"时跳过对应检测项', () => {
    const nc: NarrativeConstraint = {
      '描写精度边界': '不适用',
      '情感呈现禁区': '不适用',
      '对话沉默规则': '不适用',
      '高潮收束克制': '不适用',
    }
    expect(generateRules(nc)).toEqual([])
  })

  it('字段为空字符串时跳过对应检测项', () => {
    const nc: NarrativeConstraint = {
      '描写精度边界': '',
      '情感呈现禁区': '   ',
      '对话沉默规则': undefined,
      '高潮收束克制': '不适用',
    }
    expect(generateRules(nc)).toEqual([])
  })

  it('完整约束生成全部 8 类检测规则', () => {
    const rules = generateRules(FULL_NC)
    const types = rules.map(r => r.type).sort()
    expect(types).toEqual(
      [
        '情感词侵入',
        '装饰性技术描写',
        '情感直抒',
        '情感呈现方式',
        '对白长度',
        '对话无沉默',
        '结尾总结句',
        '结尾宁静意象',
      ].sort()
    )
  })

  it('颜色映射正确', () => {
    const rules = generateRules(FULL_NC)
    const colorOf = (type: string) => rules.find(r => r.type === type)?.color
    expect(colorOf('情感词侵入')).toBe('blue')
    expect(colorOf('装饰性技术描写')).toBe('blue')
    expect(colorOf('情感直抒')).toBe('red')
    expect(colorOf('情感呈现方式')).toBe('red')
    expect(colorOf('对白长度')).toBe('yellow')
    expect(colorOf('对话无沉默')).toBe('yellow')
    expect(colorOf('结尾总结句')).toBe('orange')
    expect(colorOf('结尾宁静意象')).toBe('orange')
  })

  it('从描述中提取对白长度阈值，无法提取时默认 50', () => {
    // "对白长度不超过30字" → 30
    const rules30 = generateRules(FULL_NC)
    const r30 = rules30.find(r => r.type === '对白长度')!
    expect(r30.ruleDescription).toContain('30字')

    // 无数字时默认 50
    const ncDefault: NarrativeConstraint = {
      '对话沉默规则': '单句对白通常简短',
    }
    const rulesDefault = generateRules(ncDefault)
    const rDefault = rulesDefault.find(r => r.type === '对白长度')!
    expect(rDefault.ruleDescription).toContain('50字')
  })

  it('仅含相关关键词时只生成对应规则', () => {
    const nc: NarrativeConstraint = {
      '高潮收束克制': '禁止夕阳',
    }
    const rules = generateRules(nc)
    expect(rules.map(r => r.type)).toEqual(['结尾宁静意象'])
  })
})

// ============================================================
// scanText
// ============================================================
describe('scanText', () => {
  it('检测测试文本中的多种过度痕迹', () => {
    const rules = generateRules(FULL_NC)
    const issues = scanText(VIOLATION_TEXT, rules)
    const types = new Set(issues.map(i => i.type))

    // 情感词侵入：感到/心中/觉得
    expect(types.has('情感词侵入')).toBe(true)
    const intros = issues.filter(i => i.type === '情感词侵入')
    expect(intros.some(i => i.segment === '感到')).toBe(true)
    expect(intros.some(i => i.segment === '心中')).toBe(true)
    expect(intros.some(i => i.segment === '觉得')).toBe(true)

    // 装饰性技术描写：约二十分贝
    expect(types.has('装饰性技术描写')).toBe(true)
    const decos = issues.filter(i => i.type === '装饰性技术描写')
    expect(decos.some(i => i.segment.includes('分贝'))).toBe(true)

    // 情感直抒：愤怒/绝望/痛苦/害怕/悲伤
    expect(types.has('情感直抒')).toBe(true)
    const directs = issues.filter(i => i.type === '情感直抒').map(i => i.segment)
    expect(directs).toEqual(expect.arrayContaining(['愤怒', '绝望', '痛苦', '害怕', '悲伤']))

    // 情感呈现方式：情感词未伴随生理反应
    expect(types.has('情感呈现方式')).toBe(true)

    // 对白长度：第二句对白超 30 字
    expect(types.has('对白长度')).toBe(true)
    const dl = issues.filter(i => i.type === '对白长度')
    expect(dl.length).toBe(1)
    expect(dl[0].suggestion).toContain('30字')

    // 结尾总结句：从此/一切
    expect(types.has('结尾总结句')).toBe(true)
    const sums = issues.filter(i => i.type === '结尾总结句').map(i => i.segment)
    expect(sums).toEqual(expect.arrayContaining(['从此', '一切']))

    // 结尾宁静意象：夕阳/钟声
    expect(types.has('结尾宁静意象')).toBe(true)
    const trans = issues.filter(i => i.type === '结尾宁静意象').map(i => i.segment)
    expect(trans).toEqual(expect.arrayContaining(['夕阳', '钟声']))
  })

  it('克制文本（《镜子》风格）无误报', () => {
    const rules = generateRules(FULL_NC)
    const issues = scanText(RESTRAINED_TEXT, rules)
    // 克制文本不应触发任何检测项
    expect(issues).toEqual([])
  })

  it('对白长度未超阈值时不报', () => {
    const nc: NarrativeConstraint = {
      '对话沉默规则': '对白长度不超过50字',
    }
    const rules = generateRules(nc)
    // 第二句对白约 45 字 < 50，不应报
    const issues = scanText(VIOLATION_TEXT, rules)
    expect(issues.filter(i => i.type === '对白长度')).toEqual([])
  })

  it('检测连续超过 5 轮无沉默的对话', () => {
    const nc: NarrativeConstraint = {
      '对话沉默规则': '至少有一次用沉默回应',
    }
    const rules = generateRules(nc)
    const text =
      '"你来了。"\n"嗯。"\n"坐吧。"\n"谢谢。"\n"喝茶吗？"\n"好。"\n"最近怎么样？"'
    const issues = scanText(text, rules)
    const noSilence = issues.filter(i => i.type === '对话无沉默')
    expect(noSilence.length).toBe(1)
    expect(noSilence[0].suggestion).toContain('7轮')
  })

  it('有沉默插入时不报对话无沉默', () => {
    const nc: NarrativeConstraint = {
      '对话沉默规则': '至少有一次用沉默回应',
    }
    const rules = generateRules(nc)
    const text =
      '"你来了。"\n"嗯。"\n"坐吧。"\n她没说话。\n"谢谢。"\n"喝茶吗？"\n"好。"\n"最近怎么样？"'
    const issues = scanText(text, rules)
    expect(issues.filter(i => i.type === '对话无沉默')).toEqual([])
  })

  it('问题按位置排序并生成唯一 id', () => {
    const rules = generateRules(FULL_NC)
    const issues = scanText(VIOLATION_TEXT, rules)
    // 排序检查
    for (let i = 1; i < issues.length; i++) {
      expect(issues[i].start).toBeGreaterThanOrEqual(issues[i - 1].start)
    }
    // id 唯一
    const ids = issues.map(i => i.id)
    expect(new Set(ids).size).toBe(ids.length)
    // id 格式
    expect(issues[0].id).toMatch(/^[\u4e00-\u9fa5]+-\d+-\d+$/)
  })

  it('段落号正确计算', () => {
    const nc: NarrativeConstraint = { '高潮收束克制': '避免宁静意象' }
    const rules = generateRules(nc)
    const text = '第一段没有夕阳。\n\n第二段有夕阳。'
    const issues = scanText(text, rules)
    const issue = issues.find(i => i.segment === '夕阳' && i.start > 5)
    expect(issue).toBeTruthy()
    // 第二段（1 个换行分隔双换行后）→ 段落号应为 3
    expect(issue!.paragraph).toBe(3)
  })

  it('rule 字段包含字段名与约束短语', () => {
    const rules = generateRules(FULL_NC)
    const issues = scanText(VIOLATION_TEXT, rules)
    const deco = issues.find(i => i.type === '装饰性技术描写')!
    expect(deco.rule).toContain('描写精度边界')
    expect(deco.rule).toContain('日常动作禁止精确修饰')
  })
})

// ============================================================
// 辅助函数
// ============================================================
describe('helpers', () => {
  it('extractNumber 提取数字，失败返回默认值', () => {
    expect(extractNumber('不超过50字', 30)).toBe(50)
    expect(extractNumber('30字以内', 50)).toBe(30)
    expect(extractNumber('长度不超过40', 50)).toBe(40)
    expect(extractNumber('约 25 字', 50)).toBe(25)
    expect(extractNumber('无数字描述', 50)).toBe(50)
    expect(extractNumber('', 50)).toBe(50)
  })

  it('findMatches 关键词数组匹配所有出现位置', () => {
    const matches = findMatches('aXbXcX', ['X'])
    expect(matches).toHaveLength(3)
    expect(matches[0]).toEqual({ start: 1, end: 2, match: 'X' })
    expect(matches[2]).toEqual({ start: 5, end: 6, match: 'X' })
  })

  it('findMatches 正则匹配', () => {
    const matches = findMatches('a12b34c', /\d+/g)
    expect(matches).toHaveLength(2)
    expect(matches[0].match).toBe('12')
    expect(matches[1].match).toBe('34')
  })

  it('getParagraphNumber 统计换行符 +1', () => {
    const text = '第一行\n第二行\n第三行'
    // 索引: 第0 一1 行2 \n3 第4 二5 行6 \n7 第8 三9 行10
    expect(getParagraphNumber(text, 0)).toBe(1) // 第一行开始
    expect(getParagraphNumber(text, 2)).toBe(1) // 第一行内
    expect(getParagraphNumber(text, 4)).toBe(2) // 第二行开始
    expect(getParagraphNumber(text, 8)).toBe(3) // 第三行开始
  })

  it('splitDialogue 提取对白片段', () => {
    const text = '他说"你好"然后她回答「再见」'
    const dialogues = splitDialogue(text)
    expect(dialogues).toHaveLength(2)
    expect(dialogues[0].content).toBe('你好')
    expect(dialogues[1].content).toBe('再见')
  })

  it('splitDialogue 处理中文弯引号', () => {
    const text = '“你好吗？”她问。'
    const dialogues = splitDialogue(text)
    expect(dialogues).toHaveLength(1)
    expect(dialogues[0].content).toBe('你好吗？')
  })
})
