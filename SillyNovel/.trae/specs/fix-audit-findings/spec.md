# 审核发现修复 Spec

## Why
审核 critical-fixes-and-feature-enhancements 实现后发现 8 个严重 bug 和 10 个高危问题。严重 bug 导致 S-04 AI 写作建议、风格分析、P1-02 注入状态提示、P1-04 风格按项目持久化、P1-08 截断检测等功能完全失效，以及 S-02 窗口关闭卡死、API Key 泄露等阻断性问题。必须修复才能交付可用版本。

## What Changes
- 修复 `ai:analyze-writing` 参数签名不匹配（preload 传 2 参数，main.ts 期望 1 对象）
- 补全 preload.cjs 缺失的 `style.analyze` 和 `style.loadHistory` 的 styleId 参数
- 修复 S-02 窗口关闭"保存"路径卡死：简化流程，onCheckDirty 中完成保存后直接返回 'close'
- 修复 S-01 `new` 策略子资源 ID 冲突：为所有子资源生成新 ID 并重映射外键
- 修复 S-01 `overwrite` 策略未级联清理旧子资源
- 修复 P1-02：ContextPanel.vue 消费 lastInjectionStatus 显示注入条目数
- 修复 P1-04：style.ts 接入 setActiveForProject/getActiveForProject IPC
- 修复 P1-08：续写主路径传入 onTruncated 回调 + 渲染进程监听 ai:truncated 显示黄色警告
- 修复 P1-14：Logger sanitize 正则扩展，stack 参数也 sanitize
- 修复 P0-02：对话补全消息增加 requestId 字段
- 修复 P0-04：三个 store 的 catch 块增加 reqId 检查
- 修复 DeepAnalysisPanel onUnmounted abort AbortController
- 修复 P1-06 副本重命名唯一性
- 修复 main.ts 日志泄露 API Key 前 8 字符
- 修复 ipcMain.once 无超时机制

## Impact
- Affected specs: critical-fixes-and-feature-enhancements, audit-critical-fixes-implementation
- Affected code:
  - electron-main/preload.cjs
  - electron-main/main.ts
  - electron-main/services/Logger.ts
  - electron-main/services/LLMService.ts
  - electron-main/workers/distill-worker-entry.ts
  - electron-main/workers/DistillWorker.ts
  - src/stores/style.ts
  - src/stores/character.ts
  - src/stores/worldbook.ts
  - src/views/writer/ContextPanel.vue
  - src/views/writer/DeepAnalysisPanel.vue
  - src/App.vue

## ADDED Requirements

### Requirement: IPC 签名一致性
系统 SHALL 确保 preload.cjs/preload.ts/main.ts/electron.d.ts 四处 IPC 定义完全对齐。

#### Scenario: ai:analyze-writing 参数签名
- **WHEN** 前端调用 `window.silly.ai.analyzeWriting(projectId, chapterId)`
- **THEN** main.ts handler 正确接收 projectId 和 chapterId 两个参数

#### Scenario: style.analyze 可用
- **WHEN** 前端调用 `window.silly.style.analyze(text)`
- **THEN** 请求正确到达 main.ts 的 `style:analyze` handler

### Requirement: S-02 窗口关闭流程可靠
系统 SHALL 在用户选择"保存"时完成保存后正常关闭窗口，不卡死。

#### Scenario: 保存后关闭
- **WHEN** 用户有未保存内容并点击关闭，选择"保存"
- **THEN** 保存完成后窗口正常关闭，不出现永久卡死

#### Scenario: 超时保护
- **WHEN** 渲染进程在 10 秒内未回复 check-dirty 查询
- **THEN** 主进程自动重置 closingGuard 并允许关闭

### Requirement: S-01 导入数据安全
系统 SHALL 确保导入项目不破坏现有数据。

#### Scenario: new 策略无 ID 冲突
- **WHEN** 用户使用"作为新项目导入"
- **THEN** 所有子资源生成新 ID，不覆盖现有数据

#### Scenario: overwrite 策略完整替换
- **WHEN** 用户使用"覆盖已有项目"
- **THEN** 旧项目所有子资源先软删除，再导入新数据

### Requirement: P1-02 注入状态提示可见
系统 SHALL 在续写后显示本次注入的世界书条目数。

#### Scenario: 注入条目数显示
- **WHEN** 续写完成后
- **THEN** 右侧面板显示"本次注入 N 条世界书条目"

### Requirement: P1-04 风格按项目持久化生效
系统 SHALL 在项目切换时正确恢复每个项目的激活风格卡。

#### Scenario: 跨项目风格卡独立
- **WHEN** 项目 A 选风格卡 X，切换到项目 B 选风格卡 Y，再切回项目 A
- **THEN** 项目 A 的激活风格卡仍为 X

### Requirement: P1-08 截断检测用户可感知
系统 SHALL 在 LLM 生成被截断时向用户显示黄色警告。

#### Scenario: 截断警告
- **WHEN** LLM 返回 finish_reason==='length'
- **THEN** 编辑器区域显示黄色警告"生成内容可能被截断，建议缩短上下文或增大 max_tokens"

### Requirement: P1-14 日志过滤完善
系统 SHALL 确保所有格式的 API Key 不写入日志文件。

#### Scenario: Anthropic key 过滤
- **WHEN** 日志消息包含 `sk-ant-api03-xxx` 格式 key
- **THEN** 被 sanitize 正则替换为 `***`

#### Scenario: stack 参数过滤
- **WHEN** Error stack 中包含 API Key
- **THEN** stack 同样被 sanitize 处理

### Requirement: P0-02 对话补全消息可靠
系统 SHALL 确保补全请求与响应正确关联。

#### Scenario: requestId 匹配
- **WHEN** Worker 发送对话补全请求
- **THEN** 响应 handler 校验 requestId 后再 resolve

### Requirement: P0-04 catch 块竞态安全
系统 SHALL 确保过期请求的失败不覆盖新数据。

#### Scenario: catch 块检查 reqId
- **WHEN** 过期请求失败进入 catch 块
- **THEN** 检查 reqId 后决定是否更新 state

## MODIFIED Requirements
（无）

## REMOVED Requirements
（无）
