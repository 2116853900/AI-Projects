// 零问题终审运行时遍历脚本 (CDP Runtime Deep Traversal)
// 启动应用 -> 连接 CDP -> 启用 Runtime/Log/Network 域 -> 执行 10 个用户流程
// 捕获所有 console.error、网络错误、未捕获 Promise 异常，输出汇总报告
//
// 用法: node scripts/zero_issue_runtime_traversal.cjs
// 前提: 应用已带 --remote-debugging-port=9222 启动
const WebSocket = globalThis.WebSocket;
const fs = require('fs');
const path = require('path');

// ============================================================
// CDP 连接(参考 verify_d12_persistence.cjs，扩展事件监听)
// ============================================================
async function connectCDP() {
  const r = await fetch('http://localhost:9222/json');
  const targets = await r.json();
  const t = targets.find(x => x.type === 'page' && !x.url.startsWith('devtools://'));
  if (!t) throw new Error('未找到 CDP page target (非 devtools)');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
    setTimeout(() => rej(new Error('WebSocket 连接超时')), 10000);
  });

  let id = 0;
  const pending = new Map();
  const listeners = new Map();

  ws.onmessage = e => {
    const m = JSON.parse(e.data); // Node 24 MessageEvent: 数据在 e.data
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    } else if (m.method) {
      const fns = listeners.get(m.method);
      if (fns) for (const fn of fns) fn(m.params);
    }
  };

  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, m => {
      if (m.error) rej(new Error(method + ' CDP error: ' + JSON.stringify(m.error)));
      else res(m.result);
    });
    ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => {
      if (pending.has(i)) { pending.delete(i); rej(new Error(method + ' 超时(120s)')); }
    }, 120000);
  });

  const on = (method, fn) => {
    if (!listeners.has(method)) listeners.set(method, []);
    listeners.get(method).push(fn);
  };

  const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true
  }).then(r => {
    if (r.exceptionDetails) {
      throw new Error('Eval 失败: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result?.value;
  });

  return { ws, send, on, evaluate, targetUrl: t.url };
}

// ============================================================
// 全局错误收集器
// ============================================================
const consoleErrors = [];     // console.error
const consoleWarnings = [];   // console.warn (附加上下文)
const exceptions = [];        // 未捕获异常 (Runtime.exceptionThrown)
const networkErrors = [];     // 网络加载失败 / HTTP 4xx 5xx
const logErrors = [];         // Log.entryAdded (level=error)
let currentFlow = '(初始化)';
const requestUrlMap = new Map(); // requestId -> url

function argToText(arg) {
  if (!arg) return '(null)';
  if (arg.value !== undefined) {
    try { return typeof arg.value === 'object' ? JSON.stringify(arg.value) : String(arg.value); }
    catch (e) { return String(arg.value); }
  }
  if (arg.description) return arg.description;
  if (arg.unserializableValue) return arg.unserializableValue;
  return '[' + (arg.type || 'unknown') + (arg.subtype ? ':' + arg.subtype : '') + ']';
}

function registerListeners(cdp) {
  // console.error / console.warn
  cdp.on('Runtime.consoleAPICalled', params => {
    const text = (params.args || []).map(argToText).join(' ');
    const stack = params.stackTrace?.callFrames?.map(f => f.functionName + '@' + f.url + ':' + f.lineNumber).join(' <- ');
    const rec = { flow: currentFlow, type: params.type, text, stack, timestamp: params.timestamp };
    if (params.type === 'error') consoleErrors.push(rec);
    else if (params.type === 'warning') consoleWarnings.push(rec);
  });

  // 未捕获异常 / Promise rejection
  cdp.on('Runtime.exceptionThrown', params => {
    const ed = params.exceptionDetails || {};
    exceptions.push({
      flow: currentFlow,
      text: ed.text || '(no text)',
      description: ed.exception?.description || ed.text || '',
      script: ed.scriptId ? ed.scriptId : '',
      line: ed.lineNumber,
      column: ed.columnNumber,
      timestamp: params.timestamp
    });
  });

  // Log.entryAdded (浏览器层面日志)
  cdp.on('Log.entryAdded', params => {
    const e = params.entry || {};
    if (e.level === 'error' || e.level === 'verbose') {
      logErrors.push({
        flow: currentFlow,
        level: e.level,
        source: e.source,
        text: e.text,
        url: e.url,
        lineNumber: e.lineNumber,
        timestamp: e.timestamp
      });
    }
  });

  // 网络请求 URL 跟踪
  cdp.on('Network.requestWillBeSent', params => {
    requestUrlMap.set(params.requestId, params.request?.url);
  });

  // 网络加载失败
  cdp.on('Network.loadingFailed', params => {
    networkErrors.push({
      flow: currentFlow,
      kind: 'loadingFailed',
      url: requestUrlMap.get(params.requestId) || '(unknown url)',
      errorText: params.errorText,
      type: params.type,
      canceled: params.canceled,
      blockedReason: params.blockedReason,
      timestamp: params.timestamp
    });
  });

  // HTTP 4xx/5xx 响应
  cdp.on('Network.responseReceived', params => {
    const resp = params.response || {};
    const status = resp.status || 0;
    if (status >= 400) {
      networkErrors.push({
        flow: currentFlow,
        kind: 'httpError',
        url: resp.url || requestUrlMap.get(params.requestId) || '(unknown url)',
        status,
        statusText: resp.statusText,
        mimeType: resp.mimeType,
        timestamp: params.timestamp
      });
    }
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

// ============================================================
// 10 个用户流程 (API 名称已通过 Object.keys 探查修正)
// ============================================================
// 探查结论:
//   window.silly.db.project  -> list/save/current/get (无 create/delete/switch)
//   window.silly.project     -> switch/create/open/delete (顶层)
//   window.silly.db.chapter  -> list/save/delete/get (无 create/load; save 用于新建,get 用于加载)
//   window.silly.chapter     -> load/close (顶层)
//   window.silly.db.character-> list/save/delete/export/import (无 load)
//   window.silly.character   -> load/create/updateField/distill/saveDialogueExample (顶层)
//   window.silly.db.worldbook-> list/save/delete
//   window.silly.db.chatHistory -> list/save/clear (注意: 不是 chat-history)
//   window.silly.style       -> list/save/delete/apply/...
//   window.silly.settings    -> get/set

const flows = [
  // ---- 流程 1: 应用启动验证 ----
  {
    name: '流程 1: 应用启动验证',
    code: `(async () => {
      const results = [];
      if (!window.silly) results.push('window.silly 未定义');
      if (!window.silly.db) results.push('window.silly.db 未定义');
      try {
        const projects = await window.silly.db.project.list();
        results.push('项目列表: ' + projects.length + ' 个');
      } catch (e) { results.push('项目列表加载失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 2: 项目切换验证 (顶层 silly.project.switch) ----
  {
    name: '流程 2: 项目切换验证',
    code: `(async () => {
      const results = [];
      const projects = await window.silly.db.project.list();
      if (projects.length < 2) return ['项目数<2，无法测试切换'];
      const pid1 = projects[0].id;
      const pid2 = projects[1].id;
      try {
        const sw1 = await window.silly.project.switch(pid1);
        results.push('切换项目1(' + projects[0].name + '): ' + (sw1 && sw1.success ? '成功' : '失败:' + (sw1 && sw1.error)));
        const chars1 = await window.silly.db.character.list(pid1);
        const wb1 = await window.silly.db.worldbook.list(pid1);
        results.push('项目1 角色:' + chars1.length + ' 世界书:' + wb1.length);
      } catch (e) { results.push('切换项目1失败: ' + e.message); }
      try {
        const sw2 = await window.silly.project.switch(pid2);
        results.push('切换项目2(' + projects[1].name + '): ' + (sw2 && sw2.success ? '成功' : '失败:' + (sw2 && sw2.error)));
        const chars2 = await window.silly.db.character.list(pid2);
        const wb2 = await window.silly.db.worldbook.list(pid2);
        results.push('项目2 角色:' + chars2.length + ' 世界书:' + wb2.length);
      } catch (e) { results.push('切换项目2失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 3: 新建项目验证 (顶层 silly.project.create/delete) ----
  {
    name: '流程 3: 新建项目验证',
    code: `(async () => {
      const results = [];
      try {
        const newProj = await window.silly.project.create({ name: 'CDP测试项目' });
        const pid = newProj && newProj.id;
        results.push('新建项目: ' + (newProj && newProj.success ? '成功' : '失败:' + (newProj && newProj.error)) + ' id=' + pid);
        if (pid) {
          const chapters = await window.silly.db.chapter.list(pid);
          const chars = await window.silly.db.character.list(pid);
          results.push('默认章节:' + chapters.length + ' 角色:' + chars.length);
          const del = await window.silly.project.delete(pid);
          results.push('清理删除: ' + (del && del.success ? '完成' : '失败:' + (del && del.error)));
        }
      } catch (e) { results.push('新建项目失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 4: 章节创建/编辑/自动保存验证 (db.chapter.save 新建, get 加载) ----
  {
    name: '流程 4: 章节创建/编辑/自动保存验证',
    code: `(async () => {
      const results = [];
      const projects = await window.silly.db.project.list();
      const pid = projects[0].id;
      try {
        const chId = 'ch-cdp-test-' + Date.now();
        const created = await window.silly.db.chapter.save({
          id: chId, projectId: pid, title: 'CDP测试章节', content: '', order: 999, createdAt: Date.now()
        });
        results.push('创建章节: ' + (created && created.success ? '成功' : '失败:' + (created && created.error)) + ' id=' + (created && created.id));
        const loaded = await window.silly.db.chapter.get(chId);
        results.push('加载章节: ' + (loaded ? '成功 title=' + loaded.title : '失败(返回null)'));
        const saved = await window.silly.db.chapter.save({
          id: chId, projectId: pid, title: 'CDP测试章节', content: '测试内容', wordCount: 4
        });
        results.push('保存章节内容: ' + (saved && saved.success ? '成功' : '失败:' + (saved && saved.error)));
        const del = await window.silly.db.chapter.delete(chId);
        results.push('清理删除: ' + (del && del.success ? '完成' : '失败:' + (del && del.error)));
      } catch (e) { results.push('章节操作失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 5: 角色卡创建/编辑/保存(含深度字段) ----
  // 注意: 修复了原任务代码的 id 拼接 bug —— 先生成 id 存变量，再用于 save 和 load
  {
    name: '流程 5: 角色卡创建/编辑/保存(含深度字段)',
    code: `(async () => {
      const results = [];
      const projects = await window.silly.db.project.list();
      const pid = projects[0].id;
      var charId = 'cdp-test-char-' + Date.now();
      try {
        const char = ${JSON.stringify({
          alias: '测试别名', role: 'protagonist', avatarText: 'C',
          keywords: [], tags: [],
          corePersona: '核心人设', hiddenPersona: '隐藏人设', realPersona: '真实人设',
          thoughtFragment: '思想碎片', reactionPattern: '反应模式',
          appearanceJson: { age: '30', face: '方脸', hair: '黑发', clothing: '夹克', shoes: '靴', accessories: '表', posture: '挺拔' },
          secrets: [{ content: '秘密', exposure: 'hidden', impact: '影响' }],
          sceneSlices: [{ trigger: '触发', behavior: '行为', language: '语言' }],
          ambiguities: ['不确定性'],
          fieldGroups: [], relations: []
        })};
        char.id = charId;
        char.name = 'CDP测试角色';
        char.projectId = pid;
        char.createdAt = Date.now();
        char.updatedAt = Date.now();
        const saved = await window.silly.db.character.save(char);
        results.push('保存角色: ' + (saved && saved.success ? '成功 id=' + (saved.id || charId) : '失败:' + (saved && saved.error)));
        // load 在顶层 silly.character.load
        const loaded = await window.silly.character.load(charId);
        if (loaded && loaded.success && loaded.data) {
          const d = loaded.data;
          results.push('加载角色: 成功');
          results.push('深度字段校验: alias=' + (d.alias || '') + ' corePersona=' + (d.corePersona ? '非空' : '空') + ' hiddenPersona=' + (d.hiddenPersona ? '非空' : '空') + ' realPersona=' + (d.realPersona ? '非空' : '空') + ' thoughtFragment=' + (d.thoughtFragment ? '非空' : '空') + ' reactionPattern=' + (d.reactionPattern ? '非空' : '空'));
          const ap = d.appearanceJson;
          results.push('appearanceJson: ' + (ap && typeof ap === 'object' ? '对象 keys=' + Object.keys(ap).join(',') : '缺失/非对象'));
        } else {
          results.push('加载角色: 失败 ' + (loaded && loaded.error));
        }
        const del = await window.silly.db.character.delete(charId);
        results.push('清理删除: ' + (del && del.success ? '完成' : '失败:' + (del && del.error)));
      } catch (e) { results.push('角色操作失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 6: 世界书条目创建/编辑验证 ----
  {
    name: '流程 6: 世界书条目创建/编辑验证',
    code: `(async () => {
      const results = [];
      const projects = await window.silly.db.project.list();
      const pid = projects[0].id;
      try {
        const entry = await window.silly.db.worldbook.save({
          id: 'cdp-test-wb-' + Date.now(),
          projectId: pid,
          title: 'CDP测试条目',
          content: '内容',
          keywords: ['测试'],
          injectPos: 'system',
          atmosphere: '氛围',
          function: '功能',
          metaphor: '隐喻',
          civilizationLogic: '文明逻辑'
        });
        results.push('保存世界书: ' + (entry && entry.success ? '成功' : '失败:' + (entry && entry.error)));
        const list = await window.silly.db.worldbook.list(pid);
        results.push('世界书列表: ' + list.length + ' 条');
        // 清理: 找到刚创建的并删除
        const created = list.find(x => x.title === 'CDP测试条目');
        if (created) {
          const del = await window.silly.db.worldbook.delete(created.id);
          results.push('清理删除: ' + (del && del.success ? '完成' : '失败:' + (del && del.error)));
        }
      } catch (e) { results.push('世界书操作失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 7: 风格卡创建/应用验证 ----
  {
    name: '流程 7: 风格卡创建/应用验证',
    code: `(async () => {
      const results = [];
      const projects = await window.silly.db.project.list();
      const pid = projects[0].id;
      try {
        const styleId = 'cdp-test-style-' + Date.now();
        const style = await window.silly.style.save({
          id: styleId,
          name: 'CDP测试风格',
          description: '描述',
          sampleText: '示例文本',
          projectId: pid,
          parameters: { length: 500, creativity: 0.7, temperature: 0.7, topP: 0.9, frequencyPenalty: 0, presencePenalty: 0 },
          styleFingerprint: {
            sentenceRhythm: '短句', endingRule: '余韵', dialogueStyle: '口语', blankRule: '适度',
            philosophyExposure: '隐含', narrativeTemperature: 5, technicalMode: false, additionalConstraints: []
          },
          createdAt: Date.now(), updatedAt: Date.now()
        });
        results.push('保存风格卡: ' + (style && style.success ? '成功' : '失败:' + (style && style.error)));
        const list = await window.silly.style.list(pid);
        results.push('风格卡列表: ' + list.length + ' 张');
        const created = list.find(x => x.id === styleId);
        if (created) {
          results.push('styleFingerprint: ' + (created.styleFingerprint ? '存在' : 'undefined'));
          const del = await window.silly.style.delete(styleId);
          results.push('清理删除: ' + (del && del.success ? '完成' : '失败:' + (del && del.error)));
        } else {
          results.push('未找到刚创建的风格卡');
        }
      } catch (e) { results.push('风格卡操作失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 8: 剧场消息发送验证(无 API Key 预期失败但不崩溃) ----
  {
    name: '流程 8: 剧场消息/历史验证',
    code: `(async () => {
      const results = [];
      try {
        const projects = await window.silly.db.project.list();
        const pid = projects[0].id;
        // chatHistory (注意: 命名空间是 chatHistory, 不是 chat-history)
        const history = await window.silly.db.chatHistory.list(pid, 50);
        results.push('剧场历史: ' + (Array.isArray(history) ? history.length : '非数组') + ' 条');
        // 尝试加载剧场消息 (theater.loadMessages)
        try {
          const msgs = await window.silly.theater.loadMessages(pid);
          results.push('theater.loadMessages: ' + (msgs && msgs.success !== undefined ? 'success=' + msgs.success : (Array.isArray(msgs) ? msgs.length + ' 条' : '返回')) );
        } catch (e2) { results.push('theater.loadMessages 异常: ' + e2.message); }
      } catch (e) { results.push('剧场操作失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 9: 深度分析面板验证 ----
  {
    name: '流程 9: 深度分析/设置验证',
    code: `(async () => {
      const results = [];
      try {
        const pinia = window.__PINIA__ || (window.silly && window.silly.__pinia);
        if (pinia) results.push('Pinia store 可直接访问');
        else results.push('Pinia store 不可直接访问(正常，需通过 Vue 组件)');
        const settings = await window.silly.settings.get('apiConfig');
        results.push('settings.get(apiConfig): ' + (settings ? '成功 humanityLevel=' + (settings.humanityLevel || 'undefined') : '失败(返回null)'));
        // 检查 deep 模块可用性
        results.push('silly.deep 模块: ' + (window.silly.deep ? '存在 keys=' + Object.keys(window.silly.deep).join(',') : '缺失'));
      } catch (e) { results.push('深度分析/设置操作失败: ' + e.message); }
      return results;
    })()`
  },

  // ---- 流程 10: 设置页 humanityLevel 修改验证 ----
  {
    name: '流程 10: 设置页 humanityLevel 修改验证',
    code: `(async () => {
      const results = [];
      try {
        const beforeConfig = await window.silly.settings.get('apiConfig');
        results.push('修改前 humanityLevel: ' + (beforeConfig ? beforeConfig.humanityLevel : 'null'));
        const newConfig = Object.assign({}, beforeConfig, { humanityLevel: 'medium' });
        await window.silly.settings.set('apiConfig', newConfig);
        const afterConfig = await window.silly.settings.get('apiConfig');
        results.push('修改后 humanityLevel: ' + (afterConfig ? afterConfig.humanityLevel : 'null'));
        // 恢复
        await window.silly.settings.set('apiConfig', beforeConfig);
        const restored = await window.silly.settings.get('apiConfig');
        results.push('恢复后 humanityLevel: ' + (restored ? restored.humanityLevel : 'null') + ' (期望: ' + (beforeConfig ? beforeConfig.humanityLevel : 'null') + ')');
      } catch (e) { results.push('设置操作失败: ' + e.message); }
      return results;
    })()`
  }
];

// ============================================================
// 主流程
// ============================================================
(async () => {
  console.log('=== 零问题终审运行时遍历 ===\n');

  const cdp = await connectCDP();
  console.log('[1] CDP 连接成功: ' + cdp.targetUrl);

  // 注册全局事件监听
  registerListeners(cdp);
  console.log('[2] 事件监听已注册');

  // 启用 Runtime / Log / Network 域
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  console.log('[3] Runtime/Log/Network 域已启用\n');

  // 执行 10 个流程
  const flowResults = [];
  for (let i = 0; i < flows.length; i++) {
    const flow = flows[i];
    currentFlow = flow.name;
    console.log('--- ' + flow.name + ' ---');
    const beforeErrCount = consoleErrors.length;
    const beforeExcCount = exceptions.length;
    const beforeNetCount = networkErrors.length;
    try {
      const result = await cdp.evaluate(flow.code);
      flowResults.push({ name: flow.name, success: true, results: result || [] });
      if (Array.isArray(result)) result.forEach(r => console.log('    ' + r));
      else console.log('    ' + JSON.stringify(result));
    } catch (e) {
      flowResults.push({ name: flow.name, success: false, error: e.message, results: [] });
      console.log('    [流程异常] ' + e.message);
    }
    const errs = consoleErrors.length - beforeErrCount;
    const excs = exceptions.length - beforeExcCount;
    const nets = networkErrors.length - beforeNetCount;
    if (errs || excs || nets) {
      console.log('    [本流程捕获] console.error:' + errs + ' 异常:' + excs + ' 网络错误:' + nets);
    }
    await sleep(800); // 流程间间隔，便于事件归因
  }

  // 等待残留事件
  await sleep(1500);

  // ============================================================
  // 汇总报告
  // ============================================================
  const failedFlows = flowResults.filter(f => !f.success);
  const flowsWithErrors = flowResults.filter(f => {
    // 流程内显式报告失败 (results 中包含"失败")
    return (f.results || []).some(r => typeof r === 'string' && /失败|异常|缺失|未定义|null/.test(r));
  });

  console.log('\n========================================');
  console.log('=== 零问题终审运行时遍历报告 ===');
  console.log('========================================\n');

  console.log('[console.error 捕获] (' + consoleErrors.length + ' 条)');
  if (consoleErrors.length === 0) console.log('  (无)');
  else consoleErrors.forEach((e, i) => console.log('  ' + (i + 1) + '. [' + e.flow + '] ' + e.text + (e.stack ? '\n      ' + e.stack : '')));

  console.log('\n[未捕获异常捕获] (' + exceptions.length + ' 条)');
  if (exceptions.length === 0) console.log('  (无)');
  else exceptions.forEach((e, i) => console.log('  ' + (i + 1) + '. [' + e.flow + '] ' + e.text + '\n      ' + (e.description || '').split('\n').slice(0, 3).join('\n      ')));

  console.log('\n[网络错误捕获] (' + networkErrors.length + ' 条)');
  if (networkErrors.length === 0) console.log('  (无)');
  else networkErrors.forEach((e, i) => console.log('  ' + (i + 1) + '. [' + e.flow + '] ' + e.kind + ' ' + e.url + ' ' + (e.status || e.errorText || '')));

  console.log('\n[Log.entryAdded 错误] (' + logErrors.length + ' 条)');
  if (logErrors.length === 0) console.log('  (无)');
  else logErrors.forEach((e, i) => console.log('  ' + (i + 1) + '. [' + e.flow + '] ' + e.level + ': ' + e.text));

  if (consoleWarnings.length) {
    console.log('\n[console.warn 捕获] (' + consoleWarnings.length + ' 条，参考)');
    consoleWarnings.forEach((e, i) => console.log('  ' + (i + 1) + '. [' + e.flow + '] ' + e.text));
  }

  console.log('\n[流程结果]');
  flowResults.forEach(f => {
    console.log('  ' + f.name + ': ' + (f.success ? '执行完成' : '执行异常'));
    (f.results || []).forEach(r => console.log('      - ' + r));
    if (!f.success) console.log('      [ERROR] ' + f.error);
  });

  console.log('\n[总结]');
  console.log('  - console.error 数量: ' + consoleErrors.length);
  console.log('  - 未捕获异常数量: ' + exceptions.length);
  console.log('  - 网络错误数量: ' + networkErrors.length);
  console.log('  - Log.entryAdded 错误: ' + logErrors.length);
  console.log('  - console.warn 数量(参考): ' + consoleWarnings.length);
  console.log('  - 流程执行异常数: ' + failedFlows.length + '/' + flows.length);
  console.log('  - 流程内报告失败/异常的流程数: ' + flowsWithErrors.length + '/' + flows.length);

  // 写入 JSON 报告
  const report = {
    title: '零问题终审运行时遍历报告',
    timestamp: new Date().toISOString(),
    targetUrl: cdp.targetUrl,
    summary: {
      consoleErrorCount: consoleErrors.length,
      exceptionCount: exceptions.length,
      networkErrorCount: networkErrors.length,
      logErrorCount: logErrors.length,
      consoleWarningCount: consoleWarnings.length,
      flowExecutionFailures: failedFlows.length,
      flowTotal: flows.length,
      flowsWithReportedErrors: flowsWithErrors.length
    },
    consoleErrors,
    exceptions,
    networkErrors,
    logErrors,
    consoleWarnings,
    flowResults
  };
  const reportPath = path.join(__dirname, 'zero_issue_runtime_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
  console.log('\n报告已写入: ' + reportPath);

  cdp.ws.close();
  console.log('[Done] WebSocket 已关闭');
})().catch(e => {
  console.error('FATAL:', e.message);
  console.error(e.stack);
  process.exit(1);
});
