# Checklist

## 数据库与类型
- [x] 迁移文件 005_add_deep_style_fields.sql 创建且幂等
- [x] characters 表新增 secrets_json / scene_slices_json / ambiguities_json 列
- [x] worldbook_entries 表新增 atmosphere / function / metaphor 列
- [x] style_roles 表新增 style_fingerprint_json 列
- [x] StyleFingerprint / Secret / SceneSlice 接口已定义
- [x] CharacterCard 接口新增 secrets / sceneSlices / ambiguities 可选字段
- [x] WorldbookEntry 接口新增 atmosphere / function / metaphor 可选字段
- [x] StyleRole 接口新增 styleFingerprint 可选字段

## 风格分析
- [x] StyleAnalyzer.ts 创建，包含系统 Prompt 与解析逻辑
- [x] style:analyze IPC 处理器注册，调用 LLM 返回 StyleFingerprint
- [x] preload.ts 暴露 style.analyze(text) 方法
- [x] src/types/electron.d.ts 声明 style.analyze 类型
- [x] LLM 返回非 JSON 时返回中文错误

## ContextWeaver 注入
- [x] 风格指纹注入位置在风格卡描述之后、system 世界书之前
- [x] 风格指纹字段全空时回退到 L1 通用人性化指令
- [x] 角色卡 secrets 按暴露程度分级注入（revealed 全注入/hinted 暗示/hinted 提示存在）
- [x] 角色卡 sceneSlices 与当前场景匹配的切片优先注入
- [x] 角色卡 ambiguities 作为角色描述补充注入
- [x] 世界书条目注入格式追加"氛围："和"叙事功能："
- [x] 世界书 metaphor 字段不注入 LLM 上下文

## Prompt 增强
- [x] 蒸馏系统 Prompt 增加多重秘密/情境切片/不确定性提取指令
- [x] 世界书提取系统 Prompt 增加氛围/功能/隐喻提取指令
- [x] 蒸馏 IPC 处理器将 secrets/sceneSlices/ambiguities 持久化到 _json 列
- [x] 世界书提取 IPC 处理器将 atmosphere/function/metaphor 持久化

## 前端 UI
- [x] 风格实验室新增"分析风格"按钮，点击调用 style.analyze
- [x] 风格实验室新增 5 个 textarea 编辑风格指纹
- [x] 角色工坊编辑面板新增 secrets 动态列表（内容/暴露程度/影响范围）
- [x] 角色工坊编辑面板新增 sceneSlices 动态列表（触发情境/行为特征/语言特征）
- [x] 角色工坊编辑面板新增 ambiguities 动态文本列表
- [x] 世界书编辑面板新增 atmosphere / function / metaphor textarea
- [x] 所有新增 UI 使用 design-token CSS 变量
- [x] 所有 IPC 调用包裹 try-catch，中文错误提示

## Store 与 IPC
- [x] character store 读写 secrets / sceneSlices / ambiguities
- [x] worldbook store 读写 atmosphere / function / metaphor
- [x] style store 读写 styleFingerprint
- [x] db:character:save / load 持久化新字段
- [x] db:worldbook:save / load 持久化新字段
- [x] style:* IPC 持久化 styleFingerprint
- [x] 旧数据 NULL 字段返回默认空值

## 构建验证
- [x] vue-tsc --noEmit 零类型错误
- [x] npm.cmd run build 构建通过
- [x] npm.cmd run repack 打包通过
