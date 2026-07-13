# Checklist

## 模型选择收尾
- [x] SettingsView.vue 云端模型下拉选项为 deepseek-v4-flash / deepseek-v4-pro
- [x] DistillStrip.vue 无模型选择器，仅显示设置页当前模型名
- [x] character.ts 无 selectedModel 相关字段和透传逻辑
- [x] 全项目无其他独立模型选择器

## 风格实验室视觉统一
- [x] StructuralStyleEditor.vue 折叠头部与 .fingerprint-header 视觉一致
- [x] AuthorFingerprintEditor.vue 折叠头部与 .fingerprint-header 视觉一致
- [x] 子风格分组标题使用 .fingerprint-label 的字号/颜色/字重
- [x] 子风格输入框使用 .fingerprint-textarea 的圆角/背景/边框/聚焦态
- [x] 折叠箭头有 0.2s ease 旋转动画
- [x] 字段行间距与 .fingerprint-field 一致

## 文本展示框完整显示
- [x] analyze-textarea 默认高度适应内容，无遮挡
- [x] fingerprint-textarea 默认高度适应内容，无遮挡
- [x] 子风格输入框默认高度适应内容，无遮挡
- [x] textarea 保留 resize: vertical 手动调整能力
- [x] textarea 设置最大高度上限，避免无限拉长

## 全局动画细腻度
- [x] 所有 transition 使用 --duration-fast / --duration-normal + --ease-out / --ease-in-out
- [x] details[open] 展开/收起有平滑动画
- [x] 按钮悬停有 translateY(-1px) 微抬升
- [x] 输入框聚焦有 border-color + box-shadow 双重过渡
- [x] 卡片/列表项入场有 staggered fade + translateY
- [x] AppRail 标签显隐有 opacity + transform 过渡
- [x] 滚动条 thumb hover 有淡入动画
- [x] 无 0s、linear、all 0.3s 等粗糙过渡写法

## 构建验证
- [x] vue-tsc --noEmit 零错误
- [x] vite build 构建成功
- [x] npm run repack 打包成功
