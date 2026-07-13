# Checklist

## P0 阻断级修复验证
- [x] project:delete 在 transaction 中级联软删除 characters/worldbook_entries/style_roles/chapters
- [x] trash:restore 项目恢复时反向级联恢复子表
- [x] before-quit 先 abort 所有 abortControllers 再关闭 DB
- [x] 验证删除项目后角色/世界书/风格卡列表不返回孤儿数据

## P1 错误恢复验证
- [x] safeSend 函数已定义，检查 isDestroyed()
- [x] 所有 event.sender.send 调用替换为 safeSend（约 12 处）
- [x] safeStorage 不可用时 API Key 保存失败返回中文错误，不明文存储
- [x] LLM SSE Reader 用 try/finally 释放（OpenAI + Anthropic 两条路径）

## P1 异步竞态验证
- [x] loadProject 不再重复调用 loadCharacters/loadEntries/loadStyleCards
- [x] deleteCharacter 用过滤后列表设置 currentCharacterId（排除被删除 id）
- [x] deleteEntry 同样修复

## P1 资源泄漏验证
- [x] StyleLabView onUnmounted 清理 fingerprintSaveTimer
- [x] ControlsWrapper onUnmounted 清理 paramSaveTimer
- [x] EditorPane onUnmounted 清理 editSaveTimer
- [x] RightTriggeredBadge 有 onUnmounted 清理 pulseTimer
- [x] worldbook highlightTriggered 用 clearTimeout 单例模式

## P1 架构一致性验证
- [x] character.ts selectedModel 默认值为 'deepseek-chat'
- [x] main.ts 5 处 apiConfig 回退默认 model 为 'deepseek-chat'
- [x] trash:restore 角色恢复用 `id = ? OR id LIKE 'char-wb-?-%'`
- [x] electron.d.ts 同步 preload.ts 签名（7 处）
- [x] db:chapter:get/db:project:get 错误返回 { success: false, error }
- [x] IPC handler 不 throw，统一返回 { success: false, error } 或 [] 或 null

## P1 UI/UX 关键缺陷验证
- [x] router/index.ts 有 beforeEach 守卫检查 isDirty
- [x] AppTitlebar worldbook variant 窗口按钮有 @click 功能
- [x] DistillStrip "拖拽文本到此处"提示已移除

## P2 改进验证
- [x] character:delete 查询角色名带 is_deleted = 0
- [x] chapter:save 存在性检查带 is_deleted = 0
- [x] DeepAnalysisPanel 硬编码颜色改为 design tokens
- [x] WorldbookView onAddKeyword 用 Naive UI dialog 替代 window.prompt
- [x] ChapterTree renameHeading 用 Naive UI dialog 替代 window.prompt
- [x] EditorSurface 移除硬编码示例文本
- [x] TheaterView 移除 onMounted 重复 refreshForProject
- [x] Logger updateLogDir 校验绝对路径
- [x] DistillWorker humanityLevel 从 DistillRequest 读取

## 第 8 轮终审补充验证
- [x] main.ts saveCharacter throw 改为 return { success: false, error }
- [x] main.ts style:list throw 改为 return []
- [x] main.ts db:chapter:list throw 改为 return []
- [x] main.ts db:project:current throw 改为 return null
- [x] main.ts db:chat-history:list throw 改为 return []
- [x] 8 个 button 元素添加 type="button"（TheaterView 2 处 + 6 个 theater 子组件）
- [x] settings.ts loadFromIPC catch 块添加 message.error('加载配置失败')
- [x] settings.ts saveToIPC catch 块添加 message.error('保存设置失败')
- [x] 源码中无 window.prompt 残留（Grep 验证）

## 最终验证
- [x] vue-tsc -b 零错误（退出码 0）
- [x] repack 零错误 + 启动验证通过（121.3s 完成）
- [x] 无回归问题（修复均为防御性/UX 改进，不改变核心逻辑）
