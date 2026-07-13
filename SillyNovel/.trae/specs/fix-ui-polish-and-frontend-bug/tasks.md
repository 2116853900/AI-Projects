# Tasks

- [x] Task 1: 修复 continueWriting 参数防御 ✅
  - [x] SubTask 1.1: 修改 `src/stores/writing.ts` 中 `continueWriting(cursorContext: string)` 为 `continueWriting(cursorContext?: string)`,参数为空时回退到 `editorContent.value || ''`
  - [x] SubTask 1.2: 验证 `cursorContext.slice(-500)` 使用回退值,不抛异常

- [x] Task 2: 修复编辑区背景不纯黑 ✅
  - [x] SubTask 2.1: 修改 `src/views/writer/EditorSurface.vue` 第 490 行 `background: linear-gradient(135deg, var(--bg-base-default) 0%, rgba(255, 255, 255, 0.01) 100%)` 为 `background: var(--bg-base-default)`

- [x] Task 3: 修复浮动工具栏默认位置+靠边吸附 ✅
  - [x] SubTask 3.1: 修改 `src/styles/tokens.css` 中 `--pos-toolbar-top` 和 `--pos-toolbar-left` 的默认值为左上角(8px, 8px)
  - [x] SubTask 3.2: 在 `FloatingToolbar.vue` 的 `<style>` 块中添加 `.docked-left`、`.docked-right`、`.dock-hidden` CSS class
  - [x] SubTask 3.3: 在 `FloatingToolbar.vue` 的拖拽 mouseup 处理中添加靠边检测逻辑(EDGE_THRESHOLD=12px),松手时若靠近边缘则添加 docked class 并吸附

- [x] Task 4: 统一 Activity Rail 注解 ✅
  - [x] SubTask 4.1: 修改 `src/components/AppRail.vue` 中 mainItems 数组的 title 值:worldbook 改为 "世界书房",theater 改为 "交互剧场"
  - [x] SubTask 4.2: 修改 `AppRail.vue` 模板,将 `v-if="item.key === 'style-lab'"` 改为始终显示标签(所有 5 个主项都有),标签文本从 item 数据中取
  - [x] SubTask 4.3: 在 mainItems 数组中为每个 item 添加 `label` 字段:写作/角色/世界书/风格/剧场
  - [x] SubTask 4.4: 调整 `.rail-item-label` CSS,使其在 hover 和 active 时显示

- [x] Task 5: 角色卡片悬停动画优化 ✅
  - [x] SubTask 5.1: 修改 `src/views/characters/CharacterCard.vue` 第 159 行 `.character-card` transition 为 `border-color 0.25s ease, background 0.25s ease, box-shadow 0.25s ease, transform 0.25s ease`
  - [x] SubTask 5.2: 修改 `.character-card:hover` 添加 `transform: translateY(-2px)`(注:原无 box-shadow,依据"禁止修改视觉内容"约束不新增)
  - [x] SubTask 5.3: 修改 `.card-hover-actions` 第 296 行 transition 为 `opacity 0.25s ease, transform 0.25s ease`,添加 `transform: translateY(-4px)`
  - [x] SubTask 5.4: 修改 `.character-card:hover .card-hover-actions` 添加 `transform: translateY(0)`
  - [x] SubTask 5.5: 修改 `.card-action-btn` 第 316 行 transition 为 `color 0.2s ease, background 0.2s ease, border-color 0.2s ease, transform 0.15s ease`
  - [x] SubTask 5.6: 修改 `.card-action-btn:hover` 添加 `transform: scale(1.1)`

- [x] Task 6: 硬编码颜色统一替换 ✅
  - [x] SubTask 6.1: 搜索所有 `src/` 目录下 Vue 组件中的硬编码 `rgba()` 颜色(排除 tokens.css) — 共 12 处
  - [x] SubTask 6.2: 按映射表替换 9 处(CharacterToolbar/TheaterView/DistillStrip/ChapterTree/EditorSurface/FloatingToolbar×2)
  - [x] SubTask 6.3: 保留 3 处(App.vue JS 字符串、TreeEntry.vue 动画关键帧 rgba(184,59,59,0.4) 和 (184,59,59,1))

- [x] Task 7: 张力曲线 tooltip 颜色检查 ✅
  - [x] SubTask 7.1: 检查 `src/views/theater/TensionChart.vue` 是否有硬编码颜色 — 无硬编码颜色
  - [x] SubTask 7.2: 已全部使用 CSS 变量,无需修改

- [x] Task 8: 构建验证 ✅
  - [x] SubTask 8.1: 运行 `vue-tsc --noEmit` 确认零错误
  - [x] SubTask 8.2: 运行 `vite build` 确认构建成功
  - [x] SubTask 8.3: 运行 `npm run repack` 打包

# Task Dependencies
- Task 1-7 相互独立,可并行执行
- Task 8 依赖 Task 1-7 全部完成
