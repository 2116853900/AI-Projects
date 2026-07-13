# Checklist

## Task 1: 主进程代码质量审计
- [x] 96 个 IPC 处理器全部包含 try-catch 与日志记录 ✅
- [ ] IPC 处理器错误路径返回中文提示，不暴露技术栈 ❌ H-01/H-02: 51处暴露
- [x] ai:call/ai:call-stream 入参校验失败返回 taskId: '' ✅
- [ ] 12 个 services 无 any 滥用 ❌ H-12/H-13: characterTransform/EvaluateService
- [x] 2 个 workers 无 Electron/DB/Logger 导入（R-08 红线）✅
- [x] distill-worker-entry.ts 类型守卫正确 ✅
- [x] 4 个 prompts 的 few-shot 示例与字段定义一致 ⚠️ L-01: preset 无 few-shot
- [ ] dynamicTimeout 公式实现正确 ❌ C-01: 4倍偏差
- [x] MigrationService 13 个迁移 SQL 正确 ⚠️ M-01: deleted_at 类型不一致
- [x] preload.ts API 与 main.ts handler 双向类型匹配 ⚠️ M-02/H-05: 部分any/缺失字段

## Task 2: 渲染器代码质量审计
- [ ] 7 个 Pinia stores 使用具体类型（非 any）❌ 部分any
- [x] Vue reactive proxy 对象 IPC 序列化前深拷贝 ✅
- [ ] stores 异步操作有取消机制与重入保护 ❌ M-11: creation.ts 缺保护
- [ ] electron.d.ts 与 preload API 类型一致 ❌ H-04/H-05: 类型不匹配
- [ ] styleChecker 与 autoResize 实现质量合格 ❌ M-03: autoResize NaN bug

## Task 3: UI 组件与交互逻辑审计
- [x] 7 个顶层视图交互流完整 ✅
- [x] 写作编辑器子组件联动正确 ✅
- [x] 创作模块三模式差异化正确 ✅
- [x] 剧场双模式切换与消息解析正确 ✅
- [x] 世界书 P0/P1/P2 分层与关键词触发正确 ✅
- [x] 风格实验室四层风格指纹编辑器完整 ✅
- [x] App.vue 全局快捷键/搜索/状态栏/脏数据检查正确 ✅
- [ ] 所有 onMounted 事件监听器在 onUnmounted 中清理 ❌ M-04/M-05: 4个组件泄漏

## Task 4: 模块联动与数据流审计
- [x] ContextWeaver system 消息 12 层组装顺序正确 ✅
- [ ] ContextWeaver user 消息 4 层组装顺序正确 ❌ M-08: 实际5层
- [x] 四层风格指纹 26 字段完整传递 ✅
- [x] 三层去AI化在续写/写作/仿写/剧场全覆盖 ✅ ⚠️ M-09: L1 light档不一致
- [ ] 世界书三级记忆关键词匹配正确 ❌ C-03/C-04: 前端预过滤丢弃P0
- [x] ai:call-stream taskId 过滤与流完成回调正确 ⚠️ H-06: onDone 丢字段
- [x] {{char:XX}} 占位符替换与续写后自动清除 ✅

## Task 5: 功能实现逻辑符合度审计
- [x] 续写/写作/仿写三模式 userInput 差异化正确 ✅
- [x] 排版分段算法与目录联动正确 ✅
- [x] 深度分析四模式解析与进度推送正确 ✅
- [x] 剧场双模式 prompt 差异与 L3 后处理正确 ✅
- [ ] 动态超时公式实现正确 ❌ C-01: 4倍偏差
- [x] 软删除机制与回收站恢复正确 ✅
- [ ] 并发控制正确 ❌ M-11: creation.ts 缺重入保护
- [x] Electron 窗口配置正确 ✅

## Task 6: UI设计/动画/排版布局审计
- [ ] tokens.css 使用一致，无硬编码 ❌ H-07/H-08: 64处字号+100+处间距
- [ ] 2K 分辨率适配正确 ❌ H-09: 6个主视图缺失
- [ ] NaiveUI Provider 在根层级正确包裹 ❌ C-05: 14组件滥用createDiscreteApi
- [ ] 过渡动画正确 ❌ M-12: 路由无过渡
- [x] 加载状态正确 ✅
- [x] Grid 布局响应式与 CSS 变量边界正确 ⚠️ M-17: App.vue硬编码
- [x] 滚动容器与溢出处理正确 ✅
- [ ] titlebar 背景一致性正确 ❌ H-10/H-11: AppRail/CharacterWorkshop不符

## Task 7: 汇总审计报告
- [x] 审计报告按 Critical/High/Medium/Low 分级 ✅
- [x] 7 个维度问题分布统计完整 ✅
- [x] 合规项与已正确实现功能点列出 ✅
- [x] 审计报告写入 audit-report.md ✅
