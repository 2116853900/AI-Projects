# Checklist

## 设置中心
- [x] 顶部菜单栏中与设置重复的功能已移除（AppTitlebar.vue）
- [x] 左下角齿轮入口可正常导航到 /settings（AppRail.vue）
- [x] 设置页新增"文档资源库目录"配置项，支持浏览选择目录并持久化
- [x] 设置页新增"日志输出目录"配置项，支持浏览选择目录并持久化
- [x] 设置页默认模型显示为 deepseek-v4-flash

## 章节编辑
- [x] 标签页与真实章节绑定，点击标签可切换章节内容
- [x] 标签宽度随标题自适应，视觉不再过于窄小
- [x] 关闭标签仅关闭视图，不删除章节数据
- [x] 章节树支持 `# 卷 / ## 章 / ### 节` 三级层级展示
- [x] 点击章节树节点可滚动定位到编辑器对应标题位置
- [x] 右键菜单支持在当前节点下新建子章节

## 状态栏与工具区
- [x] 底部状态栏显示当前模型（deepseek-v4-flash）
- [x] 底部状态栏显示 LLM 提供商（OpenAI 兼容 / Anthropic）
- [x] 底部状态栏显示目标字数 / 当前字数 / 完成百分比
- [x] 续写/仿写/询问角色/世界书功能迁移到固定工具区，不再悬浮遮挡编辑区
- [x] Ctrl+Enter 续写快捷键与右键仿写菜单保留可用

## 角色工坊
- [x] 角色详情面板"编辑"按钮可进入编辑模式
- [x] 编辑模式下可修改角色名称与字段组，保存后更新数据库
- [x] 详情面板折叠/展开使用 0.25s ease 平滑过渡

## 默认模型
- [x] ConfigStore.ts 默认模型为 deepseek-v4-flash
- [x] settings store 默认模型为 deepseek-v4-flash
- [x] main.ts 中所有 deepseek-chat fallback 已更新为 deepseek-v4-flash
- [x] SettingsView.vue 模型名称 placeholder 为 deepseek-v4-flash

## 构建与验证
- [x] `vue-tsc --noEmit` 无类型错误
- [x] `vite build` 编译通过
- [x] 主进程与渲染进程 IPC 新增/修改项类型一致
