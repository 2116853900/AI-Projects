/**
 * 项目上下文绑定修复验证（风格实验室 + 交互剧场）
 *
 * 通过 CDP 连接运行中的 Electron 应用，执行 T1-T8 回归验证。
 * 结果写入 scripts/context_binding_results.json
 *
 * 运行前提：
 *   1. Electron 应用已通过 --remote-debugging-port=9222 启动（page URL: #/writer）
 *   2. Node.js 22+（内置 fetch + WebSocket）
 *
 * 用法：node scripts/verify_context_binding.cjs
 */

const CDP_URL = 'http://localhost:9222';
const fs = require('fs');
const path = require('path');

// Store 访问简写
const S = (name) => `window.__app__.config.globalProperties.$pinia._s.get('${name}')`;

// 短延迟，让 watch/异步副作用落地
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log('=== 项目上下文绑定修复验证（T1-T8）===\n');

  // ===== CDP 连接 =====
  const resp = await fetch(`${CDP_URL}/json`);
  const targets = await resp.json();
  const target = targets.find((t) => t.type === 'page' && !t.url.startsWith('devtools://'));
  if (!target) throw new Error('未找到 CDP page target（应用可能未启动或 DevTools 占用）');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
    setTimeout(() => rej(new Error('WebSocket 连接超时(10s)')), 10000);
  });

  let msgId = 0;
  const pending = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  };

  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const id = ++msgId;
      pending.set(id, (m) => (m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          rej(new Error(`CDP ${method} 超时(60s)`));
        }
      }, 60000);
    });

  // evaluate — 返回原始值（适合原始类型）
  const evaluate = async (expr, awaitPromise = true) => {
    const r = await send('Runtime.evaluate', {
      expression: expr,
      awaitPromise,
      returnByValue: true,
    });
    if (r.exceptionDetails) {
      throw new Error('Eval 失败: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    }
    return r.result?.value;
  };

  // evalJson — 表达式返回 JSON 字符串，Node 侧解析（避免 Vue reactive proxy 序列化问题）
  const evalJson = async (expr, awaitPromise = true) => {
    const raw = await evaluate(expr, awaitPromise);
    if (typeof raw === 'string' && (raw.startsWith('{') || raw.startsWith('['))) {
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    }
    return raw;
  };

  // 确保 window.__app__ 可用
  await evaluate(`window.__app__ = window.__app__ || document.querySelector('#app').__vue_app__; 'ok'`);
  console.log('CDP 连接成功，window.__app__ 已就绪\n');

  // ===== Setup：创建测试项目 P_A、P_B =====
  const ts = Date.now();
  const PA = await evaluate(`(async () => { const ws = ${S('writing')}; return await ws.createProject('T_AB_A_${ts}'); })()`);
  const PB = await evaluate(`(async () => { const ws = ${S('writing')}; return await ws.createProject('T_AB_B_${ts}'); })()`);
  if (!PA || !PB) throw new Error('创建测试项目失败');
  console.log(`Setup: P_A=${PA}, P_B=${PB}\n`);

  const results = {};

  // ===== T1: 角色隔离 =====
  try {
    console.log('--- T1: 角色隔离 ---');
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PA}'); })()`);

    const RA_ID = await evaluate(`(async () => {
      const cs = ${S('character')};
      const id = await cs.createCharacter({ name: 'RA_T1', role: 'protagonist', projectId: '${PA}' });
      return id;
    })()`);
    console.log(`  创建角色 RA: ${RA_ID}`);

    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PB}'); })()`);

    const charsB = await evalJson(`(async () => {
      const cs = ${S('character')};
      return JSON.stringify(cs.characters.map(c => ({ id: c.id, name: c.name, projectId: c.projectId })));
    })()`);

    const containsRA = charsB.some((c) => c.id === RA_ID);
    results.T1 = {
      pass: !containsRA,
      evidence: `P_B 角色列表 ${charsB.length} 条，${containsRA ? '包含' : '不包含'} RA(${RA_ID})。角色: ${JSON.stringify(charsB.map((c) => c.name))}`,
    };
    console.log(`  ${results.T1.pass ? '✅' : '❌'} P_B 角色列表 ${containsRA ? '包含' : '不包含'} RA`);

    // 清理
    if (RA_ID) {
      await evaluate(`window.silly.db.character.delete('${RA_ID}')`);
      console.log(`  清理: 删除角色 ${RA_ID}`);
    }
  } catch (e) {
    results.T1 = { pass: false, evidence: '异常: ' + e.message };
    console.log(`  ❌ 异常: ${e.message}`);
  }

  // ===== T2: 世界书隔离 =====
  try {
    console.log('\n--- T2: 世界书隔离 ---');
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PA}'); })()`);

    const WA_ID = await evaluate(`(async () => {
      const wb = ${S('worldbook')};
      const id = await wb.createEntry({ title: 'WA_T2', projectId: '${PA}' });
      return id;
    })()`);
    console.log(`  创建世界书 WA: ${WA_ID}`);

    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PB}'); })()`);

    const entriesB = await evalJson(`(async () => {
      const wb = ${S('worldbook')};
      return JSON.stringify(wb.entries.map(e => ({ id: e.id, title: e.title })));
    })()`);

    const containsWA = entriesB.some((e) => e.id === WA_ID);
    results.T2 = {
      pass: !containsWA,
      evidence: `P_B 世界书 ${entriesB.length} 条，${containsWA ? '包含' : '不包含'} WA(${WA_ID})。条目: ${JSON.stringify(entriesB.map((e) => e.title))}`,
    };
    console.log(`  ${results.T2.pass ? '✅' : '❌'} P_B 世界书列表 ${containsWA ? '包含' : '不包含'} WA`);

    // 清理
    if (WA_ID) {
      await evaluate(`window.silly.db.worldbook.delete('${WA_ID}')`);
      console.log(`  清理: 删除世界书 ${WA_ID}`);
    }
  } catch (e) {
    results.T2 = { pass: false, evidence: '异常: ' + e.message };
    console.log(`  ❌ 异常: ${e.message}`);
  }

  // ===== T3: 风格卡隔离（核心） =====
  let SA_ID = null;
  try {
    console.log('\n--- T3: 风格卡隔离（核心） ---');
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PA}'); })()`);

    SA_ID = 'style-T3-' + Date.now();
    // 直接调用 IPC 创建风格卡，确保 projectId 正确（IPC 读取 card.projectId 驼峰）
    const saveResult = await evalJson(`(async () => {
      const ss = ${S('style')};
      const card = {
        id: '${SA_ID}',
        name: 'SA_T3',
        description: 'T3测试风格卡',
        sampleText: '',
        parameters: { length: 500, creativity: 0.7, temperature: 0.7, topP: 0.9, frequencyPenalty: 0, presencePenalty: 0 },
        projectId: '${PA}',
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      await ss.saveStyleCard(card);
      return JSON.stringify({ ok: true });
    })()`);
    console.log(`  创建风格卡 SA: ${SA_ID}`);

    // 激活 SA
    await evaluate(`(async () => { const ss = ${S('style')}; ss.currentStyleId = '${SA_ID}'; })()`);
    await sleep(200); // 等 watch 触发 style.apply
    const activeBefore = await evaluate(`${S('style')}.currentStyleId`);
    console.log(`  激活 SA, currentStyleId=${activeBefore}`);

    // 切换到 P_B
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PB}'); })()`);

    const styleStateB = await evalJson(`(async () => {
      const ss = ${S('style')};
      return JSON.stringify({
        cards: ss.styleCards.map(c => ({ id: c.id, name: c.name, projectId: c.projectId })),
        currentStyleId: ss.currentStyleId
      });
    })()`);

    const containsSA = styleStateB.cards.some((c) => c.id === SA_ID);
    const styleIdReset = styleStateB.currentStyleId === null || styleStateB.currentStyleId === undefined;

    // 切回 P_A，确认 SA 可见
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PA}'); })()`);
    const styleStateA = await evalJson(`(async () => {
      const ss = ${S('style')};
      return JSON.stringify({ cards: ss.styleCards.map(c => c.id) });
    })()`);
    const saVisible = styleStateA.cards.includes(SA_ID);

    const pass = !containsSA && styleIdReset && saVisible;
    results.T3 = {
      pass,
      evidence: `P_B 风格卡 ${styleStateB.cards.length} 条 ${containsSA ? '包含' : '不包含'} SA; currentStyleId=${styleStateB.currentStyleId} (${styleIdReset ? '已重置' : '未重置'}); 切回 P_A 后 SA ${saVisible ? '可见' : '不可见'}`,
      styleCardsCount: styleStateB.cards.length,
      currentStyleId: styleStateB.currentStyleId,
    };
    console.log(`  ${pass ? '✅' : '❌'} P_B 不含SA=${!containsSA}, currentStyleId重置=${styleIdReset}, 切回P_A可见=${saVisible}`);
  } catch (e) {
    results.T3 = { pass: false, evidence: '异常: ' + e.message, styleCardsCount: -1, currentStyleId: 'error' };
    console.log(`  ❌ 异常: ${e.message}`);
  } finally {
    // 清理：删除 SA + 清除持久化激活状态
    if (SA_ID) {
      try {
        await evaluate(`(async () => {
          await window.silly.style.delete('${SA_ID}');
          await window.silly.style.apply('');
        })()`);
        console.log(`  清理: 删除风格卡 ${SA_ID} 并清除激活状态`);
      } catch (e) {
        console.log(`  清理失败: ${e.message}`);
      }
    }
  }

  // ===== T4: 剧场消息隔离（核心） =====
  try {
    console.log('\n--- T4: 剧场消息隔离（核心） ---');
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PA}'); })()`);

    // 直接 push 测试消息到 theaterStore.messages（不持久化到 DB）
    await evaluate(`(async () => {
      const ts = ${S('theater')};
      ts.messages.push({ id: 'msg-T4-test', role: 'user', content: 'T4测试消息_P_A', timestamp: Date.now() });
    })()`);
    const countBefore = await evaluate(`${S('theater')}.messages.length`);
    console.log(`  P_A 剧场 push 测试消息, 共 ${countBefore} 条`);

    // 切换到 P_B
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PB}'); })()`);

    const theaterB = await evalJson(`(async () => {
      const ts = ${S('theater')};
      return JSON.stringify({
        count: ts.messages.length,
        contents: ts.messages.map(m => m.content)
      });
    })()`);

    const containsTestMsg = theaterB.contents.includes('T4测试消息_P_A');

    // 切回 P_A 确认消息状态（push 的未持久化消息应已消失，仅 DB 历史保留）
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PA}'); })()`);
    const theaterA = await evalJson(`(async () => {
      const ts = ${S('theater')};
      return JSON.stringify({ count: ts.messages.length, contents: ts.messages.map(m => m.content) });
    })()`);
    const testMsgGone = !theaterA.contents.includes('T4测试消息_P_A');

    const pass = !containsTestMsg && testMsgGone;
    results.T4 = {
      pass,
      evidence: `P_B 剧场 ${theaterB.count} 条消息, ${containsTestMsg ? '包含' : '不包含'}测试消息; 切回 P_A ${theaterA.count} 条, 测试消息${testMsgGone ? '已消失' : '仍存在'}`,
      messagesCount: theaterB.count,
    };
    console.log(`  ${pass ? '✅' : '❌'} P_B 不含测试消息=${!containsTestMsg}, 切回P_A测试消息消失=${testMsgGone}`);
  } catch (e) {
    results.T4 = { pass: false, evidence: '异常: ' + e.message, messagesCount: -1 };
    console.log(`  ❌ 异常: ${e.message}`);
  }

  // ===== T5: 顶部项目菜单切换全模块刷新 =====
  try {
    console.log('\n--- T5: 全模块刷新 + DB 比对 ---');
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.loadProject('${PA}'); })()`);

    const storeState = await evalJson(`(async () => {
      const cs = ${S('character')};
      const wb = ${S('worldbook')};
      const ss = ${S('style')};
      const ts = ${S('theater')};
      const ws = ${S('writing')};
      return JSON.stringify({
        currentProjectId: ws.currentProjectId,
        charCount: cs.characters.length,
        charIds: cs.characters.map(c => c.id),
        wbCount: wb.entries.length,
        wbIds: wb.entries.map(e => e.id),
        styleCount: ss.styleCards.length,
        styleIds: ss.styleCards.map(c => c.id),
        theaterCount: ts.messages.length
      });
    })()`);

    // 直接查询 DB 比对
    const dbState = await evalJson(`(async () => {
      const chars = await window.silly.db.character.list('${PA}');
      const styles = await window.silly.style.list('${PA}');
      return JSON.stringify({
        dbCharIds: chars.map(c => c.id),
        dbStyleIds: styles.map(c => c.id)
      });
    })()`);

    const charMatch = JSON.stringify(storeState.charIds.sort()) === JSON.stringify(dbState.dbCharIds.sort());
    const styleMatch = JSON.stringify(storeState.styleIds.sort()) === JSON.stringify(dbState.dbStyleIds.sort());
    const dbMatch = charMatch && styleMatch;
    const pass = storeState.currentProjectId === PA && dbMatch;

    results.T5 = {
      pass,
      evidence: `currentProjectId=${storeState.currentProjectId}; 角色 store=${storeState.charIds.length} vs DB=${dbState.dbCharIds.length} ${charMatch ? '✓' : '✗'}; 风格 store=${storeState.styleIds.length} vs DB=${dbState.dbStyleIds.length} ${styleMatch ? '✓' : '✗'}; 世界书=${storeState.wbCount}; 剧场=${storeState.theaterCount}`,
      dbMatch,
    };
    console.log(`  ${pass ? '✅' : '❌'} 项目=${storeState.currentProjectId===PA?'✓':'✗'} 角色匹配=${charMatch} 风格匹配=${styleMatch}`);
  } catch (e) {
    results.T5 = { pass: false, evidence: '异常: ' + e.message, dbMatch: false };
    console.log(`  ❌ 异常: ${e.message}`);
  }

  // ===== T6: 新建项目显示空数据 =====
  let T6_ID = null;
  try {
    console.log('\n--- T6: 新建项目显示空数据 ---');
    T6_ID = await evaluate(`(async () => { const ws = ${S('writing')}; return await ws.createProject('T6_测试_${ts}'); })()`);
    console.log(`  创建项目 T6: ${T6_ID}`);

    const emptyState = await evalJson(`(async () => {
      const cs = ${S('character')};
      const wb = ${S('worldbook')};
      const ss = ${S('style')};
      const ts = ${S('theater')};
      return JSON.stringify({
        charCount: cs.characters.length,
        wbCount: wb.entries.length,
        styleCount: ss.styleCards.length,
        theaterCount: ts.messages.length
      });
    })()`);

    const emptyStores = emptyState.charCount === 0 && emptyState.wbCount === 0 && emptyState.styleCount === 0 && emptyState.theaterCount === 0;
    results.T6 = {
      pass: emptyStores,
      evidence: `角色=${emptyState.charCount}, 世界书=${emptyState.wbCount}, 风格卡=${emptyState.styleCount}, 剧场=${emptyState.theaterCount}`,
      emptyStores,
    };
    console.log(`  ${emptyStores ? '✅' : '❌'} 角色=${emptyState.charCount} 世界书=${emptyState.wbCount} 风格卡=${emptyState.styleCount} 剧场=${emptyState.theaterCount}`);
  } catch (e) {
    results.T6 = { pass: false, evidence: '异常: ' + e.message, emptyStores: false };
    console.log(`  ❌ 异常: ${e.message}`);
  } finally {
    if (T6_ID) {
      try {
        await evaluate(`(async () => { const ws = ${S('writing')}; await ws.deleteProject('${T6_ID}'); })()`);
        console.log(`  清理: 删除项目 ${T6_ID}`);
      } catch (e) {
        console.log(`  清理失败: ${e.message}`);
      }
    }
  }

  // ===== T7: 删除当前项目自动切换 =====
  let T7_ID = null;
  try {
    console.log('\n--- T7: 删除当前项目自动切换 ---');
    T7_ID = await evaluate(`(async () => { const ws = ${S('writing')}; return await ws.createProject('T7_测试_${ts}'); })()`);
    console.log(`  创建并切换到项目 T7: ${T7_ID}`);

    // 此时 currentProjectId 应为 T7_ID
    const beforeDelete = await evaluate(`${S('writing')}.currentProjectId`);

    // 删除当前项目
    await evaluate(`(async () => { const ws = ${S('writing')}; await ws.deleteProject('${T7_ID}'); })()`);

    const afterDelete = await evalJson(`(async () => {
      const ws = ${S('writing')};
      const cs = ${S('character')};
      const ss = ${S('style')};
      const ts = ${S('theater')};
      return JSON.stringify({
        currentProjectId: ws.currentProjectId,
        switched: ws.currentProjectId !== '${T7_ID}',
        charCount: cs.characters.length,
        styleCount: ss.styleCards.length,
        theaterCount: ts.messages.length
      });
    })()`);

    const pass = afterDelete.switched && afterDelete.currentProjectId !== T7_ID;
    results.T7 = {
      pass,
      evidence: `删除前 currentProjectId=${beforeDelete}; 删除后=${afterDelete.currentProjectId} (${afterDelete.switched ? '已切换' : '未切换'}); 角色=${afterDelete.charCount} 风格卡=${afterDelete.styleCount} 剧场=${afterDelete.theaterCount}`,
    };
    console.log(`  ${pass ? '✅' : '❌'} 删除后 currentProjectId=${afterDelete.currentProjectId}, 已切换=${afterDelete.switched}`);
    T7_ID = null; // 已删除，无需再清理
  } catch (e) {
    results.T7 = { pass: false, evidence: '异常: ' + e.message };
    console.log(`  ❌ 异常: ${e.message}`);
  } finally {
    if (T7_ID) {
      try {
        await evaluate(`(async () => { const ws = ${S('writing')}; await ws.deleteProject('${T7_ID}'); })()`);
        console.log(`  清理: 删除项目 ${T7_ID}`);
      } catch (e) {
        console.log(`  清理失败: ${e.message}`);
      }
    }
  }

  // ===== T8: 快速连续切换压测 =====
  try {
    console.log('\n--- T8: 快速连续切换压测 ---');
    const heapBefore = await evaluate(`performance.memory ? performance.memory.usedJSHeapSize : 0`);

    // 快速连续切换 10 次，最后是 P_B（i=9 奇数）
    await evaluate(`(async () => {
      const ws = ${S('writing')};
      for (let i = 0; i < 10; i++) {
        await ws.loadProject(i % 2 === 0 ? '${PA}' : '${PB}');
      }
    })()`);

    const heapAfter = await evaluate(`performance.memory ? performance.memory.usedJSHeapSize : 0`);

    const finalState = await evalJson(`(async () => {
      const ws = ${S('writing')};
      const cs = ${S('character')};
      const ss = ${S('style')};
      return JSON.stringify({
        currentProjectId: ws.currentProjectId,
        charCount: cs.characters.length,
        styleCount: ss.styleCards.length
      });
    })()`);

    // 验证应用仍存活（CDP 可连接）
    const alive = await evaluate(`'alive'`);

    const expectedFinal = PB; // i=9 → P_B
    const pass = finalState.currentProjectId === expectedFinal && alive === 'alive';
    results.T8 = {
      pass,
      evidence: `10次切换后 currentProjectId=${finalState.currentProjectId} (期望 ${expectedFinal}); 应用存活=${alive === 'alive'}; 角色=${finalState.charCount} 风格卡=${finalState.styleCount}; heap ${Math.round(heapBefore/1024/1024)}MB → ${Math.round(heapAfter/1024/1024)}MB`,
      finalProjectId: finalState.currentProjectId,
      appAlive: alive === 'alive',
    };
    console.log(`  ${pass ? '✅' : '❌'} 最终项目=${finalState.currentProjectId}, 存活=${alive === 'alive'}, heap ${Math.round(heapBefore/1024/1024)}MB→${Math.round(heapAfter/1024/1024)}MB`);
  } catch (e) {
    results.T8 = { pass: false, evidence: '异常: ' + e.message, finalProjectId: 'error', appAlive: false };
    console.log(`  ❌ 异常: ${e.message}`);
  }

  // ===== Cleanup：删除测试项目 P_A、P_B =====
  console.log('\n--- Cleanup ---');
  for (const pid of [PA, PB]) {
    try {
      await evaluate(`(async () => { const ws = ${S('writing')}; await ws.deleteProject('${pid}'); })()`);
      console.log(`  删除项目 ${pid}`);
    } catch (e) {
      console.log(`  删除项目 ${pid} 失败: ${e.message}`);
    }
  }

  ws.close();

  // ===== 写入结果 =====
  const resultsPath = path.join(__dirname, 'context_binding_results.json');
  fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2), 'utf-8');
  console.log(`\n结果已写入: ${resultsPath}`);

  // ===== 汇总 =====
  console.log('\n=== 验证汇总 ===');
  let passCount = 0;
  for (const [k, v] of Object.entries(results)) {
    const icon = v.pass ? '✅' : '❌';
    console.log(`  ${k}: ${icon} ${v.evidence.substring(0, 100)}${v.evidence.length > 100 ? '...' : ''}`);
    if (v.pass) passCount++;
  }
  console.log(`\n通过: ${passCount}/${Object.keys(results).length}`);
}

main().catch((e) => {
  console.error('Fatal:', e.message);
  console.error(e.stack);
  process.exit(1);
});
