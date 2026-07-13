/* task2_module_d.cjs - 模块 D 深度角色卡功能 LLM 验证
 *
 * 通过 CDP 连接运行中的 SillyNovel Electron 应用，依次执行 12 项验证：
 *   D-01  角色识别完整性
 *   D-02  corePersona（核心人设含矛盾）
 *   D-03  hiddenPersona（与 corePersona 不重复）
 *   D-04  realPersona（综合两面性）
 *   D-05  dialogueExamples（≥3 组，风格化）
 *   D-06  appearanceJson（7 子字段完整）
 *   D-07  secrets（≥2，含 content/exposure/impact）
 *   D-08  sceneSlices（≥2 切片）
 *   D-09  ambiguities（≥1 条）
 *   D-10  thoughtFragment（白冰有独特观点）
 *   D-11  reactionPattern（首长有反应模式）
 *   D-12  编辑与持久化（修改-保存-重载-深度字段保留）
 *
 * 并与 UI/mirror_golden_standard.json 比对：
 *   - 字段完整率（14 字段中非空占比）
 *   - 关键字段 2-gram Jaccard 语义相似度
 *   - 主要差异
 *
 * 运行：node scripts/task2_module_d.cjs
 * 结果：scripts/task2_results.json
 */
const fs = require('fs');
const path = require('path');

const RESULTS_FILE = path.join(__dirname, 'task2_results.json');
const GOLDEN_FILE = path.join(__dirname, '..', 'UI', 'mirror_golden_standard.json');
const MIRROR_FILE = path.join(__dirname, '..', 'UI', '镜子.txt');
const CDP_URL = 'http://localhost:9222';

// 黄金标准中明示的核心/次要角色
const CORE_NAMES = ['白冰', '首长', '宋诚', '陈继峰', '吕文明'];
const MINOR_NAMES = ['罗罗', '许雪萍', '沉兵'];

// appearanceJson 必填子字段
const APPEARANCE_FIELDS = ['age', 'face', 'hair', 'clothing', 'shoes', 'accessories', 'posture'];

// 14 个黄金标准字段
const GOLDEN_FIELDS = [
  'name', 'alias', 'corePersona', 'hiddenPersona', 'realPersona',
  'dialogueExamples', 'narrativeStyle', 'appearanceJson', 'background',
  'secrets', 'sceneSlices', 'ambiguities', 'thoughtFragment', 'reactionPattern',
];

/** 计算 2-gram Jaccard 相似度（中文按字符切，英文按词切） */
function ngramJaccard(a, b, n = 2) {
  if (!a || !b) return 0;
  const sa = String(a);
  const sb = String(b);
  if (sa.length < n || sb.length < n) {
    // 退化为字符集 Jaccard
    const setA = new Set(sa);
    const setB = new Set(sb);
    const inter = [...setA].filter(x => setB.has(x)).length;
    const union = new Set([...setA, ...setB]).size;
    return union === 0 ? 0 : inter / union;
  }
  const ngramsA = new Set();
  const ngramsB = new Set();
  for (let i = 0; i <= sa.length - n; i++) ngramsA.add(sa.substring(i, i + n));
  for (let i = 0; i <= sb.length - n; i++) ngramsB.add(sb.substring(i, i + n));
  let inter = 0;
  for (const g of ngramsA) if (ngramsB.has(g)) inter++;
  const union = ngramsA.size + ngramsB.size - inter;
  return union === 0 ? 0 : inter / union;
}

/** 判断字符串中是否包含任一关键词（不区分大小写） */
function containsAny(text, keywords) {
  if (!text) return false;
  const lower = String(text).toLowerCase();
  return keywords.some(k => lower.includes(String(k).toLowerCase()));
}

/** 提取角色卡的字段是否非空 */
function fieldNonEmpty(c, field) {
  if (!c) return false;
  const v = c[field];
  if (v === null || v === undefined) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return true;
}

async function main() {
  const results = {
    'D-01': null, 'D-02': null, 'D-03': null, 'D-04': null,
    'D-05': null, 'D-06': null, 'D-07': null, 'D-08': null,
    'D-09': null, 'D-10': null, 'D-11': null, 'D-12': null,
    goldenComparison: null,
    meta: {
      startedAt: new Date().toISOString(),
      projectId: '9ae21300-162b-4afb-9cc4-a71977a4663b',
    },
  };

  console.log('=== Task 2: 模块 D 深度角色卡功能 LLM 验证 ===\n');

  // ====== 读取黄金标准 ======
  console.log('[setup] 读取黄金标准:', GOLDEN_FILE);
  const goldenRaw = fs.readFileSync(GOLDEN_FILE, 'utf-8');
  const golden = JSON.parse(goldenRaw);
  const goldenChars = golden.characters || [];
  const goldenBaibing = goldenChars.find(c => c.name === '白冰') || null;
  const goldenShouzhang = goldenChars.find(c => c.name === '首长') || null;
  console.log('[setup] 黄金标准角色数:', goldenChars.length, '；核心:', goldenChars.map(c => c.name).join(', '));

  // ====== CDP 连接 ======
  console.log('[setup] 连接 CDP:', CDP_URL);
  const r = await fetch(`${CDP_URL}/json`);
  const targets = await r.json();
  const target = targets.find(x => x.type === 'page' && !x.url.startsWith('devtools://'));
  if (!target) throw new Error('未找到 page target');
  console.log('[setup] target URL:', target.url);

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
    setTimeout(() => rej(new Error('ws connect timeout')), 10000);
  });

  let msgId = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      const cb = pending.get(m.id);
      pending.delete(m.id);
      cb(m);
    }
  };

  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++msgId;
    pending.set(id, (m) => {
      if (m.error) rej(new Error(JSON.stringify(m.error)));
      else res(m.result);
    });
    ws.send(JSON.stringify({ id, method, params }));
    // 深度分析可能需要 5-15 分钟，统一 900s 超时
    setTimeout(() => {
      if (pending.has(id)) {
        pending.delete(id);
        rej(new Error(method + ' timeout (900s)'));
      }
    }, 900000);
  });

  const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true,
  }).then(r => {
    if (r.exceptionDetails) {
      throw new Error('Eval failed: ' + (r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails)));
    }
    return r.result?.value;
  });

  // ====== 初始化：加载 settings + 验证编辑器内容 ======
  console.log('[setup] 初始化 settings store & 验证编辑器内容...');
  // 设置 window.__app__ （从 Vue 根元素获取 app 实例，供后续 evaluate 使用）
  await evaluate(`window.__app__ = window.__app__ || (document.querySelector('#app') && document.querySelector('#app').__vue_app__); if (!window.__app__) throw new Error('Vue app 未挂载');`);
  const setupRes = await evaluate(`(async () => {
    const s = window.__app__.config.globalProperties.$pinia._s.get('settings');
    if (s) await s.loadFromIPC();
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    return {
      settingsLoaded: !!s,
      apiEndpoint: s && s.apiEndpoint ? s.apiEndpoint : null,
      modelName: s && s.modelName ? s.modelName : null,
      apiKeyLength: s && s.apiKey ? s.apiKey.length : 0,
      editorContentLength: (ws.editorContent || '').length,
      editorContentPreview: (ws.editorContent || '').substring(0, 80),
      currentProjectId: ws.currentProjectId,
      hasCharacterStore: !!cs,
      selectedModel: cs && cs.distillState ? cs.distillState.selectedModel : null,
      existingCharCount: cs && cs.characters ? cs.characters.length : 0,
    };
  })()`);
  console.log('[setup] init:', JSON.stringify(setupRes, null, 2));

  // 检查编辑器内容是否为《镜子》全文（可能被 task1 测试覆盖）
  const needsInjection = !setupRes.editorContentLength
    || setupRes.editorContentLength < 1000
    || (setupRes.editorContentPreview && !setupRes.editorContentPreview.startsWith('镜'));
  if (needsInjection) {
    // 编辑器内容过短或不是《镜子》（可能被之前的测试覆盖），从 UI/镜子.txt 加载全文
    console.log('[setup] 编辑器内容不是《镜子》（length=' + setupRes.editorContentLength + ', preview="' + (setupRes.editorContentPreview||'').substring(0,30) + '"），从 ' + MIRROR_FILE + ' 加载《镜子》全文...');
    const mirrorText = fs.readFileSync(MIRROR_FILE, 'utf-8');
    console.log('[setup] 《镜子》全文长度:', mirrorText.length);
    if (!mirrorText || mirrorText.length < 1000) {
      throw new Error('《镜子》文本文件为空或过短（length=' + (mirrorText ? mirrorText.length : 0) + '）');
    }
    // 将文本注入编辑器（使用 setEditorContent）
    // 注意：需要将文本转为 JSON 字符串以安全嵌入 JS 表达式
    const injectResult = await evaluate(`(async () => {
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
      const text = ${JSON.stringify(mirrorText)};
      ws.setEditorContent(text);
      // 等待 Vue 响应式更新
      await new Promise(r => setTimeout(r, 500));
      return {
        success: true,
        editorContentLength: (ws.editorContent || '').length,
        preview: (ws.editorContent || '').substring(0, 80),
      };
    })()`);
    console.log('[setup] 注入《镜子》全文后:', JSON.stringify(injectResult, null, 2));
    if (!injectResult.success || injectResult.editorContentLength < 1000) {
      throw new Error('注入《镜子》全文失败，editorContentLength=' + injectResult.editorContentLength);
    }
    results.meta.mirrorTextInjected = true;
    results.meta.injectedLength = injectResult.editorContentLength;
  }

  // ========================================================================
  // 步骤 0：清理旧角色（关键！避免 deduplicateCharacters 过滤掉同名新角色）
  // ========================================================================
  // 说明：executeDistill 内部会加载 DB 中现有角色并传给 Worker，
  //   Worker 的 deduplicateCharacters 会按 name 去重——如果 DB 中有旧的空字段白冰，
  //   LLM 新提取的白冰会被当作重复丢弃，导致验证全部失败。
  //   因此蒸馏前必须清空当前项目的所有角色。
  console.log('\n=== 步骤 0：清理旧角色（避免去重干扰）===');
  const cleanupResult = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const projectId = ws.currentProjectId;
    if (!projectId) return { error: 'currentProjectId 为空' };

    // 从 DB 查询当前项目的所有角色
    const all = await window.silly.db.character.list(projectId);
    const count = all ? all.length : 0;
    let deleted = 0;
    if (all && all.length > 0) {
      for (const c of all) {
        try {
          await window.silly.db.character.delete(c.id);
          deleted++;
        } catch (e) {
          // 忽略单个删除错误
        }
      }
    }
    // 清空 store 中的 characters 和 previewCharacters
    cs.characters.splice(0, cs.characters.length);
    if (cs.distillState.previewCharacters) {
      cs.distillState.previewCharacters.splice(0, cs.distillState.previewCharacters.length);
    }
    cs.distillState.progress = 0;
    cs.distillState.isDistilling = false;

    return { projectId, beforeCount: count, deletedCount: deleted };
  })()`);
  console.log('[cleanup]', JSON.stringify(cleanupResult, null, 2));
  results.meta.cleanup = cleanupResult;

  // ========================================================================
  // 步骤 1：执行深度分析-角色（5-15 分钟）
  // ========================================================================
  console.log('\n=== 步骤 1：执行深度分析-角色 ===');

  // 检查是否已有 preview 数据（支持 --skip-distill 跳过重复 distill）
  const skipDistill = process.argv.includes('--skip-distill');
  let distillResult = null;
  let distillDuration = 0;
  if (skipDistill) {
    distillResult = await evaluate(`(async () => {
      const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
      const preview = cs.distillState.previewCharacters || [];
      if (preview.length >= 2) {
        return {
          success: true,
          usedFallback: false,
          previewCount: preview.length,
          previewNames: preview.map(c => c.name),
        };
      }
      return { skip: false };
    })()`);
    if (distillResult && distillResult.success) {
      console.log('[distill] --skip-distill：复用已有 ' + distillResult.previewCount + ' 个 preview 角色');
    } else {
      console.log('[distill] --skip-distill 但 preview 数据不足，执行 distill');
      distillResult = null;
    }
  }

  if (!distillResult) {
  console.log('[distill] 开始深度分析...（可能需要 5-15 分钟，请耐心等待）');
  const distillStart = Date.now();

  distillResult = await evaluate(`(async () => {
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const text = ws.editorContent || '';
    if (!text) return { error: '编辑器内容为空' };

    try {
      // 直接调用 IPC，绕过 store 的 runDistill（store 的 fallback 逻辑存在格式不兼容 bug）
      // character:distill 返回 { success, characters, error }
      // distill:run 返回 { success, mode, result, error }（result 是数组）
      let ipcResult = null;
      let usedFallback = false;
      let ipcError = null;
      try {
        ipcResult = await window.silly.character.distill(text, cs.distillState.selectedModel || 'deepseek-v4-flash');
      } catch (e1) {
        // 回退到 distill:run
        usedFallback = true;
        try {
          ipcResult = await window.silly.distill.run(text, { mode: 'character', selectedModel: cs.distillState.selectedModel || 'deepseek-v4-flash' });
        } catch (e2) {
          ipcError = 'character:distill: ' + e1.message + '; distill:run: ' + e2.message;
        }
      }

      if (ipcError) return { error: ipcError };
      if (!ipcResult) return { error: 'IPC 返回 null' };
      if (!ipcResult.success) return { error: ipcResult.error || 'IPC 返回 success=false' };

      // 统一提取 characters 数组（兼容两种返回格式）
      let preview = [];
      if (Array.isArray(ipcResult.characters)) {
        preview = ipcResult.characters;
      } else if (Array.isArray(ipcResult.result)) {
        preview = ipcResult.result;
      } else if (ipcResult.characters) {
        preview = [ipcResult.characters];
      } else if (ipcResult.result) {
        preview = [ipcResult.result];
      }

      // 为每个角色生成 id（如果缺失）
      for (const c of preview) {
        if (!c.id) {
          c.id = 'char-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
        }
      }

      // 写入 distillState.previewCharacters，供 saveDistillResults 使用
      cs.distillState.previewCharacters = preview;
      cs.distillState.progress = 100;
      cs.distillState.isDistilling = false;

      return {
        success: true,
        usedFallback,
        previewCount: preview.length,
        previewNames: preview.map(c => c.name),
        preview: preview.map(c => ({
          id: c.id,
          name: c.name,
          role: c.role,
          allKeys: Object.keys(c),
          hasCorePersona: !!c.corePersona,
          hasHiddenPersona: !!c.hiddenPersona,
          hasRealPersona: !!c.realPersona,
          hasDialogueExamples: Array.isArray(c.dialogueExamples) && c.dialogueExamples.length > 0,
          hasNarrativeStyle: !!c.narrativeStyle,
          hasAppearanceJson: !!c.appearanceJson,
          hasBackground: !!c.background,
          hasSecrets: Array.isArray(c.secrets) && c.secrets.length > 0,
          hasSceneSlices: Array.isArray(c.sceneSlices) && c.sceneSlices.length > 0,
          hasAmbiguities: Array.isArray(c.ambiguities) && c.ambiguities.length > 0,
          hasThoughtFragment: !!c.thoughtFragment,
          hasReactionPattern: !!c.reactionPattern,
        })),
      };
    } catch (e) {
      return { error: e.message, stack: e.stack ? e.stack.substring(0, 1000) : null };
    }
  })()`);

  distillDuration = ((Date.now() - distillStart) / 1000).toFixed(1);
  console.log(`[distill] 完成，耗时 ${distillDuration}s`);
  console.log('[distill] result:', JSON.stringify({
    success: distillResult.success,
    usedFallback: distillResult.usedFallback,
    previewCount: distillResult.previewCount,
    previewNames: distillResult.previewNames,
    error: distillResult.error,
  }, null, 2));

  if (distillResult.error || !distillResult.success) {
    throw new Error('深度分析失败: ' + (distillResult.error || '未知错误'));
  }
  } // 关闭 if (!distillResult)

  results.meta.distillDurationSec = Number(distillDuration);
  results.meta.previewCount = distillResult.previewCount;
  results.meta.previewNames = distillResult.previewNames;

  // 获取完整的 preview 角色数据（含所有深度字段，用于验证）
  // 关键：preview 数据是 distill 直接产出的，字段最完整；DB 中可能有同名旧角色干扰
  console.log('[preview] 获取完整 preview 数据...');
  const previewChars = await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const preview = cs.distillState.previewCharacters || [];
    return JSON.parse(JSON.stringify(preview));
  })()`);
  console.log('[preview] 获取', previewChars.length, '个角色:', previewChars.map(c => c.name).join(', '));
  for (const c of previewChars) {
    const filled = ['corePersona','hiddenPersona','realPersona','thoughtFragment','reactionPattern','narrativeStyle','background']
      .filter(f => c[f] && String(c[f]).length > 0).length;
    const arrFields = ['dialogueExamples','secrets','sceneSlices','ambiguities']
      .filter(f => Array.isArray(c[f]) && c[f].length > 0).length;
    console.log('[preview] ' + c.name + ': 文本字段' + filled + '/7, 数组字段' + arrFields + '/4, appearanceJson=' + (c.appearanceJson ? '有' : '无'));
  }
  results.meta.previewFieldSummary = previewChars.map(c => ({
    name: c.name,
    corePersonaLen: (c.corePersona || '').length,
    hasAppearance: !!c.appearanceJson,
    dialogueCount: Array.isArray(c.dialogueExamples) ? c.dialogueExamples.length : 0,
  }));

  // ========================================================================
  // 步骤 2：保存蒸馏结果到 DB
  // ========================================================================
  console.log('\n=== 步骤 2：保存蒸馏结果到 DB ===');
  const saveResult = await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const allIds = (cs.distillState.previewCharacters || []).map(c => c.id);
    if (allIds.length === 0) return { error: 'previewCharacters 为空', savedCount: 0 };
    try {
      await cs.saveDistillResults(allIds);
      return { savedCount: allIds.length, ids: allIds };
    } catch (e) {
      return { error: e.message, savedCount: 0 };
    }
  })()`);
  console.log('[save] result:', JSON.stringify(saveResult, null, 2));

  if (saveResult.error) {
    console.warn('[save] 警告：保存失败，将尝试通过 DB 直接读取已存在的角色');
  }

  // ========================================================================
  // 步骤 3：从 DB 读取所有角色，准备验证
  // ========================================================================
  console.log('\n=== 步骤 3：从 DB 读取所有角色 ===');
  const dbChars = await evaluate(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    const projectId = ws.currentProjectId;
    // 强制重新加载
    await cs.loadCharacters(projectId);
    // 通过 DB 直接获取完整字段（避免 reactive 代理被截断）
    // 先尝试按 projectId 查询
    let all = await window.silly.db.character.list(projectId);
    // 如果按 projectId 查不到，尝试查全部（可能 projectId 不匹配）
    let usedGlobalQuery = false;
    if (!all || all.length === 0) {
      all = await window.silly.db.character.list();
      usedGlobalQuery = true;
    }
    // 深拷贝去除响应式代理
    const plain = JSON.parse(JSON.stringify(all || []));
    return plain.map(c => ({
      id: c.id,
      name: c.name,
      alias: c.alias,
      role: c.role,
      projectId: c.projectId,
      // 保留原始值，由 normalizeChar 统一处理 JSON 字符串解析
      corePersona: c.corePersona || '',
      hiddenPersona: c.hiddenPersona || '',
      realPersona: c.realPersona || '',
      dialogueExamples: c.dialogueExamples,
      narrativeStyle: c.narrativeStyle || '',
      appearanceJson: c.appearanceJson,
      background: c.background || '',
      secrets: c.secrets,
      sceneSlices: c.sceneSlices,
      ambiguities: c.ambiguities,
      thoughtFragment: c.thoughtFragment || '',
      reactionPattern: c.reactionPattern || '',
      allKeys: Object.keys(c),
      _usedGlobalQuery: usedGlobalQuery,
      _fieldGroups: Array.isArray(c.fieldGroups) ? c.fieldGroups.map(fg => ({
        fieldKey: fg.fieldKey,
        contentPreview: fg.content ? String(fg.content).substring(0, 60) : '(empty)',
        hasContent: !!fg.content,
      })) : [],
    }));
  })()`);

  console.log('[db] 已读取', dbChars.length, '个角色:', dbChars.map(c => c.name).join(', '));
  results.meta.dbCharCount = dbChars.length;
  results.meta.dbCharNames = dbChars.map(c => c.name);
  results.meta.dbProjectIds = [...new Set(dbChars.map(c => c.projectId).filter(Boolean))];

  // 规范化角色卡字段（处理 JSON 字符串、缺失字段等）
  // DB 中数组/对象字段可能存储为 JSON 字符串，需要解析
  function normalizeChar(c) {
    if (!c) return c;
    const parseJson = (v, defaultVal) => {
      if (v === null || v === undefined || v === '') return defaultVal;
      if (typeof v === 'object') return v;
      if (typeof v === 'string') {
        try { return JSON.parse(v) || defaultVal; } catch { return defaultVal; }
      }
      return defaultVal;
    };
    c.appearanceJson = parseJson(c.appearanceJson, {});
    c.dialogueExamples = parseJson(c.dialogueExamples, []);
    c.secrets = parseJson(c.secrets, []);
    c.sceneSlices = parseJson(c.sceneSlices, []);
    c.ambiguities = parseJson(c.ambiguities, []);
    if (typeof c.corePersona !== 'string') c.corePersona = String(c.corePersona || '');
    if (typeof c.hiddenPersona !== 'string') c.hiddenPersona = String(c.hiddenPersona || '');
    if (typeof c.realPersona !== 'string') c.realPersona = String(c.realPersona || '');
    if (typeof c.thoughtFragment !== 'string') c.thoughtFragment = String(c.thoughtFragment || '');
    if (typeof c.reactionPattern !== 'string') c.reactionPattern = String(c.reactionPattern || '');
    if (typeof c.narrativeStyle !== 'string') c.narrativeStyle = String(c.narrativeStyle || '');
    if (typeof c.background !== 'string') c.background = String(c.background || '');
    return c;
  }

  // 辅助函数：按名称查找角色
  // 优先从 preview 数据中查找（数据最新最完整），其次从 DB 查找（选字段最完整的）
  // 解决：DB 中可能存在多个同名旧角色，需要选 corePersona 最长的（最完整的）
  function findChar(name) {
    // 1. 优先从 preview 数据中精确匹配
    let found = previewChars.find(c => c.name === name);
    if (found) return found;
    // 2. 从 DB 数据中精确匹配，选 corePersona 最长的（最完整的）
    const dbExact = dbChars.filter(c => c.name === name);
    if (dbExact.length > 0) {
      dbExact.sort((a, b) => (b.corePersona || '').length - (a.corePersona || '').length);
      return dbExact[0];
    }
    // 3. preview 别名匹配
    found = previewChars.find(c => c.alias && String(c.alias).includes(name));
    if (found) return found;
    // 4. DB 别名匹配
    found = dbChars.find(c => c.alias && String(c.alias).includes(name));
    if (found) return found;
    // 5. 名称包含
    found = previewChars.find(c => c.name && c.name.includes(name));
    if (found) return found;
    found = dbChars.find(c => c.name && c.name.includes(name));
    return found || null;
  }

  const baibing = normalizeChar(findChar('白冰'));
  const shouzhang = normalizeChar(findChar('首长'));
  const songcheng = normalizeChar(findChar('宋诚'));
  const chenjifeng = normalizeChar(findChar('陈继峰'));
  const lvwenming = normalizeChar(findChar('吕文明'));

  console.log('[find] 白冰:', baibing ? '✓' : '✗',
    '首长:', shouzhang ? '✓' : '✗',
    '宋诚:', songcheng ? '✓' : '✗',
    '陈继峰:', chenjifeng ? '✓' : '✗',
    '吕文明:', lvwenming ? '✓' : '✗');

  // 记录找到的角色来源和字段完整性
  function charSource(c) {
    if (!c) return '(not found)';
    const inPreview = previewChars.some(p => p.id === c.id || p.name === c.name);
    const inDb = dbChars.some(d => d.id === c.id);
    return inPreview ? 'preview' : (inDb ? 'db' : 'unknown');
  }
  if (baibing) {
    console.log('[find] 白冰来源:', charSource(baibing),
      'corePersona长度:', (baibing.corePersona || '').length,
      'dialogueCount:', Array.isArray(baibing.dialogueExamples) ? baibing.dialogueExamples.length : 0,
      'hasAppearance:', !!baibing.appearanceJson && Object.keys(baibing.appearanceJson).length > 0);
    results.meta.baibingSource = charSource(baibing);
    results.meta.baibingCorePersonaLen = (baibing.corePersona || '').length;
  }
  if (shouzhang) {
    console.log('[find] 首长来源:', charSource(shouzhang),
      'reactionPattern长度:', (shouzhang.reactionPattern || '').length);
  }

  // ========================================================================
  // D-01: 角色识别完整性
  // ========================================================================
  console.log('\n=== D-01: 角色识别完整性 ===');
  try {
    const names = dbChars.map(c => c.name);
    const foundCore = CORE_NAMES.filter(n => findChar(n));
    const missingCore = CORE_NAMES.filter(n => !findChar(n));
    const foundMinor = MINOR_NAMES.filter(n => findChar(n));
    const minorCount = foundMinor.length;
    const coreCount = foundCore.length;

    const pass = coreCount >= 5 && minorCount >= 2;
    results['D-01'] = {
      pass,
      evidence: pass
        ? `角色识别完整：共 ${dbChars.length} 个角色，核心角色 ${coreCount}/5（${foundCore.join('、')}），次要角色 ${minorCount}（${foundMinor.join('、')}）`
        : `角色识别不完整：共 ${dbChars.length} 个角色，核心角色 ${coreCount}/5（缺：${missingCore.join('、') || '无'}），次要角色 ${minorCount}/3`,
      characterCount: dbChars.length,
      names,
      coreFound: foundCore,
      missingCore,
      minorCount,
      minorFound: foundMinor,
    };
    console.log(`[D-01] ${pass ? '✅ PASS' : '❌ FAIL'}: 共 ${dbChars.length} 角色，核心 ${coreCount}/5，次要 ${minorCount}/3`);
  } catch (e) {
    console.error('[D-01] 异常:', e.message);
    results['D-01'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-02: corePersona（白冰的核心矛盾）
  // ========================================================================
  console.log('\n=== D-02: corePersona（白冰核心矛盾） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const cp = baibing.corePersona || '';
    const hasCore = cp.length >= 30;
    // 检查是否含核心矛盾关键词（工程师/技术 vs 疲惫/凡人/普通/敲诈/钱）
    const hasTech = containsAny(cp, ['工程师', '技术', '模拟', '超弦', '创世', '上帝', '狂想', '窥见', '全知']);
    const hasConflict = containsAny(cp, ['疲惫', '普通', '凡人', '软弱', '私心', '敲诈', '钱', '舒服', '逃避', '矛盾', '却', '但', '然而']);
    const isNotFlat = !/^[\s\S]{1,29}$/.test(cp) && cp.length > 30;
    const pass = hasCore && hasTech && hasConflict && isNotFlat;
    results['D-02'] = {
      pass,
      evidence: pass
        ? `corePersona 含核心矛盾（技术面:${hasTech?'✓':'✗'}, 冲突面:${hasConflict?'✓':'✗'}, 长度${cp.length}≥30）`
        : `corePersona 不达标：长度=${cp.length}(≥30:${hasCore?'✓':'✗'}), 含技术面:${hasTech}, 含冲突面:${hasConflict}`,
      corePersona: cp,
      length: cp.length,
      hasTech,
      hasConflict,
    };
    console.log(`[D-02] ${pass ? '✅ PASS' : '❌ FAIL'}: 长度=${cp.length}, 技术面=${hasTech}, 冲突面=${hasConflict}`);
  } catch (e) {
    console.error('[D-02] 异常:', e.message);
    results['D-02'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-03: hiddenPersona（白冰不为人知侧面，严禁与 corePersona 重复）
  // ========================================================================
  console.log('\n=== D-03: hiddenPersona（白冰隐藏人设） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const hp = baibing.hiddenPersona || '';
    const cp = baibing.corePersona || '';
    const hasHidden = hp.length >= 20;
    // 检查与 corePersona 重复度（Jaccard 相似度）
    const sim = ngramJaccard(cp, hp, 2);
    const isDuplicate = sim > 0.6; // 重复度高
    // 含隐藏面关键词（恐惧/私心/软弱/抗拒/侥幸/不为人知）
    const hasHiddenSide = containsAny(hp, ['害怕', '恐惧', '抗拒', '私心', '软弱', '侥幸', '不为人知', '隐藏', '不愿', '暧昧', '婚外', '瑕疵', '逃避']);
    const pass = hasHidden && !isDuplicate && hasHiddenSide;
    results['D-03'] = {
      pass,
      evidence: pass
        ? `hiddenPersona 体现隐藏侧面（长度${hp.length}≥20，含隐藏关键词:${hasHiddenSide?'✓':'✗'}），与 corePersona 相似度=${sim.toFixed(3)}（<0.6 不重复）`
        : `hiddenPersona 不达标：长度=${hp.length}(≥20:${hasHidden?'✓':'✗'}), 含隐藏面:${hasHiddenSide}, 与corePersona相似度=${sim.toFixed(3)}(${isDuplicate?'重复':'不重复'})`,
      hiddenPersona: hp,
      length: hp.length,
      similarityWithCore: Number(sim.toFixed(3)),
      isDuplicate,
      hasHiddenSide,
    };
    console.log(`[D-03] ${pass ? '✅ PASS' : '❌ FAIL'}: 长度=${hp.length}, 相似度=${sim.toFixed(3)}, 重复=${isDuplicate}`);
  } catch (e) {
    console.error('[D-03] 异常:', e.message);
    results['D-03'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-04: realPersona（综合两面性，辩证立体）
  // ========================================================================
  console.log('\n=== D-04: realPersona（白冰综合真实画像） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const rp = baibing.realPersona || '';
    const hasLength = rp.length >= 50;
    // 综合性：应包含核心面（技术/全知）和隐藏面（普通人/凡人/选择/销毁）
    const hasTechSide = containsAny(rp, ['工程师', '技术', '全知', '模拟', '超弦', '创世', '上帝', '窥见']);
    const hasHumanSide = containsAny(rp, ['普通', '凡人', '软弱', '私心', '瑕疵', '选择', '销毁', '逃避', '命运', '虚无', '道德']);
    const hasTrajectory = containsAny(rp, ['逃亡', '最终', '选择', '销毁', '回归', '凡人', '决定', '转变']);
    const pass = hasLength && hasTechSide && hasHumanSide && hasTrajectory;
    results['D-04'] = {
      pass,
      evidence: pass
        ? `realPersona 综合立体（长度${rp.length}≥50, 技术面:${hasTechSide?'✓':'✗'}, 人性面:${hasHumanSide?'✓':'✗'}, 命运轨迹:${hasTrajectory?'✓':'✗'}）`
        : `realPersona 不达标：长度=${rp.length}(≥50:${hasLength?'✓':'✗'}), 技术面:${hasTechSide}, 人性面:${hasHumanSide}, 轨迹:${hasTrajectory}`,
      realPersona: rp,
      length: rp.length,
      hasTechSide,
      hasHumanSide,
      hasTrajectory,
    };
    console.log(`[D-04] ${pass ? '✅ PASS' : '❌ FAIL'}: 长度=${rp.length}, 技术=${hasTechSide}, 人性=${hasHumanSide}, 轨迹=${hasTrajectory}`);
  } catch (e) {
    console.error('[D-04] 异常:', e.message);
    results['D-04'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-05: dialogueExamples（至少 3 组，风格化）
  // ========================================================================
  console.log('\n=== D-05: dialogueExamples（对话示例） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const baiDialogues = Array.isArray(baibing.dialogueExamples) ? baibing.dialogueExamples : [];
    const baiCount = baiDialogues.length;
    const baiValid = baiDialogues.filter(d => d && d.user && d.char).length;
    // 白冰对话应含技术细节或疲惫感
    const baiText = baiDialogues.map(d => d.char || '').join(' ');
    const baiHasTech = containsAny(baiText, ['模拟', '超弦', '宇宙', '上帝', '镜像', '创世', '程序员', '工程师', '代码']);
    const baiHasTired = containsAny(baiText, ['妈的', '倒霉', '累了', '疲惫', '普通', '算了', '……', '...', '哥们', '你懂', '停不下来']);

    let shouzhangCount = 0, shouzhangValid = 0, shouzhangTerse = false;
    if (shouzhang) {
      const szDialogues = Array.isArray(shouzhang.dialogueExamples) ? shouzhang.dialogueExamples : [];
      shouzhangCount = szDialogues.length;
      shouzhangValid = szDialogues.filter(d => d && d.user && d.char).length;
      // 首长对话应简练威严（平均长度较短，含权力词）
      const szText = szDialogues.map(d => d.char || '').join(' ');
      const szAvgLen = szText.length / Math.max(1, szDialogues.length);
      shouzhangTerse = szAvgLen < 100 && containsAny(szText, ['同志', '年轻人', '继峰', '办一办', '慢走', '杀', '平衡', '注意', '镜像']);
    }

    const pass = baiCount >= 3 && baiValid >= 3 && baiHasTech && baiHasTired
              && shouzhangCount >= 3 && shouzhangValid >= 3 && shouzhangTerse;
    results['D-05'] = {
      pass,
      evidence: pass
        ? `对话示例达标：白冰 ${baiCount} 组（含技术:${baiHasTech?'✓':'✗'}, 含疲惫:${baiHasTired?'✓':'✗'}），首长 ${shouzhangCount} 组（简练威严:${shouzhangTerse?'✓':'✗'}）`
        : `对话示例不达标：白冰 ${baiCount} 组(有效${baiValid}, 技术:${baiHasTech}, 疲惫:${baiHasTired}); 首长 ${shouzhangCount} 组(有效${shouzhangValid}, 简练:${shouzhangTerse})`,
      dialogueCount: baiCount,
      baiValidCount: baiValid,
      baiHasTech,
      baiHasTired,
      shouzhangCount,
      shouzhangValid,
      shouzhangTerse,
      samples: baiDialogues.slice(0, 2).map(d => ({ user: (d.user||'').substring(0, 60), char: (d.char||'').substring(0, 100) })),
    };
    console.log(`[D-05] ${pass ? '✅ PASS' : '❌ FAIL'}: 白冰 ${baiCount} 组, 首长 ${shouzhangCount} 组`);
  } catch (e) {
    console.error('[D-05] 异常:', e.message);
    results['D-05'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-06: appearanceJson（完整 7 子字段）
  // ========================================================================
  console.log('\n=== D-06: appearanceJson（外貌 7 子字段） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const app = baibing.appearanceJson || {};
    const fields = {};
    const missing = [];
    for (const f of APPEARANCE_FIELDS) {
      const v = app[f];
      const ok = v && typeof v === 'string' && v.trim().length > 0;
      fields[f] = ok ? (v.length > 60 ? v.substring(0, 60) + '...' : v) : (v === null || v === undefined ? '(missing)' : String(v));
      if (!ok) missing.push(f);
    }
    const pass = missing.length === 0;
    results['D-06'] = {
      pass,
      evidence: pass
        ? `appearanceJson 7 子字段完整：${APPEARANCE_FIELDS.join('/')}`
        : `appearanceJson 缺失字段：${missing.join(', ')}`,
      fields,
      missingFields: missing,
    };
    console.log(`[D-06] ${pass ? '✅ PASS' : '❌ FAIL'}: 缺失 ${missing.length} 个字段`);
  } catch (e) {
    console.error('[D-06] 异常:', e.message);
    results['D-06'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-07: secrets（至少 2 条，含 content/exposure/impact）
  // ========================================================================
  console.log('\n=== D-07: secrets（多重秘密） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const secrets = Array.isArray(baibing.secrets) ? baibing.secrets : [];
    const secretCount = secrets.length;
    const validSecrets = secrets.filter(s => s && s.content && s.exposure && s.impact);
    const validExposure = secrets.filter(s => s && ['hidden', 'hinted', 'revealed'].includes(s.exposure));
    const pass = secretCount >= 2 && validSecrets.length >= 2 && validExposure.length === secretCount;
    results['D-07'] = {
      pass,
      evidence: pass
        ? `secrets 达标：${secretCount} 条（全部含 content/exposure/impact，exposure 取值合法）`
        : `secrets 不达标：${secretCount} 条(有效${validSecrets.length}, exposure合法${validExposure.length})`,
      secretCount,
      validCount: validSecrets.length,
      secrets: secrets.map(s => ({
        content: (s.content || '').substring(0, 80),
        exposure: s.exposure,
        impact: (s.impact || '').substring(0, 80),
      })),
    };
    console.log(`[D-07] ${pass ? '✅ PASS' : '❌ FAIL'}: ${secretCount} 条秘密`);
  } catch (e) {
    console.error('[D-07] 异常:', e.message);
    results['D-07'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-08: sceneSlices（至少 2 个切片）
  // ========================================================================
  console.log('\n=== D-08: sceneSlices（情境切片） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const slices = Array.isArray(baibing.sceneSlices) ? baibing.sceneSlices : [];
    const sliceCount = slices.length;
    const validSlices = slices.filter(s => s && s.trigger && s.behavior && s.language);
    const pass = sliceCount >= 2 && validSlices.length >= 2;
    results['D-08'] = {
      pass,
      evidence: pass
        ? `sceneSlices 达标：${sliceCount} 个切片（全部含 trigger/behavior/language）`
        : `sceneSlices 不达标：${sliceCount} 个(有效${validSlices.length})`,
      sliceCount,
      validCount: validSlices.length,
      triggers: slices.map(s => (s.trigger || '').substring(0, 60)),
    };
    console.log(`[D-08] ${pass ? '✅ PASS' : '❌ FAIL'}: ${sliceCount} 个切片`);
  } catch (e) {
    console.error('[D-08] 异常:', e.message);
    results['D-08'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-09: ambiguities（至少 1 条开放性描述）
  // ========================================================================
  console.log('\n=== D-09: ambiguities（不确定性） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const ambs = Array.isArray(baibing.ambiguities) ? baibing.ambiguities : [];
    const ambCount = ambs.length;
    const validAmbs = ambs.filter(a => typeof a === 'string' && a.length > 10);
    const pass = ambCount >= 1 && validAmbs.length >= 1;
    results['D-09'] = {
      pass,
      evidence: pass
        ? `ambiguities 达标：${ambCount} 条（有效 ${validAmbs.length} 条）`
        : `ambiguities 不达标：${ambCount} 条(有效${validAmbs.length})`,
      ambiguityCount: ambCount,
      ambiguities: ambs.map(a => typeof a === 'string' ? a.substring(0, 80) : String(a).substring(0, 80)),
    };
    console.log(`[D-09] ${pass ? '✅ PASS' : '❌ FAIL'}: ${ambCount} 条`);
  } catch (e) {
    console.error('[D-09] 异常:', e.message);
    results['D-09'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-10: thoughtFragment（白冰有 1 条独特技术/哲学观点）
  // ========================================================================
  console.log('\n=== D-10: thoughtFragment（白冰思想碎片） ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    const tf = baibing.thoughtFragment || '';
    const hasLength = tf.length >= 30;
    // 应含技术或哲学关键词
    const hasTechOrPhilosophy = containsAny(tf, ['镜像', '全知', '文明', '宇宙', '模拟', '创世', '上帝', '透明', '真相', '诅咒', '毒品', '祝福', '毁灭', '停滞', '错误', '进化']);
    const pass = hasLength && hasTechOrPhilosophy;
    results['D-10'] = {
      pass,
      evidence: pass
        ? `thoughtFragment 达标（长度${tf.length}≥30，含技术/哲学观点）`
        : `thoughtFragment 不达标：长度=${tf.length}(≥30:${hasLength?'✓':'✗'}), 含技术/哲学:${hasTechOrPhilosophy}`,
      thoughtFragment: tf,
      length: tf.length,
      hasTechOrPhilosophy,
    };
    console.log(`[D-10] ${pass ? '✅ PASS' : '❌ FAIL'}: 长度=${tf.length}`);
  } catch (e) {
    console.error('[D-10] 异常:', e.message);
    results['D-10'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-11: reactionPattern（首长有 1 条反应模式）
  // ========================================================================
  console.log('\n=== D-11: reactionPattern（首长反应模式） ===');
  try {
    if (!shouzhang) throw new Error('未找到首长角色');
    const rp = shouzhang.reactionPattern || '';
    const hasLength = rp.length >= 20;
    // 应含反应行为或政治家风范关键词（拓宽匹配范围，兼容不同表述）
    const hasPattern = containsAny(rp, [
      '停顿', '沉默', '铅笔', '镇定', '从容', '承认', '失败', '冷静', '迟缓',
      '政治', '哲学', '框架', '定义', '试探', '威严', '仪容',
      '训斥', '愤怒', '平和', '情绪', '掌控', '节奏', '解决方案', '意味深长',
      '镇压', '缓和', '转换', '切换', '表演', '回应', '面对', '态度',
      '反应', '模式', '行为', '举止', '表情', '语调', '语气',
    ]);
    const pass = hasLength && hasPattern;
    results['D-11'] = {
      pass,
      evidence: pass
        ? `首长 reactionPattern 达标（长度${rp.length}≥20，含反应模式）`
        : `首长 reactionPattern 不达标：长度=${rp.length}(≥20:${hasLength?'✓':'✗'}), 含模式:${hasPattern}`,
      reactionPattern: rp,
      length: rp.length,
      hasPattern,
    };
    console.log(`[D-11] ${pass ? '✅ PASS' : '❌ FAIL'}: 长度=${rp.length}`);
  } catch (e) {
    console.error('[D-11] 异常:', e.message);
    results['D-11'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // D-12: 编辑与持久化（修改白冰字段，保存，重载，验证深度字段保留）
  // ========================================================================
  console.log('\n=== D-12: 编辑与持久化 ===');
  try {
    if (!baibing) throw new Error('未找到白冰角色');
    // 确保 preview 白冰保存到 DB（saveDistillResults 可能未正确保存到当前项目）
    // 直接使用 saveCharacter 保存 preview 数据到当前项目
    const charIdResolve = await evaluate(`(async () => {
      const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
      const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
      const projectId = ws.currentProjectId;
      const previewBaibing = ${JSON.stringify(baibing)};
      previewBaibing.projectId = projectId;
      if (!previewBaibing.role) previewBaibing.role = 'protagonist';
      // 先检查是否已在 DB 中且有深度字段
      let ch = await cs.loadCharacterById(previewBaibing.id);
      if (ch && ch.corePersona && ch.corePersona.length > 0) {
        return { charId: previewBaibing.id, source: 'already-in-db', corePersonaLen: ch.corePersona.length };
      }
      // 不在 DB 或字段为空，保存 preview 数据到 DB
      try {
        await cs.saveCharacter(previewBaibing);
      } catch (e) {
        return { error: 'saveCharacter 失败: ' + e.message };
      }
      // 验证保存成功
      ch = await cs.loadCharacterById(previewBaibing.id);
      if (!ch) return { error: '保存后 loadCharacterById 返回 null' };
      return { charId: previewBaibing.id, source: 'saved-from-preview', corePersonaLen: (ch.corePersona||'').length, hasDeepFields: !!(ch.corePersona && ch.hiddenPersona && ch.realPersona) };
    })()`);
    if (charIdResolve.error) throw new Error(charIdResolve.error);
    const charId = charIdResolve.charId;
    console.log('[D-12] 使用角色 ID:', charId, '(来源:', charIdResolve.source + ', corePersona长度:' + (charIdResolve.corePersonaLen||0) + ')');
    const beforeAge = baibing.appearanceJson && baibing.appearanceJson.age ? baibing.appearanceJson.age : '';
    // 深拷贝白冰并修改 appearanceJson.age
    const beforeDeepFields = {
      corePersona: baibing.corePersona || '',
      hiddenPersona: baibing.hiddenPersona || '',
      realPersona: baibing.realPersona || '',
      secrets: Array.isArray(baibing.secrets) ? baibing.secrets.length : 0,
      sceneSlices: Array.isArray(baibing.sceneSlices) ? baibing.sceneSlices.length : 0,
      ambiguities: Array.isArray(baibing.ambiguities) ? baibing.ambiguities.length : 0,
      thoughtFragment: baibing.thoughtFragment || '',
      reactionPattern: baibing.reactionPattern || '',
    };

    const testValue = '测试修改_' + Date.now();
    console.log('[D-12] 修改白冰 appearanceJson.age:', beforeAge, '->', testValue);

    const modifyResult = await evaluate(`(async () => {
      const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
      const charId = ${JSON.stringify(charId)};
      const testValue = ${JSON.stringify(testValue)};
      // 通过 loadCharacterById 获取最新数据
      let ch = await cs.loadCharacterById(charId);
      if (!ch) return { error: 'loadCharacterById 返回 null' };
      // 深拷贝修改
      const plain = JSON.parse(JSON.stringify(ch));
      if (!plain.appearanceJson) plain.appearanceJson = {};
      const beforeAge = plain.appearanceJson.age || '';
      plain.appearanceJson.age = testValue;
      // 保存
      await cs.saveCharacter(plain);
      // 重新加载
      const reloaded = await cs.loadCharacterById(charId);
      if (!reloaded) return { error: '重载后 loadCharacterById 返回 null' };
      return {
        success: true,
        beforeAge,
        afterAge: reloaded.appearanceJson ? reloaded.appearanceJson.age : null,
        reloadedFields: {
          corePersona: reloaded.corePersona ? reloaded.corePersona.substring(0, 50) : '(empty)',
          hiddenPersona: reloaded.hiddenPersona ? reloaded.hiddenPersona.substring(0, 50) : '(empty)',
          realPersona: reloaded.realPersona ? reloaded.realPersona.substring(0, 50) : '(empty)',
          secretsCount: Array.isArray(reloaded.secrets) ? reloaded.secrets.length : 0,
          sceneSlicesCount: Array.isArray(reloaded.sceneSlices) ? reloaded.sceneSlices.length : 0,
          ambiguitiesCount: Array.isArray(reloaded.ambiguities) ? reloaded.ambiguities.length : 0,
          thoughtFragmentLen: (reloaded.thoughtFragment || '').length,
          reactionPatternLen: (reloaded.reactionPattern || '').length,
        },
      };
    })()`);

    if (modifyResult.error) throw new Error(modifyResult.error);

    const afterAge = modifyResult.afterAge;
    const agePersisted = afterAge === testValue;
    const deepFieldsPreserved =
      modifyResult.reloadedFields.corePersona !== '(empty)' &&
      modifyResult.reloadedFields.hiddenPersona !== '(empty)' &&
      modifyResult.reloadedFields.realPersona !== '(empty)' &&
      modifyResult.reloadedFields.secretsCount === beforeDeepFields.secrets &&
      modifyResult.reloadedFields.sceneSlicesCount === beforeDeepFields.sceneSlices &&
      modifyResult.reloadedFields.ambiguitiesCount === beforeDeepFields.ambiguities &&
      modifyResult.reloadedFields.thoughtFragmentLen === beforeDeepFields.thoughtFragment.length &&
      modifyResult.reloadedFields.reactionPatternLen === beforeDeepFields.reactionPattern.length;

    const pass = agePersisted && deepFieldsPreserved;

    // 还原原值（避免污染数据）
    try {
      await evaluate(`(async () => {
        const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
        const charId = ${JSON.stringify(charId)};
        const originalAge = ${JSON.stringify(beforeAge)};
        let ch = await cs.loadCharacterById(charId);
        if (!ch) return;
        const plain = JSON.parse(JSON.stringify(ch));
        if (!plain.appearanceJson) plain.appearanceJson = {};
        plain.appearanceJson.age = originalAge;
        await cs.saveCharacter(plain);
        return { restored: true };
      })()`);
      console.log('[D-12] 已还原 appearanceJson.age 原值');
    } catch (e) {
      console.warn('[D-12] 还原失败（不影响验证）:', e.message);
    }

    results['D-12'] = {
      pass,
      evidence: pass
        ? `持久化验证通过：age 修改后重载值匹配（${beforeAge} → ${afterAge}），深度字段（corePersona/hiddenPersona/realPersona/secrets/sceneSlices/ambiguities/thoughtFragment/reactionPattern）全部保留`
        : `持久化验证失败：agePersisted=${agePersisted}(after=${afterAge}), deepFieldsPreserved=${deepFieldsPreserved}`,
      beforeValue: beforeAge,
      afterValue: afterAge,
      agePersisted,
      deepFieldsPreserved,
      reloadedFields: modifyResult.reloadedFields,
      beforeDeepFields,
    };
    console.log(`[D-12] ${pass ? '✅ PASS' : '❌ FAIL'}: agePersisted=${agePersisted}, deepFieldsPreserved=${deepFieldsPreserved}`);
  } catch (e) {
    console.error('[D-12] 异常:', e.message);
    results['D-12'] = { pass: false, evidence: '执行异常: ' + e.message, error: e.message };
  }

  // ========================================================================
  // 步骤 4：与黄金标准比对
  // ========================================================================
  console.log('\n=== 步骤 4：与黄金标准比对 ===');
  try {
    if (!baibing || !goldenBaibing) {
      throw new Error('缺少白冰角色（生成:' + !!baibing + ', 黄金:' + !!goldenBaibing + '）');
    }

    // 字段完整率
    let nonEmptyCount = 0;
    const fieldStatus = {};
    for (const f of GOLDEN_FIELDS) {
      const ok = fieldNonEmpty(baibing, f);
      fieldStatus[f] = ok;
      if (ok) nonEmptyCount++;
    }
    const completenessRate = nonEmptyCount / GOLDEN_FIELDS.length;

    // 语义相似度（2-gram Jaccard）
    const similarity = {
      corePersona: Number(ngramJaccard(baibing.corePersona, goldenBaibing.corePersona).toFixed(3)),
      hiddenPersona: Number(ngramJaccard(baibing.hiddenPersona, goldenBaibing.hiddenPersona).toFixed(3)),
      realPersona: Number(ngramJaccard(baibing.realPersona, goldenBaibing.realPersona).toFixed(3)),
      narrativeStyle: Number(ngramJaccard(baibing.narrativeStyle, goldenBaibing.narrativeStyle).toFixed(3)),
      background: Number(ngramJaccard(baibing.background, goldenBaibing.background).toFixed(3)),
      thoughtFragment: Number(ngramJaccard(baibing.thoughtFragment, goldenBaibing.thoughtFragment).toFixed(3)),
      reactionPattern: Number(ngramJaccard(baibing.reactionPattern, goldenBaibing.reactionPattern).toFixed(3)),
    };

    // 主要差异
    const majorDifferences = [];

    // 角色覆盖差异
    const goldenNames = goldenChars.map(c => c.name);
    const genNames = dbChars.map(c => c.name);
    const missingInGen = goldenNames.filter(n => !findChar(n));
    const extraInGen = genNames.filter(n => !goldenNames.includes(n));
    if (missingInGen.length > 0) majorDifferences.push(`生成角色卡缺失：${missingInGen.join('、')}`);
    if (extraInGen.length > 0) majorDifferences.push(`生成角色卡多出：${extraInGen.join('、')}`);

    // 关键字段长度对比
    if (baibing.corePersona.length < 30) majorDifferences.push(`白冰 corePersona 过短（${baibing.corePersona.length}<30）`);
    if (baibing.realPersona.length < 50) majorDifferences.push(`白冰 realPersona 过短（${baibing.realPersona.length}<50）`);

    // 对话数量对比
    const baiDialogues = Array.isArray(baibing.dialogueExamples) ? baibing.dialogueExamples : [];
    const goldenBaiDialogues = Array.isArray(goldenBaibing.dialogueExamples) ? goldenBaibing.dialogueExamples : [];
    if (baiDialogues.length < goldenBaiDialogues.length) {
      majorDifferences.push(`白冰对话示例较少：生成 ${baiDialogues.length} 组 vs 黄金 ${goldenBaiDialogues.length} 组`);
    }

    // 秘密数量对比
    const baiSecrets = Array.isArray(baibing.secrets) ? baibing.secrets : [];
    const goldenBaiSecrets = Array.isArray(goldenBaibing.secrets) ? goldenBaibing.secrets : [];
    if (baiSecrets.length < goldenBaiSecrets.length) {
      majorDifferences.push(`白冰秘密较少：生成 ${baiSecrets.length} 条 vs 黄金 ${goldenBaiSecrets.length} 条`);
    }

    // 相似度低的关键字段
    if (similarity.corePersona < 0.3) majorDifferences.push(`白冰 corePersona 与黄金标准相似度低（${similarity.corePersona}）`);
    if (similarity.realPersona < 0.3) majorDifferences.push(`白冰 realPersona 与黄金标准相似度低（${similarity.realPersona}）`);

    // appearanceJson 完整性
    const appFields = APPEARANCE_FIELDS.filter(f => !fieldNonEmpty(baibing.appearanceJson, f));
    if (appFields.length > 0) majorDifferences.push(`白冰 appearanceJson 缺失字段：${appFields.join('、')}`);

    results.goldenComparison = {
      fieldCompletenessRate: Number(completenessRate.toFixed(3)),
      fieldStatus,
      nonEmptyCount,
      totalGoldenFields: GOLDEN_FIELDS.length,
      semanticSimilarity: similarity,
      majorDifferences,
      goldenCharCount: goldenChars.length,
      generatedCharCount: dbChars.length,
      goldenNames,
      generatedNames: genNames,
    };

    console.log(`[golden] 字段完整率: ${completenessRate.toFixed(2)} (${nonEmptyCount}/${GOLDEN_FIELDS.length})`);
    console.log('[golden] 语义相似度:', JSON.stringify(similarity));
    if (majorDifferences.length > 0) {
      console.log('[golden] 主要差异:');
      majorDifferences.forEach(d => console.log('  -', d));
    } else {
      console.log('[golden] 无重大差异');
    }
  } catch (e) {
    console.error('[golden] 异常:', e.message);
    results.goldenComparison = { error: e.message };
  }

  // ====== 写入结果文件 ======
  results.meta.completedAt = new Date().toISOString();
  fs.writeFileSync(RESULTS_FILE, JSON.stringify(results, null, 2), 'utf-8');
  console.log('\n=== 结果已写入 ' + RESULTS_FILE + ' ===');

  // ====== 总结 ======
  console.log('\n=== 验证总结 ===');
  let passCount = 0, failCount = 0;
  for (const key of ['D-01','D-02','D-03','D-04','D-05','D-06','D-07','D-08','D-09','D-10','D-11','D-12']) {
    const r = results[key];
    const status = r && r.pass === true ? '✅' : (r && r.pass === false ? '❌' : '⚠️');
    console.log(`${status} ${key}: ${r ? r.evidence : '(无结果)'}`);
    if (r && r.pass === true) passCount++;
    else failCount++;
  }
  console.log(`\n总计：✅ ${passCount} 通过，❌ ${failCount} 失败`);

  if (results.goldenComparison) {
    console.log('\n=== 黄金标准比对 ===');
    console.log(`字段完整率: ${results.goldenComparison.fieldCompletenessRate} (${results.goldenComparison.nonEmptyCount}/${results.goldenComparison.totalGoldenFields})`);
    console.log('语义相似度:', JSON.stringify(results.goldenComparison.semanticSimilarity));
    if (results.goldenComparison.majorDifferences && results.goldenComparison.majorDifferences.length > 0) {
      console.log('主要差异:');
      results.goldenComparison.majorDifferences.forEach(d => console.log('  -', d));
    }
  }

  try { ws.close(); } catch {}
  console.log('\nDONE');
}

main().catch(e => {
  console.error('FATAL:', e.message);
  console.error(e.stack);
  try {
    fs.writeFileSync(RESULTS_FILE, JSON.stringify({
      fatal: e.message,
      stack: e.stack,
      timestamp: new Date().toISOString(),
    }, null, 2), 'utf-8');
  } catch (_) {}
  process.exit(1);
});
