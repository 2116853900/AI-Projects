# 事件监听器泄漏修复（子组件层）Spec

## Why

深度集成审查（P1-001）发现：在风格实验室和角色工坊之间切换 10 次后，JSEventListeners 从 981 累积到 1643（每次净增约 100 个）。之前 `fix-audit-blocking-issues` spec 只修复了顶层视图（StyleLabView.vue / CharacterWorkshop.vue），完全遗漏了它们的深层子组件树。8 个子组件全部使用内联匿名函数注册 DOM 事件监听器且无 `onUnmounted` 清理，导致每次路由切换旧监听器无法被 GC 回收。这是阻断商用发布的唯一问题。

## What Changes

- 修复 8 个子组件的事件监听器泄漏，统一采用 `AbortController` 模式（与 `CharacterWorkshop.vue:603-615` 现有写法一致）
- 修复清单（按贡献量降序）：
  1. `src/views/style-lab/ControlsWrapper.vue` — 14 个/次
  2. `src/views/style-lab/StyleListWrapper.vue` — 5N+3 个/次（N=风格卡数）
  3. `src/views/style-lab/StyleCard.vue` — 5 个/卡/次
  4. `src/views/characters/CharacterCard.vue` — 2 个/卡/次
  5. `src/views/style-lab/HistoryItem.vue` — 1 个/次
  6. `src/views/style-lab/EditorPane.vue` — 1 个/次
  7. `src/views/characters/CharacterToolbar.vue` — 2 个/次
  8. `src/views/characters/DistillStrip.vue` — 1 个/次
- **修复模式**：每个组件在 `onMounted` 前创建 `AbortController`，所有 `addEventListener` 传入 `{ signal }` 选项，`onUnmounted` 中调用 `controller.abort()`

## Impact

- Affected specs:
  - `fix-audit-blocking-issues`（之前只修了顶层，本次补全子组件层）
  - `execute-deep-integration-audit`（P1-001 修复）
- Affected code:
  - `src/views/style-lab/ControlsWrapper.vue`
  - `src/views/style-lab/StyleListWrapper.vue`
  - `src/views/style-lab/StyleCard.vue`
  - `src/views/style-lab/HistoryItem.vue`
  - `src/views/style-lab/EditorPane.vue`
  - `src/views/characters/CharacterCard.vue`
  - `src/views/characters/CharacterToolbar.vue`
  - `src/views/characters/DistillStrip.vue`
- 不修改：顶层视图（StyleLabView.vue / CharacterWorkshop.vue 已正确清理）

## ADDED Requirements

### Requirement: 子组件事件监听器清理

所有在 `onMounted` 中通过 `addEventListener` 注册 DOM 事件监听器的子组件 SHALL 在 `onUnmounted` 中清理这些监听器。统一采用 `AbortController` 模式：

```typescript
const abortController = new AbortController()

onMounted(() => {
  // 所有 addEventListener 传入 { signal: abortController.signal }
  el.addEventListener('click', handler, { signal: abortController.signal })
})

onUnmounted(() => {
  abortController.abort()
})
```

#### Scenario: 路由切换后监听器不累积
- **WHEN** 在风格实验室和角色工坊之间切换 10 次
- **THEN** JSEventListeners 数量不累积（增长 ≤ 10%）
- **AND** 每次切换后旧监听器被 abort 清理

### Requirement: 修复 8 个子组件

以下 8 个组件必须修复：

| 组件 | 当前泄漏数 | 修复方式 |
|------|-----------|----------|
| ControlsWrapper.vue | 14/次 | AbortController + signal |
| StyleListWrapper.vue | 5N+3/次 | AbortController + signal（watch 触发的 addExportButtons 也需绑定 signal） |
| StyleCard.vue | 5/卡/次 | AbortController + signal |
| CharacterCard.vue | 2/卡/次 | AbortController + signal |
| HistoryItem.vue | 1/次 | AbortController + signal |
| EditorPane.vue | 1/次 | AbortController + signal |
| CharacterToolbar.vue | 2/次 | AbortController + signal |
| DistillStrip.vue | 1/次 | AbortController + signal |

## MODIFIED Requirements

无（纯修复，不改变功能行为）

## REMOVED Requirements

无
