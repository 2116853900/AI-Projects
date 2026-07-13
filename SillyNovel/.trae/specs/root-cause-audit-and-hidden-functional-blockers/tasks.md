# Tasks

## 阶段一：根因分析

- [x] Task 1: 近期 bug 根因分析
  - [x] SubTask 1.1: 分析"字号不生效"bug 为什么会漏入：scoped style + 第三方库 DOM 的知识点缺失？缺乏视觉验证？缺乏 E2E 测试？
  - [x] SubTask 1.2: 分析"蒸馏超时"bug 为什么会漏入：硬编码超时值时未考虑长文本场景？缺乏超时层级设计？超时值无文档？
  - [x] SubTask 1.3: 分析"滚动条不可见"bug 为什么会漏入：全局默认 transparent 的设计决策是否有记录？是否考虑过可发现性？
  - [x] SubTask 1.4: 分析"测试与实现漂移"bug 为什么会漏入：修改实现常量时未同步测试？缺乏常量单一来源？
  - [x] SubTask 1.5: 总结根因模式，提出流程改进建议

## 阶段二：超时设计全面审查（重点）

- [x] Task 2: 超时层级关系审查
  - [x] SubTask 2.1: 蒸馏链路超时层级图：发现层级倒挂（WORKER_TIMEOUT_MS 180s < computeDynamicTimeout 250s）
  - [x] SubTask 2.2: 续写链路超时层级图：LLMService < ai:call-stream 动态 < SAFETY_TIMEOUT_MS 15min ✓
  - [x] SubTask 2.3: 仿写/排版链路超时层级图：通过 ai:call 动态超时 ✓
  - [x] SubTask 2.4: 剧场对话链路超时层级图：发现 theater:send 使用硬编码 30s 未动态计算
  - [x] SubTask 2.5: 资源清理审查：fetch abort / Worker terminate / timer clear / 监听器移除均正确

- [x] Task 3: 超时值合理性审查
  - [x] SubTask 3.1: computeDynamicTimeout 各场景值审查：发现输出 token 配额 30s/4096 不足
  - [x] SubTask 3.2: WORKER_TIMEOUT_MS 60min 上限对超长文本不足
  - [x] SubTask 3.3: SAFETY_TIMEOUT_MS 15min > ai:call-stream 动态上限 ✓
  - [x] SubTask 3.4: 超时单位一致（毫秒）✓
  - [x] SubTask 3.5: 本地模型 2x 翻倍不足，应 3x

- [x] Task 4: 超时触发后用户体验审查
  - [x] SubTask 4.1: 蒸馏超时提示审查完成
  - [x] SubTask 4.2: 续写超时提示 + isGenerating 恢复审查完成
  - [x] SubTask 4.3: 仿写/排版超时提示审查完成
  - [x] SubTask 4.4: 剧场超时提示审查完成
  - [x] SubTask 4.5: 超时后重试引导审查完成

## 阶段三：隐藏功能阻碍审查

- [x] Task 5: 配置默认值合理性审查
  - [x] SubTask 5.1: apiConfig 默认值审查完成
  - [x] SubTask 5.2: settings store 默认值审查完成
  - [x] SubTask 5.3: 发现 continueWriting/generateBranches 未传 maxTokens
  - [x] SubTask 5.4: 蒸馏 maxTokens 传递审查完成，发现基线超时未传 maxTokens
  - [x] SubTask 5.5: humanityLevel 默认值审查完成

- [x] Task 6: 错误处理吞错审查
  - [x] SubTask 6.1: Promise.allSettled 调用审查完成
  - [x] SubTask 6.2: .catch 调用审查完成，发现 SettingsView.vue:305 吞错
  - [x] SubTask 6.3: try-catch 吞错审查完成，发现 settings.ts:82 savePrefixSettings 吞错
  - [x] SubTask 6.4: Worker 错误传递链路审查完成

- [x] Task 7: 异步竞态与状态一致性审查
  - [x] SubTask 7.1: writing.ts 竞态保护审查完成（已有 token 机制）✓
  - [x] SubTask 7.2: isGenerating 锁定逻辑审查完成 ✓
  - [x] SubTask 7.3: theater.ts sendMessage 竞态保护审查完成 ✓
  - [x] SubTask 7.4: 发现 distill 使用 Set 无并发上限

- [x] Task 8: IPC 参数校验与 CSS 变量定义审查
  - [x] SubTask 8.1: 发现 theater:send 未校验 messages、db:character:save 无参数校验
  - [x] SubTask 8.2: CSS 变量定义审查完成 ✓
  - [x] SubTask 8.3: ContextWeaver CSS 变量 fallback 审查完成 ✓

## 阶段四：统一修复

- [x] Task 9: 修复超时层级与值问题（基于 Task 2-4 发现）
  - [x] SubTask 9.1: 修复超时层级倒挂：WORKER_TIMEOUT_MS 改为基于分段数 × 单段超时 × 1.5 缓冲
  - [x] SubTask 9.2: 修复超时值不足：computeDynamicTimeout 输出配额 30s→120s/4096、本地 2x→3x、上限 600s→720s
  - [x] SubTask 9.3: 资源清理已有保障，无需额外修复
  - [x] SubTask 9.4: theater:send 添加 computeDynamicTimeout 动态超时
  - [x] SubTask 9.5: 蒸馏基线超时补传 maxTokens

- [x] Task 10: 修复配置默认值与吞错问题（基于 Task 5-6 发现）
  - [x] SubTask 10.1: continueWriting 添加 maxTokens: 8192、generateBranches 添加 maxTokens: 4096
  - [x] SubTask 10.2: SettingsView.vue:305 添加 message.error、settings.ts:82 添加 message.error
  - [x] SubTask 10.3: ai:call-stream 添加 payload.maxTokens 读取，使前端传递的 maxTokens 实际生效

- [x] Task 11: 修复竞态与 IPC 校验问题（基于 Task 7-8 发现）
  - [x] SubTask 11.1: 蒸馏并发上限：MAX_CONCURRENT_DISTILL = 3
  - [x] SubTask 11.2: theater:send 添加 messages 数组校验、db:character:save 添加参数校验
  - [x] SubTask 11.3: CSS 变量无未定义问题，无需修复

## 阶段五：回归验证

- [x] Task 12: 编译与测试回归
  - [x] SubTask 12.1: vue-tsc (tsconfig.electron.json) 零错误 — exit code 0
  - [x] SubTask 12.2: vue-tsc (tsconfig.app.json) 零错误 — exit code 0
  - [x] SubTask 12.3: vitest 全部通过 — 59 tests passed (8 files)
  - [x] SubTask 12.4: check-preload-sync 通过

- [x] Task 13: 打包与启动验证
  - [x] SubTask 13.1: repack 打包成功零错误 — 总耗时 161.4s
  - [x] SubTask 13.2: 启动验证通过 — 进程正常启动、日志正常写入

# Task Dependencies
- Task 1 可独立执行（根因分析）
- Task 2-4 可并行执行（超时审查三个维度）
- Task 5-8 可并行执行（隐藏阻碍审查四个维度）
- Task 9 依赖 Task 2-4 完成
- Task 10 依赖 Task 5-6 完成
- Task 11 依赖 Task 7-8 完成
- Task 9-11 之间可并行（修复不同维度问题）
- Task 12-13 依赖 Task 9-11 全部完成
