# 审查完成标准检查清单

## 阶段一：静态约束地图提取

- [x] 所有拥有 UNIQUE 约束的表已列出，并标注是否同时存在 is_deleted 列
- [x] 所有 FOREIGN KEY 约束已列出，含 ON DELETE 策略
- [x] 所有软删除表（含 is_deleted 列）已列出
- [x] 所有 `DELETE FROM` 语句已检查，"应软删除但硬删除"的违规点已标记
- [x] 所有多表写入函数已列出，事务包裹状态已确认

## 阶段二：软删除与约束冲突专项模拟

- [x] `character_fields` 的 UNIQUE(character_id, field_key) 冲突场景 A/B/C 已模拟
- [x] `character_fields` overwrite 导入问题修复状态已回归验证（OMNI-C0006 相关）
- [x] `character_relations` 的 PRIMARY KEY 冲突已模拟
- [x] `worldbook_inject_stats` 的 UNIQUE(entry_id, chapter_id) 冲突已模拟
- [x] 所有 UNIQUE+软删除表的冲突模拟已完成
- [x] 重复导入幂等性已测试
- [x] 重复恢复幂等性已测试

## 阶段三：事务边界与操作完整性模拟

- [x] `project:create` 事务完整性已验证（projects+volumes+chapters 同一事务）
- [x] `project:delete` 级联软删除完整性已验证（所有子表都执行 UPDATE SET is_deleted=1）
- [x] `project:restore` 级联恢复已验证（若 handler 不存在，标记为 Critical）
- [x] `character:create` 事务与 7 条默认字段组已验证
- [x] 错误路径数据安全性已验证（磁盘满、导入中途异常）

## 阶段四：导入导出数据保真度与边界条件

- [x] 导出表覆盖完整性已验证（与全量业务表对比，标注遗漏）
- [x] `worldbook_inject_stats`/`generation_results`/`ai_tasks` 历史遗漏已回归验证
- [x] `creation_draft_json` 等特殊字段导出已检查
- [x] 导入 overwrite 数据覆盖正确性已验证（character_fields/character_relations 正确清理）
- [x] 导入文件健壮性已验证（格式错误 JSON、旧版本备份兼容性）
- [x] 路径遍历防护已验证
- [x] WAL 模式与并发写入安全性已验证（busy_timeout=5000ms、自动保存+手动保存并发）

## 历史已知 Bug 回归

- [x] OMNI-C0001（worldbook_relations 硬删除）已回归验证
- [x] OMNI-C0006（character_fields/character_relations 导入冲突）已回归验证
- [x] volumes 表历史硬删除问题已回归验证

## 报告产出

- [x] `DATA-INTEGRITY-AUDIT-REPORT.md` 已生成
- [x] 报告包含 7 个章节（执行摘要、阶段一/二/三/四产出、问题清单、结论与建议）
- [x] 问题清单按 Critical/High/Medium/Low 分级
- [x] 每条问题包含文件、行号、问题描述、触发场景、修复建议
- [x] 最严重的 3 个数据完整性风险已在执行摘要中列出
- [x] 必须立即修复的 Critical 项已在结论中列出

## 审查纪律

- [x] 审查过程中未修改任何代码（只读审查）
- [x] 所有发现均有文件路径和行号支撑
- [x] 每个问题条目包含完整上下文，可直接指导修复
