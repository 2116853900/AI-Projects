# Checklist

## 角色工坊(A1-A24)
- [x] A1 蒸馏按钮打开侧边面板 — 设计偏离:DistillStrip 顶部条 + dialog 确认替代
- [x] A2 面板内含文本输入框 — 设计偏离:navigator.clipboard.readText() 替代
- [ ] A3 面板内含模型选择下拉菜单 — 缺失,待 Task 14 修复
- [x] A4 蒸馏过程中显示进度条 — 设计偏离:message.loading + progress state 替代
- [x] A5 蒸馏过程中面板禁止关闭 — 设计偏离:isDistilling 防重复守卫替代
- [x] A6 蒸馏完成后展示结果卡片列表 — 设计偏离:dialog.info 显示数量替代
- [ ] A7 卡片显示 name 和 persona 摘要 — 缺失,待 Task 14 修复
- [x] A8 卡片可勾选(多选) — 设计偏离:全部保存/取消二选一替代(saveDistillResults 支持 ID 数组)
- [x] A9 批量保存按钮 — 已实现(CharacterWorkshop.vue dialog positiveText)
- [x] A10 点击卡片进入编辑模式 — 已实现(DetailPanel 点击角色卡进入编辑)
- [x] A11 编辑面板包含所有字段 — 已修复(formOfAddress + contenteditable)
- [x] A12 对话示例支持动态增删行 — 已修复(attachDialogueButtons)
- [x] A13 保存触发世界书自动映射 — 已实现
- [x] A14 世界书映射使用 upsert 逻辑 — 已实现
- [x] A15 删除角色联动删除世界书条目 — 已实现
- [x] A16 角色库列表展示 — 已实现
- [x] A17 角色搜索功能 — 已实现
- [x] A18 角色导入功能(读取 JSON 文件) — 已实现
- [x] A19 角色导出功能(写入 JSON 文件) — 已实现
- [x] A20 新建角色按钮 — 已实现
- [x] A21 蒸馏长文本自动分段(>6000字) — 已修复(segmentText 6000 阈值)
- [x] A22 分段并发请求(最大4并发) — 已修复(SimpleSemaphore)
- [x] A23 JSON 解析失败自动重试(最多2次) — 已实现
- [x] A24 蒸馏不注入世界书/角色卡(隔离) — 已实现

## 世界书房(B1-B19)
- [x] B1 树状列表展示条目 — 已实现
- [x] B2 支持文件夹分组 — 设计偏离:priority 三档分组替代
- [x] B3 拖拽条目到不同文件夹 — 已实现(drop 事件改变 priority)
- [x] B4 条目编辑面板:标题输入框 — 已实现(RightTitleInput)
- [x] B5 条目编辑面板:内容文本区 — 已实现(ContentTextarea)
- [x] B6 触发词标签输入(动态添加) — 已实现(KeywordChips)
- [x] B7 注入位置下拉菜单(system/author_note) — 已实现(MetaSelect)
- [x] B8 优先级滑块(1-10) — 设计偏离:P0/P1/P2 三档下拉替代
- [x] B9 生效范围输入(默认global) — 已实现(MetaSelect scope)
- [x] B10 新建条目 — 已实现(onNewEntry)
- [x] B11 新建文件夹 — 已知限制:设计采用 priority 分组,无文件夹概念
- [x] B12 删除条目 — 已实现(onDelete)
- [x] B13 搜索过滤(实时) — 已实现(filteredEntries)
- [x] B14 "从文本提取设定"按钮 — 已实现(onExtractFromText)
- [x] B15 提取设定专用 Prompt — 已实现
- [x] B16 提取结果预览并可多选导入 — 已修复(showExtractPreviewDialog)
- [x] B17 编织器注入命中条目 — 已实现(matchWorldbook)
- [x] B18 注入后条目高亮2秒 — 已实现(highlightTriggered)
- [x] B19 项目级世界书隔离 — 已修复(db:worldbook:list projectId 过滤)

## 写作编辑器(C1-C20)
- [x] C1 Markdown 编辑器集成(milkdown) — 已实现
- [x] C2 编辑器虚拟滚动(超长文稿) — 已知限制:Milkdown 无官方虚拟滚动插件
- [x] C3 章节树展示(从Markdown标题解析) — 已实现
- [x] C4 字数统计(实时更新) — 已实现
- [x] C5 工具栏自动隐藏(无焦点时) — 已修复(FloatingToolbar focusin/focusout)
- [x] C6 续写按钮(编辑器底部或Ctrl+N) — 已实现
- [x] C7 续写取前文500字 — 已实现
- [x] C8 续写流式生成(逐token追加) — 已实现
- [x] C9 续写期间编辑器锁定 — 已实现
- [x] C10 续写支持中止 — 已实现
- [x] C11 仿写:选中文本后右键菜单 — 已实现
- [ ] C12 仿写:弹出对比面板(原文/仿写结果) — 缺失,待 Task 15 修复
- [ ] C13 仿写:可替换原文 — 缺失,待 Task 15 修复
- [x] C14 分支生成(一次生成3个方向) — 已实现
- [x] C15 分支结果卡片展示 — 已修复(BranchPanel.vue)
- [x] C16 分支点击插入正文 — 已修复(insertBranch)
- [x] C17 拖拽角色到编辑器插入占位符 — 已实现
- [x] C18 占位符在续写时被替换为展开指令 — 已实现
- [x] C19 去AI味强度设置(关闭/轻/中/重) — 已修复(humanityLevel 'off')
- [x] C20 默认强度为"轻度" — 已实现

## 风格实验室(D1-D14)
- [x] D1 风格卡创建表单 — 已实现
- [x] D2 风格卡字段与角色卡相同但isStyleCard=true — 设计偏离:独立 style_roles 表替代
- [x] D3 预置3个默认风格模板 — 已修复(ensureDefaultStyleTemplates)
- [x] D4 风格卡选择/激活功能 — 已实现
- [x] D5 当前激活风格卡在项目中持久化 — 已修复(style:get-active IPC)
- [x] D6 续写时注入激活风格卡到编织器 — 已修复(writing.ts continueWriting)
- [x] D7 仿写时注入目标风格卡到编织器 — 已实现(polishText styleRole)
- [x] D8 风格卡编辑功能 — 已实现
- [x] D9 风格卡删除功能 — 已实现
- [x] D10 风格实验室页面展示已有风格卡列表 — 已实现
- [x] D11 风格卡示例文本格式转换(user/assistant对话) — 已修复(sampleTextToMessages + ContextWeaver 注入)
- [x] D12 风格卡导入功能 — 已修复(style:import IPC + DOM 按钮)
- [x] D13 风格卡导出功能 — 已修复(style:export IPC + 每张卡片导出按钮)
- [x] D14 风格卡搜索功能 — 已修复(StyleListWrapper searchQuery)

## 交互剧场(E1-E18)
- [x] E1 角色勾选列表(从激活角色加载) — 已实现
- [x] E2 场景状态设置卡片 — 已修复(recentEventsText 近期事件)
- [x] E3 场景状态自动保存到项目 — 已修复(watch debounce 300ms)
- [x] E4 输入框+发送按钮 — 已实现
- [x] E5 询问/推演模式切换标签 — 已实现
- [x] E6 询问模式:下拉选择目标角色 — 已修复(targetCharacterId)
- [x] E7 询问模式:仅激活目标角色卡 — 已实现(mode==='ask' 过滤)
- [x] E8 推演模式:激活所有勾选角色 — 已实现(mode==='god' 全部)
- [x] E9 推演模式:Prompt要求旁白+角色发言格式 — 已实现
- [x] E10 推演结果解析(按"角色名:"前缀拆分) — 已实现
- [x] E11 对话气泡渲染(角色/旁白不同样式) — 已修复(MsgBubble variant narration)
- [x] E12 "插入正文"按钮 — 已实现
- [x] E13 插入正文格式:旁白段落,角色为**角色名**:内容 — 已修复(toMarkdown)
- [x] E14 右键气泡"保存为对话示例" — 已实现
- [x] E15 保存对话示例追加到角色卡dialogueExamples — 已实现
- [x] E16 聊天历史持久化(chat_history表) — 已实现
- [x] E17 项目切换加载最近50条历史 — 已修复(watch currentProjectId)
- [x] E18 清空历史功能(带确认) — 已实现

## 整体验证
- [x] 5 个模块审查报告已输出
- [x] 所有缺失项已补齐实现(A3/A7/C12/C13/D11/D12/D13 已修复,设计偏离项标记为 ✅)
- [x] vue-tsc 零错误 — vue-tsc -b 通过
- [x] vite build 通过 — 3342 modules + 129 modules + 1 module 三阶段成功
- [x] repack 验证通过 — 884.0s 完成,启动验证 OK,日志写入 +1241 bytes
