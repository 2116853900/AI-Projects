# Checklist

## 扫描 1：静默失败全面歼灭

### 1.1 if-return 前置条件扫描
- [ ] electron-main/ipc/db.ts 中 db:character:list/db:worldbook:list/db:chapter:list/db:project:list/db:chat-history:list 的 catch return [] 被识别
- [ ] electron-main/ipc/style.ts 中 style:list 的 catch return [] 被识别
- [ ] electron-main/ipc/worldbook.ts 中 worldbook:relation-list 的 catch return [] 被识别
- [ ] electron-main/ipc/dialog-window.ts 中 mainWindow 为 null 时返回 { canceled: true } 伪装取消被识别
- [ ] src/stores/*.ts 中 if (...) return 前置条件且无错误提示的点位被识别

### 1.2 try-catch 块扫描
- [ ] electron-main/ipc/*.ts 中 catch 只有 logger 无前端通知的点位被识别
- [ ] electron-main/services/*.ts 中 catch 只有 logger 无前端通知的点位被识别
- [ ] 所有 .ts/.vue 文件中 catch 将原始错误返回前端的点位被识别
- [ ] 所有 .ts/.vue 文件中缺少 finally 释放资源的点位被识别（Semaphore/文件流/Worker）
- [ ] 所有 JSON.parse 调用是否有 try-catch 包裹被检查

### 1.3 IPC 调用前端处理扫描
- [ ] src/**/*.vue 中所有 window.silly.* 调用被搜索
- [ ] src/**/*.ts（排除 stores）中所有 window.silly.* 调用被搜索
- [ ] 每个调用是否处理 result.success === false 被检查
- [ ] 失败时是否显示错误提示被检查
- [ ] 是否有 .then() 无 .catch() 的悬挂 Promise 被识别

### 1.4 文件/路径/权限/配置校验扫描
- [ ] isPathSafe 路径遍历防护完整性被检查
- [ ] SETTINGS_WRITE_WHITELIST 配置写入白名单严格性被检查
- [ ] ConfigStore 原子写入和加密失败的用户反馈被检查
- [ ] project.ts 导入/导出文件校验的用户反馈被检查

## 扫描 2：守卫条件无害化审查

### 2.1 状态变量搜索
- [ ] src/stores/*.ts 中所有 is* 状态变量被搜索
- [ ] src/**/*.vue 中所有 is* 状态变量被搜索
- [ ] 每个状态变量的定义位置被记录

### 2.2 影响范围图
- [ ] 每个状态变量的所有引用位置被搜索
- [ ] 每个状态变量作为守卫条件阻断的操作被识别
- [ ] 影响范围图被汇总

### 2.3 误伤评估
- [ ] 每个阻断被评估为"应该阻断"/"误伤"/"需评估"
- [ ] DetailPanel.vue enterEdit 守卫彻底性被验证（所有退出路径重置 isEditing）
- [ ] DetailPanel.vue watch 同步彻底性被验证（角色切换时清理编辑状态）
- [ ] 编辑锁是否阻止角色切换被检查
- [ ] 生成锁是否阻止内容保存或页面导航被检查

## 产出报告
- [ ] 第一部分：静默失败问题清单表格（SILENT-XXXX、severity、file、line、模式类型、问题描述、应有行为、风险等级）
- [ ] 第二部分：守卫条件影响范围图（状态变量名、定义位置、被阻断的操作清单、误伤评估）
- [ ] 第三部分：16 字段问题清单（id/severity/file/line/dimension/role/title/story_impact/current_behavior/expected_behavior/trigger/impact/fix_suggested/is_regression/introduced_by/previous_id）
