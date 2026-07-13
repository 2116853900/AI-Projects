# OMNIBUS-FINAL-V4 地毯式全覆盖终极审查 Spec

## Why

SillyNovel 即将进入下一个大版本迭代，需要在迭代前进行最后一次、最彻底的质量防线审查。本次审查代号 `OMNIBUS-FINAL-V4`，依据 `UI/SillyNovel 地毯式全覆盖终极审查方案.txt` 行动纲领执行，目标是穷尽式发现所有语法 Bug、逻辑缺陷、架构腐化、安全漏洞、体验断点、性能隐患、可访问性障碍、代码坏味道，将代码库重置到"零已知问题"的清洁基线状态。

上一轮 `urgent-bugfix-and-full-audit-round` 已修复 31 个 Task（7 P0 + 10 High + 13 Medium/Low + 验证），vue-tsc 零错误 + repack 打包成功。本轮在此基础上，以更系统化的十大维度对全部文件进行地毯式覆盖审查，确保无死角。

## What Changes

本次为**纯审查任务**，产出为审查报告 `OMNIBUS-AUDIT-REPORT-v4.md`，不直接修改代码。审查发现的 Critical/High 问题将在审查完成后进入修复流程。

审查严格按方案文档的五个阶段执行：

### 阶段0：自动化扫雷
- 运行 Grep 脚本搜索硬编码颜色/字号/间距/圆角（排除 tokens.css）
- 搜索可能泄漏的事件监听器、定时器、Observer
- IPC 契约一致性检查（preload ↔ electron.d.ts ↔ main）
- Schema 一致性检查（migrations ↔ INSERT/UPDATE 字段）

### 阶段1：逐文件静态诊断（十大维度 × 全部文件）
按模块拆分为 12 个并行审查单元，每个单元覆盖该模块所有文件的 10 个维度：
- 维度0：需求符合度与行为正确性（功能路径完整性、核心数据旅程、档位化适配、异常流程）
- 维度1：类型安全与代码质量（any逃逸、非空断言、类型守卫、死代码、硬编码、重复代码、巨型文件）
- 维度2：错误处理与日志（不暴露技术栈、不静默吞错、JSON.parse 守卫、finally 释放、启动 catch、日志脱敏、崩溃恢复）
- 维度3：安全与输入/输出校验（IPC入参校验、注入防护、路径遍历、配置白名单、敏感数据加密）
- 维度4：性能与资源管理（监听器/定时器/Observer 清理、信号量释放、大文本性能、deep watch）
- 维度5：可访问性（颜色对比度、键盘可访问性、表单标签、aria-label）
- 维度6：UI设计一致性与令牌合规（零硬编码颜色/尺寸、2K适配、三态覆盖）
- 维度7：提示词工程与LLM交互（提示词质量、注入正确性、Token管理）
- 维度8：多模块协同与契约一致性（IPC三端对齐、Store间依赖、迁移脚本一致性）
- 维度9：数据持久化与完整性（事务完整性、唯一约束处理、软删除一致性、导入导出保真度）

### 阶段2：业务链路追踪（7条核心链路）
1. 创作续写链路：ControlPanel → creationStore → buildWeaverInput → IPC → ContextWeaver → LLM → 流式返回 → editorContent
2. 角色生命周期链路：新建(createCharacter IPC + 7默认字段组) → 编辑(selectedFieldGroups保留id/fieldKey) → 保存 → 注入({{char:XX}}展开)
3. 世界书注入链路：worldbookStore全量传递 → ContextWeaver → P0强制注入 + 关键词触发
4. 风格控制链路：ControlsWrapper滑块 → styleStore → buildL3Block → 四层风格指纹完整传递
5. 交互剧场链路：theaterStore → ai:call → 创作指令隔离验证（剧场禁注入滑块提示词）
6. 项目导入导出链路：导出(全表覆盖+事务) → 导入(creation_draft_json/presets/volumes完整)
7. 应用生命周期与崩溃恢复链路：启动(whenReady.catch) → 快照(5秒localStorage) → 崩溃检测 → 恢复弹窗

### 阶段3：跨维度交叉验证
- 类型定义与数据库字段一致性
- 提示词注入与前端控制项对应关系
- IPC契约三端对齐交叉验证
- 软删除一致性全仓扫描（DELETE FROM 零容忍）

### 阶段4：历史债务复查
- 逐项复查所有历史审计报告中的 Medium/Low 问题和"暂缓修复"项
- 重点复查历史包袱清单（character:distill移除、排版AI分段删除、DELETE语句替换、类型重复统一、cohesionDensity=5、档位化）

### 阶段5：汇总去重 + 生成报告
- 合并所有发现，按文件+行号+问题类型去重
- 按严重度分级（Critical/High/Medium/Low）
- 生成 `OMNIBUS-AUDIT-REPORT-v4.md`，包含8个章节
- 每个问题条目包含完整16字段

## Impact

- **Affected specs**: urgent-bugfix-and-full-audit-round（上一轮31个Task修复，本轮验证其有效性）
- **Affected code**: 全部文件（electron-main/ 24+文件、src/ 130+文件、migrations/、配置文件）
- **审查产出**: `OMNIBUS-AUDIT-REPORT-v4.md`（放在项目根目录或 UI/ 目录）

## ADDED Requirements

### Requirement: 地毯式全覆盖审查

The system SHALL 对项目全部文件执行十大维度审查，每个文件至少覆盖6个维度，不允许抽检。

#### Scenario: 文件覆盖完整性

- **WHEN** 审查完成
- **THEN** 覆盖矩阵中所有文件标记为已审查，每个文件至少覆盖6个维度

### Requirement: 数据流铁律验证

The system SHALL 验证5条数据流铁律在代码中的实现：世界书无脑传递+P0强制注入、创作指令隔离（剧场禁注入）、软删除一致（无DELETE FROM）、崩溃恢复（5秒快照+启动弹窗）、蒸馏回退（result.result访问）。

#### Scenario: 软删除零容忍

- **WHEN** 全仓搜索 `DELETE FROM`
- **THEN** 除确认无 is_deleted 列的表（volumes/chat_messages）的合理硬删除外，不得出现任何违规 DELETE FROM 语句

### Requirement: 16字段问题条目规范

The system SHALL 为每个发现的问题生成包含完整16字段的条目（id/severity/file/line/dimension/role/title/story_impact/current_behavior/expected_behavior/trigger/impact/fix_suggested/is_regression/introduced_by/previous_id）。

#### Scenario: 问题可追溯

- **WHEN** 审查报告生成
- **THEN** 每个问题条目包含完整16字段，可追溯修复

## MODIFIED Requirements

### Requirement: 历史包袱清单验证

审查时重点核验6项历史包袱：character:distill IPC移除、排版AI分段删除、DELETE语句替换为软删除、前后端类型重复统一、cohesionDensity默认值=5、档位化（0/2.5/5/7.5/10）完成。

## REMOVED Requirements

无移除项。
