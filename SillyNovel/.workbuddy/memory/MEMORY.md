# SillyNovel 项目记忆

## 项目定位
离线优先的中文小说 AI 辅助创作桌面应用（Electron + Vue3 + Pinia + SQLite）。

## 架构要点
- **前端**: src/ (Vue3 + Pinia stores + 组件)
- **后端**: electron-main/ (IPC handlers + services + workers)
- **数据库**: SQLite，16个迁移文件，14张业务表
- **核心服务**: ContextWeaver(消息编排) / LLMService / ConfigStore / Semaphore / DatabaseService

## 数据流铁律
- 世界书：前端无脑全量传递，P0强制注入，剧场模式隔离创作指令（双重保险）
- 软删除：所有表应有 is_deleted，volumes 是历史遗留缺口
- 崩溃恢复：5秒localStorage快照 + 启动弹窗 + 退出清除

## 已知架构债务
- character_fields UNIQUE(character_id,field_key) + is_deleted 冲突 → 建议改部分唯一索引
- volumes 表缺 is_deleted → 导入overwrite硬删除破坏回收站恢复
- character:distill IPC 未清理（应统一为 distill:run）
- 非流式 ai:call 无 AbortController
- 守卫条件(isGenerating等)无超时兜底
- IPC层40+处 any 类型

## 审查报告位置
- OMNIBUS-AUDIT-REPORT-v4.md (10维度)
- DYNAMIC-ARCH-AUDIT-REPORT.md (8操作流动态模拟)
- DATA-INTEGRITY-AUDIT-REPORT.md (数据完整性4阶段)
