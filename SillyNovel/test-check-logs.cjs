// 检查最新日志
const { execSync } = require('child_process');
const path = require('path');
const home = process.env.USERPROFILE;
const logDir = path.join(home, 'AppData', 'Roaming', 'sillynovel', 'logs');

try {
  const files = execSync(`dir /b /o-d "${logDir}"`).toString().split('\n').filter(Boolean);
  console.log('最新日志文件:', files.slice(0, 3));
  if (files[0]) {
    const content = execSync(`type "${path.join(logDir, files[0])}"`).toString();
    const lines = content.split('\n');
    console.log('总行数:', lines.length);
    console.log('--- 最后 100 行 ---');
    console.log(lines.slice(-100).join('\n'));
  }
} catch (e) {
  console.log('错误:', e.message);
  // 尝试其他可能的日志位置
  const altDirs = [
    path.join(home, 'AppData', 'Local', 'sillynovel', 'logs'),
    path.join(home, 'Documents', 'AI', 'SillyNovel', 'logs'),
    path.join(home, 'AppData', 'Roaming', 'Electron', 'logs'),
  ];
  for (const d of altDirs) {
    try {
      const files = execSync(`dir /b "${d}"`).toString();
      console.log('找到目录:', d, files.substring(0, 200));
    } catch {}
  }
}
