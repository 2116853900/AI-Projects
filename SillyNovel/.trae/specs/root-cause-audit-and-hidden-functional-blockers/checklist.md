# Checklist

## 阶段一：根因分析

### 近期 bug 根因
- [x] "字号不生效"bug 漏入根因已分析，提出流程改进建议
- [x] "蒸馏超时"bug 漏入根因已分析，提出流程改进建议
- [x] "滚动条不可见"bug 漏入根因已分析，提出流程改进建议
- [x] "测试与实现漂移"bug 漏入根因已分析，提出流程改进建议
- [x] 根因模式总结完成，流程改进建议已记录

## 阶段二：超时设计审查（重点）

### 超时层级关系
- [x] 蒸馏链路超时层级正确：已修复 WORKER_TIMEOUT_MS = 分段数 × 单段超时 × 1.5，确保整体 > 单段
- [x] 续写链路超时层级正确：LLMService < ai:call-stream 动态(720s上限) < SAFETY_TIMEOUT_MS(900s)
- [x] 仿写/排版链路超时层级正确：通过 ai:call 动态超时
- [x] 剧场链路超时层级正确：已修复 theater:send 添加 computeDynamicTimeout
- [x] 每层超时触发后有资源清理（fetch abort / Worker terminate / timer clear / 监听器移除）

### 超时值合理性
- [x] computeDynamicTimeout 输出配额 30s→120s/4096tokens，覆盖慢速云端模型
- [x] WORKER_TIMEOUT_MS 上限 3600000ms→7200000ms(2小时)，覆盖超长文本
- [x] SAFETY_TIMEOUT_MS 15分钟 > ai:call-stream 动态超时上限 12分钟
- [x] 所有超时值单位一致（毫秒）
- [x] 本地模型超时翻倍 2x→3x，覆盖推理速度差异

### 超时触发后用户体验
- [x] 蒸馏超时后用户看到友好中文提示
- [x] 续写超时后用户看到友好提示 + isGenerating 恢复 false
- [x] 仿写/排版超时后用户看到友好提示
- [x] 剧场超时后用户看到友好提示

## 阶段三：隐藏功能阻碍审查

### 配置默认值
- [x] continueWriting 添加 maxTokens: 8192
- [x] generateBranches 添加 maxTokens: 4096
- [x] ai:call-stream 添加 payload.maxTokens 读取，使前端 maxTokens 实际生效
- [x] 蒸馏基线超时补传 apiConfig.maxTokens
- [x] 蒸馏 character/worldbuilding 模式 maxTokens=16384 正确传递

### 错误处理完整性
- [x] SettingsView.vue:305 apiConfig 持久化失败添加 message.error
- [x] settings.ts:82 savePrefixSettings 失败添加 message.error
- [x] Worker 错误传递链路完整（Worker → 主进程 → IPC → 渲染进程 → UI）

### 异步竞态与状态一致性
- [x] writing.ts continueWriting/polishText/formatDocument/generateBranches 有竞态保护（token 机制）✓
- [x] isGenerating 锁定在异常路径也会解锁 ✓
- [x] theater.ts sendMessage 有竞态保护 ✓
- [x] distill 添加并发上限 MAX_CONCURRENT_DISTILL = 3

### IPC 参数校验与 CSS 变量
- [x] theater:send 添加 messages 数组非空校验
- [x] db:character:save 添加 character 对象和 name 非空校验
- [x] CSS 变量定义审查通过，无未定义问题 ✓
- [x] ContextWeaver CSS 变量在所有使用点有 fallback ✓

## 阶段四：修复验证

### 修复完成
- [x] 超时层级与值问题已修复（computeDynamicTimeout / WORKER_TIMEOUT_MS / theater:send / 蒸馏基线）
- [x] 配置默认值与吞错问题已修复（maxTokens 传递 / message.error 添加）
- [x] 竞态与 IPC 校验问题已修复（并发上限 / 参数校验）

## 阶段五：回归验证

### 编译与测试
- [x] vue-tsc (tsconfig.electron.json) 零错误 — exit code 0
- [x] vue-tsc (tsconfig.app.json) 零错误 — exit code 0
- [x] vitest 全部通过 — 59 tests passed (8 files)
- [x] check-preload-sync 通过

### 打包与启动
- [x] repack 打包成功零错误 — 总耗时 161.4s
- [x] 启动验证通过 — 进程正常启动、日志正常写入

## 最终交付标准
- [x] 根因分析完成，流程改进建议已记录
- [x] 超时设计全面审查完成（层级/值/用户体验三个维度）
- [x] 隐藏功能阻碍全面审查完成（配置/错误处理/竞态/CSS变量四个维度）
- [x] 所有发现的问题已修复
- [x] vue-tsc 零错误
- [x] vitest 全部通过
- [x] check-preload-sync 通过
- [x] repack 打包成功
- [x] 启动验证通过
