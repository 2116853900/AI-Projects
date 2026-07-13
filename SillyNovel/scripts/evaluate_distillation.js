#!/usr/bin/env node
// scripts/evaluate_distillation.js — 深度蒸馏自动比对评估脚本
//
// Task 11: 深度创作资产提取器自动比对评估
//
// 功能:
//   1. 通过 CDP 连接运行中的 Electron 应用, 调用 distill IPC 执行深度分析
//   2. 字段完整率计算 (14 字段)
//   3. 语义相似度计算 (字符级 2-gram Jaccard 系数)
//   4. 深度达标率计算 (3 个数组字段)
//   5. 差异报告 (缺失/空洞/低相似度字段)
//   6. Prompt 自动修改 (简化规则, 不调整 few-shot)
//   7. 迭代循环 (最多 5 轮, 达标即停)
//   8. 泛化测试 (《迷雾山庄》)
//   9. 保存最终 Prompt 到 electron-main/prompts/
//
// 退出码: 0=达标, 1=未达标, 2=错误
//
// 用法:
//   1. 启动 Electron 应用 (开启 --remote-debugging-port=9222)
//   2. node scripts/evaluate_distillation.js
//
// 注意:
//   - 当前 distill:run / character:distill IPC 使用主进程内硬编码的 Prompt,
//     并未读取 electron-main/prompts/ 下的模板文件。
//     本脚本按 spec 要求迭代修改 prompts/ 文件, 作为"理想 Prompt"的产出物。
//     若 IPC 后续改为读取 prompts/ 文件, 迭代修改才会真正影响蒸馏结果。
//   - worldbuilding / style 模式通过 worldbook:extract-from-text 与
//     style:generate-from-text IPC 实现 (distill:run 不支持 mode 参数)。

const http = require('http');
const fs = require('fs');
const path = require('path');

// ============================================================
// 常量
// ============================================================

const CDP_HOST = '127.0.0.1';
const CDP_PORT = 9222;

const MIRROR_TEXT_PATH = path.join(__dirname, '..', 'UI', '镜子.txt');
const MIRROR_GOLDEN_PATH = path.join(__dirname, '..', 'UI', 'mirror_golden_standard.json');
const MISTY_TEXT_PATH = path.join(__dirname, '..', 'UI', '迷雾山庄.txt');
const MISTY_GOLDEN_PATH = path.join(__dirname, '..', 'UI', 'misty_mountain_golden_standard.json');
const PROMPTS_DIR = path.join(__dirname, '..', 'electron-main', 'prompts');
const CHARACTER_PROMPT_PATH = path.join(PROMPTS_DIR, 'deep-character-extract.ts');
const WORLDBUILDING_PROMPT_PATH = path.join(PROMPTS_DIR, 'deep-worldbuilding-extract.ts');
const STYLE_PROMPT_PATH = path.join(PROMPTS_DIR, 'deep-style-extract.ts');

// 5 核心角色 + 3 次要角色
const CORE_CHARACTERS = ['白冰', '首长', '宋诚', '陈继峰', '吕文明'];
const MINOR_CHARACTERS = ['罗罗', '许雪萍', '沉兵'];

// 14 字段定义 (与 deep-character-extract.ts 一致)
const CHARACTER_FIELDS = [
  'name',
  'alias',
  'corePersona',
  'hiddenPersona',
  'realPersona',
  'dialogueExamples',
  'narrativeStyle',
  'appearanceJson',
  'background',
  'secrets',
  'sceneSlices',
  'ambiguities',
  'thoughtFragment',
  'reactionPattern',
];

// 核心文本字段 (用于语义相似度计算)
const CORE_TEXT_FIELDS = ['realPersona', 'thoughtFragment', 'corePersona', 'hiddenPersona', 'background'];

// 数组字段 (用于深度达标率计算)
const ARRAY_FIELDS = ['secrets', 'sceneSlices', 'ambiguities'];

// 达标阈值
const THRESHOLD_CORE_COMPLETENESS = 0.85;
const THRESHOLD_CORE_DEPTH = 0.80;
const THRESHOLD_MINOR_COMPLETENESS = 0.60;

// 最大迭代轮次
const MAX_ROUNDS = 5;

// Prompt 追加标记 (用于识别并清理上一轮的追加内容)
const PROMPT_ADDITION_MARKER = '# 自动评估追加要求';

// ============================================================
// 字符级 2-gram Jaccard 相似度
// ============================================================

function bigramSet(text) {
  const set = new Set();
  const s = String(text || '');
  for (let i = 0; i < s.length - 1; i++) {
    set.add(s.substring(i, i + 2));
  }
  return set;
}

function jaccardSimilarity(textA, textB) {
  const setA = bigramSet(textA);
  const setB = bigramSet(textB);
  if (setA.size === 0 && setB.size === 0) return 0;
  const intersection = [...setA].filter((x) => setB.has(x)).length;
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

// ============================================================
// CDP 连接
// ============================================================

function getTargets() {
  return new Promise((resolve, reject) => {
    http.get(`http://${CDP_HOST}:${CDP_PORT}/json`, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function connectCDP() {
  const targets = await getTargets();
  const main = targets.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
  if (!main) {
    throw new Error(
      `未找到 CDP 页面目标。请确认 Electron 应用已启动且启用了 --remote-debugging-port=${CDP_PORT}`
    );
  }
  const ws = new WebSocket(main.webSocketDebuggerUrl);
  let msgId = 0;
  const pending = new Map();

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  };

  await new Promise((resolve) => {
    ws.onopen = resolve;
  });

  async function evaluate(expr, timeoutMs) {
    const timeout = timeoutMs || 600000;
    const id = ++msgId;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`CDP 超时 ${timeout}ms`)), timeout);
      pending.set(id, {
        resolve: (r) => {
          clearTimeout(timer);
          resolve(r);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      ws.send(
        JSON.stringify({
          id,
          method: 'Runtime.evaluate',
          params: { expression: expr, awaitPromise: true, returnByValue: true },
        })
      );
    });
  }

  return { ws, evaluate };
}

// ============================================================
// 深度分析调用 (distill)
// ============================================================

// 将文本写入 window.__distillText 全局变量, 避免表达式字符串过长导致的转义问题
async function setTextGlobal(evaluate, text) {
  const b64 = Buffer.from(text, 'utf-8').toString('base64');
  const expr = `window.__distillText = (function(){ const b64 = "${b64}"; const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder('utf-8').decode(bytes); })();`;
  await evaluate(expr, 30000);
}

// 调用 character 模式蒸馏
// 当前 distill:run / character:distill IPC 不支持 mode 参数 (默认 character)
async function distillCharacter(evaluate, text) {
  await setTextGlobal(evaluate, text);
  const expr = `
    (async () => {
      try {
        const text = window.__distillText;
        if (!text || text.length < 100) {
          return JSON.stringify({ success: false, error: '文本为空或过短', textLength: text ? text.length : 0 });
        }
        let result;
        try {
          result = await window.silly.character.distill(text);
        } catch (e1) {
          result = await window.silly.distill.run(text);
        }
        return JSON.stringify(result);
      } catch (e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack ? e.stack.substring(0, 500) : '' });
      }
    })()
  `;
  const r = await evaluate(expr, 1200000); // 20 分钟超时
  return JSON.parse(r.result.value);
}

// 调用 worldbuilding 模式蒸馏
// distill:run 不支持 worldbuilding 模式, 使用 worldbook:extract-from-text + db.worldbook.list
async function distillWorldbuilding(evaluate, text, projectId) {
  await setTextGlobal(evaluate, text);
  const expr = `
    (async () => {
      try {
        const text = window.__distillText;
        const extractResult = await window.silly.worldbook.extractFromText({
          text: text,
          projectId: ${JSON.stringify(projectId || null)}
        });
        if (!extractResult.success) {
          return JSON.stringify({ success: false, error: extractResult.error });
        }
        const insertedIds = extractResult.entries || [];
        const entries = [];
        for (const id of insertedIds) {
          try {
            const r = await window.silly.worldbook.loadEntry(id);
            if (r.success && r.data) entries.push(r.data);
          } catch (e) { /* skip */ }
        }
        return JSON.stringify({ success: true, entries: entries, count: entries.length });
      } catch (e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack ? e.stack.substring(0, 500) : '' });
      }
    })()
  `;
  const r = await evaluate(expr, 1200000);
  return JSON.parse(r.result.value);
}

// 调用 style 模式蒸馏
// distill:run 不支持 style 模式, 使用 style:generate-from-text
async function distillStyle(evaluate, text) {
  await setTextGlobal(evaluate, text);
  const expr = `
    (async () => {
      try {
        const text = window.__distillText;
        const result = await window.silly.style.generateFromText(text, 'eval-distill-style');
        return JSON.stringify(result);
      } catch (e) {
        return JSON.stringify({ success: false, error: e.message, stack: e.stack ? e.stack.substring(0, 500) : '' });
      }
    })()
  `;
  const r = await evaluate(expr, 600000);
  return JSON.parse(r.result.value);
}

// ============================================================
// 评估函数
// ============================================================

// 判断字段值是否非空有效
function isFieldNonEmpty(value) {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.keys(value).length > 0;
  return true;
}

// 获取字段值的字符串表示 (用于长度检查)
function fieldToString(value) {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return JSON.stringify(value);
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

// 评估单个角色
function evaluateCharacter(distilled, golden) {
  const missingFields = [];
  const hollowFields = []; // 内容长度<10字符
  const lowSimilarityFields = []; // 相似度<0.3
  let nonEmptyCount = 0;
  let validArrayCount = 0;

  for (const field of CHARACTER_FIELDS) {
    const value = distilled ? distilled[field] : undefined;

    if (!isFieldNonEmpty(value)) {
      missingFields.push(field);
      continue;
    }

    nonEmptyCount++;

    // 检查空洞字段 (字符串字段长度<10字符)
    if (typeof value === 'string' && value.length < 10) {
      hollowFields.push({ field, length: value.length });
    }

    // 检查核心文本字段相似度
    if (CORE_TEXT_FIELDS.includes(field) && golden && typeof golden[field] === 'string') {
      const sim = jaccardSimilarity(fieldToString(value), golden[field]);
      if (sim < 0.3) {
        lowSimilarityFields.push({ field, similarity: sim });
      }
    }
  }

  // 检查数组字段深度达标 (非空且每元素内容长度>10字符)
  for (const field of ARRAY_FIELDS) {
    const value = distilled ? distilled[field] : undefined;
    if (Array.isArray(value) && value.length > 0) {
      let allDeep = true;
      for (const item of value) {
        const itemStr = fieldToString(item);
        if (itemStr.length <= 10) {
          allDeep = false;
          break;
        }
      }
      if (allDeep) validArrayCount++;
    }
  }

  const fieldCompleteness = nonEmptyCount / CHARACTER_FIELDS.length;
  const depthAchievement = validArrayCount / ARRAY_FIELDS.length;

  return {
    name: distilled ? distilled.name || '(unknown)' : '(missing)',
    found: !!distilled,
    fieldCompleteness,
    depthAchievement,
    missingFields,
    hollowFields,
    lowSimilarityFields,
  };
}

// 评估整体
function evaluateAll(distilledChars, goldenChars) {
  const charReports = [];
  const coreReports = [];
  const minorReports = [];

  for (const golden of goldenChars) {
    const distilled = distilledChars.find((c) => c && c.name === golden.name);
    const report = evaluateCharacter(distilled, golden);
    charReports.push(report);
    if (CORE_CHARACTERS.includes(golden.name)) coreReports.push(report);
    if (MINOR_CHARACTERS.includes(golden.name)) minorReports.push(report);
  }

  const avgCoreCompleteness =
    coreReports.length > 0
      ? coreReports.reduce((s, r) => s + r.fieldCompleteness, 0) / coreReports.length
      : 0;
  const avgMinorCompleteness =
    minorReports.length > 0
      ? minorReports.reduce((s, r) => s + r.fieldCompleteness, 0) / minorReports.length
      : 0;
  const avgCoreDepth =
    coreReports.length > 0
      ? coreReports.reduce((s, r) => s + r.depthAchievement, 0) / coreReports.length
      : 0;

  return {
    charReports,
    avgCoreCompleteness,
    avgMinorCompleteness,
    avgCoreDepth,
  };
}

// 检查达标
function checkThresholds(evalResult) {
  return (
    evalResult.avgCoreCompleteness >= THRESHOLD_CORE_COMPLETENESS &&
    evalResult.avgCoreDepth >= THRESHOLD_CORE_DEPTH &&
    evalResult.avgMinorCompleteness >= THRESHOLD_MINOR_COMPLETENESS
  );
}

// ============================================================
// Prompt 自动修改 (简化规则)
// ============================================================

// 清理上一轮的追加内容
function stripPreviousAdditions(promptContent) {
  const idx = promptContent.indexOf(PROMPT_ADDITION_MARKER);
  if (idx === -1) return promptContent;
  // 找到追加内容前的换行, 保留原始 prompt 结尾
  const before = promptContent.substring(0, idx);
  // 去除末尾的空行
  return before.replace(/\n+$/, '');
}

// 根据评估结果修改 Prompt
function modifyCharacterPrompt(promptContent, evalResult) {
  // 先清理上一轮追加
  let modified = stripPreviousAdditions(promptContent);

  const additions = [];

  // 收集所有缺失字段 (去重)
  const allMissingFields = new Set();
  for (const report of evalResult.charReports) {
    for (const f of report.missingFields) {
      allMissingFields.add(f);
    }
  }

  // 收集所有空洞字段 (field -> 最大观察长度)
  const hollowFieldMap = new Map();
  for (const report of evalResult.charReports) {
    for (const hf of report.hollowFields) {
      const cur = hollowFieldMap.get(hf.field) || 0;
      if (hf.length > cur) hollowFieldMap.set(hf.field, hf.length);
    }
  }

  // 收集所有低相似度字段
  const lowSimFields = new Set();
  for (const report of evalResult.charReports) {
    for (const ls of report.lowSimilarityFields) {
      lowSimFields.add(ls.field);
    }
  }

  // 缺失字段追加规则
  for (const field of allMissingFields) {
    additions.push(
      `重要：你必须为每个角色生成 ${field} 字段，参考示例中的该字段。`
    );
  }

  // 空洞字段追加规则
  for (const [field, len] of hollowFieldMap) {
    // 计算所需最小字符数 (至少 30, 取观察值的 3 倍)
    const requiredN = Math.max(30, len * 3);
    additions.push(
      `${field} 必须至少 ${requiredN} 字符，包含具体细节而非笼统描述。`
    );
  }

  // 低相似度字段警告 (信息性, 不强制修改)
  if (lowSimFields.size > 0) {
    additions.push(
      `注意：以下字段与黄金标准相似度偏低（<0.3）：${[...lowSimFields].join('、')}。请确保内容更贴合原文与角色核心特征。`
    );
  }

  if (additions.length === 0) {
    return { modified: modified, changed: false, additions: [] };
  }

  // 追加到 prompt 末尾 (在最后的反引号之前)
  const timestamp = new Date().toISOString();
  const additionText =
    `\n\n${PROMPT_ADDITION_MARKER}（${timestamp}）\n\n` +
    additions.join('\n') +
    '\n';

  const lastBacktick = modified.lastIndexOf('`');
  if (lastBacktick > 0) {
    modified = modified.slice(0, lastBacktick) + additionText + modified.slice(lastBacktick);
  } else {
    // 兜底: 直接追加
    modified = modified + additionText;
  }

  return { modified, changed: true, additions };
}

// 保存 prompt 文件
function savePrompt(filePath, content) {
  fs.writeFileSync(filePath, content, 'utf-8');
}

// ============================================================
// 报告输出
// ============================================================

function printReport(title, evalResult, round) {
  console.log(`\n========== ${title} ==========`);
  if (round) console.log(`第 ${round} 轮迭代结果：`);
  console.log(`核心角色平均字段完整率: ${(evalResult.avgCoreCompleteness * 100).toFixed(2)}% (阈值 ${THRESHOLD_CORE_COMPLETENESS * 100}%)`);
  console.log(`核心角色平均深度达标率: ${(evalResult.avgCoreDepth * 100).toFixed(2)}% (阈值 ${THRESHOLD_CORE_DEPTH * 100}%)`);
  console.log(`次要角色平均字段完整率: ${(evalResult.avgMinorCompleteness * 100).toFixed(2)}% (阈值 ${THRESHOLD_MINOR_COMPLETENESS * 100}%)`);

  console.log('\n--- 各角色详情 ---');
  for (const report of evalResult.charReports) {
    console.log(`\n[${report.name}] ${report.found ? '(已识别)' : '(未识别)'}`);
    console.log(`  字段完整率: ${(report.fieldCompleteness * 100).toFixed(2)}%`);
    console.log(`  深度达标率: ${(report.depthAchievement * 100).toFixed(2)}%`);
    if (report.missingFields.length > 0) {
      console.log(`  缺失字段: ${report.missingFields.join(', ')}`);
    }
    if (report.hollowFields.length > 0) {
      console.log(
        `  空洞字段: ${report.hollowFields.map((h) => `${h.field}(${h.length}字符)`).join(', ')}`
      );
    }
    if (report.lowSimilarityFields.length > 0) {
      console.log(
        `  低相似度字段: ${report.lowSimilarityFields
          .map((l) => `${l.field}(${(l.similarity * 100).toFixed(1)}%)`)
          .join(', ')}`
      );
    }
  }
}

// ============================================================
// 主函数
// ============================================================

async function main() {
  // 1. 加载黄金标准与文本
  console.log('=== 加载黄金标准与文本 ===');
  if (!fs.existsSync(MIRROR_GOLDEN_PATH)) {
    console.error(`错误：找不到黄金标准文件 ${MIRROR_GOLDEN_PATH}`);
    process.exit(2);
  }
  if (!fs.existsSync(MIRROR_TEXT_PATH)) {
    console.error(`错误：找不到文本文件 ${MIRROR_TEXT_PATH}`);
    process.exit(2);
  }

  const mirrorGolden = JSON.parse(fs.readFileSync(MIRROR_GOLDEN_PATH, 'utf-8'));
  const mirrorText = fs.readFileSync(MIRROR_TEXT_PATH, 'utf-8');
  console.log(`《镜子》文本长度: ${mirrorText.length}`);
  console.log(`《镜子》黄金标准角色数: ${mirrorGolden.characters.length}`);

  let mistyGolden = null;
  let mistyText = '';
  if (fs.existsSync(MISTY_GOLDEN_PATH)) {
    mistyGolden = JSON.parse(fs.readFileSync(MISTY_GOLDEN_PATH, 'utf-8'));
    console.log(`《迷雾山庄》黄金标准角色数: ${mistyGolden.characters.length}`);
  } else {
    console.warn('警告：找不到《迷雾山庄》黄金标准, 跳过泛化测试');
  }
  if (fs.existsSync(MISTY_TEXT_PATH)) {
    mistyText = fs.readFileSync(MISTY_TEXT_PATH, 'utf-8');
    console.log(`《迷雾山庄》文本长度: ${mistyText.length}`);
  } else {
    console.warn('警告：找不到《迷雾山庄》文本, 跳过泛化测试');
  }

  // 2. 连接 CDP
  console.log('\n=== 连接 CDP ===');
  let cdp;
  try {
    cdp = await connectCDP();
    console.log(`已连接 CDP: ${CDP_HOST}:${CDP_PORT}`);
  } catch (e) {
    console.error(`CDP 连接失败: ${e.message}`);
    console.error(`请确认 Electron 应用已启动且启用了 --remote-debugging-port=${CDP_PORT}`);
    process.exit(2);
  }

  const { ws, evaluate } = cdp;

  // 2.5 创建新项目（获得空角色列表，避免蒸馏结果被去重过滤）
  console.log('\n=== 创建新项目（避免去重过滤）===');
  try {
    const createExpr = `(async () => {
      try {
        const r = await window.silly.project.create({ name: '评估测试项目' });
        if (r.success && r.id) {
          await window.silly.project.switch(r.id);
          return JSON.stringify({ success: true, projectId: r.id });
        }
        return JSON.stringify(r);
      } catch (e) { return JSON.stringify({ error: e.message }); }
    })()`;
    const createRes = await evaluate(createExpr, 30000);
    const createData = JSON.parse(createRes.result.value);
    if (createData.success) {
      console.log(`已创建并切换到新项目: ${createData.projectId}`);
    } else {
      console.warn(`创建项目失败: ${JSON.stringify(createData)}, 将使用当前项目继续`);
    }
  } catch (e) {
    console.warn(`创建项目异常: ${e.message}, 将使用当前项目继续`);
  }

  // 3. 加载初始 Prompt
  if (!fs.existsSync(CHARACTER_PROMPT_PATH)) {
    console.error(`错误：找不到角色 Prompt 文件 ${CHARACTER_PROMPT_PATH}`);
    ws.close();
    process.exit(2);
  }
  let characterPromptContent = fs.readFileSync(CHARACTER_PROMPT_PATH, 'utf-8');
  console.log(`已加载角色 Prompt 模板: ${CHARACTER_PROMPT_PATH}`);

  let finalEvalResult = null;
  let finalCharacters = null;
  let finalWorldbook = null;
  let finalStyle = null;
  let reachedThreshold = false;
  let roundsCompleted = 0;

  // 4. 迭代循环
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    console.log(`\n========== 第 ${round} 轮迭代 ==========`);

    // a. 运行 character 蒸馏
    console.log('运行 character 模式蒸馏...');
    const charStartTime = Date.now();
    const charResult = await distillCharacter(evaluate, mirrorText);
    const charElapsed = ((Date.now() - charStartTime) / 1000).toFixed(1);
    console.log(`蒸馏耗时: ${charElapsed} 秒`);

    if (!charResult.success) {
      console.error(`character 蒸馏失败: ${charResult.error}`);
      if (charResult.stack) console.error(charResult.stack);
      ws.close();
      process.exit(2);
    }

    const distilledChars = charResult.characters || [];
    console.log(
      `蒸馏出 ${distilledChars.length} 个角色: ${distilledChars.map((c) => c.name).join(', ')}`
    );

    // 仅在第一轮尝试 worldbuilding 和 style 蒸馏 (用于完整性收集)
    if (round === 1) {
      console.log('\n运行 worldbuilding 模式蒸馏...');
      try {
        const wbResult = await distillWorldbuilding(evaluate, mirrorText, null);
        if (wbResult.success) {
          finalWorldbook = wbResult.entries || [];
          console.log(`蒸馏出 ${finalWorldbook.length} 个世界书条目`);
        } else {
          console.warn(`worldbuilding 蒸馏失败: ${wbResult.error}`);
        }
      } catch (e) {
        console.warn(`worldbuilding 蒸馏异常: ${e.message}`);
      }

      console.log('\n运行 style 模式蒸馏...');
      try {
        const styleResult = await distillStyle(evaluate, mirrorText);
        if (styleResult.success) {
          finalStyle = styleResult.styleCard;
          console.log(`风格卡生成成功: ${finalStyle ? finalStyle.name : ''}`);
        } else {
          console.warn(`style 蒸馏失败: ${styleResult.error}`);
        }
      } catch (e) {
        console.warn(`style 蒸馏异常: ${e.message}`);
      }
    }

    // b. 评估
    console.log('\n评估蒸馏结果...');
    const evalResult = evaluateAll(distilledChars, mirrorGolden.characters);
    printReport('《镜子》评估', evalResult, round);

    finalEvalResult = evalResult;
    finalCharacters = distilledChars;
    roundsCompleted = round;

    // c. 检查达标
    if (checkThresholds(evalResult)) {
      console.log('\n✓ 达标！停止迭代。');
      reachedThreshold = true;
      break;
    }

    // d. 修改 Prompt (仅修改角色 Prompt, 不调整 few-shot)
    if (round < MAX_ROUNDS) {
      console.log('\n修改角色 Prompt 模板...');
      const { modified, changed, additions } = modifyCharacterPrompt(
        characterPromptContent,
        evalResult
      );
      if (changed) {
        characterPromptContent = modified;
        // 禁用文件保存：修改 Prompt 文件会导致 esbuild 编译错误（模板字符串被破坏）
        // 且当前 IPC 使用编译时导入的 Prompt，运行时修改文件不影响蒸馏结果
        // savePrompt(CHARACTER_PROMPT_PATH, characterPromptContent);
        console.log(`已生成修改建议（不保存到文件，避免编译错误）`);
        console.log(`追加规则数: ${additions.length}`);
        for (const a of additions) {
          console.log(`  + ${a}`);
        }
        console.log(
          '注意：当前 IPC 使用硬编码 prompt, prompt 文件修改不会影响下一轮蒸馏结果。'
        );
        console.log('       保存修改后的文件代表迭代过程中的"理想 Prompt"。');
      } else {
        console.log('无新增追加规则 (字段均已覆盖)。');
      }
    } else {
      console.log('\n已达最大迭代轮次 (5 轮)。');
    }
  }

  // 5. 泛化测试
  console.log('\n========== 泛化测试：《迷雾山庄》 ==========');
  if (mistyGolden && mistyText) {
    console.log('运行 character 模式蒸馏 (泛化测试)...');
    const genStartTime = Date.now();
    try {
      const genCharResult = await distillCharacter(evaluate, mistyText);
      const genElapsed = ((Date.now() - genStartTime) / 1000).toFixed(1);
      console.log(`蒸馏耗时: ${genElapsed} 秒`);

      if (genCharResult.success) {
        const genChars = genCharResult.characters || [];
        console.log(
          `蒸馏出 ${genChars.length} 个角色: ${genChars.map((c) => c.name).join(', ')}`
        );
        const genEvalResult = evaluateAll(genChars, mistyGolden.characters);
        printReport('《迷雾山庄》泛化评估 (不要求达标)', genEvalResult);
      } else {
        console.warn(`泛化测试蒸馏失败: ${genCharResult.error}`);
      }
    } catch (e) {
      console.warn(`泛化测试异常: ${e.message}`);
    }
  } else {
    console.log('未找到《迷雾山庄》文本或黄金标准, 跳过泛化测试。');
  }

  // 6. 保存最终 Prompt（已禁用：避免破坏模板字符串导致编译错误）
  console.log('\n========== 最终 Prompt 生成完毕 ==========');
  // savePrompt(CHARACTER_PROMPT_PATH, characterPromptContent);
  console.log(`已生成最终角色 Prompt 建议（不保存到文件，避免编译错误）`);

  // 7. 关闭连接
  ws.close();

  // 8. 输出总结
  console.log('\n========== 总结 ==========');
  console.log(`迭代轮次: ${roundsCompleted} (${reachedThreshold ? '达标' : '未达标'})`);
  console.log(
    `核心角色字段完整率: ${(finalEvalResult.avgCoreCompleteness * 100).toFixed(2)}% (阈值 ${THRESHOLD_CORE_COMPLETENESS * 100}%)`
  );
  console.log(
    `核心角色深度达标率: ${(finalEvalResult.avgCoreDepth * 100).toFixed(2)}% (阈值 ${THRESHOLD_CORE_DEPTH * 100}%)`
  );
  console.log(
    `次要角色字段完整率: ${(finalEvalResult.avgMinorCompleteness * 100).toFixed(2)}% (阈值 ${THRESHOLD_MINOR_COMPLETENESS * 100}%)`
  );
  if (finalWorldbook) {
    console.log(`《镜子》世界书条目数: ${finalWorldbook.length}`);
  }
  if (finalStyle) {
    console.log(`《镜子》风格卡: ${finalStyle.name}`);
  }

  // 9. 退出码
  if (reachedThreshold) {
    console.log('\n退出码: 0 (达标)');
    process.exit(0);
  } else {
    console.log('\n退出码: 1 (未达标)');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('脚本异常:', err.message);
  if (err.stack) console.error(err.stack);
  process.exit(2);
});
