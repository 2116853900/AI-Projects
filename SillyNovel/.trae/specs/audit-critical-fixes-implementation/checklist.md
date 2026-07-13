# Checklist

## 阶段一：紧急修复审核

### Logger.ts 路径初始化
- [x] app.getPath('userData') 在 app 模块加载后即可使用（无需 isReady）已确认
- [x] try/catch 回退逻辑在打包环境健壮
- [x] Logger 构造函数调用时机确认（不会在 app ready 前过早调用）
- [x] ensureLogDir() 和 cleanOldLogs() 在回退路径下不崩溃

### preload.cjs IPC 同步
- [x] 8 个新增 IPC 通道名与 preload.ts/main.ts 一致
- [x] 参数顺序和返回类型一致
- [x] electron.d.ts 类型定义与 preload.cjs 一致
- [x] onCheckDirty/onSaveBeforeClose listener 移除函数正确返回

## 阶段二：S 级功能审核

### S-01 项目备份与恢复
- [x] 导出打包 6 文件完整
- [x] 导入校验逻辑（6 文件齐全）
- [x] 导入事务化，失败回滚
- [x] ID 冲突策略执行正确
- [x] 错误处理有中文提示

### S-02 窗口关闭拦截
- [x] close 事件拦截 + IPC 查询 isDirty
- [x] App.vue onCheckDirty 监听器在 onUnmounted 中移除
- [x] 三选项执行路径正确
- [x] 保存路径：失败时阻止关闭
- [x] 无死锁风险
- [x] 自动保存防抖 3000ms

### S-03 本地 LLM 推理接口
- [x] callLocalAPI 走 OpenAI 兼容端点，不发 Authorization
- [x] 连接失败中文提示
- [x] globalSemaphore 本地模型时 10
- [x] settings store 字段持久化
- [x] provider 切换无残留请求

### S-04 AI 写作建议
- [x] ai:analyze-writing 提取章节+角色+世界书
- [x] Prompt 返回结构化 JSON
- [x] 错误降级处理（"分析暂时不可用"）
- [x] JSON 解析容错
- [x] 不影响主写作流程

## 阶段三：P0 级修复审核

### P0-02 对话示例补全
- [x] dialogueExamples.length < 2 检查
- [x] 补全通过消息机制（Worker 不直接调 LLM）
- [x] 15s 超时保护
- [x] 超时不阻断蒸馏流程
- [x] 补全请求并发安全

### P0-03 续写竞态
- [x] continueWriting isGenerating 保护
- [x] generateBranches 保护
- [x] isGenerating finally 重置
- [x] UI disabled 绑定

### P0-04 项目切换竞态
- [x] character.ts loadRequestId 机制
- [x] worldbook.ts loadEntries 机制
- [x] style.ts loadStyleCards 机制
- [x] loadRequestId 模块级
- [x] 比较时机在 await 之后立即执行

### P0-07 移除 API Key 加密
- [x] ConfigStore 明文存储
- [x] migrateOldEncryption 安全性
- [x] migrateApiKeyEncryption 在 whenReady 调用
- [x] P1-14 日志过滤已生效
- [x] 迁移函数幂等

## 阶段四：P1 级修复审核

### P1-01 世界书映射差异化
- [x] worldbookInjectionForTitle 关键词匹配
- [x] 大小写敏感性检查

### P1-02 世界书注入状态提示
- [x] lastInjectionStatus 更新时机
- [x] UI 响应式绑定

### P1-03 深度分析取消按钮
- [x] AbortController 创建
- [x] abort() 调用
- [x] 不完整结果丢弃
- [x] onUnmounted 中 abort

### P1-04 风格激活按项目持久化
- [x] 007 迁移正确
- [x] set-active-for-project IPC
- [x] get-active-for-project IPC
- [x] loadStyleCards 恢复选中
- [x] watch currentStyleId 持久化
- [x] 跨项目切换无竞态

### P1-05 仿写空文本校验
- [x] EditorSurface.vue 校验
- [x] FloatingToolbar.vue 校验
- [x] trim() 空字符串判断

### P1-06 导入同名角色冲突提示
- [x] 导入前名称匹配
- [x] 三选项执行正确
- [x] 副本重命名唯一性

### P1-07 API 错误类型细化
- [x] mapError 5 种状态码映射
- [x] 网络错误捕获
- [x] 超时错误处理

### P1-08 LLM 截断检测
- [x] onTruncated 回调
- [x] Anthropic stop_reason 检测
- [x] 截断警告 UI 显示

### P1-09 统一 LLM 并发控制
- [x] globalSemaphore 单例
- [x] 所有 fetch 路径 acquire/release
- [x] finally 中 release
- [x] 本地模型 maxConcurrency=10

### P1-10 磁盘空间不足提示
- [x] Logger ENOSPC 捕获
- [x] main.ts DB 写入检查
- [x] diskFull 标志阻止后续写入
- [x] diskFull 重置机制

### P1-11 批量导入失败反馈
- [x] 逐项独立保存
- [x] 摘要 dialog
- [x] 失败项错误原因

### P1-13 发布版禁用 DevTools
- [x] devTools = !app.isPackaged
- [x] 菜单项同步禁用

### P1-14 日志过滤敏感信息
- [x] sanitize 正则替换 sk-*
- [x] Bearer token 过滤
- [x] 500 字符截断
- [x] 应用到所有日志方法
- [x] 正则不误伤正常日志

### P1-15 IPC 错误处理中间件
- [x] withErrorHandler 实现
- [x] 10 个核心 handler 包裹
- [x] 返回格式标准化
- [x] 不吞异常（记日志+返回错误）

### P1-16 关键数据转换单元测试
- [x] vitest.config.ts 配置
- [x] 3 个测试文件覆盖边界
- [x] 测试使用真实函数
- [x] characterTransform.ts 纯函数与原逻辑一致

## 阶段五：架构一致性审核

### 类型一致性
- [x] preload.cjs/preload.ts/electron.d.ts/main.ts 四处对齐
- [x] 参数类型和返回类型一致

### 资源管理
- [x] App.vue 监听器 onUnmounted 移除
- [x] DeepAnalysisPanel AbortController onUnmounted abort
- [x] WritingSuggestionsPanel 监听器清理
- [x] globalSemaphore acquire/release 配对

### 数据完整性
- [x] 007 迁移可重复执行
- [x] project:import-confirm 事务回滚完整
- [x] 软删除一致性

## 阶段六：审核报告

- [x] 审核发现项列出（按严重程度排序）
- [x] 每个发现项提供修复建议
- [x] 标注是否需要立即修复
