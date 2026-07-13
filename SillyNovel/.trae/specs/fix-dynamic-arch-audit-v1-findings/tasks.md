# Tasks

## P0 Critical 修复（4 项，必须立即完成）

- [x] Task 1: 修复 DYN-0011 saveCharacter UNIQUE 冲突
  - 文件：`electron-main/ipc/db.ts`
  - INSERT 改为 ON CONFLICT(id) DO UPDATE SET is_deleted=0, deleted_at=NULL
  - character_fields 和 character_relations 查询添加 is_deleted=0 过滤
  - 验证：saveCharacter 不再抛 UNIQUE constraint failed

- [x] Task 2: 修复 DYN-0012 character.ts 不检查 result.success
  - 文件：`src/stores/character.ts`
  - saveCharacter 检查 result.success，失败时 throw + message.error
  - 验证：模拟 DB 失败时 UI 显示错误提示

- [x] Task 3: 修复 DYN-0020 project:import 路径遍历校验失效
  - 文件：`electron-main/ipc/project.ts`
  - 在原始 filePath 上校验 `..` 模式
  - 验证：传入 `../malicious.sillynovel` 被拒绝

- [x] Task 4: 修复 DYN-0033 崩溃恢复 autoSave 失败仍清除快照
  - 文件：`src/App.vue`
  - restoreFromSnapshot 返回 Promise<boolean>，autoSave 失败时不清除快照
  - 验证：模拟 autoSave 失败时快照仍存在

## P1 High 修复（9 项）

- [x] Task 5: 修复 DYN-0001 callStream 取消 currentTaskId 覆写
  - 文件：`src/stores/writing.ts`
  - await callStream 前保存 localTaskId，回调使用局部变量
  - 验证：await 期间点击取消，流被正确中止

- [x] Task 6: 修复 DYN-0009 character:create 7 字段组无事务
  - 文件：`electron-main/ipc/character.ts`
  - 用 db.transaction() 包裹角色主表 + 7 字段组 INSERT
  - 验证：模拟第 4 个 INSERT 失败，前 3 个被回滚

- [x] Task 7: 修复 DYN-0013 + DYN-0010 + DYN-0015 编辑未保存确认
  - 文件：`src/views/CharacterWorkshop.vue`、`src/views/characters/DetailPanel.vue`
  - handleEdit/handleNewCharacter/enterEdit 添加未保存确认框
  - 验证：编辑后切换角色/新建角色弹出确认框

- [x] Task 8: 修复 DYN-0017 字段组查询未过滤 is_deleted=0
  - 文件：`electron-main/ipc/db.ts` + `electron-main/ipc/character.ts`
  - db.ts 和 character.ts 中所有 character_fields/character_relations 查询添加 AND is_deleted = 0
  - 验证：软删除字段组后查询不返回

- [x] Task 9: 修复 DYN-0024 注入统计读取链路缺失
  - 文件：`electron-main/services/transform/worldbookTransform.ts` + `electron-main/ipc/db.ts` + `electron-main/ipc/worldbook.ts`
  - rowToWorldbookEntry 添加 injectStats 读取
  - SQL 查询添加 worldbook_inject_stats 子查询聚合
  - 验证：InjectChart 组件能显示统计数据

- [x] Task 10: 修复 DYN-0027 coherence 字段未使用
  - 文件：`electron-main/services/ContextWeaver.ts` + `electron-main/ipc/ai.ts` + `electron-main/services/LLMService.ts` + `electron-main/types/api.ts`
  - ContextWeaver 注入连贯性指令，ai.ts 计算 presencePenaltyOffset
  - LLMService 应用偏移到 presence_penalty
  - 验证：调整 coherence 滑块，LLM 输出连贯性变化

- [x] Task 11: 修复 DYN-0029 剧场 freeCreationInstruction 未隔离
  - 文件：`electron-main/ipc/theater.ts`
  - theater 模式下 freeCreationInstruction = undefined
  - 验证：剧场模式下 L2 不含 freeCreationInstruction

- [x] Task 12: 修复 DYN-0038 + RACE-0001 + DYN-0037 autoSave 竞态与无锁
  - 文件：`src/stores/writing.ts`
  - 引入 savePromise 串行化 + isSaving 锁
  - switchChapter 先 setCurrentChapter 再 setEditorContent，切换前 await autoSave()
  - 验证：并发触发 autoSave 不覆盖；快速切换章节不污染

- [x] Task 13: 修复 SYNC-0001 删除角色后剧场残留幽灵角色
  - 文件：`src/stores/character.ts` + `src/stores/theater.ts`
  - deleteCharacter 后调用 theaterStore.removeCharacterFromActive(id)
  - theater.ts 新增 removeCharacterFromActive action
  - 验证：删除角色后剧场 activeCharacters 自动移除

## P2 Medium 修复（19 项）

- [x] Task 14: 修复 DYN-0002 truncatedWarning 10 秒自动清空
  - 文件：`src/stores/writing.ts`
  - 添加 truncatedWarningTimer，10 秒后清空

- [x] Task 15: 修复 DYN-0003 appendToEditor 后未立即保存
  - 文件：`src/stores/creation.ts` + `src/stores/writing.ts`
  - appendToEditor/insertBranch/replacePolishOriginal/appendPolishResult 后调用 scheduleAutoSave()

- [x] Task 16: 修复 DYN-0006 章节切换 currentTaskId/isGenerating 残留
  - 文件：`src/stores/writing.ts`
  - switchChapter 中 currentTaskId.value = null, isGenerating.value = false

- [x] Task 17: 修复 DYN-0016 + DYN-0014 handleSave isSaving 锁 + 草稿持久化
  - 文件：`src/views/CharacterWorkshop.vue` + `src/views/characters/DetailPanel.vue` + `src/views/characters/DetailFooter.vue`
  - handleSave isSaving 锁，DetailPanel 草稿 3 秒保存到 localStorage

- [x] Task 18: 修复 DYN-0019 project:import JSON 解析错误不友好
  - 文件：`electron-main/ipc/project.ts`
  - catch 块添加 SyntaxError 判断，返回友好错误

- [x] Task 19: 修复 DYN-0026 回收站恢复后 worldbookStore 不刷新
  - 文件：`src/views/SettingsView.vue`
  - 恢复成功后调用 worldbookStore.loadEntries(currentProjectId)

- [x] Task 20: 修复 DYN-0028 新建风格卡缺 coherence
  - 文件：`src/stores/style.ts`
  - createEmptyStyleCard parameters 添加 coherence: 5

- [x] Task 21: 修复 DYN-0030 clearMessages 失败无反馈
  - 文件：`src/stores/theater.ts`
  - clearMessages 失败时 message.error('清空历史失败，请重试')

- [x] Task 22: 修复 DYN-0032 正常退出未清除 snapshot
  - 文件：`src/App.vue`
  - beforeunload 同时调用 clearCrashRecoverySnapshot()

- [x] Task 23: 修复 DYN-0034 启动 5 秒内崩溃无法恢复
  - 文件：`src/App.vue`
  - 崩溃检测阈值从 5000 改为 2000

- [x] Task 24: 修复 DYN-0040 剧场与续写共享 semaphore
  - 文件：`electron-main/ipc/ai.ts` + `electron-main/ipc/theater.ts` + `electron-main/ipc/types.ts` + `electron-main/main.ts`
  - 新建 theaterSemaphore = new Semaphore(2) 独立给 theater:send

- [x] Task 25: 修复 RACE-0002 generateBranches 3 分支覆盖同一 taskId
  - 文件：`src/stores/writing.ts`
  - 每个分支独立 taskId，存入 branchTaskIds 数组

- [x] Task 26: 修复 SYNC-0005 loadProject 后 creationStore 残留
  - 文件：`src/stores/writing.ts`
  - loadProject 后调用 creationStore.loadDraft(projectId)

- [x] Task 27: 修复 DYN-0008 onChunk 卸载期间丢失
  - 文件：`src/views/writer/EditorSurface.vue`
  - 添加 isMounted ref + chunkBuffer，重新挂载时 flush

- [x] Task 28: 修复 DYN-0023 scene.location 恒为空
  - 文件：`src/stores/creation.ts`
  - 新增 sceneLocation ref + setSceneLocation action

- [x] Task 29: 修复 DYN-0025 触发高亮 2 秒消失
  - 文件：`src/stores/worldbook.ts`
  - 高亮持续时间从 2000 改为 10000

- [x] Task 30: 修复 DYN-0036 worker.terminate 顺序
  - 文件：`electron-main/ipc/distill-deep.ts`
  - 调整顺序：先 worker.terminate()（try-catch 包裹）再 activeDistillers.delete()

- [x] Task 31: 修复 SYNC-0002 + SYNC-0003 组件直接赋值 store state
  - 文件：`src/views/TheaterView.vue` + `src/views/StyleLabView.vue` + `src/views/style-lab/ControlsWrapper.vue` + `src/views/style-lab/StyleListWrapper.vue` + `src/stores/theater.ts` + `src/stores/style.ts`
  - 改为调用 store action（toggleActiveCharacter/setCurrentStyleId/clearMessages）

- [x] Task 32: 修复 DYN-0035 autoSave 注释错误
  - 文件：`src/stores/writing.ts`
  - 验证后确认注释已正确标注为"3 秒"，无需修改

## P3 Low 修复（18 项）

- [x] Task 33: 修复 DYN-0007 重复续写无反馈
  - 文件：`src/stores/writing.ts`
  - continueGuard 拦截时 message.warning('正在生成中，请稍候')

- [x] Task 34: 修复 DYN-0018 路径前缀混淆
  - 文件：`electron-main/ipc/project.ts`
  - startsWith 白名单改为 path.relative 校验

- [x] Task 35: 修复 DYN-0021 diskFullError 未调用
  - 文件：`electron-main/ipc/project.ts`
  - import-confirm catch 块调用 diskFullError(err)

- [x] Task 36: 修复 DYN-0022 导出取消按钮未禁用
  - 文件：`src/views/SettingsView.vue`
  - 导出模态框 :mask-closable="!exportingProject"，取消按钮 :disabled="exportingProject"
  - confirmExportProject 添加重入保护

- [x] Task 37: 修复 DYN-0031 theater payload any 类型
  - 文件：`electron-main/ipc/theater.ts`
  - tempCreationInstructions?: any 改为 TempCreationInstructions

- [x] Task 38: 修复 DYN-0039 semaphore 等待取消浪费名额
  - 文件：`electron-main/services/Semaphore.ts`
  - acquire 开头检查 abortSignal.aborted

- [x] Task 39: 修复 DYN-0041 semaphore 下溢 warn 不抛错
  - 文件：`electron-main/services/Semaphore.ts`
  - 重复 release 改为 throw new Error

- [x] Task 40: 修复 RACE-0003 + RACE-0004 await 卸载无 isMounted 守卫
  - 文件：`src/views/SettingsView.vue` + `src/views/StyleLabView.vue`
  - 添加 isMounted ref，await 后检查 isMounted 再更新 UI

- [x] Task 41: 修复 SYNC-0004 组件直接赋值 store state
  - 文件：`src/views/CharacterWorkshop.vue` + `src/stores/character.ts`
  - 改为调用 characterStore.setCurrentCharacterId(id) action

## 验证任务

- [x] Task 42: vue-tsc 类型检查零错误
  - vue-tsc --noEmit: exit code 0 ✅

- [x] Task 43: tsc electron 类型检查零错误
  - tsc --noEmit -p tsconfig.electron.json: exit code 0 ✅

- [x] Task 44: vite build 零错误
  - 前端：✓ built in 11.81s
  - 主进程：✓ built in 1.72s
  - Worker：✓ built in 50ms

# Task Dependencies

## P0 必须最先完成
- Task 1-4 独立，可并行

## P1 依赖 P0
- Task 5-13 大部分独立，可并行
- Task 12（autoSave 锁）影响 Task 15、Task 16，建议先完成
- Task 13 依赖 Task 8（is_deleted 过滤）

## P2 依赖 P1
- Task 14-32 大部分独立
- Task 17 依赖 Task 7（编辑确认）
- Task 26 依赖 Task 12（loadProject 与 autoSave 相关）

## P3 可与 P2 并行
- Task 33-41 独立小修复

## 验证最后
- Task 42-44 依赖所有修复完成
