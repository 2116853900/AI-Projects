# Fix Audit v6 All Findings Spec

## Why

审计报告 v6 发现 57 个问题（5 Critical + 13 High + 22 Medium + 17 Low），需系统性修复影响功能正确性、用户体验、安全性和 2K 适配的问题，修复后验证不影响现有功能，并进行深度复审确保无回归。

## What Changes

- 修复 5 个 Critical 问题（动态超时公式、蒸馏回退数据丢失、P0 宪法层丢弃、createDiscreteApi 滥用）
- 修复 13 个 High 问题（错误消息暴露、硬编码 aiLevel、类型不匹配、硬编码字号/间距、2K 适配缺失、背景不符）
- 修复 Medium 问题（监听器泄漏、路由过渡、骨架屏、autoResize NaN、重入保护等）
- 修复影响体验的 Low 问题（错误处理、动画重复、状态重置）
- 跳过非缺陷类 Low（防御性回退、过渡期兼容、合规项标注）
- 修复后验证：vue-tsc 零错误 + repack 打包 + 启动测试
- 深度复审：共性问题 + 关联内容 + 原问题方面

## Impact

- Affected specs: audit-full-system-v6（消费审计结果）
- Affected code: electron-main/utils/dynamicTimeout.ts、electron-main/main.ts、electron-main/preload.ts、electron-main/services/*、src/stores/*、src/views/**、src/components/*、src/providers/NaiveProvider.vue

## ADDED Requirements

### Requirement: 分阶段修复

修复 SHALL 按 4 个优先级阶段执行：

#### 阶段1: Critical 修复（5 项）
- C-01: dynamicTimeout.ts 公式修正（120s→30s，720s→600s）
- C-02: character.ts 蒸馏回退路径修正（result.characters→result.result）
- C-03: writing.ts 续写移除前端关键词预过滤
- C-04: theater.ts 剧场移除前端关键词预过滤
- C-05: 14 个组件 createDiscreteApi 替换为 useMessage/useDialog

#### 阶段2: High 修复（13 项）
- H-01/H-02: withErrorHandler 统一错误中文化拦截
- H-03: creation.ts aiLevel 从设置读取
- H-04: coherence 类型 number
- H-05: preload.ts weaver.build 返回类型补全
- H-06: preload.ts callStream onDone 补全参数
- H-07: 64 处硬编码字号 → var(--body-*)
- H-08: 100+ 处硬编码间距 → var(--spacer-*)
- H-09: 6 个主视图补充 2K 适配
- H-10: AppRail 背景动态切换
- H-11: CharacterWorkshop 背景改 --bg-base-default
- H-12: characterTransform.ts any → 具体类型
- H-13: EvaluateService.ts any → 具体类型

#### 阶段3: Medium 修复（选择性）
- M-03: autoResize.ts NaN 回退
- M-04/M-05: 4 个组件监听器清理
- M-06: StyleLabView 双重加载
- M-11: creation.ts 重入保护
- M-12: 路由切换过渡动画
- M-13: NaiveProvider 补全 Notification/LoadingBar
- M-17: App.vue grid token 化
- M-18: InjectChart 死代码删除
- M-21: creation.ts humanityLevel 传递
- M-22: StyleCheckPanel 2K width token

#### 阶段4: Low 修复（影响体验）
- L-05: DeepAnalysisPanel 分段总数
- L-06: TheaterView ctxMenu 重置
- L-08: WritingPanel/RewritePanel 错误处理
- L-09: @keyframes blink 提取全局

### Requirement: 修复后验证

修复完成后 SHALL 执行：
1. `npx vue-tsc -b` 零错误
2. `node repack.mjs` 打包成功
3. 启动应用验证无崩溃
4. 核心功能抽查（续写/写作/仿写/剧场/排版/深度分析）

### Requirement: 深度复审

验证通过后 SHALL 执行三维度复审：
1. **共性问题复审**：同类问题是否在其他位置存在（如监听器泄漏、硬编码值、any 类型）
2. **关联内容复审**：修复涉及的相邻代码是否受影响
3. **原问题复审**：重新验证修复后的代码是否真正解决问题

## MODIFIED Requirements

无

## REMOVED Requirements

### Requirement: 跳过的非缺陷 Low 项
**Reason**: 以下 Low 项非代码缺陷，无需修复
**Migration**:
- L-01: deep-preset-extract 无 few-shot（优化项）
- L-02: ai_tasks CHECK 约束（优化项）
- L-12: NaiveProvider 回退 #B83B3B（防御性回退，可接受）
- L-13: {{char:XX}} 清理正则更全面（非缺陷）
- L-14: character:distill 过渡期兼容（设计意图）
- L-15: 次要角色提取失败（原文限制）
- L-16/L-17: 合规项标注（非问题）
