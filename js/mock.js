// 가짜 DB (이 컴퓨터 localhost 에서만 · js/common.js 가 ?mock=1 일 때 읽음)
// 진짜 서버 코드 cloudflare/worker.js 를 브라우저 안의 SQLite 에 붙여 돌린다. 진짜 서버에는 아무것도 보내지 않는다
//   처음 들어 있는 시험용 멤버: 시험관리자 010-0000-0001 (관리자) · 시험직원 010-0000-0002
//   ?mock=empty = 빈 DB 로 새로 시작 (첫 관리자 등록 시험 · 등록 열쇠 mock-setup-key)
window.FR_MOCK = (() => {
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) throw new Error('localhost 에서만');
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.8.0/', KEY = 'db';
  let db, mod;
  const save = () => { let s = ''; for (const b of db.export()) s += String.fromCharCode(b); FR.store.set(KEY, btoa(s)); };
  const stmt = (sql, args = []) => {
    const rows = () => { const st = db.prepare(sql), out = []; try { st.bind(args); while (st.step()) out.push(st.getAsObject()); } finally { st.free(); } return out; };
    return {
      bind: (...a) => { if (a.some(x => x === undefined)) throw new Error('D1: undefined 는 넣을 수 없음'); return stmt(sql, a); },
      all: async () => ({ results: rows() }), first: async () => rows()[0] || null,
      run: async () => { db.run(sql, args); return { meta: { changes: /^\s*CREATE/i.test(sql) ? 0 : db.getRowsModified() } }; },
    };
  };
  const DB = { prepare: s => stmt(s), async batch(list) { db.run('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.run('COMMIT'); return out; } catch (e) { db.run('ROLLBACK'); throw e; } } };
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
      const { token } = await mod.api({ action: 'setup', key: env.SETUP_KEY, name: '시험관리자', phone: '010-0000-0001' }, env, ctx);
      await mod.api({ action: 'memberAdd', token, name: '시험직원', phone: '010-0000-0002', role: 'member' }, env, ctx);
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
