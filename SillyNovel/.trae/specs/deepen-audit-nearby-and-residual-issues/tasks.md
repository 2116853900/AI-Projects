# Tasks

- [x] Task 1: parseCharacterJson 对称化 — 新增 normalizeCharacter 函数，对 14 个深度字段做默认空字符串兜底
  - [x] SubTask 1.1: 在 distill-worker-entry.ts 中新增 normalizeCharacter 函数，对 alias/corePersona/hiddenPersona/realPersona/dialogueExamples/narrativeStyle/appearanceJson/background/secrets/sceneSlices/ambiguities/thoughtFragment/reactionPattern 做类型检查与默认值填充
  - [x] SubTask 1.2: 在 parseCharacterJson 的所有返回路径调用 normalizeCharacter
  - [x] SubTask 1.3: 验证 vue-tsc 零错误

- [x] Task 2: parseWorldbookJson 对称化 — 新增 normalizeWorldbook 函数，对 11 个字段做默认值兜底
  - [x] SubTask 2.1: 在 distill-worker-entry.ts 中新增 normalizeWorldbook 函数，对 title/content/keywords/atmosphere/function/metaphor/civilizationLogic/priority/injectPos/sceneTag/typicalBehavior 做类型检查与默认值填充
  - [x] SubTask 2.2: 在 parseWorldbookJson 的 normalizeWorldbookEntries 函数中调用 normalizeWorldbook（保持 triggers→keywords 归一化）
  - [x] SubTask 2.3: 验证 vue-tsc 零错误

- [x] Task 3: DeepAnalysisPanel 新增 normalizedNarrativeConstraint computed + UI 显示
  - [x] SubTask 3.1: 在 DeepAnalysisPanel.vue 中新增 normalizedNarrativeConstraint computed，对 5 个字段（描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制）做对象化兜底
  - [x] SubTask 3.2: 在风格指纹预览区增加"叙事约束指纹"显示区块（与结构层/作者层对称）
  - [x] SubTask 3.3: 验证 vue-tsc 零错误

- [x] Task 4: styleRowToCard 补全 5 个字符串字段默认值
  - [x] SubTask 4.1: 在 main.ts 的 styleRowToCard 函数中，对 sentenceRhythm/endingRule/dialogueStyle/blankRule/philosophyExposure 补 `?? ''` 默认值
  - [x] SubTask 4.2: 验证 DB 旧数据读取不会出现 undefined 字段
  - [x] SubTask 4.3: 验证 vue-tsc 零错误

- [x] Task 5: ContextWeaver buildStructuralStyleSection/buildAuthorFingerprintSection 增加 typeof 检查
  - [x] SubTask 5.1: 在 buildStructuralStyleSection 入口增加 `typeof structuralStyle !== 'object' || structuralStyle === null` 早返回
  - [x] SubTask 5.2: 在 buildAuthorFingerprintSection 入口增加同样的 typeof 检查
  - [x] SubTask 5.3: 对子字段对象（如 structuralStyle.段落模式）增加 `typeof para === 'object' && para !== null` 检查
  - [x] SubTask 5.4: 验证 vue-tsc 零错误

- [x] Task 6: executeDistill style 分支对称化
  - [x] SubTask 6.1: 在 executeDistill style 分支增加显式归一化日志（与 character/worldbuilding 分支对称）
  - [x] SubTask 6.2: 验证三个分支代码结构对称
  - [x] SubTask 6.3: 验证 vue-tsc 零错误

- [x] Task 7: 审核 IPC handler 失败路径字段完整性
  - [x] SubTask 7.1: 搜索 main.ts 中所有 `return { success: false, error:` 的返回值
  - [x] SubTask 7.2: 对比每个 handler 成功路径与失败路径的字段集，找出不对称的 handler
  - [x] SubTask 7.3: 对关键 handler（ai:analyze-writing/distill:run/style:analyze）补全失败路径缺失字段
  - [x] SubTask 7.4: 验证 vue-tsc 零错误

- [x] Task 8: writing.ts chapters 映射类型清理
  - [x] SubTask 8.1: 在 writing.ts 中定义 ChapterRow 接口（DB 行类型）
  - [x] SubTask 8.2: 将 loadChapters 的 `(r: any)` 替换为 `(r: ChapterRow)`
  - [x] SubTask 8.3: 验证 vue-tsc 零错误

- [x] Task 9: 全项目残留 any 统计与高优先级清理
  - [x] SubTask 9.1: 统计 preload.ts/electron.d.ts/main.ts/stores/*.ts 中的残留 any 数量
  - [x] SubTask 9.2: 清理高优先级 any（DB CRUD 参数、事件 _event、返回值类型）
  - [x] SubTask 9.3: 验证 vue-tsc 零错误

- [x] Task 10: 最终验证
  - [x] SubTask 10.1: vue-tsc (tsconfig.electron.json) 零错误
  - [x] SubTask 10.2: vue-tsc (tsconfig.app.json) 零错误
  - [x] SubTask 10.3: vitest 全部通过
  - [x] SubTask 10.4: check-preload-sync 通过

# Task Dependencies
- [Task 3] 依赖 [Task 1] 和 [Task 2]（normalized* computed 需要解析函数已对称化）
- [Task 10] 依赖 [Task 1]-[Task 9] 全部完成
