# SillyNovel 全系统综合审计 v6 Spec

## Why

软件经过多轮迭代后，需要一次覆盖代码、交互、模块联动、功能实现逻辑、UI设计、动画、排版布局的全维度系统审查，发现潜在缺陷、不一致和回归风险，确保交付质量。

## What Changes

- 对主进程（electron-main）所有服务、IPC 处理器、Worker、Prompt、DB 进行代码质量审计
- 对渲染器（src/stores、src/services、src/views、src/components）进行代码质量与交互逻辑审计
- 对 ContextWeaver 与角色卡/世界书/风格实验室/自定义前缀/三层去AI化的模块联动进行一致性审计
- 对续写/写作/仿写/排版/剧场/深度分析/蒸馏的功能实现逻辑与理想要求符合度进行审计
- 对 UI 设计（tokens 一致性、2K 适配、组件还原度）、动画（过渡、加载、反馈）、排版布局（grid、响应式、空白、对齐）进行视觉一致性审计
- 输出审计报告，按严重程度分级（Critical/High/Medium/Low）

## Impact

- Affected specs: 无（纯审计任务，不修改代码）
- Affected code: 全项目（仅审查，不修改）

## ADDED Requirements

### Requirement: 全系统综合审计

系统审计 SHALL 覆盖以下 7 个维度：

#### 维度1: 代码质量
- 类型安全（any 滥用、类型不匹配、electron.d.ts 与 preload/handler 一致性）
- 错误处理（try-catch 完备性、中文提示、日志记录）
- 资源管理（事件监听器清理、AbortController、Worker 终止、DB 连接）
- 死代码与未使用导入

#### 维度2: 交互逻辑
- 用户操作流完整性（按钮→store→IPC→服务→DB→反馈）
- 状态管理一致性（store state 与 DB 同步、响应式更新）
- 边界情况（空数据、超长文本、并发请求、取消机制）
- 快捷键与全局搜索

#### 维度3: 模块联动
- ContextWeaver 消息组装顺序（system 12层、user 4层）
- IPC 通道前后端类型匹配（preload API vs main handler）
- 数据流闭环（创作→ContextWeaver→LLM→AiPolisher→编辑器）
- 四层风格指纹传递链（DB→Store→ContextWeaver→buildL3Block）
- 世界书三级记忆触发与注入

#### 维度4: 功能实现逻辑符合度
- 三层去AI化（L1指令/L2参数/L3后处理）在续写/写作/仿写/剧场的覆盖
- 四层风格指纹（技术性9+结构性8+作者4+叙事5=26字段）完整传递
- 世界书三级（P0宪法/P1场景/P2关系）正确分层
- 深度分析（角色/世界书/风格/预设）四模式解析与进度
- 续写/写作/仿写三模式差异化处理
- 排版分段（5000字/段）与目录联动（#/##/### 三级）
- 软删除与回收站
- 动态超时公式

#### 维度5: UI设计
- tokens.css 一致性（无硬编码颜色/字号/间距）
- 2K 分辨率适配（min-width:1920px + min-resolution:1.5dppx）
- 组件还原度（与设计稿一致）
- NaiveUI Provider 包裹正确性

#### 维度6: 动画
- 过渡动画（路由切换、面板展开/折叠、模态框）
- 加载状态（按钮 loading、骨架屏、进度条）
- 反馈动画（消息提示、成功/错误状态）
- 性能（will-change、transform、避免重排）

#### 维度7: 排版布局
- Grid 布局（3列/2列/1列响应式）
- CSS 变量边界（--sidebar-width/--context-width）
- 空白与对齐（spacer-*、radius-*、text-*）
- 滚动容器与溢出处理

### Requirement: 审计报告格式

审计 SHALL 输出结构化报告：

```markdown
# SillyNovel 全系统审计报告 v6

## 执行摘要
[总体评估、问题数量统计、关键发现]

## 🔴 Critical（阻断级）
[影响功能正常运行的问题]

## 🟠 High（高危）
[影响用户体验或稳定性的问题]

## 🟡 Medium（中危）
[可优化但不影响主流程的问题]

## 🟢 Low（低危）
[代码风格、文档、微小优化]

## ✅ 合规项
[已正确实现的功能点]

## 📊 维度统计
[7个维度的问题分布]
```

### Requirement: 审计方法

审计 SHALL 采用以下方法：
1. **静态分析**：读取源代码，检查类型、错误处理、资源管理
2. **交叉验证**：对比 preload.ts API 与 main.ts handler 的类型匹配
3. **数据流追踪**：从 UI 操作追踪到 DB 写入，验证闭环
4. **设计稿对比**：对比 tokens.css 与各组件的实际使用
5. **并发与竞态**：检查异步操作的取消机制和重入保护

## MODIFIED Requirements

### Requirement: 审计范围
本次审计覆盖以下文件：
- `electron-main/` 24 个 TS 文件
- `src/stores/` 7 个 store
- `src/views/` 7 个顶层视图 + 120+ 子组件
- `src/services/` 服务文件
- `src/components/` 公共组件
- `src/styles/` 样式文件
- `src/router/` 路由配置
- `src/types/` 类型定义

## REMOVED Requirements

无（纯审计任务，不删除任何功能）
