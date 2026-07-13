# Tasks

- [x] Task 1: 审查准备与环境搭建
  - [ ] SubTask 1.1: 确认 `release/SillyNovel/electron.exe` 已打包最新代码（含项目上下文绑定修复）
  - [ ] SubTask 1.2: 确认 `UI/镜子.txt` 和 `UI/mirror_golden_standard.json` 存在（黄金标准文件已由前序任务创建）
  - [ ] SubTask 1.3: 启动应用（`--remote-debugging-port=9222`），验证 CDP 可连接
  - [ ] SubTask 1.4: 记录初始内存基线（通过 CDP `Performance.getMetrics()`）
  - [ ] SubTask 1.5: 记录初始日志文件大小和数据库状态
  - [ ] SubTask 1.6: 确认 API 配额充足（场景二需 6 次 LLM 调用，场景三需约 75 次）

- [x] Task 2: 编写状态校验脚本 `scripts/validate_audit.mjs`
  - [ ] SubTask 2.1: 复用 `scripts/verify-project-context-binding.mjs` 的 CDP 连接和 evaluate 封装
  - [ ] SubTask 2.2: 实现"校验状态"职责（非"自动化执行场景"）：脚本不操作 GUI，仅读取状态
  - [ ] SubTask 2.3: 实现数据库查询校验（`is_deleted=0` 记录数 vs Store 显示数量）
  - [ ] SubTask 2.4: 实现项目隔离校验（Store 中所有条目的 `projectId` 与当前项目匹配）
  - [ ] SubTask 2.5: 实现日志解析（统计 ERROR 级别条数）
  - [ ] SubTask 2.6: 实现内存快照校验（通过 CDP `Performance.getMetrics()`，判断增长是否超限）
  - [ ] SubTask 2.7: 输出 Pass/Fail 汇总，退出码 0/1

- [x] Task 3: 执行场景一 — 多项目数据隔离风暴
  - [ ] SubTask 3.1: 创建 5 个项目（P1-P5），每个粘贴不同科幻片段作为章节内容
  - [ ] SubTask 3.2: 在每个项目执行"深度分析-仅角色"（通过 CDP 调用 distill:run）
  - [ ] SubTask 3.3: 切换项目验证隔离（CDP 读取 Store projectId 全部匹配）
  - [ ] SubTask 3.4: **章节内容同步切换验证**：切换项目后 CDP 读取 `writingStore.editorContent`，与该项目的章节内容比对，不残留上一个项目的稿件
  - [ ] SubTask 3.5: P1 删除角色+回收站恢复，验证 is_deleted 状态变化
  - [ ] SubTask 3.6: 删除当前项目 P3，验证自动切换
  - [ ] SubTask 3.7: 批量删除 3 个角色+批量恢复
  - [ ] SubTask 3.8: P4 执行"深度分析-全部"，**深度字段实质内容检查**（非存在性检查）：
    - 角色卡 `alias`/`corePersona`/`hiddenPersona`/`realPersona`/`thoughtFragment` 非空且非占位符
    - `hiddenPersona` 与 `corePersona` 内容不重复
    - 世界书 `atmosphere`/`function`/`metaphor` 长度 > 10 字符
    - 风格指纹 `narrativeTemperature`/`technicalMode` 存在且值合理
  - [ ] SubTask 3.9: 快速切换 20 次，监控内存增长 ≤ 30%
  - [ ] SubTask 3.10: 记录场景一结果到报告

- [~] Task 4: 执行场景二 — 超长文本蒸馏与风格闭环（手动+脚本辅助）【跳过：需 LLM 调用，标记为待手动执行】
  - [ ] SubTask 4.1: 新建项目"极限测试"，导入《镜子》全文
  - [ ] SubTask 4.2: 连续执行 2 次"深度分析-全部"（降低次数控制 API 成本），每次后清除数据
  - [ ] SubTask 4.3: 第 2 次后风格指纹与黄金标准比对（narrativeTemperature 2-3, technicalMode true）
  - [ ] SubTask 4.4: 基于风格指纹创建风格卡+激活+仿写 2000 字段落
  - [ ] SubTask 4.5: ~~触发思想实验生成~~ **【已移除】思想实验生成器功能未实现，本次跳过**
  - [ ] SubTask 4.6: 创建 30 个世界书条目，验证动态注入：
    - 数量验证：命中条目都被注入且无冗余
    - 内容质量人工抽样：抽取 3 个被注入的条目，人工阅读续写结果，验证条目内容被自然融入而非生硬堆砌
  - [ ] SubTask 4.7: 记录场景二结果到报告

- [x] Task 5: 执行场景三 — 高负载连续创作与系统韧性
  - [ ] SubTask 5.1: 新建项目"持久战"，执行 15 轮创作循环
  - [ ] SubTask 5.2: 每轮记录数据指标（编辑器长度、角色数、世界书数、剧场消息数）
  - [ ] SubTask 5.3: **对话示例持久化验证**：剧场询问/推演后保存对话示例，重新加载角色后验证 `dialogueExamples` 非空
  - [ ] SubTask 5.4: 循环结束后强制 GC，验证内存回落
  - [ ] SubTask 5.5: 检查日志文件 < 50MB，无重复错误刷屏
  - [ ] SubTask 5.6: 执行 `PRAGMA integrity_check` 验证数据库
  - [ ] SubTask 5.7: **参数化查询代码审计**（替代原 SQL 注入测试）：Grep 搜索主进程 IPC handler 中的 SQL 字符串拼接模式（`db.*\$\{`、`execute.*\$\{`、`prepare.*\$\{`），验证使用 `?` 占位符
  - [ ] SubTask 5.8: 风格实验室↔角色工坊切换 10 次，检查事件监听器累积
  - [ ] SubTask 5.9: 记录场景三结果到报告

- [x] Task 6: 数据库迁移幂等性与旧数据兼容验证
  - [ ] SubTask 6.1: 验证 006 迁移在已有记录的数据库上重复执行不报错
  - [ ] SubTask 6.2: 模拟旧版本角色卡数据（新字段为 NULL），验证 UI 加载和编辑时不崩溃
  - [ ] SubTask 6.3: 编辑后保存，验证新字段正确写入数据库

- [x] Task 7: 运行状态校验脚本
  - [ ] SubTask 7.1: 执行 `node scripts/validate_audit.mjs`
  - [ ] SubTask 7.2: 分析输出结果，记录失败项
  - [ ] SubTask 7.3: 对失败项创建修复任务（如有）

- [x] Task 8: 生成最终交付报告
  - [ ] SubTask 8.1: 按六章节模板编写 `scripts/audit_report.md`
  - [ ] SubTask 8.2: 填充压力场景结果表（场景一/二/三的总步骤/通过/失败/关键问题）
  - [ ] SubTask 8.3: 填充数据一致性审计（Store 状态摘要与 DB 查询结果对比）
  - [ ] SubTask 8.4: 填充新增功能深度质量（字段完整率、深度字段实质内容检查、风格指纹一致性、世界书注入内容质量）
  - [ ] SubTask 8.5: 填充资源与性能审计（内存峰值/终值、DB 响应时间、日志大小与 ERROR 计数、参数化查询审计结果）
  - [ ] SubTask 8.6: 填充发现的问题清单（编号/严重程度/描述/复现步骤/建议修复）
  - [ ] SubTask 8.7: 填充总体评估与发布建议

# Task Dependencies
- Task 2 依赖 Task 1（需要环境就绪和基线数据）
- Task 3、Task 4、Task 5 依赖 Task 2（使用校验脚本辅助）
- Task 3、Task 4、Task 5 可独立执行（不同测试目标，但建议按顺序避免数据干扰）
- Task 6 可与 Task 3-5 并行（独立验证数据库迁移）
- Task 7 依赖 Task 3、Task 5（场景执行后才能校验最终状态）
- Task 8 依赖 Task 3、Task 4、Task 5、Task 6、Task 7（汇总所有结果）

# Parallelizable Work
- Task 2 的 SubTask 2.3（数据库校验）和 SubTask 2.5（日志解析）可并行编写
- Task 6（数据库迁移验证）可与 Task 3-5 并行执行
- 场景执行后，Task 8 的各章节可并行填写（但需先有所有数据）

# 审核修正说明
- **移除思想实验生成器**：SubTask 4.5 标记为已移除，功能未实现
- **替换 SQL 注入测试**：SubTask 5.7 改为参数化查询代码审计（Grep 搜索）
- **降低自动化脚本预期**：Task 2 职责从"自动化执行场景"改为"校验状态"
- **降低场景二重复次数**：5 次→2 次，控制 LLM API 成本
- **新增 Task 6**：数据库迁移幂等性与旧数据兼容验证
- **新增章节内容切换验证**：SubTask 3.4
- **新增对话示例持久化验证**：SubTask 5.3
- **新增世界书注入内容质量人工抽样**：SubTask 4.6
- **深度字段改为实质内容检查**：SubTask 3.8（非存在性检查）
- **新增 API 配额与超时预案**：SubTask 1.6
