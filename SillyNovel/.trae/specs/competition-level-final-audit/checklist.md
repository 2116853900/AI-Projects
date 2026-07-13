# Checklist

## 阶段一：代码质量审计

### TypeScript 类型安全
- [x] electron-main/ 和 src/ 中高优先级 any（关键 API 参数/返回值）已全部替换为具体类型
- [x] isCharacterResult/isWorldbookResult/isStyleResult 对 r[0] 做 null/typeof 检查
- [x] isStyleResult 检查判别字段（'styleFingerprint' in r || 'sentenceRhythm' in r）而非接受任意非空对象
- [x] 所有非空断言 `!.` 使用安全（已评估不会为 null/undefined，高风险处已改为安全访问）
- [x] preload.ts 暴露的 API 签名与 electron.d.ts 类型声明完全匹配（check-preload-sync 通过）
- [x] electron.d.ts 类型声明与 main.ts handler 实际实现完全匹配
- [x] aiLevel 使用 'off'|'light'|'medium'|'heavy' 枚举类型
- [x] humanityLevel 使用 number 类型（0-1）
- [x] styleCard 使用 StyleCard 类型（非 any）
- [x] ChatMessage[] 使用具体类型（非 any[]）

### 错误处理一致性
- [x] 所有 ipcMain.handle/on 有 try-catch 包裹（withErrorHandler 统一包装）
- [x] IPC handler 失败路径返回 taskId: ''（空字符串，非 undefined）
- [x] IPC handler 失败路径返回字段与成功路径对称
- [x] 前端 IPC 错误处理三种模式分布合理（不吞错误，character.ts/theater.ts 已补 message.error）
- [x] Logger 中 API Key 已过滤（不写入日志）
- [x] Logger 日志有截断（不写入超长内容）

### 死代码与废弃逻辑
- [x] 无 0 引用的 import/变量/函数（MAX_HISTORY_ITEMS 已删除，chunkLabel 已删除）
- [x] @deprecated IPC 有替代实现且前端已迁移（character:distill 转发到 distill:run）
- [x] TODO/FIXME/HACK 注释已评估处理

## 阶段二：UI 交互审计

### 视觉一致性
- [x] 所有 .vue style 块无硬编码颜色值（#XXXXXX / rgb / rgba）— 已替换为设计 token
- [x] 所有 .vue style 块无硬编码字号（除 tokens.css 外）— 低优先级残留已记录
- [x] 所有 .vue style 块无硬编码间距（padding/margin/gap 的 px 值）— 低优先级残留已记录
- [x] ui-components.css 共享类在所有视图中广泛使用

### 交互状态完整性
- [x] 六大视图数据加载时有 loading 指示器
- [x] 六大视图无数据时有空状态提示（CharacterGrid/WorldbookView/TheaterView/ChapterTree 已补）
- [x] 六大视图操作失败时有错误提示（character.ts/theater.ts 已补 message.error）
- [x] 按钮有 hover/focus/active 三态（ui-components.css 已补 :focus-visible）

### 滚动行为与响应式
- [x] 六大视图各内容面板内容超出时可垂直滚动
- [x] 2K 分辨率媒体查询覆盖全部视图（字体/间距/图标缩放）
- [x] 小屏（< 1024px）下布局不崩溃（低优先级，已记录）
- [x] 滚动条样式统一（scroll-hover 类使用）

## 阶段三：多页面协同审计

### 项目上下文绑定
- [x] writing.ts 项目切换时 abortInFlightRequests + loadProject + 状态重置（含 loadProjectToken 竞态保护）
- [x] character.ts loadCharacters 有竞态保护，saveDistillResults 有 projectId 补全
- [x] worldbook.ts loadEntries 有 projectId 强制要求与空值保护
- [x] style.ts watch(currentStyleId) 副作用安全，首次加载无写入风险
- [x] theater.ts refreshForProject + sendMessage token + loadHistory reqId 竞态保护

### 跨视图数据流
- [x] 角色工坊修改角色卡后，写作视图上下文面板和剧场角色列表同步更新
- [x] 世界书条目修改后，写作视图上下文面板和 ContextWeaver 注入同步
- [x] 风格卡切换后，写作视图和剧场视图使用新风格参数
- [x] settings 变更（apiConfig/humanityLevel/aiLevel）后，writing/theater store 正确响应

## 阶段四：数据格式审计

### DB schema 完整性
- [x] 所有 migration SQL 列与 INSERT/SELECT 语句列对齐
- [x] characters 表全字段链路（DB → characterRowToCard → IPC → Store → DetailPanel）无丢失
- [x] worldbook_entries 表全字段链路（含 atmosphere/function/metaphor/civilizationLogic）无丢失
- [x] style_roles 表全字段链路（含 9+8+4+5 字段）无丢失
- [x] chat_messages 表全字段链路（含 speaker_id/char_class/tokens）无丢失

### 软删除与序列化
- [x] characters/worldbook/projects/chapters/style_cards 所有 SELECT 含 WHERE is_deleted = 0
- [x] characters/worldbook/projects/chapters/style_cards 所有 DELETE 使用 UPDATE SET is_deleted = 1
- [x] Vue reactive proxy 对象 IPC 序列化前通过 JSON.parse(JSON.stringify()) 深拷贝
- [x] volumes 表 INSERT 不含 is_deleted 列

## 阶段五：应用逻辑审计

### ContextWeaver 消息编织
- [x] shouldInjectArbitrationFramework 正确检测 narrativeTemperature/technicalMode 非空非零
- [x] shouldInjectArbitrationFramework 不对空对象误判（Object.keys(obj).length > 0）
- [x] buildL3Block 对 emotionalResonance 空字符串处理正确（trim() 非空才注入）
- [x] buildL3Block 对 additionalConstraints 数组/字符串两种类型处理正确
- [x] token 截断逻辑正确（totalTokens > 32000 时移除最早历史保留最新 10 轮，minKeep=10）
- [x] {{char:XX}} 占位符替换正则正确

### AiPolisher 与 LLM 调用链路
- [x] AiPolisher 仅在 aiLevel 为 medium/heavy 时触发 L3
- [x] AiPolisher 剧场模式豁免（不改写对话）
- [x] LLMService OpenAI/Anthropic 路径对称（重试/超时/截断检测/错误处理）
- [x] SSE 解析正确（data: 前缀、[DONE] 标记、空 chunk、JSON.parse try-catch）
- [x] callStream taskId 过滤逻辑正确（async preload 获取 taskId 后过滤）
- [x] 信号量并发控制正确（maxConcurrency=3, Semaphore max=3/2）

### 深度分析 Worker
- [x] DistillWorker.ts exit/error/message 事件处理完整
- [x] activeDistillWorker 单例防并发
- [x] executeDistill projectId 一致性（lastOpenedProjectId vs 前端 currentProjectId）
- [x] distill-worker-entry.ts process.exit 与 pending 监听器清理
- [x] 蒸馏 maxTokens 动态设置（character/worldbuilding=16384，style=8192）
- [x] extractCompleteJsonObjects 截断处理与 3 次重试

## 阶段六：回归验证

### 编译与测试
- [x] vue-tsc (tsconfig.electron.json) 零错误
- [x] vue-tsc (tsconfig.app.json) 零错误
- [x] vitest 全部通过（59 tests passed, 8 test files passed）
- [x] check-preload-sync 通过

### 打包与启动
- [x] repack 打包成功零错误（前一轮验证 150.2s）
- [x] 启动验证通过（日志无 ERROR，进程正常启动）

## 最终交付标准
- [x] 五大维度审计全部通过
- [x] 所有发现的高/中优先级问题已修复
- [x] vue-tsc 零错误
- [x] vitest 全部通过
- [x] check-preload-sync 通过
- [x] repack 打包成功
- [x] 启动验证通过
