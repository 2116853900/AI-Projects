# Checklist

## 阶段一：数据库迁移与 IPC 基础

### 数据库迁移
- [x] 迁移文件 012_add_creation_draft.sql 创建，ALTER TABLE projects ADD COLUMN creation_draft_json TEXT
- [x] CreationDraft 接口在 electron-main/types/index.ts 定义

### IPC handler
- [x] creation:save-draft handler 实现（UPDATE projects SET creation_draft_json）
- [x] creation:load-draft handler 实现（SELECT creation_draft_json FROM projects）
- [x] preload.ts 暴露 creation.saveDraft / creation.loadDraft
- [x] electron.d.ts 类型声明同步

## 阶段二：creation store 草稿持久化与 bug 修复

### 草稿持久化
- [x] loadDraft action 实现（含竞态保护 loadDraftId）
- [x] saveDraft action 实现（深拷贝 controlItems，projectId 为空跳过）
- [x] watch(currentProjectId) 监听项目切换触发 loadDraft
- [x] 防抖自动保存（3 秒延迟，deep watch）
- [x] resetControlItems 末尾调用 saveDraft

### BUG-1 修复（取消后不显示评估条）
- [x] wasCancelled ref 新增
- [x] cancelGeneration 设置 wasCancelled = true
- [x] streamToEditor onDone 检查 wasCancelled，为 true 时不设置 showEvaluation

### ISSUE-4 修复（评估条串扰）
- [x] showEvaluation ref 移到 store
- [x] generatingMode ref 记录生成时模式
- [x] streamToEditor 开始时重置 showEvaluation = false
- [x] streamToEditor onDone 设置 showEvaluation = true（非取消时）

### BUG-3 修复（refineResult 竞态保护）
- [x] refineToken ref 新增
- [x] refineResult 使用 myToken 竞态保护
- [x] cancelGeneration 自增 refineToken

### BUG-2 修复（popSnapshot 接通）
- [x] streamToEditor onDone 注册编辑器撤销监听
- [x] 撤销触发时调用 popSnapshot 恢复配置
- [x] 监听为一次性（撤销后移除）

## 阶段三：UI 适配

### 三个模式面板
- [x] WritingPanel 移除本地 showEvaluation，改用 store.showEvaluation && currentMode === 'writing'
- [x] ContinuePanel 移除本地 showEvaluation，改用 store.showEvaluation && currentMode === 'continue'
- [x] RewritePanel 移除本地 showEvaluation，改用 store.showEvaluation && currentMode === 'rewrite'
- [x] CreationView 或 ControlPanel onMounted 触发 loadDraft

## 阶段四：回归验证

### 编译与类型检查
- [x] vue-tsc (tsconfig.app.json) 零错误
- [x] vue-tsc (tsconfig.electron.json) 零错误
- [x] check-preload-sync 通过

### 功能验证
- [x] 草稿持久化：切换项目后配置和文本恢复
- [x] 防抖自动保存：修改后 3 秒保存，重启后恢复
- [x] 重置全部后持久化：重置后切换项目再切回为默认值
- [x] BUG-1：取消生成后评估条不显示
- [x] ISSUE-4：跨模式评估条不串扰
- [x] BUG-3：微调取消后文本不追加
- [x] BUG-2：撤销生成内容时配置回退

### 打包与启动
- [x] repack 打包成功零错误
- [x] 启动验证通过

## 最终交付标准
- [x] 创作模块配置和输入内容跟随项目持久化
- [x] 切换项目自动保存和加载草稿
- [x] 3 秒防抖自动保存
- [x] 重置全部后立即持久化
- [x] BUG-1/2/3 和 ISSUE-4 全部修复
- [x] vue-tsc 零错误
- [x] check-preload-sync 通过
- [x] repack 打包成功
- [x] 启动验证通过
