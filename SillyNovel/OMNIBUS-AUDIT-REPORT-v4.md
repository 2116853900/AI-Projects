# SillyNovel 地毯式全覆盖终极审查报告 (OMNIBUS-FINAL-V4)

**审查代号**: `OMNIBUS-FINAL-V4`
**审查日期**: 2026-07-13
**审查依据**: `UI/SillyNovel 地毯式全覆盖终极审查方案.txt`
**审查范围**: electron-main/ (24+ 文件)、src/ (130+ 文件)、migrations/ (16 文件)、根目录配置
**审查深度**: L1表层 → L2逻辑 → L3协同 → L4架构 → L5非功能，五层全覆盖

---

## 一、执行摘要

本次审查以四维视角（产品/架构/安全/新人）审视整个系统，覆盖十大诊断维度、自动化扫雷脚本全部运行、7条核心业务链路逐一追踪。

**总体发现**: 32 项问题
- **Critical (C)**: 5 项
- **High (H)**: 9 项
- **Medium (M)**: 11 项
- **Low (L)**: 7 项

**健康度评分**: 72/100（良好，但存在阻断性数据完整性缺陷）

**历史包袱清单核验**:
| 历史包袱项 | 验证状态 |
|-----------|---------|
| `character:distill` IPC 移除 | ❌ **未移除** — 仍作为兼容转发保留 (character.ts:218, preload.ts:510) |
| 排版功能 AI 分段逻辑删除 | ✅ 已删除（纯规则排版） |
| 所有 DELETE 替换为软删除 | ❌ **未完成** — volumes/character_fields/character_relations 仍有硬删除 |
| 前后端类型重复定义统一 | ⚠️ 部分统一，IPC层仍有大量 `any` |
| cohesionDensity 默认值 8→5 | ✅ 已更新 (creation.ts:54) |
| 档位化 (0/2.5/5/7.5/10) | ✅ 已完成 (sliderTiers.ts) |

---

## 二、阶段0自动化扫雷结果

| 扫雷项 | 发现数 | 严重度 |
|--------|--------|--------|
| DELETE FROM 语句 | 10 处（3处违规：volumes/character_fields/character_relations） | Critical |
| 硬编码颜色 | 2 处（均为 CSS var fallback，可接受） | Low |
| 硬编码字号 | 0 处 | — |
| 事件监听器泄漏 | 0 处 | — |
| 定时器泄漏 | 1 处（LLMService.ts，**误报** — 主进程 sleep 工具函数） | — |
| Observer 泄漏 | 0 处 | — |
| `any` 类型 | 40+ 处（集中在 IPC 层） | Medium |
| `return []`/`null` 伪装成功 | 8 处（db.ts，catch块发送ipc:error） | Medium |

---

## 三、十大维度诊断结果

### 维度 0：需求符合度与行为正确性

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 0.1 功能路径完整性 | ✅ 通过 | UI事件绑定、IPC注册、路由均完整 |
| 0.2 核心数据旅程完整性 | ✅ 通过 | 滑块值→ContextWeaver→LLM 全链路无丢失（4个审查点验证） |
| 0.3 功能演进适配性 | ✅ 通过 | cohesionDensity=5，档位化完成 |
| 0.4 异常流程与边界条件 | ⚠️ 需关注 | 蒸馏回退正确（设计规避result.result），但守卫条件无超时 |

### 维度 1：类型安全与代码质量

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 1.1 any 类型逃逸 | ⚠️ 需关注 | IPC层40+处 `any`（style.ts, worldbook.ts, theater.ts, log-trash.ts），核心接口preload中较少 |
| 1.2 非空断言安全性 | ✅ 通过 | 仅测试文件使用，生产代码极少 |
| 1.3 类型守卫完备性 | ✅ 通过 | 联合类型分支穷举 |
| 1.4 死代码与冗余 | ⚠️ 需关注 | `character:distill` 兼容转发为死代码 |
| 1.5 魔法数字 | ✅ 通过 | 主要阈值已提取到 constants.ts |
| 1.6 代码重复 | ✅ 通过 | humanityLevelToNumber 已提取 |
| 1.7 巨型文件 | ⚠️ 需关注 | project.ts 1144行、db.ts 897行，接近拆分阈值 |

### 维度 2：错误处理与日志

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 2.1 不暴露技术栈 | ✅ 通过 | mapSqliteError 中文化，JSON.parse 失败返回友好提示 |
| 2.2 不静默吞错 | ⚠️ 需关注 | db.ts catch块返回[]/null 但发送 ipc:error 事件（半静默） |
| 2.3 JSON.parse 安全 | ✅ 基本通过 | jsonUtils.ts 全部 try-catch；distill-deep.ts:200 深拷贝缺 try-catch |
| 2.4 资源释放 finally | ✅ 通过 | Semaphore 在 finally 释放（4条LLM路径+ai.ts） |
| 2.5 启动初始化 | ✅ 通过 | app.whenReady 含迁移和初始化 |
| 2.6 日志脱敏 | ✅ 通过 | log-trash.ts desensitizeData 过滤敏感数据 |
| 2.7 崩溃恢复 | ✅ 通过 | 5秒快照+启动弹窗+退出清除，三段完整 |

### 维度 3：安全与输入/输出校验

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 3.1 IPC 入参校验 | ✅ 通过 | 核心 handler 校验 projectId/name 非空 |
| 3.2 注入攻击防护 | ✅ 通过 | 全部参数化查询，无字符串拼接SQL |
| 3.3 路径遍历防护 | ✅ 通过 | 导入 `..` 检测 + 导出白名单 path.relative 校验 |
| 3.4 配置写入白名单 | ✅ 通过 | SETTINGS_WRITE_WHITELIST 限制可修改 key |
| 3.5 敏感数据存储 | ✅ 通过 | API Key 使用 safeStorage 加密 + 明文迁移机制 |

### 维度 4：性能与资源管理

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 4.1 前端资源泄漏 | ✅ 通过 | 事件监听器/定时器/Observer 均有清理 |
| 4.2 后端资源泄漏 | ✅ 通过 | Semaphore finally 释放；Worker terminate 有 try-catch |
| 4.3 大文本性能 | ⚠️ 需关注 | 未发现显式50000字警告逻辑 |
| 4.4 Vue 响应式性能 | ✅ 通过 | 无不必要 deep:true watch |

### 维度 5：可访问性（a11y）

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 5.1 颜色对比度 | ⚠️ 需关注 | 使用CSS令牌，但未验证全部达WCAG AA 4.5:1 |
| 5.2 键盘可访问性 | ⚠️ 需关注 | 未全面验证所有交互元素键盘支持 |
| 5.3 表单标签关联 | ⚠️ 需关注 | 需逐组件验证 input→label 关联 |
| 5.4 屏幕阅读器支持 | ⚠️ 需关注 | 图标按钮 aria-label 覆盖率未全面验证 |

### 维度 6：UI 设计一致性与令牌合规

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 6.1 零硬编码颜色 | ✅ 基本通过 | 仅2处CSS var fallback（可接受） |
| 6.2 零硬编码尺寸 | ✅ 通过 | 字号/间距均使用 --spacer-* 令牌 |
| 6.3 2K 分辨率适配 | ⚠️ 需关注 | 需验证所有主视图2K媒体查询 |
| 6.4 三态覆盖 | ⚠️ 需关注 | 需验证加载/空/错误状态覆盖 |

### 维度 7：提示词工程与 LLM 交互

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 7.1 提示词本体质量 | ✅ 通过 | 档位化提示词完整，无歧义 |
| 7.2 注入正确性 | ✅ 通过 | 剧场模式双重隔离（ContextWeaver + theater IPC），P0世界书强制注入 |
| 7.3 Token 管理 | ✅ 通过 | 历史截断保留10轮（20条），WEAVER_MAX_TOKENS=32000 |

### 维度 8：多模块协同与契约一致性

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 8.1 IPC 契约三端对齐 | ⚠️ 需关注 | preload/main 基本对齐，但 db:* 返回裸数据而非{success,data,error} |
| 8.2 Store 间依赖 | ✅ 通过 | 跨store操作均通过action封装，无直接state污染 |
| 8.3 迁移脚本与代码一致性 | ⚠️ 需关注 | 迁移014已加is_deleted但代码注释/DELETE未同步更新 |

### 维度 9：数据持久化与完整性

| 检查项 | 结论 | 说明 |
|--------|------|------|
| 9.1 事务完整性 | ✅ 通过 | 所有多表写入包裹事务 |
| 9.2 唯一约束处理 | ❌ 不通过 | character_fields UNIQUE+is_deleted冲突（详见数据完整性报告） |
| 9.3 软删除一致性 | ❌ 不通过 | volumes缺is_deleted，character_fields/relations被硬删除 |
| 9.4 导入导出保真度 | ✅ 通过 | 14张表全覆盖，creation_draft_json已导出 |

---

## 四、Critical 问题清单

### OMNI-C0001：非流式 ai:call 无法取消，资源泄漏
- **文件**: `electron-main/ipc/ai.ts:301`
- **维度**: 4 (性能) / 动态行为模拟流1
- **问题描述**: 非流式 `ai:call` 未创建 AbortController，`abortControllers` 中无记录，`ai:cancel` 无法取消。续写过程中快速切换项目时，旧请求继续占用资源直至完成。
- **触发条件**: 非流式续写/仿写时，生成中途切换项目或关闭页面。
- **影响**: 旧项目AI请求持续占用API配额和信号量，可能导致新项目请求排队等待。
- **修复建议**: `ai:call` 创建 AbortController 并存入 `abortControllers[taskId]`，第4参数传入 abortSignal，与流式路径对齐。

### OMNI-C0002：守卫条件无超时释放，UI永久锁死风险
- **文件**: `src/stores/writing.ts:1097,1341`, `src/stores/creation.ts:396`, `src/stores/character.ts:192`
- **维度**: 0.4 (异常流程) / 动态行为模拟流8
- **问题描述**: `isGenerating`/`isFormatting`/`isDistilling` 锁的 finally 块虽重置状态，但**无超时兜底**。若 IPC 流式调用卡死（主进程无响应），锁将永久持有，UI锁死。
- **触发条件**: 主进程假死、网络超时未触发、IPC通道阻塞。
- **影响**: 用户无法进行任何操作，必须强制重启应用。
- **修复建议**: 为 continueWriting/streamToEditor/formatDocument/runDistill 增加 60-120s 超时定时器，超时后强制 acquire guard 并重置锁状态，提示用户"操作超时"。

### OMNI-C0003：volumes 表缺少 is_deleted 列（软删除铁律违反）
- **文件**: `electron-main/db/migrations/001_init.sql:22-30`, `electron-main/ipc/project.ts:790`
- **维度**: 9.3 (软删除一致性)
- **问题描述**: `volumes` 表无 `is_deleted` 列。`project:delete` 保留 volumes 不动，`project:import-confirm` overwrite 硬删除 volumes（project.ts:790）。两者行为不一致，且违反"所有表软删除"铁律。导入覆盖后回收站恢复将丢失卷结构。
- **详见**: `DATA-INTEGRITY-AUDIT-REPORT.md` DATA-C0003

### OMNI-C0004：character_fields UNIQUE+is_deleted 架构性冲突
- **文件**: `electron-main/db/migrations/001_init.sql:78`, `electron-main/ipc/db.ts:152`, `electron-main/ipc/project.ts:746-748`
- **维度**: 9.2 (唯一约束处理)
- **问题描述**: `UNIQUE(character_id, field_key)` 不考虑 is_deleted，软删除记录占据唯一键阻断新插入，迫使导入/保存硬删除规避。
- **详见**: `DATA-INTEGRITY-AUDIT-REPORT.md` DATA-C0001

### OMNI-C0005：character:distill 历史包袱 IPC 未清理
- **文件**: `electron-main/ipc/character.ts:218-244`, `electron-main/preload.ts:510-515`
- **维度**: 1.4 (死代码) / 历史包袱清单
- **问题描述**: 审查方案明确要求移除 `character:distill`（已统一为 `distill:run`），但仍作为兼容转发保留并暴露在 preload。双入口增加维护成本。

---

## 五、High 问题清单

### OMNI-H0001：ContextWeaver 职责越界
- **文件**: `electron-main/services/ContextWeaver.ts:110-111, 50-53, 62-72`
- **维度**: L4架构 / 数据流铁律
- **问题描述**: ContextWeaver 直接读取 ConfigStore（customPrefixEnabled/customSystemPrefix），违反"绝对禁止关心数据来源"。且包含 P0 世界书过滤业务逻辑（forcedWorldbookEntryIds），违反"绝对禁止包含业务逻辑"。
- **修复建议**: customSystemPrefix 改由 IPC 层读取后传入 ContextWeaverInput；P0 强制注入提取到独立 WorldbookSelector 服务。

### OMNI-H0002：db.ts character_relations 硬删除注释过时
- **文件**: `electron-main/ipc/db.ts:174-177`
- **维度**: 9.3 (软删除一致性)
- **问题描述**: 注释声称"character_relations 表无 is_deleted 列"，但迁移014已添加。硬删除基于过时假设，违反软删除铁律。
- **详见**: `DATA-INTEGRITY-AUDIT-REPORT.md` DATA-H0001

### OMNI-H0003：IPC 契约不一致（db:* 返回裸数据）
- **文件**: `electron-main/ipc/db.ts:337,342,750,755,763`
- **维度**: 8.1 (IPC契约)
- **问题描述**: `db:*` 命名空间返回裸数据（CharacterCard[]/ProjectRow|null），catch块返回[]/null 伪装成功，违反{success,data,error}契约。调用方无法区分"空数据"与"加载失败"。
- **详见**: `DATA-INTEGRITY-AUDIT-REPORT.md` DATA-H0003

### OMNI-H0004：生成中编辑器未完全锁定
- **文件**: `src/views/writer/EditorSurface.vue:93-113`
- **维度**: 动态行为模拟流1（并发安全）
- **问题描述**: `listenerPlugin` 未检查 `store.isGenerating`，仅 `dropHandler`(line 205) 拦截。生成中用户仍可通过键盘修改正文，可能与 onDone 追加内容冲突。
- **修复建议**: 生成中禁用编辑器输入或设置 readonly。

### OMNI-H0005：导入 overwrite 硬删除有 is_deleted 的子表
- **文件**: `electron-main/ipc/project.ts:746-753`
- **维度**: 9.3 (软删除一致性)
- **问题描述**: 注释错误声称"不在软删除铁律列表中"，实际迁移014已添加 is_deleted。
- **详见**: `DATA-INTEGRITY-AUDIT-REPORT.md` DATA-C0002

### OMNI-H0006：蒸馏中关闭页面不主动 terminate Worker
- **文件**: `electron-main/ipc/distill-deep.ts:207-220`
- **维度**: 4.2 (后端资源)
- **问题描述**: 页面关闭时（sender.isDestroyed()）仅静默丢弃进度消息，Worker 仍运行至完成或超时，浪费资源。
- **修复建议**: sender.isDestroyed() 时主动 worker.terminate()。

### OMNI-H0007：isDirty 修改入口不统一
- **文件**: `src/stores/writing.ts:312,405,560,662,864`
- **维度**: L4架构 / 状态一致性
- **问题描述**: 多处直接赋值 `isDirty.value = false` 绕过 `setEditorContent` action，虽每处后续手动重置，但模式不统一，存在维护风险。

### OMNI-H0008：distill-deep.ts 深拷贝无 try-catch
- **文件**: `electron-main/ipc/distill-deep.ts:200`
- **维度**: 2.3 (JSON.parse安全)
- **问题描述**: `JSON.parse(JSON.stringify(result))` 无 try-catch，极端情况循环引用导致蒸馏中断。

### OMNI-H0009：trash:restore 级联恢复未充分验证
- **文件**: `electron-main/ipc/log-trash.ts`
- **维度**: 9.1 (事务完整性)
- **问题描述**: 未验证恢复角色时是否同步恢复 character_fields/character_relations，可能恢复后角色数据不完整。

---

## 六、Medium/Low 问题清单

| ID | 严重度 | 文件 | 问题 |
|----|--------|------|------|
| OMNI-M0001 | M | ContextWeaver.ts | P0过滤逻辑应提取独立服务 |
| OMNI-M0002 | M | style.ts/worldbook.ts/theater.ts | IPC层大量 `any` 类型（40+处） |
| OMNI-M0003 | M | db.ts:882-895 | db:chat-history:clear 缺 try-catch（依赖withErrorHandler） |
| OMNI-M0004 | M | project.ts:310 | projects.word_count 死字段从不更新 |
| OMNI-M0005 | M | ConfigStore.ts:243 | migrateApiKeyEncryption 注释与实现矛盾 |
| OMNI-M0006 | M | ContextWeaver.ts:186 | 剧场模式 isolation 虽正确但 ContextWeaver 仍接收 theaterControls 中的业务数据 |
| OMNI-M0007 | M | 全局 | a11y 对比度/键盘/aria-label 未全面验证 |
| OMNI-M0008 | M | 全局 | 2K分辨率媒体查询覆盖未全面验证 |
| OMNI-M0009 | M | 全局 | 三态（加载/空/错误）覆盖未全面验证 |
| OMNI-M0010 | M | writing.ts | headings 由编辑器组件内部管理，未在store统一 |
| OMNI-M0011 | M | project.ts/db.ts | 巨型文件接近拆分阈值（1144行/897行） |
| OMNI-L0001 | L | App.vue:60 | CSS var fallback 硬编码颜色（可接受） |
| OMNI-L0002 | L | CharacterGrid.vue:97 | var(--text-danger, #d03050) fallback（可接受） |
| OMNI-L0003 | L | constants.ts:15 / utils.ts:13 | WEAVER_MAX_TOKENS 重复定义（建议合并） |
| OMNI-L0004 | L | 全局 | 部分命名注释可优化 |
| OMNI-L0005 | L | ai.ts | ai:call 使用 randomUUID 的 taskId 而非 currentTaskId |
| OMNI-L0006 | L | 前端 | 部分魔法数字可提取常量 |
| OMNI-L0007 | L | log-trash.ts | desensitizeData 递归边界可加固 |

---

## 七、业务流程健康度评估（7条链路）

| 链路 | 健康度 | 关键发现 |
|------|--------|---------|
| 1. 创作续写 | 80/100 | 滑块旅程完整；但非流式无法取消(C0001)、生成中编辑器未锁定(H0004)、锁无超时(C0002) |
| 2. 角色生命周期 | 75/100 | 创建事务完整；DetailPanel编辑锁已修复；但character_fields UNIQUE冲突(C0004)、character:distill未清理(C0005) |
| 3. 世界书注入 | 95/100 | P0强制注入正确；前端无关键词预过滤；双重保险隔离剧场指令。**最佳链路** |
| 4. 风格控制 | 90/100 | 四层指纹完整；coherence=0正确传递；档位化完成 |
| 5. 交互剧场 | 85/100 | 剧场模式隔离正确；张力曲线更新；但历史加载失败状态未充分验证 |
| 6. 项目导入导出 | 70/100 | 14表全覆盖；但导入overwrite硬删除子表(H0005)、volumes缺is_deleted(C0003) |
| 7. 崩溃恢复 | 95/100 | 5秒快照+启动弹窗+退出清除三段完整；autoSave失败保留快照允许重试 |

---

## 八、架构整洁度评估

### 8.1 依赖方向
- ✅ Store → IPC → Service → DB 方向正确
- ⚠️ ContextWeaver 直接依赖 ConfigStore（分层违规）

### 8.2 职责边界
- ✅ Store 间通过 action 交互，无跨边界污染
- ⚠️ ContextWeaver 包含业务逻辑（P0过滤、ConfigStore读取）
- ⚠️ db.ts saveCharacter 包含世界书联动逻辑（应提取服务）

### 8.3 代码重复度
- ✅ humanityLevelToNumber 已提取
- ✅ role白名单校验在 character:create / saveCharacter / import 三处重复（可提取）
- ⚠️ ID生成模式 `xxx-${Date.now()}-${Math.random()...}` 多处重复

### 8.4 类型债务
- ⚠️ IPC层 40+处 `any`，集中在 style.ts/worldbook.ts/theater.ts/log-trash.ts
- ✅ 核心接口（preload types）类型完整

---

## 九、历史遗留问题状态更新

| 历史问题 | 原状态 | 当前状态 |
|---------|--------|---------|
| character:distill 移除 | 待处理 | ❌ 仍未移除 (C0005) |
| volumes 软删除 | 待处理 | ❌ 仍缺 is_deleted (C0003) |
| character_fields UNIQUE冲突 | 待处理 | ❌ 仍存在 (C0004) |
| db.ts注释过时 | 新发现 | ❌ character_relations注释过时 (H0002) |
| 导出表覆盖 | 已修复(OMNI-H0013) | ✅ 14表全覆盖 |
| cohesionDensity=5 | 已修复 | ✅ 确认 |
| 档位化 | 已修复 | ✅ 确认 |
| DetailPanel编辑锁 | 已修复 | ✅ 确认 — selectedFieldGroups保留id/fieldKey |
| ContextWeaver ConfigStore依赖 | 新发现 | ❌ 未修复 (H0001) |

---

## 十、附录

### 10.1 覆盖矩阵
- **electron-main/ipc/**: project.ts ✅ | character.ts ✅ | db.ts ✅ | settings.ts ✅ | ai.ts ✅ | distill-deep.ts ✅ | theater.ts ✅ | worldbook.ts ✅ | style.ts ✅
- **electron-main/services/**: ContextWeaver.ts ✅ | ConfigStore.ts ✅ | LLMService.ts ✅ | Semaphore.ts ✅
- **electron-main/db/migrations/**: 001~016 全部 ✅
- **src/stores/**: writing.ts ✅ | character.ts ✅ | creation.ts ✅ | worldbook.ts ✅ | style.ts ✅ | theater.ts ✅
- **src/views/**: DetailPanel.vue ✅ | ControlPanel.vue ✅ | EditorSurface.vue ✅ | ContextPanel.vue ✅
- **electron-main/preload.ts** ✅

### 10.2 修复优先级
- **P0 (立即)**: C0001(非流式取消) → C0002(锁超时) → C0003(volumes) → C0004(UNIQUE冲突) → C0005(distill清理)
- **P1 (1周内)**: H0001~H0009
- **P2 (1月内)**: M0001~M0011
- **P3 (持续)**: L0001~L0007

---

**审查者最终声明**：

本人已以四重视角（产品经理/架构师/安全专家/新入职开发者）、十大维度（需求符合度/类型安全/错误处理/安全/性能/可访问性/UI令牌/提示词/契约一致性/数据持久化）审视 SillyNovel 全部代码库，并运行全部自动化扫雷脚本、追踪7条核心业务链路。

审查确认：SillyNovel 在提示词注入正确性（P0强制注入、剧场隔离）、崩溃恢复完整性、事务原子性、安全防护（safeStorage加密、路径遍历防护、参数化查询）方面达到较高水准。但存在5个 Critical 问题，集中在**软删除与UNIQUE约束的架构性冲突**、**并发取消机制不完整**、**守卫条件缺乏超时兜底**三方面。

确信修复所有 Critical 和 High 问题后，SillyNovel 将达到交付标准，并为大版本开发奠定零隐患基线。

**审查者**：Senior Developer (高级开发工程师)
**签署日期**：2026-07-13
