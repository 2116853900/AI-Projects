# Checklist

## Task 1: D-12 持久化验证脚本
- [x] 脚本 `scripts/verify_d12_persistence.cjs` 创建完成
- [x] 通过 CDP 获取当前项目 ID 成功（9ae21300-162b-4afb-9cc4-a71977a4663b）
- [x] 测试角色卡 JSON 构造完成（所有深度字段非空）
- [x] `db:character:save` 保存成功，返回 id（d12-test-1783500347496）
- [x] `character:load` 立即读取成功
- [x] 立即读取比对：corePersona 非空且一致 ✅
- [x] 立即读取比对：hiddenPersona 非空且一致 ✅
- [x] 立即读取比对：realPersona 非空且一致 ✅
- [x] 立即读取比对：thoughtFragment 非空且一致 ✅
- [x] 立即读取比对：reactionPattern 非空且一致 ✅
- [x] 立即读取比对：appearanceJson 是包含 7 个子字段的对象 ✅
- [x] 重启应用后 `character:load` 读取成功
- [x] 重启后比对：corePersona 非空且一致 ✅
- [x] 重启后比对：hiddenPersona 非空且一致 ✅
- [x] 重启后比对：realPersona 非空且一致 ✅
- [x] 重启后比对：thoughtFragment 非空且一致 ✅
- [x] 重启后比对：reactionPattern 非空且一致 ✅
- [x] 重启后比对：appearanceJson 仍为完整对象 ✅
- [x] 测试角色已删除（`db:character:delete` 返回 success=true）
- [x] 验证报告输出完成（scripts/d12_final_report.json）

## 验收标准

- ✅ 5 个字符串字段（corePersona/hiddenPersona/realPersona/thoughtFragment/reactionPattern）在保存后和重启后均非空且内容与输入一致
- ✅ appearanceJson 是包含 age/face/hair/clothing/shoes/accessories/posture 7 个子字段的对象（非 null、非字符串）
- ✅ 无任何字段为空或丢失，判定通过
