import { describe, it, expect, vi } from 'vitest'

// Mock Logger 以避免 electron 依赖在测试环境中加载
vi.mock('../../electron-main/services/Logger', () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}))

// Mock gpt-tokenizer:用字符数/4 的粗估代替精确 BPE 编码,加速测试并保持与截断逻辑一致
vi.mock('gpt-tokenizer', () => ({
  encode: (text: string) => ({ length: Math.ceil(text.length / 4) } as any),
}))

import { weaveContext, replacePlaceholders } from '../../electron-main/services/ContextWeaver'
import type {
  ContextWeaverInput,
  CharacterCard,
  WorldbookEntry,
  ChatMessage,
} from '../../electron-main/types'

// ============================================================
// ContextWeaver.weaveContext: 上下文编织器
// 覆盖:消息组装顺序 / token 截断 / {{char:XX}} 占位符替换 / worldbook 注入
// ============================================================

/** 构造最小有效 ContextWeaverInput */
function makeInput(overrides: Partial<ContextWeaverInput> = {}): ContextWeaverInput {
  return {
    projectId: 'proj-1',
    chapterId: 'ch-1',
    scene: {
      chapterId: 'ch-1',
      chapterTitle: '第一章',
      location: '酒馆',
      presentCharacters: [],
      mode: 'ask',
    },
    activeCharacters: [],
    worldbookEntries: [],
    history: [],
    userInput: '',
    aiLevel: 'light',
    ...overrides,
  }
}

/** 构造最小有效 CharacterCard */
function makeCharacter(overrides: Partial<CharacterCard> = {}): CharacterCard {
  return {
    id: 'char-1',
    projectId: 'proj-1',
    name: 'TestChar',
    avatarText: '',
    role: 'protagonist',
    keywords: [],
    tags: [],
    fieldGroups: [],
    relations: [],
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  }
}

/** 构造最小有效 WorldbookEntry */
function makeWorldbook(overrides: Partial<WorldbookEntry> = {}): WorldbookEntry {
  return {
    id: 'wb-1',
    projectId: 'proj-1',
    title: '世界书条目',
    priority: 'p0',
    injectPos: 'system',
    scope: 'global',
    keywords: [],
    content: '',
    triggered: false,
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  }
}

describe('ContextWeaver - weaveContext', () => {
  it('消息组装顺序:system(全局指令→系统世界书→角色卡)在前,user(场景→author_note→历史→用户输入)在后', () => {
    const character = makeCharacter({
      id: 'char-alice',
      name: 'Alice',
      corePersona: 'Alice 的核心人设',
    })
    const systemEntry = makeWorldbook({
      id: 'wb-sys',
      title: '系统世界书',
      keywords: ['酒馆'],
      content: '系统世界书内容',
      injectPos: 'system',
    })
    const authorEntry = makeWorldbook({
      id: 'wb-author',
      title: '作者备注',
      keywords: ['酒馆'],
      content: '作者备注内容',
      injectPos: 'author_note',
    })
    const history: ChatMessage[] = [
      { role: 'user', content: '历史消息1' },
      { role: 'assistant', content: '历史回复1' },
    ]

    const input = makeInput({
      activeCharacters: [character],
      worldbookEntries: [systemEntry, authorEntry],
      history,
      // userInput 需包含世界书关键词 '酒馆' 以触发注入
      userInput: '在酒馆中的对话',
    })

    const result = weaveContext(input)

    // 第一条必须是 system 消息
    expect(result.messages[0].role).toBe('system')
    // system 消息应包含全局指令、系统世界书、角色卡人设
    expect(result.messages[0].content).toContain('专业的小说创作助手')
    expect(result.messages[0].content).toContain('系统世界书')
    expect(result.messages[0].content).toContain('Alice 的核心人设')

    // 最后一条必须是 user 消息(含场景 + author_note + 用户输入)
    const lastMsg = result.messages[result.messages.length - 1]
    expect(lastMsg.role).toBe('user')
    expect(lastMsg.content).toContain('酒馆') // 场景状态含 location
    expect(lastMsg.content).toContain('作者备注')
    expect(lastMsg.content).toContain('在酒馆中的对话')

    // 历史消息在 system 之后、最后 user 之前
    const historyIdx = result.messages.findIndex(m => m.content === '历史消息1')
    const lastUserIdx = result.messages.length - 1
    expect(historyIdx).toBeGreaterThan(0) // 在 system 之后
    expect(historyIdx).toBeLessThan(lastUserIdx) // 在最后 user 之前
  })

  it('token 截断:当历史消息过长时,保留最新 10 条(minKeep=10)', () => {
    // 创建 30 条历史消息,每条含超长内容,使总 token 远超 MAX_TOKENS(32000)
    // 每条 ~14000 字符 ≈ 3500 tokens(char/4 估算),30 条 = 105000 tokens
    // 截断后保留最新 10 条(msg-20 到 msg-29),10 * 3500 = 35000 仍 > 32000
    // 但 length == minKeep(10) 时循环停止
    const history: ChatMessage[] = []
    for (let i = 0; i < 30; i++) {
      history.push({
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: `msg-${i}-${'x'.repeat(14000)}`,
      })
    }

    const input = makeInput({ history, userInput: 'test' })
    const result = weaveContext(input)

    // 历史消息应被截断为 10 条(system + 10 history + 1 user = 12)
    const historyMsgs = result.messages.filter(m => m.content.startsWith('msg-'))
    expect(historyMsgs.length).toBe(10)

    // 保留最新的 10 条(msg-20 到 msg-29)
    expect(historyMsgs[0].content).toContain('msg-20')
    expect(historyMsgs[9].content).toContain('msg-29')
  })

  it('{{char:XX}} 占位符替换:正确替换为角色卡 coreSetting + narrativeStyle 内容', () => {
    const character = makeCharacter({
      id: 'char-bob',
      name: 'Bob',
      fieldGroups: [
        {
          id: 'fg-1',
          characterId: 'char-bob',
          fieldKey: 'coreSetting',
          label: '核心设定',
          preview: '',
          content: 'Bob 的核心设定',
          type: 'text',
          createdAt: 0,
          updatedAt: 0,
        },
        {
          id: 'fg-2',
          characterId: 'char-bob',
          fieldKey: 'narrativeStyle',
          label: '叙事风格',
          preview: '',
          content: 'Bob 的叙事风格',
          type: 'text',
          createdAt: 0,
          updatedAt: 0,
        },
      ],
    })

    const input = makeInput({ activeCharacters: [character] })
    const text = '角色信息:{{char:char-bob}}'
    const result = replacePlaceholders(text, input)

    // 应替换为 coreSetting.content + '\n' + narrativeStyle.content
    expect(result).toBe('角色信息:Bob 的核心设定\nBob 的叙事风格')
  })

  it('worldbook 注入:触发的世界书条目按 priority 排序注入(p0→p1→p2)', () => {
    // 创建 3 个 system 位置的世界书条目,故意以 p2, p0, p1 顺序传入
    const entries: WorldbookEntry[] = [
      makeWorldbook({
        id: 'wb-p2',
        title: 'P2条目',
        priority: 'p2',
        keywords: ['触发词'],
        content: 'P2内容',
        injectPos: 'system',
      }),
      makeWorldbook({
        id: 'wb-p0',
        title: 'P0条目',
        priority: 'p0',
        keywords: ['触发词'],
        content: 'P0内容',
        injectPos: 'system',
      }),
      makeWorldbook({
        id: 'wb-p1',
        title: 'P1条目',
        priority: 'p1',
        keywords: ['触发词'],
        content: 'P1内容',
        injectPos: 'system',
      }),
    ]

    const input = makeInput({
      worldbookEntries: entries,
      userInput: '触发词',
    })
    const result = weaveContext(input)

    const systemContent = result.messages[0].content

    // 三条世界书条目都应被注入
    expect(systemContent).toContain('P0条目')
    expect(systemContent).toContain('P1条目')
    expect(systemContent).toContain('P2条目')

    // P0 应在 P1 之前,P1 应在 P2 之前(按 priority 升序)
    const p0Idx = systemContent.indexOf('P0条目')
    const p1Idx = systemContent.indexOf('P1条目')
    const p2Idx = systemContent.indexOf('P2条目')
    expect(p0Idx).toBeGreaterThan(-1)
    expect(p1Idx).toBeGreaterThan(p0Idx)
    expect(p2Idx).toBeGreaterThan(p1Idx)
  })
})
