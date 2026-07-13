# Checklist

## 解析函数对称化

- [x] parseCharacterJson 对所有 14 个深度字段有默认值兜底（非 undefined）
- [x] parseWorldbookJson 对所有 11 个字段有默认值兜底（非 undefined）
- [x] parseCharacterJson 的所有返回路径都经过 normalizeCharacter
- [x] parseWorldbookJson 的所有返回路径都经过 normalizeWorldbook
- [x] 三个解析函数（parseCharacterJson/parseWorldbookJson/parseStyleJson）的清洗严格度对称
- [x] normalizeCharacter 对 dialogueExamples/secrets/sceneSlices/ambiguities 等数组字段做 Array.isArray 检查
- [x] normalizeWorldbook 对 keywords 数组字段做 Array.isArray 检查
- [x] normalizeWorldbook 保持 triggers→keywords 归一化逻辑

## DeepAnalysisPanel 第四层 computed

- [x] 新增 normalizedNarrativeConstraint computed
- [x] normalizedNarrativeConstraint 对 5 个字段做对象化兜底
- [x] UI 预览区显示"叙事约束指纹"区块
- [x] UI 显示 5 个字段（描写精度边界/情感呈现禁区/信息释放节制/对话沉默规则/高潮收束克制）
- [x] 空值字段显示"—"
- [x] 第四层显示与前三层（结构层/作者层）UI 对称

## styleRowToCard 字段默认值

- [x] styleRowToCard 对 sentenceRhythm 填充默认值 ''
- [x] styleRowToCard 对 endingRule 填充默认值 ''
- [x] styleRowToCard 对 dialogueStyle 填充默认值 ''
- [x] styleRowToCard 对 blankRule 填充默认值 ''
- [x] styleRowToCard 对 philosophyExposure 填充默认值 ''
- [x] DB 旧数据读取不会出现 undefined 字段

## ContextWeaver typeof 检查

- [x] buildStructuralStyleSection 入口有 typeof object 检查
- [x] buildAuthorFingerprintSection 入口有 typeof object 检查
- [x] buildStructuralStyleSection 对子字段对象有 typeof 检查
- [x] buildAuthorFingerprintSection 对子字段对象有 typeof 检查
- [x] 非对象类型输入不崩溃

## executeDistill 对称化

- [x] style 分支有显式归一化日志
- [x] 三个分支代码结构对称
- [x] style 分支与 character/worldbuilding 分支处理模式一致

## IPC handler 失败路径完整性

- [x] 所有创建 task 的 IPC handler 失败路径返回 taskId
- [x] ai:analyze-writing 失败路径字段与成功路径对称
- [x] distill:run 失败路径字段与成功路径对称
- [x] style:analyze 失败路径字段与成功路径对称
- [x] theater:send 失败路径字段与成功路径对称

## writing.ts 类型清理

- [x] 定义 ChapterRow 接口
- [x] loadChapters 的 `(r: any)` 替换为 `(r: ChapterRow)`
- [x] 无新增 vue-tsc 错误

## 全项目 any 清理

- [x] preload.ts 残留 any 数量减少
- [x] electron.d.ts 残留 any 数量减少
- [x] main.ts 残留 any 数量减少
- [x] stores/*.ts 残留 any 数量减少
- [x] 无新增 vue-tsc 错误

## 最终验证

- [x] vue-tsc (tsconfig.electron.json) 零错误
- [x] vue-tsc (tsconfig.app.json) 零错误
- [x] vitest 全部通过
- [x] check-preload-sync 通过
