# SmartExtractor 全面审查修复计划

**审查日期:** 2026-06-21
**审查范围:** 全部 18 个源文件 + 6 个测试文件

---

## 第一轮修复（关键 Bug + 安全）

### 修复 1: 配置键不一致 (`main_window.py` + `dialogs.py`)
- `main_window.py:891`: `"shutdown_after_done"` → `"auto_shutdown"`
- `dialogs.py:266`: 统一使用 `"auto_shutdown"` 键，值为 `"none"`/`"shutdown"`/`"hibernate"`
- `main_window.py:891-895`: 根据 `"auto_shutdown"` 值处理关机/休眠

### 修复 2: password_manager 方法名不一致 (`side_panel.py` + `dialogs.py`)
- 统一 `PasswordManager` API：`get_all()` → `get_passwords()`, `add()` → `add_password()`, `remove()` → `remove_password()`

### 修复 3: archive_handler 编码问题 (125行)
- 使用 `locale.getpreferredencoding()` 替代硬编码 `utf-8`

### 修复 4: archive_handler 退出码 1 处理 (155行)
- `test_archive` 将 `code in (0, 1)` 视为成功

### 修复 5: config_manager 非原子写入 (67-70行)
- 使用临时文件 + `os.replace` 原子写入

### 修复 6: password_manager 非原子写入 (38-44行)
- 同上

### 修复 7: queue_manager 跳过非 pending 项 (500-501行)
- 修复 `_next_index` 跳过逻辑

### 修复 8: queue_manager remove_item 活跃 worker (365-374行)
- 修复索引偏移处理

### 修复 9: delegates.py sizeHint 错误 (152行)
- 修复为返回正确的 `QSize`

### 修复 10: side_panel.py findChildren 索引假设 (71-73行)
- 使用 `setObjectName` + `findChild` 替代

### 修复 11: side_panel.py span_angle 为零 (120行)
- 使用 `max(span_angle, 1)` 保底

### 修复 12: file_identifier.py get_all_volumes 崩溃 (264行)
- 添加 `re.search` 返回 None 检查

### 修复 13: main.py 缺少异常处理 (83行, 85行)
- 添加 try-except

### 修复 14: 测试假阳性 (`test_win11_effects.py:41-45`)
- 添加断言

### 修复 15: main_window.py 直接访问私有属性
- 添加公共方法或使用属性

### 修复 16: models.py 直接访问 password_manager
- 通过 QueueManager 公共接口

### 修复 17: 版本号更新
- v3.0.1 → v3.0.2