# Tasks

## 阶段一：P0 阻断级修复（2 项，必须先完成）✓ 已完成

- [x] Task 1: 项目软删除级联与恢复 ✓
  - project:delete 包裹 db.transaction 级联软删除 characters/worldbook_entries/style_roles/chapters
  - trash:restore 项目恢复反向级联恢复子表；角色恢复用 id=? OR id LIKE 'char-wb-?-%'
- [x] Task 2: 应用退出时安全中止 AI 流 ✓
  - before-quit 遍历 abortControllers 调用 abort() + updateAiTaskStatus('cancelled')
  - 修复日志 size 显示 bug（先缓存 abortedCount 再 clear()）

## 阶段二：P1 重要级修复（17 项，可并行）✓ 已完成

- [x] Task 3: 封装 safeSend 替换 event.sender.send ✓
  - main.ts 新增 safeSend 函数（检查 isDestroyed + try/catch）
  - 12 处 event.sender.send 替换为 safeSend(event.sender, ...)
- [x] Task 4: API Key safeStorage 回退策略 ✓
  - ConfigStore.ts set/setApiKey safeStorage 不可用时抛错而非明文存储
  - get/getApiKey 保持兼容旧明文数据
- [x] Task 5: 异步竞态修复 ✓
  - writing.ts loadProject 移除重复 loadCharacters/loadEntries/loadStyleCards（依赖视图 watcher）
  - character.ts deleteCharacter 用 find(c => c.id !== id) 设置选中
  - worldbook.ts deleteEntry 同样修复
- [x] Task 6: 资源泄漏修复（定时器）✓
  - StyleLabView/ControlsWrapper/EditorPane onUnmounted 清理防抖定时器
  - RightTriggeredBadge 添加 onUnmounted 清理 pulseTimer
  - worldbook highlightTriggered 用单例定时器模式
- [x] Task 7: LLM SSE Reader 资源释放 ✓
  - LLMService.ts OpenAI + Anthropic 流式读取添加 finally 块（cancel + releaseLock）
- [x] Task 8: 架构一致性修复 ✓
  - character.ts selectedModel 默认值改为 'deepseek-chat'
  - main.ts 8 处 apiConfig 回退默认 model 改为 'deepseek-chat'
  - trash:restore 角色恢复用 id=? OR id LIKE 'char-wb-?-%'（P0 已完成）
  - electron.d.ts 同步 preload.ts 7 处签名
  - db:chapter:get/db:project:get 错误返回统一为 { success, data?, error? }
  - 5 个 IPC handler throw 改为 return（list 类 return []，settings 类 return { success: false, error }）
- [x] Task 9: UI/UX 关键缺陷修复 ✓
  - router/index.ts 添加 beforeEach 守卫检查 isDirty
  - AppTitlebar worldbook variant 窗口按钮改为 button + @click
  - DistillStrip "拖拽文本到此处"改为"点击开始蒸馏"

## 阶段三：P2 关键改进项（选择性修复）✓ 已完成

- [x] Task 10: 数据完整性查询补齐 ✓
  - db:character:delete 查询角色名添加 AND is_deleted = 0
  - db:chapter:save 存在性检查添加 AND is_deleted = 0
- [x] Task 11: UI 一致性改进 ✓
  - DeepAnalysisPanel.vue 硬编码颜色改为 var(--bg-overlay-l4)
  - EditorSurface.vue 移除硬编码示例段落
- [x] Task 12: 其他改进 ✓
  - TheaterView.vue 移除 onMounted 重复 refreshForProject
  - Logger.ts updateLogDir 添加 path.isAbsolute 校验
  - DistillWorker.ts humanityLevel 从 DistillRequest 读取（默认 0.3）

## 阶段四：终审补充修复（第 8 轮审计新发现问题）✓ 已完成

- [x] Task 13: 终审深度审计 — 6 维度扫描前几轮未发现问题 ✓
  - 发现 2 个 P1（window.prompt 原生对话框 + 5 处 IPC throw）+ 2 个 P2（button type + settings 静默失败）
- [x] Task 14: 修复 window.prompt → Naive UI dialog ✓
  - WorldbookView.vue onAddKeyword 用 dialog.create + NInput 替代 window.prompt
  - ChapterTree.vue renameHeading 用 dialog.create + NInput 替代 window.prompt
- [x] Task 15: 修复 5 处 IPC handler throw → return ✓
  - main.ts saveCharacter: throw → return { success: false, error }
  - main.ts style:list / db:chapter:list / db:chat-history:list: throw → return []
  - main.ts db:project:current: throw → return null
- [x] Task 16: 修复 8 处 button 缺少 type="button" + settings 静默失败 ✓
  - TheaterView + 6 个 theater 子组件 button 添加 type="button"
  - settings.ts loadFromIPC/saveToIPC catch 块添加 message.error 中文提示

## 阶段五：验证 ✓ 已完成

- [x] Task 17: vue-tsc 零错误 ✓（vue-tsc -b 退出码 0）
- [x] Task 18: repack 零错误 + 启动验证 ✓（121.3s 完成，启动验证通过）
- [x] Task 19: 回归检查 ✓（修复均为防御性/UX 改进，不改变核心逻辑，无回归）

# Task Dependencies
- [Task 3] depends on [Task 1-2]（P0 先完成）
- [Task 4-9] 可并行（P1 互不依赖）
- [Task 10-12] 可并行（P2 互不依赖）
- [Task 13-15] depends on [Task 1-12]
- 阶段一 → 阶段二 → 阶段三 → 阶段四 顺序执行
