# Tasks

## 阶段一：紧急修复审核

- [x] Task 1: 审核 Logger.ts 路径初始化修改
  - [x] SubTask 1.1: 验证 `app.getPath('userData')` 在 app 模块加载后即可使用（Electron 31 API 行为确认）
  - [x] SubTask 1.2: 验证 try/catch 回退逻辑在打包环境（app 模块存在但 getPath 抛错时）的健壮性
  - [x] SubTask 1.3: 检查 Logger 构造函数被调用的时机（是否在 import 阶段即实例化），确认不会在 app ready 前过早调用
  - [x] SubTask 1.4: 验证 ensureLogDir() 和 cleanOldLogs() 在回退路径（USERPROFILE）下不会因目录无权限而崩溃
  - 验证：代码审查确认 Logger 在所有启动路径下都能正确初始化日志目录

- [x] Task 2: 审核 preload.cjs IPC 同步
  - [x] SubTask 2.1: 逐一对比 preload.cjs 与 preload.ts 中新增的 8 个 IPC，验证通道名、参数顺序、返回类型完全一致
  - [x] SubTask 2.2: 验证 main.ts 中对应的 ipcMain.handle 通道名与 preload.cjs 一致
  - [x] SubTask 2.3: 验证 electron.d.ts 类型定义与 preload.cjs 实际导出一致
  - [x] SubTask 2.4: 检查 preload.cjs 中 onCheckDirty/onSaveBeforeClose 的 listener 移除函数是否正确返回（防止内存泄漏）
  - 验证：三处（preload.cjs、preload.ts、electron.d.ts、main.ts）完全对齐

## 阶段二：S 级功能审核

- [x] Task 3: 审核 S-01 项目备份与恢复
  - [x] SubTask 3.1: 验证 project:export 打包 6 文件（manuscript.md + 5 JSON）的完整性
  - [x] SubTask 3.2: 验证 project:import 校验逻辑（6 文件齐全检查）
  - [x] SubTask 3.3: 验证 project:import-confirm 事务化（db.transaction），失败时回滚所有更改
  - [x] SubTask 3.4: 检查导入 ID 冲突时的策略执行（覆盖/新建）是否正确
  - [x] SubTask 3.5: 检查导出/导入过程的错误处理是否有中文提示
  - 验证：导出后解压 6 文件齐全；导入失败时数据库无残留

- [x] Task 4: 审核 S-02 窗口关闭拦截
  - [x] SubTask 4.1: 验证 main.ts close 事件拦截逻辑，event.preventDefault() 后通过 IPC 查询 isDirty
  - [x] SubTask 4.2: 验证 App.vue onCheckDirty 监听器在 onUnmounted 中正确移除
  - [x] SubTask 4.3: 检查三选项（保存/不保存/取消）的执行路径是否正确
  - [x] SubTask 4.4: 检查"保存"路径：saveCurrentChapter 成功后才销毁窗口，失败时是否阻止关闭
  - [x] SubTask 4.5: 检查是否存在死锁风险（主进程等待渲染进程回复，渲染进程等待主进程操作）
  - [x] SubTask 4.6: 验证自动保存防抖间隔确认为 3000ms
  - 验证：编辑后关闭弹出三选项；选取消窗口不关闭；选保存后内容持久化

- [x] Task 5: 审核 S-03 本地 LLM 推理接口
  - [x] SubTask 5.1: 验证 LLMService.callLocalAPI 方法走 OpenAI 兼容端点，不发 Authorization header
  - [x] SubTask 5.2: 验证本地模型连接失败时返回中文提示"无法连接到本地模型，请检查Ollama是否启动"
  - [x] SubTask 5.3: 检查 globalSemaphore 在本地模型时 maxConcurrency 放宽至 10 的逻辑
  - [x] SubTask 5.4: 检查 settings store 的 modelProvider/localEndpoint/localModelName 字段持久化
  - [x] SubTask 5.5: 验证 provider 切换时不会有残留的云端请求继续发送
  - 验证：切换本地模型后调用走本地端点；Ollama 未启动时显示中文错误

- [x] Task 6: 审核 S-04 AI 写作建议
  - [x] SubTask 6.1: 验证 ai:analyze-writing IPC handler 提取章节文本 + 激活角色卡 + 世界书条目
  - [x] SubTask 6.2: 验证分析 Prompt 要求返回结构化 JSON（conflicts + deviations）
  - [x] SubTask 6.3: 检查 WritingSuggestionsPanel.vue 组件的错误降级处理（显示"分析暂时不可用"）
  - [x] SubTask 6.4: 检查 JSON 解析容错（复用 extractCompleteJsonObjects）
  - [x] SubTask 6.5: 验证分析失败不影响主写作流程
  - 验证：点击分析返回结构化建议；LLM 失败时面板显示降级提示

## 阶段三：P0 级修复审核

- [x] Task 7: 审核 P0-02 对话示例补全
  - [x] SubTask 7.1: 验证 distill-worker-entry.ts 检查 dialogueExamples.length < 2 的逻辑
  - [x] SubTask 7.2: 验证补全请求通过消息机制（Worker 不直接调 LLM）
  - [x] SubTask 7.3: 验证 15s 超时保护（Promise.race + setTimeout）
  - [x] SubTask 7.4: 检查超时/失败时不阻断蒸馏流程，其他角色卡正常返回
  - [x] SubTask 7.5: 检查补全请求的并发安全性（多个角色同时补全时）
  - 验证：dialogueExamples < 2 触发补全；补全失败时其他角色卡正常返回

- [x] Task 8: 审核 P0-03 续写竞态保护
  - [x] SubTask 8.1: 确认 continueWriting 入口有 isGenerating 保护
  - [x] SubTask 8.2: 确认 generateBranches 同样有保护
  - [x] SubTask 8.3: 确认 isGenerating 在 finally 块中重置
  - [x] SubTask 8.4: 检查 UI 续写/分支按钮 disabled 绑定 isGenerating
  - 验证：快速双击续写不会重复追加内容

- [x] Task 9: 审核 P0-04 项目切换竞态
  - [x] SubTask 9.1: 验证 character.ts loadRequestId 机制（自增 + 比较）
  - [x] SubTask 9.2: 验证 worldbook.ts loadEntries 同样实现
  - [x] SubTask 9.3: 验证 style.ts loadStyleCards 同样实现
  - [x] SubTask 9.4: 检查 loadRequestId 是否为模块级（而非组件级），避免多实例冲突
  - [x] SubTask 9.5: 检查请求返回后比较的时机是否在 await 之后立即执行
  - 验证：快速切换项目 5 次，最终 UI 显示最后一次的数据

- [x] Task 10: 审核 P0-07 移除 API Key 加密
  - [x] SubTask 10.1: 验证 ConfigStore.ts 明文存储逻辑
  - [x] SubTask 10.2: 验证 migrateOldEncryption 迁移函数的安全性（解密失败时不崩溃）
  - [x] SubTask 10.3: 验证 migrateApiKeyEncryption 在 app.whenReady 中调用
  - [x] SubTask 10.4: 检查 P1-14 日志过滤是否已生效，防止明文 Key 写入日志
  - [x] SubTask 10.5: 检查迁移函数是否幂等（多次调用不产生副作用）
  - 验证：新装应用明文存储；旧加密数据启动后自动迁移；日志无 Key 明文

## 阶段四：P1 级修复审核

- [x] Task 11: 审核 P1-01 世界书映射差异化
  - [x] SubTask 11.1: 验证 worldbookInjectionForTitle 关键词匹配逻辑
  - [x] SubTask 11.2: 检查关键词匹配是否大小写敏感（可能导致漏匹配）
  - 验证：保存角色后查询 char-wb-* 条目，差异化策略正确

- [x] Task 12: 审核 P1-02 世界书注入状态提示
  - [x] SubTask 12.1: 验证 lastInjectionStatus ref 的更新时机
  - [x] SubTask 12.2: 检查 UI 显示注入条目数的响应式绑定
  - 验证：续写后右侧显示注入 N 条；无触发时显示淡色提示

- [x] Task 13: 审核 P1-03 深度分析取消按钮
  - [x] SubTask 13.1: 验证 AbortController 在分析开始时创建
  - [x] SubTask 13.2: 验证取消按钮点击后 abort() 被调用
  - [x] SubTask 13.3: 检查已接收不完整结果是否被丢弃
  - [x] SubTask 13.4: 检查 AbortController 是否在 onUnmounted 中被 abort（防止组件卸载后请求继续）
  - 验证：分析中点击取消立即停止

- [x] Task 14: 审核 P1-04 风格激活按项目持久化
  - [x] SubTask 14.1: 验证 007 迁移文件正确（ALTER TABLE ADD COLUMN）
  - [x] SubTask 14.2: 验证 style:set-active-for-project IPC 更新 projects.active_style_id
  - [x] SubTask 14.3: 验证 style:get-active-for-project IPC 读取逻辑
  - [x] SubTask 14.4: 检查 loadStyleCards 时按 projectId 恢复选中
  - [x] SubTask 14.5: 检查 watch currentStyleId 时是否正确持久化
  - [x] SubTask 14.6: 检查跨项目切换时是否有竞态（旧项目风格卡 ID 残留）
  - 验证：项目 A 选风格卡 X，切到 B 选 Y，切回 A 仍为 X

- [x] Task 15: 审核 P1-05 仿写空文本校验
  - [x] SubTask 15.1: 验证 EditorSurface.vue 空文本校验
  - [x] SubTask 15.2: 验证 FloatingToolbar.vue 空文本校验
  - [x] SubTask 15.3: 检查 trim() 后空字符串的判断
  - 验证：不选中文本点仿写，弹出提示不发送 LLM 请求

- [x] Task 16: 审核 P1-06 导入同名角色冲突提示
  - [x] SubTask 16.1: 验证导入前名称匹配逻辑
  - [x] SubTask 16.2: 验证三选项（覆盖/跳过/副本）执行正确
  - [x] SubTask 16.3: 检查副本重命名后缀是否唯一（避免与现有名称冲突）
  - 验证：导入同名角色弹出三选项；选择后执行正确

- [x] Task 17: 审核 P1-07 API 错误类型细化
  - [x] SubTask 17.1: 验证 mapError 5 种状态码映射
  - [x] SubTask 17.2: 检查网络错误（fetch reject）是否正确捕获
  - [x] SubTask 17.3: 检查超时错误是否单独处理
  - 验证：配置错误 Key 显示"API Key 无效"

- [x] Task 18: 审核 P1-08 LLM 截断检测
  - [x] SubTask 18.1: 验证 onTruncated 回调检测 finish_reason==='length'
  - [x] SubTask 18.2: 验证 Anthropic API 检测 stop_reason==='max_tokens'
  - [x] SubTask 18.3: 检查截断警告的 UI 显示（黄色警告）
  - 验证：小 max_tokens 调用续写，显示截断警告

- [x] Task 19: 审核 P1-09 统一 LLM 并发控制
  - [x] SubTask 19.1: 验证 globalSemaphore 单例导出
  - [x] SubTask 19.2: 验证所有 LLM fetch 路径（continueWriting/polishText/深度分析/剧场/蒸馏）acquire/release
  - [x] SubTask 19.3: 检查 acquire 后异常时是否在 finally 中 release（防止信号量泄漏）
  - [x] SubTask 19.4: 检查本地模型时 maxConcurrency=10 的切换逻辑
  - 验证：并发 6 时不超限；本地模型时 10

- [x] Task 20: 审核 P1-10 磁盘空间不足提示
  - [x] SubTask 20.1: 验证 Logger.ts ENOSPC 捕获和 diskFull 标志
  - [x] SubTask 20.2: 验证 main.ts DB 写入 ENOSPC 检查
  - [x] SubTask 20.3: 检查 diskFull 标志是否阻止后续写入
  - [x] SubTask 20.4: 检查 diskFull 标志是否有重置机制（应用重启后恢复）
  - 验证：模拟 ENOSPC 时显示中文提示

- [x] Task 21: 审核 P1-11 批量导入失败反馈
  - [x] SubTask 21.1: 验证逐项独立保存逻辑
  - [x] SubTask 21.2: 验证摘要 dialog 显示成功/失败数
  - [x] SubTask 21.3: 检查失败项错误原因的具体性
  - 验证：导入部分失败时弹摘要对话框

- [x] Task 22: 审核 P1-13 发布版禁用 DevTools
  - [x] SubTask 22.1: 验证 webPreferences.devTools = !app.isPackaged
  - [x] SubTask 22.2: 检查菜单项是否同步禁用
  - 验证：打包版 F12 无法打开 DevTools

- [x] Task 23: 审核 P1-14 日志过滤敏感信息
  - [x] SubTask 23.1: 验证 sanitize 函数正则替换 sk-* → ***
  - [x] SubTask 23.2: 验证 sanitize 函数 Bearer token 过滤
  - [x] SubTask 23.3: 验证 500 字符截断逻辑
  - [x] SubTask 23.4: 检查 sanitize 是否应用到所有日志方法（info/warn/error/debug）
  - [x] SubTask 23.5: 检查正则是否误伤正常日志（如包含 sk- 的非 Key 字符串）
  - 验证：日志含 sk-xxx 时显示 ***；长消息截断

- [x] Task 24: 审核 P1-15 IPC 错误处理中间件
  - [x] SubTask 24.1: 验证 withErrorHandler 高阶函数实现
  - [x] SubTask 24.2: 验证至少 10 个核心 IPC handler 被包裹
  - [x] SubTask 24.3: 检查错误返回格式标准化（{ success, error, code }）
  - [x] SubTask 24.4: 检查 withErrorHandler 是否吞掉异常（应记日志 + 返回错误）
  - 验证：handler 异常时返回标准错误对象

- [x] Task 25: 审核 P1-16 关键数据转换单元测试
  - [x] SubTask 25.1: 验证 vitest.config.ts 配置正确
  - [x] SubTask 25.2: 验证 3 个测试文件覆盖正常/旧数据/null/空字符串边界
  - [x] SubTask 25.3: 检查测试是否使用真实函数（非 mock）
  - [x] SubTask 25.4: 检查 characterTransform.ts 纯函数提取是否与原 main.ts 逻辑一致
  - 验证：npm test 全部通过

## 阶段五：架构一致性审核

- [x] Task 26: 审核类型一致性
  - [x] SubTask 26.1: 对比 preload.cjs、preload.ts、electron.d.ts、main.ts 四处 IPC 定义
  - [x] SubTask 26.2: 检查参数类型和返回类型是否一致
  - 验证：四处完全对齐

- [x] Task 27: 审核资源管理
  - [x] SubTask 27.1: 检查 App.vue onCheckDirty/onSaveBeforeClose 监听器在 onUnmounted 中移除
  - [x] SubTask 27.2: 检查 DeepAnalysisPanel.vue AbortController 在 onUnmounted 中 abort
  - [x] SubTask 27.3: 检查 WritingSuggestionsPanel.vue 事件监听器清理
  - [x] SubTask 27.4: 检查 globalSemaphore acquire/release 配对（无泄漏）
  - 验证：无资源泄漏

- [x] Task 28: 审核数据完整性
  - [x] SubTask 28.1: 验证 007 迁移可重复执行（ALTER TABLE 已有列时忽略错误）
  - [x] SubTask 28.2: 验证 project:import-confirm 事务失败时回滚完整
  - [x] SubTask 28.3: 检查软删除一致性（所有 DELETE 使用 is_deleted=1）
  - 验证：迁移和事务无数据损坏风险

## 阶段六：输出审核报告

- [x] Task 29: 汇总审核发现，输出审核报告
  - [x] SubTask 29.1: 列出所有发现项（按严重程度排序）
  - [x] SubTask 29.2: 对每个发现项提供修复建议
  - [x] SubTask 29.3: 标注是否需要立即修复

# Task Dependencies
- Task 1-2（紧急修复审核）优先执行，因为它们是本轮最后修改
- Task 3-25（功能审核）可并行执行
- Task 26-28（架构一致性）依赖前序审核发现
- Task 29（报告）依赖所有前序任务完成
