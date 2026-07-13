# Checklist

## 阶段一：第三方库 CSS 覆盖审核

### Milkdown nord 主题覆盖
- [x] EditorSurface.vue 中 `.ProseMirror` 和 `p` 的 font-size/font-family/line-height 覆盖使用 :deep()
- [x] EditorSurface.vue 中 heading（h1-h6）的 font-family/line-height 不被 nord 主题覆盖（font-size 保留 nord 相对比例）
- [x] EditorSurface.vue 中 blockquote 的 font-family 不被 nord 主题覆盖
- [x] EditorSurface.vue 中 `.novel-body p` 的 text-indent/margin-bottom 使用 :deep() 穿透
- [x] FontSettingsPopover 调整字号后，Milkdown 编辑器内文本实际应用新字号

### NaiveUI 组件覆盖
- [x] 全项目所有 .vue scoped style 中对 NaiveUI 组件内部 DOM 的覆盖使用 :deep()（SettingsView.vue .path-field .n-input 已修复）
- [x] NaiveProvider.vue 的 themeOverrides 配置正确传递品牌色

## 阶段二：超时配置审核

### LLM 调用链路超时
- [x] 蒸馏任务整体超时（WORKER_TIMEOUT_MS）基于文本长度动态计算，上限 3600000ms（60 分钟）
- [x] 蒸馏分段 LLM 调用超时（requestLlm）基于分段长度和 maxTokens 动态计算
- [x] 续写（continueWriting）LLM 调用超时基于输入长度和 maxTokens 动态计算（ai:call-stream handler 已设置动态 apiConfig.timeout）
- [x] 仿写（polishText）LLM 调用超时基于输入长度和 maxTokens 动态计算（已添加 maxTokens: 8192）
- [x] 排版（formatDocument）LLM 调用超时基于输入长度和 maxTokens 动态计算
- [x] 对话补全（handleDialogueCompletionRequest）超时合理（已传递 maxTokens 参数）
- [x] LLMService 的 DEFAULT_TIMEOUT=180000 仅作为兜底，实际调用传递动态超时
- [x] preload.ts SAFETY_TIMEOUT_MS 从 5 分钟提高到 15 分钟

### 动态超时公式宽泛性
- [x] computeDynamicTimeout 对 character/worldbuilding 模式（maxTokens=16384）足够宽泛（新增 maxTokens 参数，每 4096 tokens 增加 30 秒）
- [x] computeDynamicTimeout 对 style 模式（maxTokens=8192）足够宽泛
- [x] 蒸馏整体超时上限（3600000ms/60 分钟）对 10 万字文本足够
- [x] 本地模型超时翻倍逻辑正确

## 阶段三：交互元素可发现性审核

### 滚动条可见性
- [x] 编辑区（EditorSurface）滚动条 thumb 始终可见（非透明）
- [x] 编辑区滚动条 thumb hover 时颜色加深
- [x] 编辑区滚动条 thumb 最小高度 >= 40px
- [x] 全局滚动条 thumb 默认可见（tokens.css 从 transparent 改为 var(--border-neutral-l2)）
- [x] 全局 scrollbar-width 从 none 改为 thin（Firefox 兼容）
- [x] ChapterTree.vue 滚动条 thumb 默认可见（从 transparent 改为 var(--border-neutral-l2)）
- [x] 六大视图各内容面板滚动条可见（继承全局默认）

### 其他交互元素
- [x] 无影响可发现性的 `opacity: 0` 初始状态（动画过渡/折叠状态/标签页关闭按钮等属可接受模式）
- [x] 无影响可发现性的 `transparent` 背景（滚动条轨道除外）

## 阶段四：测试与实现一致性审核

### 硬编码期望值
- [x] ContextWeaver.test.ts 的 minKeep 期望值与实现一致（10 而非 20）
- [x] ContextWeaver.test.ts 的测试描述与测试逻辑一致
- [x] 无测试文件引用已删除的常量（如 MAX_HISTORY_ITEMS）
- [x] 所有测试中的硬编码数字常量与实现代码对应常量一致

## 阶段五：回归验证

### 编译与测试
- [x] vue-tsc (tsconfig.electron.json) 零错误
- [x] vue-tsc (tsconfig.app.json) 零错误
- [x] vitest 全部通过（59 tests passed, 8 test files passed）
- [x] check-preload-sync 通过

### 打包与启动
- [x] repack 打包成功零错误（140.4s）
- [x] 启动验证通过（日志正常写入，验证结果 OK）

## 最终交付标准
- [x] 四类共性问题模式全部排查完毕
- [x] 所有发现的实例已修复
- [x] vue-tsc 零错误
- [x] vitest 全部通过
- [x] check-preload-sync 通过
- [x] repack 打包成功
- [x] 启动验证通过
