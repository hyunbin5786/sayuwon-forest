// 가짜 DB (이 컴퓨터 localhost 에서만 · js/common.js 가 ?mock=1 일 때 읽음)
// 진짜 서버 코드 cloudflare/worker.js 를 브라우저 안의 SQLite 에 붙여 돌린다. 진짜 서버에는 아무것도 보내지 않는다
//   처음 들어 있는 시험용 자료: 구분 셋 · 멤버 넷 — 가직원(관리자) 010-0000-0001 · 나직원 …0002 · 다직원 …0003 · 라직원(연락처 없음)      ?mock=empty = 빈 DB 로 새로 시작
window.FR_MOCK = (() => {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) throw new Error('localhost 에서만');
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/', KEY = 'db2';
  let db, mod;
  const save = () => { let s = ''; for (const b of db.export()) s += String.fromCharCode(b); FR.store.set(KEY, btoa(s)); };
  const stmt = (sql, args = []) => {
    const rows = () => { const st = db.prepare(sql), out = []; try { st.bind(args); while (st.step()) out.push(st.getAsObject()); } finally { st.free(); } return out; };
    return {
      read: /^\s*SELECT/i.test(sql),
      bind: (...a) => { if (a.some(x => x === undefined)) throw new Error('D1: undefined 는 넣을 수 없음'); return stmt(sql, a); },
      all: async () => ({ results: rows() }), first: async () => rows()[0] || null,
      run: async () => { db.run(sql, args); return { meta: { changes: /^\s*CREATE/i.test(sql) ? 0 : db.getRowsModified() } }; },
    };
  };
  const DB = { prepare: s => stmt(s), async batch(list) { db.run('BEGIN'); try { const out = []; for (const s of list) out.push(await (s.read ? s.all() : s.run())); db.run('COMMIT'); return out; } catch (e) { db.run('ROLLBACK'); throw e; } } };
  const env = { DB, SETUP_KEY: 'mock-setup-key', TEST_SYNC_KEY: 'mock-sync-key' };
  const ctx = { role: 'test', ip: '127.0.0.1' };
  const ready = (async () => {
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = CDN + 'sql-wasm.js'; s.integrity = 'sha384-KsfptB549CXfbfsdxZmPo2PlmgCyJ+RNqHTQE1Gj45t3p4DaA1QbZYVyqlni4pOO'; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = no; document.head.append(s); });
    const SQL = await initSqlJs({ locateFile: f => CDN + f });
    const empty = new URLSearchParams(location.search).get('mock') === 'empty', old = !empty && FR.store.get(KEY);
    db = old ? new SQL.Database(Uint8Array.from(atob(old), c => c.charCodeAt(0))) : new SQL.Database();
    mod = await import(new URL('cloudflare/worker.js?t=' + Date.now(), location.href));
    if (empty) { FR.store.del('login'); history.replaceState(null, '', location.pathname); }
    else if (!old) {
      FR.store.del('db');   // 로그인이 없던 때의 가짜 DB
      const { token } = await mod.api({ action: 'setup', key: env.SETUP_KEY, name: '가직원', phone: '01000000001' }, env, ctx), go = b => mod.api({ ...b, token }, env, ctx);
      await go({ action: 'listSave', kind: 'team', items: [{ id: 't1', name: '시험1팀' }, { id: 't2', name: '시험2팀' }], del: [] });
      await go({ action: 'listSave', kind: 'pos', items: [{ id: 'pos0', name: '현장' }, { id: 'p1', name: '사무실' }, { id: 'p2', name: '양묘장' }], del: [] });
      for (const [name, days, phone] of [['나직원', '12345', '01000000002'], ['다직원', '23456', '01000000003'], ['라직원', '12345', '']]) await go({ action: 'memberSave', name, phone, days, t_in: '08:00', t_out: '18:00' });
      const boss = (await go({ action: 'memberList' })).members.find(m => m.name === '가직원'); await go({ action: 'memberSet', id: boss.id, set: { days: '12345', job: '팀장' } });
      const T = await go({ action: 'todoGet' }), two = T.members.find(m => m.name === '나직원').id, day = n => new Date(Date.parse(T.today) + n * 864e5).toISOString().slice(0, 10);
      for (const [name, n, people, more] of [['시험 작업 1', 0, [boss.id]], ['시험 작업 2', -3, [boss.id, two], { memo: '시험 메모' }], ['시험 작업 3', 5, [boss.id]], ['시험 작업 4', -2, [boss.id], { repeat: 'd' }], ['시험 작업 5', null, [boss.id]], ['시험 작업 6', 2, [two]]]) { const r = await go({ action: 'todoAdd', name, due: n == null ? '' : day(n), people }), t = r.todos.find(x => x.name === name); if (more) await go({ action: 'todoSet', id: t.id, set: more, was: { memo: '', repeat: '' } }); }
    }
    save();
  })();
  let line = ready;   // 요청을 한 줄로 세움
  const send = body => (line = line.catch(() => {}).then(async () => {
    await ready;
    const r = body ? await mod.api(JSON.parse(JSON.stringify(body)), env, ctx) : await mod.status(env, ctx.role);
    save(); return JSON.parse(JSON.stringify(r));
  }));
  return { send, env, api: (b, c) => mod.api(b, env, c || ctx), sql: (s, a) => stmt(s, a).all().then(r => r.results), ready };
})();
