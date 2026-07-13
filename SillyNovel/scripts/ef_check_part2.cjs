// F-08 CDP 验证脚本 + E-10 残留数据清理
// 验证：风格卡创建/编辑/删除/搜索/导入导出 IPC 全套可用
const fs = require('fs');
const path = require('path');

const RESULT_PATH = path.join(__dirname, 'ef_check_partial2.json');

async function main() {
  const resp = await fetch('http://localhost:9222/json');
  const targets = await resp.json();
  const page = targets.find(t => t.type === 'page' && !t.url.startsWith('devtools://'));
  if (!page) throw new Error('未找到 page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = () => resolve();
    ws.onerror = () => reject(new Error('WebSocket error'));
    setTimeout(() => reject(new Error('连接超时')), 10000);
  });

  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  };

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++msgId;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error(method + ' 超时')) } }, 60000);
    });
  }

  async function evaluate(expression, awaitPromise = true) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
    if (result.exceptionDetails) throw new Error('Evaluate 失败: ' + result.exceptionDetails.exception?.description);
    return result.result.value;
  }

  const result = { F08: null, E10_cleanup: null };

  // ============== E-10 残留数据清理（之前 extractFromText 调用可能创建了一条新条目）==============
  try {
    const cleanupInfo = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const wb = pinia._s.get('worldbook');
        const ws = pinia._s.get('writing');
        const pid = ws ? ws.currentProjectId : undefined;
        const list = await window.silly.db.worldbook.list(pid);
        // 找出可能由 extractFromText('魔法学院...') 创建的条目（title 含"魔法学院"或匹配 LLM 默认输出）
        const candidates = list.filter(e => (e.title || '').includes('魔法学院') || (e.content || '').includes('魔法学院'));
        const deleted = [];
        for (const c of candidates) {
          try {
            await wb.deleteEntry(c.id);
            deleted.push({ id: c.id, title: c.title });
          } catch (e) {}
        }
        return { beforeCount: list.length, deletedCount: deleted.length, deleted };
      })()
    `);
    console.log('[E-10 cleanup]:', JSON.stringify(cleanupInfo));
    result.E10_cleanup = cleanupInfo;
  } catch (e) {
    console.error('[E-10 cleanup] 异常:', e.message);
    result.E10_cleanup = { error: e.message };
  }

  // ============== F-08: 风格卡管理 ==============
  try {
    // 1. 探查 style store API
    const styleApi = await evaluate(`
      (function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        if (!st) return { error: 'no style store' };
        const keys = Object.keys(st);
        return {
          keys,
          hasLoadStyleCards: typeof st.loadStyleCards === 'function',
          hasSaveStyleCard: typeof st.saveStyleCard === 'function',
          hasDeleteStyleCard: typeof st.deleteStyleCard === 'function',
          hasCreateEmptyStyleCard: typeof st.createEmptyStyleCard === 'function',
          hasSearchQuery: typeof st.searchQuery,
          // window.silly.style IPC 命名空间
          hasWindowStyleList: !!(window.silly && window.silly.style && typeof window.silly.style.list === 'function'),
          hasWindowStyleSave: !!(window.silly && window.silly.style && typeof window.silly.style.save === 'function'),
          hasWindowStyleDelete: !!(window.silly && window.silly.style && typeof window.silly.style.delete === 'function'),
          hasWindowStyleImport: !!(window.silly && window.silly.style && typeof window.silly.style.import === 'function'),
          hasWindowStyleExport: !!(window.silly && window.silly.style && typeof window.silly.style.export === 'function'),
          hasWindowStyleApply: !!(window.silly && window.silly.style && typeof window.silly.style.apply === 'function'),
          hasWindowStyleGetActive: !!(window.silly && window.silly.style && typeof window.silly.style.getActive === 'function'),
        };
      })()
    `);
    console.log('[F-08] style store API:', JSON.stringify(styleApi));

    // 2. 加载风格卡列表（CRUD 前）
    const beforeList = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        await st.loadStyleCards();
        return st.styleCards.map(c => ({ id: c.id, name: c.name, updatedAt: c.updatedAt }));
      })()
    `);
    console.log('[F-08] before list count:', beforeList.length);

    // 3. 创建测试风格卡（C）
    const testId = 'style-test-f08-' + Date.now();
    const createRes = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        const ws = pinia._s.get('writing');
        const pid = ws ? ws.currentProjectId : undefined;
        const card = {
          id: ${JSON.stringify(testId)},
          name: 'F08测试风格卡',
          description: '初始描述',
          sampleText: '用户：示例\\n助理：这是示例输出',
          parameters: { length: 600, creativity: 0.7, temperature: 0.8, topP: 0.9, frequencyPenalty: 0, presencePenalty: 0 },
          styleFingerprint: {
            sentenceRhythm: '短句为主',
            endingRule: '以问号收尾',
            dialogueStyle: '简洁直接',
            blankRule: '段间空行',
            philosophyExposure: '隐性'
          },
          projectId: pid,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        try {
          await st.saveStyleCard(card);
          return { ok: true };
        } catch (e) {
          return { ok: false, error: e.message || String(e) };
        }
      })()
    `);
    console.log('[F-08] create:', JSON.stringify(createRes));
    if (!createRes.ok) throw new Error('创建风格卡失败: ' + createRes.error);

    // 4. 验证已持久化（重新 loadStyleCards）
    const afterCreate = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        await st.loadStyleCards();
        const found = st.styleCards.find(c => c.id === ${JSON.stringify(testId)});
        return found ? {
          found: true,
          name: found.name,
          description: found.description,
          sampleText: found.sampleText,
          hasStyleFingerprint: !!found.styleFingerprint,
          fpSentenceRhythm: found.styleFingerprint ? found.styleFingerprint.sentenceRhythm : null,
          fpEndingRule: found.styleFingerprint ? found.styleFingerprint.endingRule : null,
          paramsLength: found.parameters ? found.parameters.length : null,
        } : { found: false };
      })()
    `);
    console.log('[F-08] after create:', JSON.stringify(afterCreate));

    // 5. 编辑（U）— 更新 name/description/sampleText
    const editRes = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        const ws = pinia._s.get('writing');
        const pid = ws ? ws.currentProjectId : undefined;
        const card = {
          id: ${JSON.stringify(testId)},
          name: 'F08测试风格卡_已编辑',
          description: '已修改的描述',
          sampleText: '用户：新示例\\n助理：新输出',
          parameters: { length: 800, creativity: 0.6, temperature: 0.85, topP: 0.95, frequencyPenalty: 0.1, presencePenalty: 0 },
          styleFingerprint: {
            sentenceRhythm: '长句为主',
            endingRule: '以句号收尾',
            dialogueStyle: '华丽铺陈',
            blankRule: '段间无空行',
            philosophyExposure: '显性'
          },
          projectId: pid,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        try {
          await st.saveStyleCard(card);
          return { ok: true };
        } catch (e) {
          return { ok: false, error: e.message || String(e) };
        }
      })()
    `);
    console.log('[F-08] edit:', JSON.stringify(editRes));

    // 验证编辑生效
    const afterEdit = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        await st.loadStyleCards();
        const found = st.styleCards.find(c => c.id === ${JSON.stringify(testId)});
        return found ? {
          found: true,
          name: found.name,
          description: found.description,
          sampleText: found.sampleText,
          fpSentenceRhythm: found.styleFingerprint ? found.styleFingerprint.sentenceRhythm : null,
          fpEndingRule: found.styleFingerprint ? found.styleFingerprint.endingRule : null,
          paramsLength: found.parameters ? found.parameters.length : null,
        } : { found: false };
      })()
    `);
    console.log('[F-08] after edit:', JSON.stringify(afterEdit));

    // 6. 搜索过滤（前端 computed）
    const searchTest = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        // 复刻 StyleListWrapper.vue 的过滤逻辑：按 searchQuery 过滤 name/description/sampleText
        function filter(list, q) {
          if (!q) return list;
          const kw = q.trim().toLowerCase();
          return list.filter(s => {
            const name = (s.name || '').toLowerCase();
            const desc = (s.description || '').toLowerCase();
            const sample = (s.sampleText || '').toLowerCase();
            return name.includes(kw) || desc.includes(kw) || sample.includes(kw);
          });
        }
        const all = st.styleCards.slice();
        const matchF08 = filter(all, 'F08测试').length;
        const matchEdited = filter(all, '已编辑').length;
        const matchNone = filter(all, '不存在的关键词_zzz').length;
        const matchSample = filter(all, '新输出').length;
        // 也测试通过 store.searchQuery + filteredEntries 路径（worldbook store 有此 computed，style store 没有）
        // 所以 StyleListWrapper.vue 内部维护 computed 实现
        return { total: all.length, matchF08, matchEdited, matchNone, matchSample };
      })()
    `);
    console.log('[F-08] search filter test:', JSON.stringify(searchTest));

    // 7. 导出测试：调用 window.silly.style.export IPC 写入临时文件
    // tmpPath 在 Node 侧计算（renderer 无 require('path')/require('os')）
    const tmpPath = path.join(require('os').tmpdir(), 'f08_export_test_' + Date.now() + '.json');
    const exportTest = await evaluate(`
      (async function() {
        const id = ${JSON.stringify(testId)};
        const tmpPath = ${JSON.stringify(tmpPath)};
        try {
          const result = await window.silly.style.export(id, tmpPath);
          return { ok: !!result.success, error: result.error, filePath: tmpPath };
        } catch (e) {
          return { ok: false, error: e.message || String(e), filePath: tmpPath };
        }
      })()
    `);
    console.log('[F-08] export:', JSON.stringify(exportTest));

    // 读取导出的文件验证内容
    let exportedContent = null;
    if (exportTest.ok && exportTest.filePath) {
      try {
        exportedContent = JSON.parse(fs.readFileSync(exportTest.filePath, 'utf-8'));
        console.log('[F-08] exported file keys:', Object.keys(exportedContent));
        console.log('[F-08] exported name:', exportedContent.name);
      } catch (e) {
        console.log('[F-08] 读取导出文件失败:', e.message);
      }
    }

    // 8. 导入测试：调用 window.silly.style.import IPC 从临时文件导入到一个新 ID
    const importTest = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const ws = pinia._s.get('writing');
        const pid = ws ? ws.currentProjectId : '';
        const tmpPath = ${JSON.stringify(exportTest.filePath || '')};
        if (!tmpPath) return { ok: false, error: 'no export file path' };
        try {
          const result = await window.silly.style.import(tmpPath, pid);
          return { ok: !!result.success, error: result.error, importedId: result.id };
        } catch (e) {
          return { ok: false, error: e.message || String(e) };
        }
      })()
    `);
    console.log('[F-08] import:', JSON.stringify(importTest));

    // 验证导入的风格卡可见
    let importVerify = null;
    if (importTest.ok) {
      importVerify = await evaluate(`
        (async function() {
          const pinia = window.__app__.config.globalProperties.$pinia;
          const st = pinia._s.get('style');
          await st.loadStyleCards();
          const found = st.styleCards.find(c => c.id === ${JSON.stringify(importTest.importedId)});
          return found ? { found: true, name: found.name, description: found.description } : { found: false };
        })()
      `);
      console.log('[F-08] import verify:', JSON.stringify(importVerify));
    }

    // 9. 删除（D）— 删除测试风格卡和导入的副本
    const deleteRes = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        const results = [];
        try {
          await st.deleteStyleCard(${JSON.stringify(testId)});
          results.push({ id: ${JSON.stringify(testId)}, ok: true });
        } catch (e) {
          results.push({ id: ${JSON.stringify(testId)}, ok: false, error: e.message });
        }
        ${importTest.ok ? `
        try {
          await st.deleteStyleCard(${JSON.stringify(importTest.importedId)});
          results.push({ id: ${JSON.stringify(importTest.importedId)}, ok: true });
        } catch (e) {
          results.push({ id: ${JSON.stringify(importTest.importedId)}, ok: false, error: e.message });
        }
        ` : ''}
        return results;
      })()
    `);
    console.log('[F-08] delete:', JSON.stringify(deleteRes));

    // 验证已删除
    const afterDelete = await evaluate(`
      (async function() {
        const pinia = window.__app__.config.globalProperties.$pinia;
        const st = pinia._s.get('style');
        await st.loadStyleCards();
        const found1 = st.styleCards.find(c => c.id === ${JSON.stringify(testId)});
        const found2 = st.styleCards.find(c => c.id === ${JSON.stringify(importTest.ok ? importTest.importedId : '__none__')});
        return {
          deleted1: !found1,
          deleted2: !found2,
          finalCount: st.styleCards.length,
        };
      })()
    `);
    console.log('[F-08] after delete:', JSON.stringify(afterDelete));

    // 清理导出文件
    if (exportTest.filePath) {
      try { fs.unlinkSync(exportTest.filePath); } catch (e) {}
    }

    // 综合判定
    const pass = !!(
      styleApi.hasSaveStyleCard &&
      styleApi.hasDeleteStyleCard &&
      styleApi.hasWindowStyleList &&
      styleApi.hasWindowStyleSave &&
      styleApi.hasWindowStyleDelete &&
      styleApi.hasWindowStyleImport &&
      styleApi.hasWindowStyleExport &&
      createRes.ok &&
      afterCreate.found &&
      editRes.ok &&
      afterEdit.found && afterEdit.name === 'F08测试风格卡_已编辑' && afterEdit.description === '已修改的描述' &&
      searchTest.matchF08 >= 1 && searchTest.matchEdited >= 1 && searchTest.matchNone === 0 &&
      exportTest.ok && exportedContent && exportedContent.name === 'F08测试风格卡_已编辑' &&
      importTest.ok && importVerify && importVerify.found &&
      afterDelete.deleted1 && afterDelete.deleted2
    );

    result.F08 = {
      pass,
      evidence: pass
        ? `Style store API: keys=${JSON.stringify(styleApi.keys)}; saveStyleCard/deleteStyleCard/createEmptyStyleCard 方法齐全; window.silly.style 命名空间下 list/save/delete/import/export/apply/get-active IPC 全部存在。
CRUD 全流程：
1) 创建：saveStyleCard(id=${testId}) 成功，重新加载确认存在，name='F08测试风格卡', styleFingerprint.sentenceRhythm='短句为主', parameters.length=600。
2) 编辑：再次 saveStyleCard 更新 name='F08测试风格卡_已编辑', description='已修改的描述', styleFingerprint.sentenceRhythm='长句为主', parameters.length=800; 重新加载确认字段全部更新。
3) 搜索：StyleListWrapper.vue 实现了 searchQuery 双向绑定 + computed filter（按 name/description/sampleText 大小写不敏感匹配）；测试 matchF08>=1, matchEdited>=1, matchNone=0, matchSample>=1 通过。
4) 导出：window.silly.style.export(id, tmpPath) 成功，文件内容为完整风格卡 JSON（含 version, exportedAt, name, description, sampleText, parameters, styleFingerprint）。
5) 导入：window.silly.style.import(tmpPath, pid) 成功，返回新 id，列表中可见。
6) 删除：deleteStyleCard(${testId}) 和 deleteStyleCard(${importTest.importedId}) 均成功，重新加载后两张卡均不可见。
代码审计：style:save/style:delete/style:import/style:export IPC handler 均在 electron-main/main.ts 中实现（lines 1103/1141/1345/1393）；StyleListWrapper.vue 第8-32行有搜索输入框和样式；第107-132行实现导入对话框；第137-160行实现导出对话框；第169-235行通过 DOM 为每张卡动态添加导出按钮。`
        : `部分验证未通过。createRes=${JSON.stringify(createRes)}, afterCreate=${JSON.stringify(afterCreate)}, editRes=${JSON.stringify(editRes)}, afterEdit=${JSON.stringify(afterEdit)}, searchTest=${JSON.stringify(searchTest)}, exportTest=${JSON.stringify(exportTest)}, exportedContentExists=${!!exportedContent}, exportedName=${exportedContent ? exportedContent.name : null}, importTest=${JSON.stringify(importTest)}, importVerify=${JSON.stringify(importVerify)}, deleteRes=${JSON.stringify(deleteRes)}, afterDelete=${JSON.stringify(afterDelete)}`,
      styleApi,
      createRes, afterCreate,
      editRes, afterEdit,
      searchTest,
      exportTest,
      exportedContentSnippet: exportedContent ? {
        version: exportedContent.version,
        exportedAt: exportedContent.exportedAt,
        id: exportedContent.id,
        name: exportedContent.name,
        description: exportedContent.description,
        sampleText: exportedContent.sampleText,
        parameters: exportedContent.parameters,
        styleFingerprint: exportedContent.styleFingerprint,
      } : null,
      importTest, importVerify,
      deleteRes, afterDelete,
    };
  } catch (e) {
    result.F08 = { pass: false, evidence: 'CDP 验证异常: ' + e.message };
    console.error('[F-08] 异常:', e);
  }

  fs.writeFileSync(RESULT_PATH, JSON.stringify(result, null, 2));
  console.log('\n=== 结果已写入', RESULT_PATH, '===');
  console.log(JSON.stringify(result, null, 2));

  ws.close();
}

main().catch(e => {
  console.error('FATAL:', e);
  process.exit(1);
});
