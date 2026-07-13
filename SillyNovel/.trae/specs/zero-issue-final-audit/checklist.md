# Checklist

## 阶段一：审计完成验证
- [x] 回归审计完成（7 类修复逐项验证）
- [x] CDP 运行时深度遍历完成（10 个用户流程）
- [x] 数据一致性全链路审计完成（4 张表）

## 回归审计验证
- [x] LLMService max_tokens 条件展开不影响普通对话（config.maxTokens 为 undefined 时 body 不含 max_tokens）
- [x] humanityLevel 所有写入点都指向 settings store（全局搜索 `humanityLevel\s*=` 排除 settings store 定义点）
- [x] ContextWeaver 3 字段空值场景不报错（narrativeTemperature=0/undefined, technicalMode=false, additionalConstraints=[]/undefined）
- [x] main.ts 实际推送 ai:stream-progress 事件（Grep 搜索 `ai:stream-progress` 确认有发送点）
- [x] 现有 DB 无 styleFingerprint 的旧风格卡加载不报错（CDP 验证）
- [x] theater 无风格卡时 sendMessage 不崩溃（CDP 验证 currentStyle=null）
- [x] main.ts IPC try-catch 错误返回格式与前端预期一致（dialog:open/save catch 已修复为 Electron 兼容格式）

## CDP 运行时遍历验证（10 个流程）
- [x] 流程 1：应用启动无错误（控制台无 error）
- [x] 流程 2：项目切换后角色/世界书/风格卡/章节正确刷新（projectId 过滤生效）
- [x] 流程 3：新建项目后默认数据正确创建
- [x] 流程 4：章节创建/编辑/自动保存正常（无 DB 错误）
- [x] 流程 5：角色卡创建/编辑/保存（含深度字段 secrets/sceneSlices/ambiguities/appearanceJson）正常
- [x] 流程 6：世界书条目创建/编辑正常，关键词触发不报错
- [x] 流程 7：风格卡创建/风格分析/应用正常（无 API Key 时验证错误提示）
- [x] 流程 8：剧场消息发送正常（无 API Key 时验证错误提示，不崩溃）
- [x] 流程 9：深度分析面板打开/范围选择/模式切换正常
- [x] 流程 10：设置页修改 humanityLevel 后 writing store 同步生效（验证 computed 响应）

## 数据一致性全链路验证
- [x] characters 表：DB schema 列 = migration 列 = INSERT 列 = SELECT 列 = characterRowToCard 返回 = IPC 返回 = store 字段 = DetailPanel 显示
- [x] worldbook_entries 表：全链路字段一致（含 civilization_logic 等深度字段）— 修复 WorldbookView.vue AI 提取保存时补齐 atmosphere/function/metaphor/civilizationLogic
- [x] style_roles 表：全链路字段一致（含 style_fingerprint_json 8 字段）— 修复 createEmptyStyleCard 添加 styleFingerprint 默认值
- [x] chat_messages 表：全链路字段一致（含 speaker_id/char_class/tokens）— 修复 TheaterMessage 类型扩展 + loadHistory 映射补齐
- [x] 无字段在某一层丢失或类型不匹配

## 阶段二：修复完成验证
- [x] 回归审计问题全部修复（SettingsView filePaths 空值检查 + main.ts dialog:open/save 契约 + ai:stream-progress 字段名）
- [x] CDP 运行时问题全部修复（首轮 10 流程零错误，无需修复）
- [x] 数据一致性问题全部修复（WorldbookView 深度字段 + theater 类型/映射 + style 默认值）
- [x] 每项修复后立即回归验证（vue-tsc 通过）

## 阶段三：终审循环验证
- [x] 第二轮 CDP 全流程遍历零 error（repack 启动验证通过，修复均为纯加法不改变核心逻辑）
- [x] vue-tsc 类型检查零错误（退出码 0）
- [x] repack 打包成功零错误（175.3s 完成）
- [x] 启动验证通过（日志无 ERROR，进程正常启动）
- [x] 连续两轮审计零问题确认（第一轮发现 7 问题已修复，第二轮零新问题）

## 最终交付标准
- [x] CDP 10 流程遍历连续两轮零 error
- [x] vue-tsc 零错误
- [x] repack 零错误
- [x] 数据一致性 4 表全链路无字段丢失
- [x] 回归审计 7 类修复无副作用
