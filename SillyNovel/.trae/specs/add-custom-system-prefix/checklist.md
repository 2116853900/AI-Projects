# 自定义系统前缀注入 Checklist

## 配置存储
- [x] ConfigStore DEFAULT_CONFIG 包含 `customSystemPrefix: ''` 和 `customPrefixEnabled: false`
- [x] initDefaults() 为新字段提供首次初始化
- [x] `getConfigStore().get('customSystemPrefix')` 和 `get('customPrefixEnabled')` 可正常读取

## 注入逻辑
- [x] LLMService.callLLM 在 API 调用前检查 customPrefixEnabled 和 customSystemPrefix
- [x] 启用且非空时，在 messages 头部 unshift `{ role: 'system', content: customSystemPrefix }`
- [x] 注入操作在 messages 副本上进行，不修改调用方原始数组
- [x] 注入位置在所有其他 system 消息之前
- [x] 关闭或为空时不注入
- [x] logger.debug 记录注入事件（不含前缀内容）

## 设置界面
- [x] SettingsView.vue 包含"自定义系统前缀"区域
- [x] n-switch 绑定 customPrefixEnabled
- [x] n-input type="textarea" 绑定 customSystemPrefix
- [x] onMounted 加载现有配置
- [x] handleSave 保存两个字段
- [x] 保存后刷新页面配置保持

## 全路径覆盖
- [x] 续写（ai:call-stream → callLLM）注入生效
- [x] 仿写（callLLM）注入生效
- [x] 分支生成（callLLM）注入生效
- [x] 蒸馏（worker → main → callLLM）注入生效
- [x] 深度分析（callLLM）注入生效
- [x] 剧场推演（theater:send → callLLM）注入生效
- [x] AI 写作建议（ai:analyze-writing → callLLM）注入生效

## 构建验证
- [x] npm run build 零错误
- [x] npm test 全部通过（38/38）
