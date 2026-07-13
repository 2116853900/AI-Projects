# Tasks

- [x] Task 1: ConfigStore 新增配置字段
  - [x] SubTask 1.1: 在 `electron-main/services/ConfigStore.ts` 的 `DEFAULT_CONFIG` 中添加 `customSystemPrefix: ''` 和 `customPrefixEnabled: false`
  - [x] SubTask 1.2: 在 `initDefaults()` 中为这两个字段补充首次初始化逻辑（与 apiConfig 等字段一致的模式）
  - 验证：`getConfigStore().get('customSystemPrefix')` 返回空字符串，`get('customPrefixEnabled')` 返回 false

- [x] Task 2: LLMService.callLLM 注入逻辑
  - [x] SubTask 2.1: 在 `electron-main/services/LLMService.ts` 顶部导入 `getConfigStore`
  - [x] SubTask 2.2: 在 `callLLM` 方法入口（参数校验之后、实际 API 调用之前），从 ConfigStore 读取 `customPrefixEnabled` 和 `customSystemPrefix`，若启用且非空，在 messages 数组头部 `unshift({ role: 'system', content: customSystemPrefix })`
  - [x] SubTask 2.3: 确保注入是对 messages 副本的修改，不污染调用方传入的原始数组（`messages = [...messages]` 后再 unshift）
  - [x] SubTask 2.4: 添加 logger.debug 记录前缀注入事件（不记录前缀内容本身，只记录长度）
  - 验证：开启前缀后调用 callLLM，日志显示注入；关闭后无注入

- [x] Task 3: SettingsView.vue 新增配置 UI
  - [x] SubTask 3.1: 在 `src/views/SettingsView.vue` 的保存按钮上方新增"自定义系统前缀"区域，包含标题、`n-switch`（绑定 customPrefixEnabled）、`n-input type="textarea"`（绑定 customSystemPrefix）
  - [x] SubTask 3.2: 在 onMounted 加载逻辑中读取 `customSystemPrefix` 和 `customPrefixEnabled`（通过 `window.silly.settings.get`）
  - [x] SubTask 3.3: 在 handleSave 中将这两个字段一并保存（通过 `window.silly.settings.set`）
  - 验证：设置页显示新区域，输入内容并保存后刷新，内容保持

- [x] Task 4: 构建验证
  - [x] SubTask 4.1: 运行 `npm run build` 确认零错误
  - [x] SubTask 4.2: 运行 `npm test` 确认现有测试不受影响
  - 验证：构建和测试均通过

# Task Dependencies
- Task 2 依赖 Task 1（需 ConfigStore 字段先就位）
- Task 3 可与 Task 1/2 并行（前端独立）
- Task 4 依赖 Task 1/2/3 全部完成
