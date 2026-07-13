# Checklist

## SubTask 1.1 - IPC 处理器审计
- [x] 96 个 ipcMain.handle 全部通过 withErrorHandler 包裹 try-catch
- [x] ai:call 入参校验失败返回 taskId: ''
- [x] ai:call-stream 入参校验失败返回 taskId: ''
- [x] withErrorHandler 返回统一 { success, error, code } 格式
- [ ] 错误消息不暴露技术栈（51 处 error: `...${msg}` 模式需复核）
- [x] diskFullError 检测 ENOSPC 并返回中文提示
- [x] safeSend 防止渲染进程销毁时抛错

## SubTask 1.2 - Services 代码质量
- [x] ContextWeaver 防御性检查完整（input 为空兜底、字段类型校验）
- [x] LLMService mapError 错误映射表覆盖 401/403/404/429/5xx
- [x] LLMService applyL2Perturbation L2 扰动实现
- [x] AiPolisher 三策略实现（稀释连接词/拆分长句/移除模板开头）
- [x] DatabaseService WAL 模式 + busy_timeout + foreign_keys
- [x] ConfigStore safeStorage 加密 apiKey
- [x] Logger sanitize 过滤 sk-xxx 和 Bearer token
- [x] Semaphore FIFO 队列 + 幂等释放
- [x] apiService cloud=6/local=10 并发限制
- [x] jsonUtils extractJson 5 步容错解析
- [ ] characterTransform any 类型使用（characterCardToRow/characterRowToCard）
- [ ] EvaluateService any 类型滥用

## SubTask 1.3 - Workers R-08 红线
- [x] distill-worker-entry.ts 无 Electron/DB/Logger 导入
- [x] distill-worker-entry.ts 使用 console 替代 Logger
- [x] isCharacterResult 判别字段正确（'name' in first && !('title' in first)）
- [x] isWorldbookResult 判别字段正确（'title' in first）
- [x] isStyleResult 判别字段正确（'styleFingerprint' in r || 'sentenceRhythm' in r）
- [x] isPresetResult 判别字段正确（'name' in first && 'controlItems' in first && !('title' in first)）
- [x] 类型守卫对 r[0] 做 null/typeof 检查
- [x] DistillWorker.ts 错误中文化映射

## SubTask 1.4 - Prompts 与 dynamicTimeout
- [x] deep-character-extract.ts 15 字段定义完整
- [x] deep-character-extract.ts 白冰/罗罗 few-shot 示例
- [x] deep-character-extract.ts 强制要求清单（按 role 区分字段要求）
- [x] deep-worldbuilding-extract.ts 11 字段 + P0/P1/P2 三层 few-shot 示例
- [x] deep-style-extract.ts 四层风格指纹 26 字段 + 《镜子》few-shot 示例
- [x] deep-preset-extract.ts 3 字段 + 12 控制项（无 few-shot 示例 — Low 级问题）
- [ ] dynamicTimeout.ts 公式符合规格（30s + 每500字10s + 每4096 tokens 30s，本地3x，上限600s）
  - 已发现 Critical: 代码使用 120s/4096 tokens 和 720s 上限，与规格 30s/4096 tokens 和 600s 上限不符

## SubTask 1.5 - MigrationService SQL
- [x] MigrationService.ts 迁移版本管理正确（事务化 + _migrations 跟踪）
- [x] 001_init.sql 基础表结构正确
- [x] 002_remove_role_check.sql 移除 role CHECK 约束
- [x] 003_remove_role_check_retry.sql 重试 002（处理截断文件）
- [x] 004_add_formOfAddress_field.sql 添加 formOfAddress 到 CHECK
- [x] 005_add_deep_style_fields.sql 添加深度风格字段
- [x] 006_add_deep_asset_fields.sql 添加深度资产字段
- [x] 007_add_active_style_id.sql 添加 active_style_id
- [x] 008_add_structural_and_author_fingerprints.sql 添加结构/作者指纹
- [x] 009_worldbook_three_tier.sql 三级记忆架构（deleted_at 类型不一致 — Medium 级问题）
- [x] 010_add_conflict_tags.sql 添加冲突标签
- [x] 011_add_narrative_constraint_fingerprint.sql 添加叙事约束指纹
- [x] 012_add_creation_draft.sql 添加创作草稿
- [x] 013_add_presets_table.sql 添加预设表
- [x] 软删除列（is_deleted/deleted_at）添加正确
- [x] volumes 表无 is_deleted 列
- [x] 回收站查询使用 WHERE is_deleted = 1

## SubTask 1.6 - preload.ts 类型匹配
- [x] ai.call input 为 ContextWeaverInput（非 any）
- [x] ai.call 返回 taskId: string
- [x] ai.callStream 参数类型匹配
- [x] theater.send payload 为具体类型（ChatMessage[]/WorldbookEntry[]/CharacterCard[]/StyleRole）
- [x] distill.run result 为 DistillResult（非 any）
- [x] style.generateFromText styleCard 为 StyleCard（非 any）
- [x] style.analyze 返回类型包含四层风格指纹字段
- [x] aiLevel 参数为 'off'|'light'|'medium'|'heavy' 字符串枚举
- [x] onStreamDone 回调包含 originalText?: string 和 changed?: boolean
- [ ] weaver.build 返回类型包含 metadata? 和 success?（缺失 — Medium 级问题）

## 审计报告输出
- [x] 按 Critical/High/Medium/Low 分级
- [x] 每个问题包含文件路径、行号、问题描述、建议修复方案
- [x] 列出合规项
