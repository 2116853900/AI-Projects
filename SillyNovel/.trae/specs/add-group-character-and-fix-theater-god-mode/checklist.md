# Checklist

## 阶段一：角色卡群体定位

### 类型定义与白名单
- [x] `electron-main/types/index.ts` Role 类型已新增 `'group'`
- [x] `electron-main/main.ts` 4处 validRoles 白名单已追加 `'group'`（含额外发现的第4316行导入校验）

### 蒸馏 prompt
- [x] `deep-character-extract.ts` role 字段描述已新增 `'group'` 取值说明
- [x] 强制要求已将 `'group'` 纳入角色分类
- [x] few-shot 示例已追加群体角色说明

### UI 组件
- [x] DetailPanel.vue roleLabel computed 新增 `'group'` → `'群体'` 映射
- [x] DetailPanel.vue CSS 新增 `.role-group` 配色（使用 --accent-amber token）
- [x] DetailPanel.vue 编辑模式新增 role 下拉选择控件
- [x] DetailPanel.vue handleSave payload 包含 role 字段
- [x] CharacterCard.vue roleLabel computed 新增 `'group'` → `'群体'` 映射
- [x] CharacterCard.vue CSS 新增 `.role-group` 配色 + 头像背景色
- [x] CharacterWorkshop.vue 组件内 Role 类型已新增 `'group'` + handleSave payload
- [x] RelationshipGraphSection.vue + CharacterGrid.vue Role 类型已同步（额外发现并修复）

## 阶段二：剧场世界书自动匹配

- [x] theater.ts sendMessage 中 `worldbookEntries: []` 已替换为关键词匹配逻辑
- [x] 匹配逻辑复用 writing.ts 的关键词匹配方式（entry.keywords 匹配 userInput）
- [x] god 模式下匹配范围包含 userInput + 场景上下文（location + recentEvents）

## 阶段三：剧场 god 模式 prompt 增强

- [x] ContextWeaver.ts buildSceneState 函数 god 模式下追加专用推演指令
- [x] god 模式下 activeCharacters 已正确注入角色信息（buildCharacterInfo 被调用）

## 阶段四：左侧抽屉图标按钮功能独立化

- [x] 三个 DrawerIconBtn 的 @click 各自绑定独立函数
- [x] 新增 expandDrawerWithSection 函数（展开抽屉 + 设置 activeDrawerSection）
- [x] 抽屉内容根据 activeDrawerSection 自动滚动到对应表单

## 阶段五：回归验证

### 编译与测试
- [x] vue-tsc (tsconfig.electron.json) 零错误 — exit code 0
- [x] vue-tsc (tsconfig.app.json) 零错误 — exit code 0
- [x] vitest 全部通过 — 59 tests passed (8 files)
- [x] check-preload-sync 通过

### 打包与启动
- [x] repack 打包成功零错误 — 总耗时 166.6s
- [x] 启动验证通过 — 进程正常启动、日志正常写入

## 最终交付标准
- [x] 角色卡支持群体定位（类型/UI/prompt 全链路）
- [x] 剧场 god 模式自动匹配世界书并注入上下文
- [x] 剧场 god 模式推演响应有效（角色参与 + 风格控制 + 世界书背景）
- [x] 左侧抽屉三个图标按钮各自独立功能
- [x] vue-tsc 零错误
- [x] vitest 全部通过
- [x] check-preload-sync 通过
- [x] repack 打包成功
- [x] 启动验证通过
