# UI 打磨与前端 Bug 修复 Spec

## Why

运行时测试发现两个层面的问题:(1) 前端 `continueWriting` 函数在调用方未传参数时崩溃,阻断续写功能;(2) UI 原型迁移到 Vue 后,存在 6 处视觉/交互不一致(背景不纯黑、浮动工具栏无吸附、硬编码颜色、Rail 注解缺失、卡片动画生硬、张力曲线 tooltip 需检查)。本 Spec 将这两类问题合并处理,确保核心创作闭环可用且视觉统一。

## 约束(用户明确要求)

- **禁止修改原 UI 设计视觉内容**:不改动排版布局、各框大小、范围边界
- 仅修复颜色值、动画过渡、注解文本、工具栏拖拽行为
- 所有新增样式必须使用设计令牌 CSS 变量

## What Changes

### 前端 Bug 修复
- `continueWriting(cursorContext: string)` 改为 `continueWriting(cursorContext?: string)`,参数为空时回退到 `editorContent.value`

### UI 修复 1:编辑区背景不纯黑
- `EditorSurface.vue` 第 490 行 `background: linear-gradient(...)` → `background: var(--bg-base-default)`

### UI 修复 2:浮动工具栏拖拽限制+默认位置+靠边吸附
- `FloatingToolbar.vue` 默认位置改左上角(top:8px, left:8px)
- 拖拽限制在编辑区边界内(已有,需确认)
- 松手时若靠近左/右边缘(≤12px),添加 `docked-left`/`docked-right` class,吸附到边缘
- 靠边后半隐藏(transform:translateX),悬停展开

### UI 修复 3:色调统一
- 搜索所有 Vue 组件 `<style>` 块中的硬编码 `rgba()` 颜色,替换为 CSS 变量
- 替换映射:
  - `rgba(0,0,0,0.3)` → `var(--border-neutral-l3)`
  - `rgba(0,0,0,0.25)` → `var(--border-neutral-l2)`
  - `rgba(255,255,255,0.15)` → `var(--border-neutral-l2)`
  - `rgba(255,255,255,0.01)` → 删除,用 `var(--bg-base-default)`
  - `rgba(184,59,59,0.15)` → `var(--bg-brand-popup)`
  - `rgba(191,165,255,0.15)` / `rgba(124,184,255,0.15)` → 保留(角色专属色)
- `tokens.css` 中的变量定义不修改

### UI 修复 4:Activity Rail 注解统一
- `AppRail.vue` 统一 5 个主项的 title:
  - `writer` → "写作编辑器"
  - `characters` → "角色工坊"
  - `worldbook` → "世界书房"(当前为"世界书")
  - `style-lab` → "风格实验室"
  - `theater` → "交互剧场"(当前为"角色剧场")
- 为所有 5 个主项添加 `<span class="rail-item-label">` 标签注解(当前仅 style-lab 有)
- 标签文本:写作 / 角色 / 世界书 / 风格 / 剧场
- 设置项不加标签

### UI 修复 5:角色卡片悬停动画
- `CharacterCard.vue` 三处过渡改为 0.25s ease + transform:
  - `.character-card`:hover 增加 `translateY(-2px)` + `box-shadow`
  - `.card-hover-actions`:hover 增加 `translateY(0)`(从 `translateY(-4px)` 过渡)
  - `.card-action-btn`:hover 增加 `scale(1.1)`

### UI 修复 6:张力曲线 tooltip
- 检查 `TensionChart.vue` 是否有硬编码颜色(初步检查未发现,需确认)

## Impact

- Affected code:
  - `src/stores/writing.ts` — continueWriting 参数防御
  - `src/views/writer/EditorSurface.vue` — 背景色
  - `src/views/writer/FloatingToolbar.vue` — 拖拽吸附
  - `src/components/AppRail.vue` — title 统一 + label 注解
  - `src/views/characters/CharacterCard.vue` — 悬停动画
  - `src/views/theater/TensionChart.vue` — tooltip 颜色(确认)
  - 所有 Vue 组件 `<style>` 块 — 硬编码颜色替换

## ADDED Requirements

### Requirement: continueWriting 参数防御
The system SHALL allow `continueWriting` to be called without `cursorContext`, falling back to `editorContent.value`.

#### Scenario: 调用方未传参数
- **WHEN** `continueWriting()` 被调用且 `cursorContext` 为 undefined
- **THEN** 使用 `editorContent.value` 作为光标上下文,不抛出异常

### Requirement: 浮动工具栏靠边吸附
The system SHALL dock the floating toolbar to the nearest edge when released within 12px of the editor boundary.

#### Scenario: 拖拽到左边缘
- **WHEN** 用户拖拽工具栏到编辑区左侧 12px 范围内并松手
- **THEN** 工具栏吸附到左边(left:0),添加 `docked-left` class

#### Scenario: 拖拽到右边缘
- **WHEN** 用户拖拽工具栏到编辑区右侧 12px 范围内并松手
- **THEN** 工具栏吸附到右边,添加 `docked-right` class

## MODIFIED Requirements

### Requirement: Activity Rail 注解
所有 5 个主功能区的 rail-item 必须有统一的 title 属性和悬停标签注解。当前仅 style-lab 有标签注解,需扩展到全部 5 项。

### Requirement: 角色卡片悬停动画
角色卡片悬停时应有 translateY 上浮 + box-shadow 效果,操作按钮有 translateY 滑入 + scale 缩放效果,过渡时间统一为 0.25s ease。
