// D-12 深度角色卡持久化验证脚本
// 不依赖 LLM，手动构造已知数据，验证 save→load 链路
const WebSocket = globalThis.WebSocket;
const fs = require('fs');
const path = require('path');

// 测试角色卡数据（所有深度字段填充已知非空值）
const TEST_CHARACTER = {
  id: 'd12-test-' + Date.now(),
  name: 'D12测试角色',
  alias: '测试别名',
  role: 'protagonist',
  avatarText: 'D12',
  keywords: ['测试', '持久化'],
  tags: ['D12验证'],
  corePersona: '这是一个测试核心人设，包含明确的内在矛盾：表面疲惫的工程师与内心技术狂想的冲突。',
  hiddenPersona: '这是一个测试隐藏人设，包含不为人知的欲望：害怕私生活被曝光，对敲诈心存侥幸。',
  realPersona: '这是一个测试真实人设，综合了核心与隐藏两面：被命运碾压的普通人，因技术而异化。',
  dialogueExamples: [
    { user: '你好', char: '你好，我是测试角色。' },
    { user: '你害怕什么？', char: '害怕被彻底看穿。' }
  ],
  narrativeStyle: '测试叙事风格：多用短句，口语化自嘲。',
  appearanceJson: {
    age: '约三十岁',
    face: '面容清瘦，眼窝微陷',
    hair: '头发纷乱',
    clothing: '皱巴巴的夹克',
    shoes: '沾灰运动鞋',
    accessories: '宽框眼镜，大提箱',
    posture: '体态偏瘦，稍显佝偻'
  },
  background: '测试背景故事：普通软件工程师，意外获得全知能力。',
  secrets: [
    { content: '测试秘密1：看到文明消亡', exposure: 'hidden', impact: '支撑销毁镜像的决定' },
    { content: '测试秘密2：有婚外情', exposure: 'hinted', impact: '不想公开镜像的原因' }
  ],
  sceneSlices: [
    { trigger: '解释技术时', behavior: '语速加快，亢奋', language: '多用比喻' },
    { trigger: '谈及自身处境时', behavior: '情绪低落，疲惫', language: '短句，自嘲' }
  ],
  ambiguities: ['测试不确定性：被命运碾压的倒霉蛋还是被知识异化的普罗米修斯？'],
  thoughtFragment: '测试思想碎片：全知不是祝福，是诅咒。',
  reactionPattern: '测试反应模式：面对质疑先沉默3秒，然后用更大的真相回应。',
  fieldGroups: [],
  relations: [],
  createdAt: Date.now(),
  updatedAt: Date.now()
};

// 期望值（用于比对）
const EXPECTED = {
  alias: TEST_CHARACTER.alias,
  corePersona: TEST_CHARACTER.corePersona,
  hiddenPersona: TEST_CHARACTER.hiddenPersona,
  realPersona: TEST_CHARACTER.realPersona,
  thoughtFragment: TEST_CHARACTER.thoughtFragment,
  reactionPattern: TEST_CHARACTER.reactionPattern,
  appearanceJson: TEST_CHARACTER.appearanceJson
};

// CDP 连接辅助
async function connectCDP() {
  const r = await fetch('http://localhost:9222/json');
  const t = (await r.json()).find(x => x.type === 'page' && !x.url.startsWith('devtools://'));
  if (!t) throw new Error('未找到 CDP page target');
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
    setTimeout(() => rej(new Error('WebSocket 连接超时')), 10000);
  });

  let id = 0;
  const pending = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) {
      pending.get(m.id)(m.result);
      pending.delete(m.id);
    }
  };

  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
    setTimeout(() => { if (pending.has(i)) { pending.delete(i); rej(new Error(method + ' 超时')); } }, 120000);
  });

  const evaluate = (expr, awaitPromise = true) => send('Runtime.evaluate', {
    expression: expr, awaitPromise, returnByValue: true
  }).then(r => {
    if (r.exceptionDetails) throw new Error('Eval failed: ' + r.exceptionDetails.exception?.description);
    return r.result?.value;
  });

  return { ws, evaluate };
}

// 比对函数
function compareFields(actual, label) {
  console.log(`\n--- ${label} ---`);
  const results = {};
  const stringFields = ['alias', 'corePersona', 'hiddenPersona', 'realPersona', 'thoughtFragment', 'reactionPattern'];

  for (const field of stringFields) {
    const expected = EXPECTED[field];
    const got = actual ? (actual[field] || '') : '';
    const match = got === expected;
    const nonEmpty = got.length > 0;
    results[field] = { pass: match && nonEmpty, expected: expected.substring(0, 40) + '...', actual: got.substring(0, 40) + (got.length > 40 ? '...' : ''), nonEmpty };
    console.log(`  ${field}: ${match && nonEmpty ? '✅' : '❌'} ${nonEmpty ? '非空' : '⚠️ 为空'} ${match ? '内容一致' : '内容不一致'}`);
    if (!match) {
      console.log(`    期望: "${expected.substring(0, 60)}..."`);
      console.log(`    实际: "${got.substring(0, 60)}..."`);
    }
  }

  // appearanceJson 比对
  const expectedAppearance = EXPECTED.appearanceJson;
  const gotAppearance = actual ? actual.appearanceJson : null;
  const appearanceKeys = ['age', 'face', 'hair', 'clothing', 'shoes', 'accessories', 'posture'];
  let appearancePass = false;
  if (gotAppearance && typeof gotAppearance === 'object' && !Array.isArray(gotAppearance)) {
    appearancePass = appearanceKeys.every(k => gotAppearance[k] && gotAppearance[k] === expectedAppearance[k]);
  }
  results.appearanceJson = {
    pass: appearancePass,
    isObject: gotAppearance && typeof gotAppearance === 'object' && !Array.isArray(gotAppearance),
    keysPresent: gotAppearance ? appearanceKeys.map(k => !!gotAppearance[k]) : [],
    allMatch: appearancePass
  };
  console.log(`  appearanceJson: ${appearancePass ? '✅' : '❌'} ${results.appearanceJson.isObject ? '是对象' : '⚠️ 非对象'} ${appearancePass ? '7子字段全部一致' : '字段不一致'}`);
  if (!appearancePass && gotAppearance) {
    console.log(`    期望 keys: ${JSON.stringify(appearanceKeys)}`);
    console.log(`    实际 keys: ${Object.keys(gotAppearance).join(', ')}`);
    for (const k of appearanceKeys) {
      console.log(`    ${k}: 期望="${expectedAppearance[k]}", 实际="${gotAppearance[k] || '(缺失)'}"`);
    }
  } else if (!gotAppearance) {
    console.log(`    appearanceJson 为 null 或 undefined`);
  }

  const allPass = stringFields.every(f => results[f].pass) && results.appearanceJson.pass;
  console.log(`\n  ${label} 总结: ${allPass ? '✅ 全部通过' : '❌ 有失败项'}`);
  return { allPass, results };
}

// 主流程
(async () => {
  console.log('=== D-12 深度角色卡持久化验证 ===\n');

  // 参数：--phase1（保存+立即读取）或 --phase2（重启后读取+清理）
  const phase = process.argv.includes('--phase2') ? 'phase2' : 'phase1';
  console.log(`执行阶段: ${phase}`);

  const { ws, evaluate } = await connectCDP();
  console.log('[1] CDP 连接成功');

  if (phase === 'phase1') {
    // ===== Phase 1: 保存 + 立即读取 =====

    // 获取项目 ID
    console.log('[2] 获取项目 ID...');
    const projectId = await evaluate(`(async () => {
      const projects = await window.silly.db.project.list();
      if (projects && projects.length > 0) return projects[0].id;
      return null;
    })()`);
    if (!projectId) throw new Error('未找到任何项目');
    console.log(`  项目 ID: ${projectId}`);
    TEST_CHARACTER.projectId = projectId;

    // 保存测试角色
    console.log('[3] 保存测试角色...');
    const charJson = JSON.stringify(TEST_CHARACTER).replace(/'/g, "\\'");
    const saveResult = await evaluate(`(async () => {
      try {
        const char = JSON.parse('${charJson.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}');
        const result = await window.silly.db.character.save(char);
        return JSON.stringify(result);
      } catch (e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()`);
    const saved = JSON.parse(saveResult);
    console.log(`  保存结果: ${JSON.stringify(saved)}`);
    if (!saved.success) throw new Error('保存失败: ' + saved.error);

    // 保存角色 ID 供 phase2 使用
    fs.writeFileSync(path.join(__dirname, 'd12_test_char_id.txt'), TEST_CHARACTER.id, 'utf8');
    console.log(`  角色 ID 已写入 scripts/d12_test_char_id.txt: ${TEST_CHARACTER.id}`);

    // 立即读取
    console.log('[4] 立即读取测试角色...');
    const loadResult1 = await evaluate(`(async () => {
      try {
        const result = await window.silly.character.load('${TEST_CHARACTER.id}');
        return JSON.stringify(result);
      } catch (e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()`);
    const loaded1 = JSON.parse(loadResult1);
    console.log(`  读取结果: success=${loaded1.success}`);
    if (!loaded1.success || !loaded1.data) throw new Error('读取失败: ' + loaded1.error);

    // 比对
    const phase1Result = compareFields(loaded1.data, '保存后立即读取');

    // 输出 phase1 结果
    const report = {
      phase: 'phase1',
      characterId: TEST_CHARACTER.id,
      projectId,
      immediateRead: phase1Result,
      timestamp: new Date().toISOString()
    };
    fs.writeFileSync(path.join(__dirname, 'd12_phase1_result.json'), JSON.stringify(report, null, 2), 'utf8');
    console.log(`\n[5] Phase 1 结果已写入 scripts/d12_phase1_result.json`);
    console.log(`\n=== Phase 1 完成 ===`);
    console.log(`请关闭应用并重新启动，然后运行: node scripts/verify_d12_persistence.cjs --phase2`);

  } else {
    // ===== Phase 2: 重启后读取 + 清理 =====

    // 读取 phase1 保存的角色 ID
    const charId = fs.readFileSync(path.join(__dirname, 'd12_test_char_id.txt'), 'utf8').trim();
    console.log(`[2] 读取角色 ID: ${charId}`);

    // 重启后读取
    console.log('[3] 重启后读取测试角色...');
    const loadResult2 = await evaluate(`(async () => {
      try {
        const result = await window.silly.character.load('${charId}');
        return JSON.stringify(result);
      } catch (e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()`);
    const loaded2 = JSON.parse(loadResult2);
    console.log(`  读取结果: success=${loaded2.success}`);
    if (!loaded2.success || !loaded2.data) throw new Error('读取失败: ' + loaded2.error);

    // 比对
    const phase2Result = compareFields(loaded2.data, '重启后读取');

    // 读取 phase1 结果用于对比
    let phase1Data = null;
    try {
      const phase1Json = fs.readFileSync(path.join(__dirname, 'd12_phase1_result.json'), 'utf8');
      phase1Data = JSON.parse(phase1Json);
    } catch (e) {
      console.log('  (未找到 phase1 结果文件，跳过对比)');
    }

    // 清理测试数据
    console.log('[4] 清理测试数据...');
    const deleteResult = await evaluate(`(async () => {
      try {
        const result = await window.silly.db.character.delete('${charId}');
        return JSON.stringify(result);
      } catch (e) {
        return JSON.stringify({ success: false, error: e.message });
      }
    })()`);
    const deleted = JSON.parse(deleteResult);
    console.log(`  删除结果: ${JSON.stringify(deleted)}`);

    // 输出最终报告
    console.log('\n========================================');
    console.log('## D-12 持久化验证结果');
    console.log('========================================\n');

    console.log('### 保存后立即读取');
    if (phase1Data) {
      const p1 = phase1Data.immediateRead.results;
      console.log(`- corePersona: ${p1.corePersona.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
      console.log(`- hiddenPersona: ${p1.hiddenPersona.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
      console.log(`- realPersona: ${p1.realPersona.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
      console.log(`- thoughtFragment: ${p1.thoughtFragment.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
      console.log(`- reactionPattern: ${p1.reactionPattern.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
      console.log(`- appearanceJson: ${p1.appearanceJson.pass ? '✅ 完整对象' : '❌ 缺失/不一致'}`);
    } else {
      console.log('  (Phase 1 结果不可用)');
    }

    console.log('\n### 重启后读取');
    const p2 = phase2Result.results;
    console.log(`- corePersona: ${p2.corePersona.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
    console.log(`- hiddenPersona: ${p2.hiddenPersona.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
    console.log(`- realPersona: ${p2.realPersona.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
    console.log(`- thoughtFragment: ${p2.thoughtFragment.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
    console.log(`- reactionPattern: ${p2.reactionPattern.pass ? '✅ 非空' : '❌ 为空/不一致'}`);
    console.log(`- appearanceJson: ${p2.appearanceJson.pass ? '✅ 完整对象' : '❌ 缺失/不一致'}`);

    const allPass = (phase1Data ? phase1Data.immediateRead.allPass : true) && phase2Result.allPass;
    console.log(`\n### 结论`);
    console.log(`D-12 持久化验证: ${allPass ? '✅ 通过' : '❌ 失败'}`);

    // 写入最终报告
    const finalReport = {
      phase: 'final',
      characterId: charId,
      immediateRead: phase1Data ? phase1Data.immediateRead : null,
      afterRestart: phase2Result,
      cleanup: { success: deleted.success },
      overallPass: allPass,
      timestamp: new Date().toISOString()
    };
    fs.writeFileSync(path.join(__dirname, 'd12_final_report.json'), JSON.stringify(finalReport, null, 2), 'utf8');
    console.log(`\n最终报告已写入 scripts/d12_final_report.json`);

    // 清理临时文件
    try {
      fs.unlinkSync(path.join(__dirname, 'd12_test_char_id.txt'));
      fs.unlinkSync(path.join(__dirname, 'd12_phase1_result.json'));
    } catch (e) {}
  }

  ws.close();
  console.log('\n[Done] WebSocket 已关闭');
})().catch(e => {
  console.error('ERROR:', e.message);
  console.error(e.stack);
  process.exit(1);
});
