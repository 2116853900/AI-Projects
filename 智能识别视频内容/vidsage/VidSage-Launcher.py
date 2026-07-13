"""
VidSage·智析 - Python 启动器
无需 Node.js，直接运行此文件即可启动完整应用
"""
import sys
import os
import socket
import webbrowser
import threading
import time
import subprocess
import http.server
import socketserver
import json

# ====================== 配置 ======================
BACKEND_PORT = 8000
FRONTEND_PORT = 5173
ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")

# ====================== 静态前端文件 ======================
HTML_CONTENT = """<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>VidSage·智析 - 加载中...</title>
<style>
* { margin:0; padding:0; box-sizing:border-box; }
body {
  width:100vw; height:100vh;
  background:#0A0E27;
  display:flex; align-items:center; justify-content:center;
  font-family:'Segoe UI','Microsoft YaHei',sans-serif;
  color:#E0E6FF;
  overflow:hidden;
}
.container {
  text-align:center;
  animation:fade-in 0.8s ease;
}
.logo {
  font-size:48px;
  font-weight:800;
  background:linear-gradient(135deg,#00F0FF,#7B61FF);
  -webkit-background-clip:text;
  -webkit-text-fill-color:transparent;
  margin-bottom:16px;
  text-shadow:0 0 40px rgba(0,240,255,0.3);
}
.subtitle {
  font-size:18px;
  color:#8890B5;
  margin-bottom:40px;
}
.status {
  font-size:14px;
  color:#5A6090;
  display:flex; flex-direction:column; align-items:center; gap:12px;
}
.spinner {
  width:40px; height:40px;
  border:3px solid rgba(0,240,255,0.1);
  border-top-color:#00F0FF;
  border-radius:50%;
  animation:spin 1s linear infinite;
}
.progress-bar {
  width:300px; height:4px;
  background:rgba(0,240,255,0.1);
  border-radius:2px;
  overflow:hidden;
}
.progress-fill {
  height:100%;
  background:linear-gradient(90deg,#00F0FF,#7B61FF);
  border-radius:2px;
  animation:load 3s ease-in-out infinite;
}
@keyframes spin { to{transform:rotate(360deg)} }
@keyframes fade-in { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
@keyframes load { 0%{width:0%} 50%{width:80%} 100%{width:0%} }
@keyframes glow { 0%,100%{box-shadow:0 0 20px rgba(0,240,255,0.3)} 50%{box-shadow:0 0 40px rgba(0,240,255,0.6)} }
.error-box {
  background:rgba(255,77,106,0.1);
  border:1px solid rgba(255,77,106,0.3);
  border-radius:12px;
  padding:24px 32px;
  margin-top:24px;
  max-width:500px;
}
.error-title { color:#FF4D6A; font-size:16px; font-weight:600; margin-bottom:8px; }
.error-text { color:#8890B5; font-size:13px; line-height:1.6; }
.hint { margin-top:16px; color:#5A6090; font-size:12px; }
</style>
</head>
<body>
<div class="container">
  <div class="logo">VidSage·智析</div>
  <div class="subtitle">AI 视频识别与风格化批量重命名</div>
  <div class="status">
    <div class="spinner"></div>
    <div class="progress-bar"><div class="progress-fill"></div></div>
    <div id="msg">正在检测后端服务...</div>
  </div>
  <div id="error-box" style="display:none" class="error-box">
    <div class="error-title" id="error-title">无法启动服务</div>
    <div class="error-text" id="error-text"></div>
    <div class="hint" id="error-hint"></div>
  </div>
</div>
<script>
async function checkBackend() {
  const msg = document.getElementById('msg');
  const errorBox = document.getElementById('error-box');
  try {
    const r = await fetch('http://localhost:{BACKEND_PORT}/api/health',{method:'GET'});
    if(r.ok) {
      msg.textContent = '后端就绪，正在跳转...';
      window.location.href = 'http://localhost:{FRONTEND_PORT}';
      return;
    }
  } catch(e) {
    msg.textContent = '后端未响应，请检查 Python 依赖是否已安装';
    errorBox.style.display = 'block';
    document.getElementById('error-title').textContent = '后端服务启动失败';
    document.getElementById('error-text').innerHTML = '请在终端运行以下命令安装依赖：<br><br>' +
      '<code style="color:#00F0FF;background:rgba(0,240,255,0.05);padding:4px 8px;border-radius:4px;">cd backend && pip install -r requirements.txt</code><br><br>' +
      '安装完成后，重新运行 VidSage-Launcher.py';
    document.getElementById('error-hint').textContent = '提示：需要 Python 3.10+ 和 pip';
  }
}
setTimeout(checkBackend, 2000);
</script>
</body>
</html>""".replace("{BACKEND_PORT}", str(BACKEND_PORT)).replace("{FRONTEND_PORT}", str(FRONTEND_PORT))


class StaticHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=FRONTEND_DIR, **kwargs)

    def do_GET(self):
        if self.path == "/" or self.path == "/index.html":
            self.send_response(200)
            self.send_header("Content-type", "text/html; charset=utf-8")
            self.end_headers()
            self.wfile.write(HTML_CONTENT.encode("utf-8"))
        else:
            super().do_GET()

    def log_message(self, format, *args):
        pass  # 静默日志


def is_port_in_use(port):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(("127.0.0.1", port)) == 0


def start_backend():
    """启动 Python FastAPI 后端"""
    backend_main = os.path.join(BACKEND_DIR, "app", "main.py")
    if not os.path.exists(backend_main):
        print(f"[ERROR] 后端入口不存在: {backend_main}")
        return

    # 使用 python 启动后端
    python_exe = sys.executable
    env = os.environ.copy()
    env["PYTHONDONTWRITEBYTECODE"] = "1"

    print(f"[BACKEND] 启动 Python 后端: {python_exe} {backend_main}")
    try:
        proc = subprocess.Popen(
            [python_exe, "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", str(BACKEND_PORT)],
            cwd=BACKEND_DIR,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
        )
        print(f"[BACKEND] 进程 PID: {proc.pid}")
        return proc
    except Exception as e:
        import traceback
        print(f"[ERROR] 启动后端失败: {e}")
        traceback.print_exc()
        return None


def start_frontend_server():
    """启动静态文件服务器作为前端"""
    if not os.path.exists(FRONTEND_DIR):
        print(f"[ERROR] 前端目录不存在: {FRONTEND_DIR}")
        return None

    # 使用 Python 内置 http.server
    import http.server
    import socketserver

    class Handler(StaticHandler):
        pass

    try:
        httpd = socketserver.TCPServer(("", FRONTEND_PORT), Handler)
        t = threading.Thread(target=httpd.serve_forever, daemon=True)
        t.start()
        print(f"[FRONTEND] 静态服务器启动: http://localhost:{FRONTEND_PORT}")
        return httpd
    except Exception as e:
        print(f"[ERROR] 启动前端服务器失败: {e}")
        return None


def wait_for_backend(max_wait=60):
    """等待后端就绪"""
    print(f"[HEALTH] 等待后端服务就绪 (最多 {max_wait} 秒)...")
    for i in range(max_wait):
        if is_port_in_use(BACKEND_PORT):
            try:
                import urllib.request
                resp = urllib.request.urlopen(f"http://127.0.0.1:{BACKEND_PORT}/api/health", timeout=2)
                if resp.status == 200:
                    print("[HEALTH] 后端服务就绪!")
                    return True
            except:
                pass
        time.sleep(1)
        print(f"[HEALTH] 等待中... ({i+1}/{max_wait})")
    return False


def main():
    print("=" * 50)
    print("  VidSage·智析 启动器")
    print("  AI 视频识别与风格化批量重命名工具")
    print("=" * 50)
    print()

    # 1. 启动前端静态服务器
    print("[1/3] 启动前端静态服务器...")
    httpd = start_frontend_server()
    if httpd is None:
        print("[FATAL] 前端服务器启动失败，程序退出。")
        sys.exit(1)

    # 2. 启动后端
    print("[2/3] 启动后端 AI 服务...")
    backend_proc = start_backend()
    if backend_proc is None:
        print("[FATAL] 后端启动失败，程序退出。")
        sys.exit(1)

    # 3. 等待后端就绪
    print("[3/3] 等待服务就绪...")
    if not wait_for_backend(60):
        print("[WARNING] 后端未在60秒内就绪，将直接打开浏览器")

    # 4. 打开浏览器
    print()
    print("=" * 50)
    print("  所有服务已启动!")
    print(f"  前端地址: http://localhost:{FRONTEND_PORT}")
    print(f"  后端地址: http://localhost:{BACKEND_PORT}")
    print("=" * 50)
    print()

    try:
        webbrowser.open(f"http://localhost:{FRONTEND_PORT}")
    except:
        pass

    print("按 Ctrl+C 停止所有服务...")
    print()

    # 监控后端输出
    def monitor_backend():
        try:
            for line in iter(backend_proc.stdout.readline, ''):
                if line.strip():
                    print(f"[PYTHON] {line.rstrip()}")
        except:
            pass

    monitor_thread = threading.Thread(target=monitor_backend, daemon=True)
    monitor_thread.start()

    # 等待后端进程结束
    try:
        while True:
            if backend_proc.poll() is not None:
                print(f"[WARN] 后端进程已退出，退出码: {backend_proc.returncode}")
                break
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n[SHUTDOWN] 正在停止服务...")
        if backend_proc:
            backend_proc.terminate()
            try:
                backend_proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                backend_proc.kill()
        if httpd:
            httpd.shutdown()
        print("[SHUTDOWN] 已停止所有服务")


if __name__ == "__main__":
    # 检查端口冲突
    if is_port_in_use(BACKEND_PORT):
        print(f"[WARN] 端口 {BACKEND_PORT} 已被占用，后端可能已在运行")
        print(f"[WARN] 正在打开浏览器: http://localhost:{FRONTEND_PORT}")
        webbrowser.open(f"http://localhost:{FRONTEND_PORT}")
        sys.exit(0)

    if is_port_in_use(FRONTEND_PORT):
        print(f"[WARN] 端口 {FRONTEND_PORT} 已被占用")
        print(f"[INFO] 正在打开浏览器: http://localhost:{FRONTEND_PORT}")
        webbrowser.open(f"http://localhost:{FRONTEND_PORT}")
        sys.exit(0)

    main()
