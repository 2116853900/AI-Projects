# Checklist

## 阶段0：自动化扫雷完成验证

- [x] 硬编码颜色搜索完成（排除 tokens.css/svg/currentColor）
- [x] 硬编码字号搜索完成
- [x] 硬编码间距搜索完成（排除 0px/1px）
- [x] 硬编码圆角搜索完成
- [x] 事件监听器泄漏搜索完成
- [x] 定时器泄漏搜索完成
- [x] Observer 泄漏搜索完成
- [x] DELETE FROM 全仓搜索完成（软删除零容忍验证）
- [x] 硬编码数值判断搜索完成（=== 8 / !== 5 等，档位化适配验证）
- [x] any 类型使用搜索完成
- [x] Promise .catch 缺失搜索完成
- [x] 热点问题地图已汇总

## 阶段1：逐文件静态诊断完成验证（12 个模块）

- [x] 后端 IPC 层审查完成（project/db/character/worldbook/style/creation/theater/settings/log-trash/distill/helpers/ipc-utils）
- [x] 后端核心服务审查完成（ContextWeaver/DatabaseService/ConfigStore/Logger/Semaphore/dynamicTimeout/errorMapping/main/preload）
- [x] 后端 Worker + 迁移脚本审查完成（distill-worker-entry/workers/migrations 001-013）
- [x] 前端 Store 层审查完成（writing/character/worldbook/style/creation/theater/settings）
- [x] 角色工坊模块审查完成（CharacterWorkshop/DetailPanel/CharacterToolbar/CharacterCard）
- [x] 世界书模块审查完成（WorldbookView/KeywordChips/子组件）
- [x] 风格实验室模块审查完成（StyleLabView/ControlsWrapper/StyleListWrapper）
- [x] 创作模块审查完成（CreationView/WritingPanel/ContinuePanel/RewritePanel/ControlPanel/OutputArea）
- [x] 写作编辑器模块审查完成（WriterView/EditorSurface/FloatingToolbar/BranchPanel/ChapterTree/ContextPanel/DeepAnalysisPanel/EditorTabs/PolishComparePanel/WritingSuggestionsPanel/FontSettingsPopover）
- [x] 交互剧场模块审查完成（TheaterView 及子组件）
- [x] 设置与其他模块审查完成（SettingsView/App.vue/router/providers/AppRail/AppStatusBar）
- [x] 类型定义与工具审查完成（electron.d.ts/utils）

### 每个模块的十大维度覆盖验证

- [x] 维度0：需求符合度与行为正确性已检查
- [x] 维度1：类型安全与代码质量已检查
- [x] 维度2：错误处理与日志已检查
- [x] 维度3：安全与输入/输出校验已检查
- [x] 维度4：性能与资源管理已检查
- [x] 维度5：可访问性已检查
- [x] 维度6：UI设计一致性与令牌合规已检查
- [x] 维度7：提示词工程与LLM交互已检查
- [x] 维度8：多模块协同与契约一致性已检查
- [x] 维度9：数据持久化与完整性已检查

## 阶段2：业务链路追踪完成验证（7 条链路）

- [x] 创作续写链路追踪完成（6滑块值全旅程无丢失）
- [x] 角色生命周期链路追踪完成（14项深度字段完整 + selectedFieldGroups保留id/fieldKey）
- [x] 世界书注入链路追踪完成（全量传递 + P0强制注入）
- [x] 风格控制链路追踪完成（9个StyleFingerprint字段含emotionalResonance完整传递）
- [x] 交互剧场链路追踪完成（创作指令隔离验证通过）
- [x] 项目导入导出链路追踪完成（creation_draft_json/presets/volumes完整）
- [x] 应用生命周期与崩溃恢复链路追踪完成（5要素完整）

## 阶段3：跨维度交叉验证完成验证

- [x] 类型定义与数据库字段一致性验证完成
- [x] 提示词注入与前端控制项对应关系验证完成
- [x] IPC契约三端对齐交叉验证完成
- [x] 软删除一致性全仓扫描完成（DELETE FROM 零容忍）
- [x] 历史包袱清单6项交叉验证完成

## 阶段4：历史债务复查完成验证

- [x] urgent-bugfix-and-full-audit-round 31个Task修复复查完成
- [x] audit-gap-coverage-round 14个Task修复复查完成
- [x] 其他历史审计报告 Medium/Low 问题复查完成
- [x] 历史遗留问题状态已更新

## 阶段5：汇总报告完成验证

- [x] 所有问题按文件+行号+问题类型去重完成
- [x] 所有问题按严重度分级完成（Critical/High/Medium/Low）
- [x] 每个问题条目包含完整16字段
- [x] OMNIBUS-AUDIT-REPORT-v4.md 已生成
- [x] 报告包含8个章节（执行摘要/Critical/High/Medium-Low/链路健康度/架构整洁度/历史遗留/附录）
- [x] 覆盖矩阵已生成（文件×维度）
- [x] 最终声明已签署

## 完成标准七项要求验证

- [x] 1. 所有文件在覆盖矩阵中标记为已审查且至少覆盖6个维度
- [x] 2. 所有历史包袱清单项均已验证
- [x] 3. 7条核心链路已完成追踪
- [x] 4. 所有自动化脚本已运行
- [x] 5. 所有问题条目包含完整16字段
- [x] 6. 最终报告生成完整
- [x] 7. 审查者在报告末尾签署最终声明

## 数据流铁律验证

- [x] 世界书无脑传递：前端 worldbookStore 传全部条目给 ContextWeaver（无预过滤）
- [x] P0强制注入：P0宪法层条目不受关键词触发影响
- [x] 创作指令隔离：6滑块提示词块只在创作/续写/仿写注入，剧场绝对不包含
- [x] 软删除一致：无违规 DELETE FROM（volumes/chat_messages 无 is_deleted 列的合理硬删除除外）
- [x] 崩溃恢复：编辑器内容每5秒快照到 localStorage，启动弹窗恢复
- [x] 蒸馏回退：Worker失败时回退逻辑访问 result.result 而非 result
