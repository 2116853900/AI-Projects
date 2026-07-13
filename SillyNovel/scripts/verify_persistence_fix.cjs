/* Quick persistence verification: save preview character to DB and reload to check deep fields
 * Uses JSON string returns to avoid CDP "Object reference chain is too long" error with Vue reactive proxies.
 */
const CDP_URL = 'http://localhost:9222';

async function main() {
  console.log('=== Persistence Fix Verification ===\n');

  // Connect to CDP
  const r = await fetch(`${CDP_URL}/json`);
  const targets = await r.json();
  const target = targets.find(x => x.type === 'page' && !x.url.startsWith('devtools://'));
  if (!target) throw new Error('No page target');

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
    setTimeout(() => rej(new Error('ws timeout')), 10000);
  });

  let msgId = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m);
      pending.delete(m.id);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = ++msgId;
    pending.set(id, m => m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result));
    ws.send(JSON.stringify({ id, method, params }));
    setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error('timeout')); } }, 120000);
  });
  // Returns a parsed JSON value (eval expression must return a JSON string)
  const evalJson = (expr, awaitPromise = true) => send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true,
  }).then(r => {
    if (r.exceptionDetails) throw new Error('Eval failed: ' + (r.exceptionDetails.exception?.description || ''));
    const raw = r.result?.value;
    if (raw === null || raw === undefined) return null;
    if (typeof raw !== 'string') return raw;
    try { return JSON.parse(raw); } catch { return raw; }
  });

  // Set window.__app__
  await evalJson(`window.__app__ = window.__app__ || document.querySelector('#app').__vue_app__; 'ok'`);

  // Step 1: Check preview exists and get 首长 as plain object (stashed on window)
  console.log('[step1] Looking for 首长 in preview...');
  const step1 = await evalJson(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const preview = cs.distillState.previewCharacters || [];
    const names = [];
    for (const c of preview) names.push(c.name);
    const shouzhang = preview.find(c => c.name === '首长');
    if (!shouzhang) return JSON.stringify({ error: '首长 not in preview', previewNames: names });
    // Deep-copy to plain object via JSON (breaks Vue reactive proxy chain)
    const plain = JSON.parse(JSON.stringify(shouzhang));
    // Stash on window for next step
    window.__shouzhang_plain = plain;
    return JSON.stringify({ ok: true, id: plain.id, name: plain.name, previewNames: names });
  })()`);
  console.log('[step1] result:', JSON.stringify(step1, null, 2));
  if (step1.error) {
    console.log('\n❌ FAILED:', step1.error);
    console.log('   Preview names:', step1.previewNames);
    try { ws.close(); } catch {}
    return;
  }

  // Step 2: Record before values, save to DB, reload, record after values
  console.log('[step2] Saving to DB and reloading...');
  const result = await evalJson(`(async () => {
    const cs = window.__app__.config.globalProperties.$pinia._s.get('character');
    const ws = window.__app__.config.globalProperties.$pinia._s.get('writing');
    const projectId = ws.currentProjectId;
    const shouzhang = window.__shouzhang_plain;
    if (!shouzhang) return JSON.stringify({ error: 'shouzhang plain not stashed' });

    // Before save: record deep field lengths (all primitives)
    const before = {
      corePersonaLen: String(shouzhang.corePersona || '').length,
      hiddenPersonaLen: String(shouzhang.hiddenPersona || '').length,
      realPersonaLen: String(shouzhang.realPersona || '').length,
      thoughtFragmentLen: String(shouzhang.thoughtFragment || '').length,
      reactionPatternLen: String(shouzhang.reactionPattern || '').length,
      hasAppearance: !!shouzhang.appearanceJson,
      appearanceAge: shouzhang.appearanceJson ? String(shouzhang.appearanceJson.age || '') : '',
      secretsCount: Array.isArray(shouzhang.secrets) ? shouzhang.secrets.length : 0,
      sceneSlicesCount: Array.isArray(shouzhang.sceneSlices) ? shouzhang.sceneSlices.length : 0,
      ambiguitiesCount: Array.isArray(shouzhang.ambiguities) ? shouzhang.ambiguities.length : 0,
    };

    // Save to DB (saveCharacter does its own JSON deep-copy internally)
    const plain = JSON.parse(JSON.stringify(shouzhang));
    plain.projectId = projectId;
    if (!plain.role) plain.role = 'protagonist';
    try {
      await cs.saveCharacter(plain);
    } catch (e) {
      return JSON.stringify({ error: 'saveCharacter failed: ' + e.message, before });
    }

    // Reload from DB
    let reloaded;
    try {
      reloaded = await cs.loadCharacterById(plain.id);
    } catch (e) {
      return JSON.stringify({ error: 'loadCharacterById failed: ' + e.message, before });
    }
    if (!reloaded) return JSON.stringify({ error: 'loadCharacterById returned null', before });

    // Deep-copy reloaded to plain
    const rp = JSON.parse(JSON.stringify(reloaded));

    const after = {
      corePersonaLen: String(rp.corePersona || '').length,
      hiddenPersonaLen: String(rp.hiddenPersona || '').length,
      realPersonaLen: String(rp.realPersona || '').length,
      thoughtFragmentLen: String(rp.thoughtFragment || '').length,
      reactionPatternLen: String(rp.reactionPattern || '').length,
      hasAppearance: !!rp.appearanceJson,
      appearanceAge: rp.appearanceJson ? String(rp.appearanceJson.age || '') : '',
      secretsCount: Array.isArray(rp.secrets) ? rp.secrets.length : 0,
      sceneSlicesCount: Array.isArray(rp.sceneSlices) ? rp.sceneSlices.length : 0,
      ambiguitiesCount: Array.isArray(rp.ambiguities) ? rp.ambiguities.length : 0,
    };

    const allPersisted =
      after.corePersonaLen === before.corePersonaLen && after.corePersonaLen > 0 &&
      after.hiddenPersonaLen === before.hiddenPersonaLen && after.hiddenPersonaLen > 0 &&
      after.realPersonaLen === before.realPersonaLen && after.realPersonaLen > 0 &&
      after.thoughtFragmentLen === before.thoughtFragmentLen && after.thoughtFragmentLen > 0 &&
      after.reactionPatternLen === before.reactionPatternLen && after.reactionPatternLen > 0 &&
      after.hasAppearance === before.hasAppearance && after.hasAppearance === true &&
      after.secretsCount === before.secretsCount &&
      after.sceneSlicesCount === before.sceneSlicesCount &&
      after.ambiguitiesCount === before.ambiguitiesCount;

    delete window.__shouzhang_plain;
    return JSON.stringify({ before, after, allPersisted });
  })()`);

  console.log('Result:', JSON.stringify(result, null, 2));

  if (result.error) {
    console.log('\n❌ FAILED:', result.error);
    if (result.before) console.log('  Before:', JSON.stringify(result.before));
  } else if (result.allPersisted) {
    console.log('\n✅ PERSISTENCE FIX VERIFIED: All deep fields (corePersona, hiddenPersona, realPersona, thoughtFragment, reactionPattern, appearanceJson, secrets, sceneSlices, ambiguities) are correctly persisted to DB and reloaded.');
  } else {
    console.log('\n❌ PERSISTENCE INCOMPLETE:');
    if (result.after.corePersonaLen === 0) console.log('  - corePersona NOT persisted');
    if (result.after.hiddenPersonaLen === 0) console.log('  - hiddenPersona NOT persisted');
    if (result.after.realPersonaLen === 0) console.log('  - realPersona NOT persisted');
    if (result.after.thoughtFragmentLen === 0) console.log('  - thoughtFragment NOT persisted');
    if (result.after.reactionPatternLen === 0) console.log('  - reactionPattern NOT persisted');
    if (!result.after.hasAppearance) console.log('  - appearanceJson NOT persisted');
    console.log('  Before:', JSON.stringify(result.before));
    console.log('  After:', JSON.stringify(result.after));
  }

  try { ws.close(); } catch {}
}

main().catch(e => { console.error('FATAL:', e.message); process.exit(1); });
