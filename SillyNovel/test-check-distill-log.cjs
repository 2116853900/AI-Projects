// 检查蒸馏日志
const { execSync } = require('child_process');
const path = require('path');
const logDir = path.join(process.env.USERPROFILE, 'AppData', 'Roaming', 'sillynovel', 'logs');
const content = execSync(`type "${path.join(logDir, '2026-07-07.log')}"`).toString();
const lines = content.split('\n');
const distillLines = lines.filter(l =>
  l.includes('distill') || l.includes('callLLM') || l.includes('character:distill') ||
  l.includes('timeout') || l.includes('超时') || l.includes('apiConfig')
);
console.log('蒸馏相关日志行数:', distillLines.length);
console.log('--- 最后 50 行 ---');
console.log(distillLines.slice(-50).join('\n'));
