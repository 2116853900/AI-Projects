# Checklist

## 阶段一：Prompt 修改

- [x] deep-character-extract.ts 新增第 15 字段 role 定义（protagonist/supporting/antagonist）
- [x] Prompt 包含白冰 few-shot 示例（主角，全字段，含 role: "protagonist"）
- [x] Prompt 包含罗罗 few-shot 示例（次要角色，简化字段，含 role: "supporting"，hiddenPersona/thoughtFragment/ambiguities 为空）
- [x] 强制要求清单第 1 条按 role 区分（主要角色 15 字段必填；次要角色 11 字段必填，3 字段可空）
- [x] 强制要求清单第 9 条增强（必须提取所有有名字角色，包括仅出现 1-2 次的次要角色）
- [x] dialogueExamples 要求按 role 分级（主要角色 ≥3 组；次要角色 ≥1 组）

## 阶段二：完整率检查差异化

- [x] CHARACTER_REQUIRED_FIELDS 拆分为 CHARACTER_MAIN_REQUIRED_FIELDS（14 字段）和 CHARACTER_SECONDARY_REQUIRED_FIELDS（11 字段）
- [x] CHARACTER_MAIN_REQUIRED_FIELDS 含全部 14 深度字段（不含 role）
- [x] CHARACTER_SECONDARY_REQUIRED_FIELDS 不含 hiddenPersona/thoughtFragment/ambiguities
- [x] checkCharacterFieldCompleteness 按 role 选择必填集
- [x] role 缺失或非法时按次要角色处理（11 字段）
- [x] 次要角色 hiddenPersona="" 不扣分
- [x] 主要角色 hiddenPersona="" 扣分

## 阶段三：role 字段兜底

- [x] distill-worker-entry.ts 归一化时为缺少 role 的角色填充 'supporting'
- [x] distill-worker-entry.ts 归一化时为非法 role 值修正为 'supporting'
- [x] main.ts executeDistill 中为缺少 role 的角色填充 'supporting'
- [x] main.ts executeDistill 中为非法 role 值修正为 'supporting'

## 阶段四：构建与测试

- [x] npm run build 零错误通过
- [x] npm test 所有测试通过（38/38 通过）
- [x] npm run repack 打包成功（启动验证 OK，耗时 161.6s）
