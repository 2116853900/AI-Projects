# VidSage Backend Build Script
# 使用 PyInstaller 将 Python 后端打包为单个可执行文件

$ErrorActionPreference = "Stop"

Write-Host "=== VidSage Backend Builder ===" -ForegroundColor Cyan
Write-Host ""

# 1. 安装依赖
Write-Host "[1/3] Installing Python dependencies..." -ForegroundColor Yellow
pip install -r requirements.txt
pip install pyinstaller

# 2. PyInstaller 打包
Write-Host "[2/3] Building backend executable with PyInstaller..." -ForegroundColor Yellow
pyinstaller --onefile `
    --name "vidsage-backend" `
    --hidden-import "uvicorn.logging" `
    --hidden-import "uvicorn.loops.auto" `
    --hidden-import "uvicorn.protocols.http.auto" `
    --hidden-import "sqlalchemy.ext.asyncio" `
    --hidden-import "aiosqlite" `
    --hidden-import "pynvml" `
    --hidden-import "faster_whisper" `
    --hidden-import "cv2" `
    --hidden-import "numpy" `
    --hidden-import "torch" `
    --collect-all "app" `
    --add-data "app;app" `
    --noconsole `
    --clean `
    app/main.py

# 3. 输出结果
Write-Host "[3/3] Build complete!" -ForegroundColor Green
Write-Host ""
Write-Host "Output: dist/vidsage-backend.exe" -ForegroundColor Cyan
Write-Host ""
Write-Host "To run:" -ForegroundColor White
Write-Host "  dist\vidsage-backend.exe" -ForegroundColor Gray
