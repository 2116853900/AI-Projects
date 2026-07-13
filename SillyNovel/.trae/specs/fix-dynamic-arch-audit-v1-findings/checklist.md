# Checklist

## P0 Critical 修复验证
- [x] DYN-0011：saveCharacter 使用 ON CONFLICT(id) DO UPDATE，不再触发 UNIQUE 冲突
- [x] DYN-0012：character.ts saveCharacter 检查 result.success，失败时 throw + message.error
- [x] DYN-0020：project:import 在原始 filePath 上校验 `..` 模式，path.resolve 后校验白名单
- [x] DYN-0033：restoreFromSnapshot 返回 Promise<boolean>，autoSave 失败时不清除快照

## P1 High 修复验证
- [x] DYN-0001：callStream await 前 currentTaskId 保存到局部变量
- [x] DYN-0009：character:create 7 字段组 INSERT 包裹事务
- [x] DYN-0013：CharacterWorkshop handleEdit 添加未保存确认框
- [x] DYN-0010：DetailPanel enterEdit 添加未保存确认
- [x] DYN-0015：handleNewCharacter 检查编辑状态
- [x] DYN-0017：db:character:list 和 character:load SQL 添加 AND is_deleted = 0
- [x] DYN-0024：worldbookTransform injectStats 读取链路完整
- [x] DYN-0027：ContextWeaver 实际消费 coherence 字段
- [x] DYN-0029：theater 模式 freeCreationInstruction 置空
- [x] DYN-0038：switchChapter 先 setCurrentChapter 再 setEditorContent
- [x] RACE-0001：autoSave 使用 savePromise 串行化
- [x] DYN-0037：autoSave isSaving 锁
- [x] SYNC-0001：deleteCharacter 后 theaterStore.removeCharacterFromActive 调用

## P2 Medium 修复验证
- [x] DYN-0002：truncatedWarning 10 秒自动清空
- [x] DYN-0003：appendToEditor 后立即 scheduleAutoSave
- [x] DYN-0006：章节切换复位 currentTaskId/isGenerating
- [x] DYN-0016：handleSave isSaving 锁
- [x] DYN-0014：DetailPanel 草稿持久化到 localStorage
- [x] DYN-0019：project:import JSON 解析失败返回友好错误
- [x] DYN-0026：trash:restore 后 worldbookStore.loadEntries 刷新
- [x] DYN-0028：createEmptyStyleCard parameters 含 coherence: 5
- [x] DYN-0030：clearMessages 失败 message.error
- [x] DYN-0032：beforeunload 同时清除 snapshot
- [x] DYN-0034：崩溃检测阈值 2000
- [x] DYN-0040：剧场独立 semaphore
- [x] RACE-0002：generateBranches 每分支独立 taskId
- [x] SYNC-0005：loadProject 后 creationStore 清空
- [x] DYN-0008：EditorSurface onChunk 卸载守卫
- [x] DYN-0023：scene.location 不再恒为空
- [x] DYN-0025：触发高亮持续至少 10 秒
- [x] DYN-0036：worker.terminate 在 delete 之前
- [x] SYNC-0002/0003：组件改用 store action
- [x] DYN-0035：autoSave 注释修正为 3 秒（验证已正确）

## P3 Low 修复验证
- [x] DYN-0007：重复续写 message.warning
- [x] DYN-0018：路径前缀校验改为 path.relative
- [x] DYN-0021：import-confirm 调用 diskFullError
- [x] DYN-0022：导出取消按钮禁用
- [x] DYN-0031：theater payload 移除 any
- [x] DYN-0039：Semaphore acquire 前检查 abortSignal
- [x] DYN-0041：Semaphore 重复 release throw
- [x] RACE-0003/0004：SettingsView/StyleLabView isMounted 守卫
- [x] SYNC-0004：CharacterWorkshop 改用 action

## 构建验证
- [x] vue-tsc 类型检查零错误
- [x] tsc electron 类型检查零错误
- [x] vite build 零错误（前端 + 主进程 + Worker 全部成功）

## 数据流铁律回归验证
- [x] 世界书无脑传递：creation.ts/theater.ts 无前端预过滤
- [x] 创作指令隔离：theater 模式 freeCreationInstruction + tempCreationInstructions 均置空
- [x] 软删除一致：无 DELETE FROM，所有查询过滤 is_deleted=0，UPSERT 使用 ON CONFLICT
- [x] 崩溃恢复 5 秒快照：快照正常，恢复失败保留快照，正常退出清除
- [x] 蒸馏回退 result.result：未受影响
