# SillyNovel 后端阶段 1 CDP 自动化测试报告

测试时间: 2026-07-06T04:48:51.687Z
CDP 端口: 9222

## 1. CDP 连接
- [x] CDP 端口可用,找到 2 个 target
  - page: SillyNovel
  - page: DevTools

- [x] 找到 SillyNovel 页面: http://localhost:5173/writer

## 2. CDP WebSocket 连接
- [x] WebSocket 已连接

## 3. typeof window.silly.* API 检查
- [x] window.silly: object (期望: object)
- [x] window.silly.ai: object (期望: object)
- [x] window.silly.ai.call: function (期望: function)
- [x] window.silly.ai.callStream: function (期望: function)
- [x] window.silly.ai.cancel: function (期望: function)
- [x] window.silly.weaver: object (期望: object)
- [x] window.silly.weaver.build: function (期望: function)

## 4. window.silly.weaver.build 测试
- [x] weaver.build 调用成功
  - 返回字段: messages, triggeredEntries, estimatedTokens, metadata
  - messages 是数组: true, 长度: 2
  - messages roles: system, user
  - triggeredEntries 是数组: true, 长度: 1
  - estimatedTokens: 326
  - system 消息前 200 字: 你是一位专业的小说创作助手,请根据用户指令和上下文进行创作。保持叙事连贯性,尊重角色设定,输出高质量的小说内容。

月光洒在窗台上,映出斑驳的影子。

【林晚秋 - 人设】
林晚秋,28岁,小说家,性格冷静内敛

【林晚秋 - 叙事风格】
描写细腻,善用比喻

请以自然的人类写作风格输出。要求:1) 避免使用'然而'、'总之'、'不仅如此'等连接词开头;2) 句式长短交替;3) 不使用万能开头如'
  - user 消息前 300 字: 场景:第一章 测试 - 书房;在场角色:林晚秋;模式:ask

夜晚的月光下,测试 林晚秋,28岁,小说家,性格冷静内敛
描写细腻,善用比喻 占位符替换
- [x] 返回结构符合 spec { messages, triggeredEntries, estimatedTokens }
- [x] 占位符 {{char:林晚秋}} 已替换
- [x] 世界书触发(输入含"夜晚"和"月光"关键词)

## 5. 错误 API Key 场景测试
- [x] 已设置错误 API Key 用于测试
- ai.call 返回: {"success":false,"error":"API 密钥无效,请在设置中检查配置","taskId":"af8fc85d-57fa-4cb7-9299-dda15a5f6f5c"}
- [x] 错误 API Key 返回 "API 密钥无效" 提示
- [x] taskId 已生成: af8fc85d-57fa-4cb7-9299-dda15a5f6f5c

## 6. ai_tasks 表验证
- [x] ai_tasks 表可查询,最近 3 条记录:
  1. id=af8fc85d..., type=continue-write, status=failed, started=2026-07-06T04:48:51.756Z, completed=2026-07-06T04:48:52.062Z, error=API 密钥无效,请在设置中检查配置
  2. id=3bc747cf..., type=continue-write, status=failed, started=2026-07-06T04:45:12.120Z, completed=2026-07-06T04:45:12.130Z, error=API 密钥未配置,请在设置中添加
  3. id=3fb8f6da..., type=continue-write, status=failed, started=2026-07-06T04:40:33.182Z, completed=2026-07-06T04:40:33.189Z, error=Cannot read properties of undefined (reading 'join')
- [x] 存在 status='failed' 的任务(对应错误 API Key 调用)

## 7. Semaphore 并发控制
- [x] Semaphore 已在主进程初始化(日志: "Semaphore created with max=3")
- [~] 同时 8 个 ai.call 的并发测试需真实 API Key,这里仅验证 Semaphore 已创建

## 8. 日志文件验证
- [x] 日志目录: C:\Users\heor\AppData\Roaming\sillynovel\logs
- [x] 日志文件存在: C:\Users\heor\AppData\Roaming\sillynovel\logs\2026-07-06.log
- [x] 日志大小: 20228 字符
- [x] 含 [ai] 模块日志
- [x] 含 [weaver] 模块日志
- [x] 含 [semaphore] 模块日志

  最近 15 条日志:
  [12:48:51.759][DEBUG][ai] Semaphore acquired, current=1, waiting=0
  [12:48:51.760][INFO][weaver] 开始编织上下文:project=test-project, chapter=test-chapter
  [12:48:51.761][DEBUG][weaver] 触发世界书条目数:0/0
  [12:48:51.762][INFO][weaver] 上下文编织完成:system=99t, user=24t, total=123t, 耗时=2ms
  [12:48:51.764][INFO][ai] callLLM start, model=deepseek-chat, stream=false
  [12:48:51.765][DEBUG][ai] L2 perturbed: temperature=1.1, top_p=0.88
  [12:48:52.060][ERROR][ai] ai:call failed, taskId=af8fc85d-57fa-4cb7-9299-dda15a5f6f5c, duration=304ms, error=API 密钥无效,请在设置中检查配置
  Error: API 密钥无效,请在设置中检查配置
      at LLMService.callAPISync (file:///C:/Users/heor/Documents/AI/SillyNovel/dist-electron/main.js:451:17)
      at process.processTicksAndRejections (node:internal/process/task_queues:95:5)
      at async file:///C:/Users/heor/Documents/AI/SillyNovel/dist-electron/main.js:2802:20
      at async WebContents.<anonymous> (node:electron/js2c/browser_init:2:83724)
  [12:48:52.062][DEBUG][ai] Task updated: id=af8fc85d-57fa-4cb7-9299-dda15a5f6f5c, status=failed
  [12:48:52.063][DEBUG][semaphore] release, current=0/3, waiting=0
  [12:48:52.067][DEBUG][ipc] db:query SELECT id, type, status, started_at, completed_at, error FROM ai_tasks ORDER BY started_at DESC LIMIT 5

## 9. 网络隔离验证
- [x] 渲染进程有 fetch API(用于其他用途): true
- [x] 渲染进程直接调用 LLM API 次数: 0 (期望 0,网络隔离)
- [x] window 中 LLM/OpenAI 相关全局变量: 0 个 (期望 0)
- [x] 网络隔离: LLM 请求由主进程代理

## 10. Electron 窗口与 Vue UI 验证
- [x] URL: http://localhost:5173/writer
- [x] 标题: SillyNovel
- [x] Vue 应用挂载点 #app: true
- [x] body 子元素数量: 2
- [x] 文档状态: complete
- [x] Vue UI 已加载

## 测试总结

- 通过 [x]: 36
- 失败 [ ]: 0
- 跳过 [~]: 1
- 总计: 37

✅ 阶段 1 CDP 自动化测试全部通过