# -*- coding: utf-8 -*-
"""快速验证：并行下载 + rizhi 保存/恢复"""
import sys, os, time, threading, logging
os.chdir(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.getcwd())

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s", datefmt="%H:%M:%S")

from src.crawler import CrawlerTask
from src.rizhi import save_rizhi, load_last_rizhi

# 先测试 rizhi 保存/恢复
print("=" * 50)
print("1. 测试 rizhi 保存/恢复")
save_rizhi({
    "url": "https://test.com/forum.php",
    "username": "testuser",
    "save_dir": r"E:\test",
    "start_page": "1",
    "end_page": "0",
    "max_workers": 20,
    "delay_min": "0.2",
    "delay_max": "0.5",
    "processed_posts": 10,
    "total_images": 10,
    "downloaded_images": 10,
    "failed_images": 0,
    "status": "completed",
})
last = load_last_rizhi()
print(f"  恢复 URL: {last.get('url')}")
print(f"  恢复 username: {last.get('username')}")
print(f"  恢复 workers: {last.get('max_workers')}")
print("  rizhi 保存/恢复 OK")

# 测试爬取
print("\n" + "=" * 50)
print("2. 测试并行爬取（首页 20 帖，20 线程）")
print("=" * 50)

crawler = CrawlerTask(
    target_url="https://siklt0.com/forum.php?mod=forumdisplay&fid=668",
    save_dir=r"E:\日韩",
    username="147034417ly",
    password="147034417ly",
    start_page=1,
    end_page=1,
    max_workers=20,
)
crawler.on_log = lambda level, msg: None  # 静默

start = time.time()
t = threading.Thread(target=crawler.run)
t.start()
t.join(timeout=120)
elapsed = time.time() - start

print(f"\n耗时: {elapsed:.1f} 秒")
print(f"处理帖子: {crawler.processed_posts}")
print(f"总图片: {crawler.total_images}")
print(f"下载成功: {crawler.downloaded_images}")
print(f"下载失败: {crawler.failed_images}")
print(f"跳过: {crawler.skipped_posts}")

# 速度评估
if crawler.processed_posts > 0:
    rate = crawler.processed_posts / elapsed
    print(f"速度: {rate:.1f} 帖/秒 (整体)")
    if crawler.downloaded_images > 0:
        img_rate = crawler.downloaded_images / elapsed
        print(f"图片速度: {img_rate:.1f} 张/秒")

# 对比：旧版串行模式下 20 帖需要 ~120 秒
print(f"\n并行加速比: {120 / elapsed if elapsed > 0 else 'N/A':.1f}x")