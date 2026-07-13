"""
SmartExtractor - 综合功能测试脚本
"""
import os
import sys
import json
import zipfile
import tempfile
import shutil

# Add project to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from core.config_manager import ConfigManager
from core.file_identifier import identify_format, is_split_volume, get_first_volume
from core.password_manager import PasswordManager
from core.archive_handler import ArchiveHandler
from core.logger import Logger

TEST_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "test_data")
RESULTS = []

def test(name, condition):
    status = "PASS" if condition else "FAIL"
    RESULTS.append((name, status))
    print(f"  [{status}] {name}")

def setup():
    """创建测试数据"""
    os.makedirs(TEST_DIR, exist_ok=True)
    
    # 创建测试ZIP文件
    zip_path = os.path.join(TEST_DIR, "test_archive.zip")
    with zipfile.ZipFile(zip_path, 'w') as zf:
        zf.writestr("hello.txt", "Hello, SmartExtractor!")
        zf.writestr("data/info.txt", "This is a test file.")
    
    # 创建加密ZIP (使用pyminizip if available)
    # 暂时跳过加密测试
    
    # 创建假的RAR头（用于魔数检测）
    rar_path = os.path.join(TEST_DIR, "fake.rar")
    with open(rar_path, 'wb') as f:
        f.write(b'\x52\x61\x72\x21\x1A\x07\x00' + b'\x00' * 100)
    
    # 创建假的7z头
    sevenz_path = os.path.join(TEST_DIR, "fake.7z")
    with open(sevenz_path, 'wb') as f:
        f.write(b'\x37\x7A\xBC\xAF\x27\x1C' + b'\x00' * 100)
    
    # 创建测试密码文件
    pw_path = os.path.join(TEST_DIR, "passwords.txt")
    with open(pw_path, 'w', encoding='utf-8') as f:
        f.write("password123\n")
        f.write("test1234\n")
        f.write("中文密码测试\n")
    
    print(f"Test data created in: {TEST_DIR}")
    return zip_path, rar_path, sevenz_path, pw_path

def test_config():
    print("\n=== 测试 ConfigManager ===")
    cm = ConfigManager()
    
    # 测试默认值
    test("默认并行数=4", cm.get("parallel_count") == 4)
    test("默认排序=mtime", cm.get("sort_mode") == "mtime")
    
    # 测试设置和保存
    cm.set("parallel_count", 8)
    test("设置并行数=8", cm.get("parallel_count") == 8)
    
    # 测试 get_parallel_count 边界
    cm.set("parallel_count", 0)
    test("并行数下限=1", cm.get_parallel_count() == 1)
    cm.set("parallel_count", 100)
    test("并行数上限=32", cm.get_parallel_count() == 32)
    cm.set("parallel_count", 4)  # restore
    
    # 测试 failed_dir
    fd = cm.get_failed_dir("/tmp/test")
    test("默认问题文件夹包含__Failed__", "__Failed__" in fd)

def test_file_identifier(zip_path, rar_path, sevenz_path):
    print("\n=== 测试 FileIdentifier ===")
    
    # ZIP
    fmt, desc = identify_format(zip_path)
    test(f"ZIP识别: {fmt}", fmt == "ZIP")
    
    # RAR
    fmt, desc = identify_format(rar_path)
    test(f"RAR识别: {fmt}", fmt == "RAR")
    
    # 7z
    fmt, desc = identify_format(sevenz_path)
    test(f"7z识别: {fmt}", fmt == "7Z")
    
    # 不存在的文件
    fmt, desc = identify_format("/nonexistent/file.xxx")
    test(f"不存在文件: {fmt}", fmt == "UNKNOWN")
    
    # 分卷检测
    vol_info = is_split_volume("archive.part1.rar")
    test(f"RAR分卷检测", vol_info is not None and vol_info[1] == "rar")
    
    vol_info = is_split_volume("archive.7z.001")
    test(f"7z分卷检测", vol_info is not None and vol_info[1] == "7z")
    
    vol_info = is_split_volume("normal_file.zip")
    test(f"非分卷文件", vol_info is None)
    
    # get_first_volume
    first = get_first_volume("somefile.part2.rar")
    test(f"分卷首卷获取", first.endswith(".part1.rar") or first.endswith(".rar"))

def test_password_manager(pw_path):
    print("\n=== 测试 PasswordManager ===")
    pm = PasswordManager()
    
    # 清空
    pm.clear_all()
    test("初始密码数=0", pm.count() == 0)
    
    # 添加
    pm.add_password("test123")
    pm.add_password("test123")  # 重复
    test("去重添加", pm.count() == 1)
    
    pm.add_password("password456")
    test("添加第二个", pm.count() == 2)
    
    # 获取
    pws = pm.get_passwords()
    test("获取密码列表", len(pws) == 2)
    
    # 删除
    pm.remove_password("test123")
    test("删除密码", pm.count() == 1)
    
    # 导入
    count = pm.import_from_file(pw_path)
    test(f"从文件导入 {count} 个密码", count >= 2)
    
    # 更新
    pws = pm.get_passwords()
    if pws:
        first_pw = pws[0]
        pm.update_password(first_pw, "updated_pw")
        test("更新密码", "updated_pw" in pm.get_passwords())

def test_logger():
    print("\n=== 测试 Logger ===")
    log = Logger(mask_passwords=True)
    
    # 创建条目
    entry = log.create_entry("/test/file.zip")
    test("创建日志条目", entry is not None)
    
    entry.status = "done"
    entry.password_used = "secret123"
    entry.file_size = 1024 * 1024
    
    # 脱敏
    d = entry.to_dict(mask_password=True)
    test("密码脱敏", d["使用密码"] == "***")
    
    d2 = entry.to_dict(mask_password=False)
    test("密码明文", d2["使用密码"] == "secret123")
    
    # 状态中文
    test("状态中文", entry.status_cn == "已完成")
    
    # 摘要
    summary = log.get_summary()
    test("日志摘要生成", "已完成" in summary)
    
    # 导出TXT
    txt_path = os.path.join(TEST_DIR, "test_log.txt")
    ok = log.export_txt(txt_path)
    test("导出TXT", ok and os.path.exists(txt_path))
    
    # 导出CSV
    csv_path = os.path.join(TEST_DIR, "test_log.csv")
    ok = log.export_csv(csv_path)
    test("导出CSV", ok and os.path.exists(csv_path))

def test_archive_handler(zip_path):
    print("\n=== 测试 ArchiveHandler ===")
    ah = ArchiveHandler()
    
    # 检查7z可用性
    test(f"7z可用: {ah.is_available}", ah.is_available)
    
    if not ah.is_available:
        print("  [SKIP] 7z不可用，跳过后续测试")
        return
    
    # 测试压缩包
    ok, err = ah.test_archive(zip_path)
    test(f"测试ZIP完整性", ok)
    
    # 格式检测
    fmt = ah.detect_format_with_7z(zip_path)
    test(f"7z格式检测: {fmt}", fmt.upper() in ("ZIP", "7Z", ""))
    
    # 加密检测
    is_enc, err = ah.is_encrypted(zip_path)
    test(f"加密检测（非加密ZIP）", not is_enc)
    
    # 获取信息
    info = ah.get_info(zip_path)
    test("获取压缩包信息", isinstance(info, dict))
    
    # 解压测试
    extract_dir = os.path.join(TEST_DIR, "extracted")
    success, msg, speed = ah.extract_archive(zip_path, extract_dir)
    test(f"解压ZIP", success and os.path.exists(os.path.join(extract_dir, "hello.txt")))
    
    # 尝试密码（无加密文件）
    ok, pw, tried = ah.try_passwords(zip_path, ["wrong1", "wrong2"])
    test("密码尝试（非加密=成功）", ok)
    
    # 清理
    shutil.rmtree(extract_dir, ignore_errors=True)

def cleanup():
    shutil.rmtree(TEST_DIR, ignore_errors=True)
    print(f"\n清理测试数据: {TEST_DIR}")

def main():
    print("=" * 60)
    print("SmartExtractor - 综合功能测试")
    print("=" * 60)
    
    zip_path, rar_path, sevenz_path, pw_path = setup()
    
    try:
        test_config()
        test_file_identifier(zip_path, rar_path, sevenz_path)
        test_password_manager(pw_path)
        test_logger()
        test_archive_handler(zip_path)
    finally:
        cleanup()
    
    # 打印结果
    print("\n" + "=" * 60)
    passed = sum(1 for _, s in RESULTS if s == "PASS")
    failed = sum(1 for _, s in RESULTS if s == "FAIL")
    print(f"测试结果: {passed} 通过, {failed} 失败, {len(RESULTS)} 总计")
    print("=" * 60)
    
    if failed > 0:
        print("\n失败项:")
        for name, status in RESULTS:
            if status == "FAIL":
                print(f"  FAIL: {name}")
        sys.exit(1)
    else:
        print("\n✓ 所有测试通过！")
        sys.exit(0)

if __name__ == "__main__":
    main()
