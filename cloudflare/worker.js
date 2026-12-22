// 산림생태복원팀 시스템 · 서버 (Cloudflare Worker + D1)
// 이 파일 하나를 배포 서버(api)와 테스트 서버(api-test)가 같이 쓴다. 어느 서버인지는 주소의 맨 앞 이름으로 안다.
//   GET  /  → { ok, app, api, server, db, dbRole, dbMatch, … }  지금 상태 (자료는 주지 않음)
//   POST /  → 본문 JSON { action, token, … }  →  { ok:true, … } 또는 { ok:false, error }
// 연결(Bindings): DB = D1 (배포 = forest · 테스트 = forest-test)
// 비밀 값(Secret): SETUP_KEY = 첫 관리자 등록 때만 · TEST_SYNC_KEY = 테스트 서버에만 (배포 서버에는 절대 넣지 않음)
// 코드를 고치면 아래 api 번호를 하나 올린다 (올라갔는지 이 번호로 확인 · tools\deploy.ps1)
const INFO = { app: 'sayuwon-forest', api: 1 };

// ---------- DB 표 ----------
// 새 업무의 표도 여기에 더한다. 이미 있는 표는 그대로 두므로 자료가 지워지지 않는다. cloudflare/schema.sql 에도 똑같이 적는다 (tools\check.ps1 이 견줌)
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', added TEXT NOT NULL DEFAULT '', added_by TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', deleted_by TEXT NOT NULL DEFAULT '')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS members_login ON members (name, phone) WHERE deleted = ''`,
  `CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, created TEXT NOT NULL, expires TEXT NOT NULL, ended TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS sessions_member ON sessions (member_id)`,
  `CREATE TABLE IF NOT EXISTS attempts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until TEXT NOT NULL)`,
];
// 백업하고 테스트 DB 로 복사하는 표 = 칸 목록. 새 업무의 표를 만들면 여기에도 꼭 더한다 (로그인 기록 · 서버 표시는 넣지 않음)
const COPY = {
  members: ['id', 'name', 'phone', 'role', 'added', 'added_by', 'updated', 'updated_by', 'deleted', 'deleted_by'],
};

const LOGIN_HOURS = 24;    // 로그인이 이어지는 시간
const TRY_MAX = 10;        // 같은 곳에서 이만큼 틀리면
const TRY_MINUTES = 15;    // 이 시간 동안 막음

// ---------- 작은 도구 ----------
class Fail extends Error { constructor(code) { super(code); this.code = code; } }
const now = () => new Date().toISOString();
const later = ms => new Date(Date.now() + ms).toISOString();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(s))));
const random = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sameSecret = async (a, b) => !!a && !!b && (await sha(a)) === (await sha(b));
const text = v => (typeof v === 'string' ? v : '');
const cleanName = v => { const s = text(v).normalize('NFC').replace(/\s+/g, ' ').trim(); if (!s || s.length > 30) throw new Fail('bad_name'); return s; };
const cleanPhone = v => { const s = text(v).replace(/\D/g, ''); if (!/^0\d{8,10}$/.test(s)) throw new Fail('bad_phone'); return s; };
const cleanRole = v => (v === 'admin' ? 'admin' : 'member');
const isDup = e => /UNIQUE/i.test(String(e && e.message));

let tablesReady = false;
async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  tablesReady = true;
}

// ---------- 배포 DB 와 테스트 DB 가 바뀌어 연결된 것 알아내기 ----------
// 첫 관리자 등록(또는 테스트 DB 로 첫 복사) 때 DB 안에 「prod」 · 「test」 표시를 적어 둔다.
// 그 뒤 서버의 이름과 DB 의 표시가 다르면 모든 요청을 거절한다 (wrong_db)
const roleOf = host => (/^api\.[a-z0-9-]+\.workers\.dev$/.test(host) ? 'prod' : /^api-test\.[a-z0-9-]+\.workers\.dev$/.test(host) ? 'test' : '');
const dbRole = async env => { const r = await env.DB.prepare(`SELECT v FROM meta WHERE k = 'db_role'`).first(); return r ? r.v : ''; };
const markDb = (env, role) => env.DB.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('db_role', ?)`).bind(role);
const hasAdmin = async env => !!(await env.DB.prepare(`SELECT 1 AS x FROM members WHERE role = 'admin' AND deleted = '' LIMIT 1`).first());

async function status(env, role) {
  const o = { ok: true, ...INFO, server: role, db: 'none', dbRole: '', dbMatch: null, needAdmin: false };
  if (env.TEST_SYNC_KEY) o.testSync = true;
  if (!env.DB) return o;
  try {
    await ensureTables(env);
    o.dbRole = await dbRole(env);
    if (o.dbRole) o.dbMatch = o.dbRole === role;
    o.needAdmin = !!env.SETUP_KEY && o.dbMatch !== false && !(await hasAdmin(env));
    o.db = 'd1';
  } catch (e) { console.error('status', e); o.db = 'error'; }
  return o;
}

// ---------- 로그인 ----------
// 틀린 로그인이 이어지면 그곳을 잠시 막음. 주소(IP)는 그대로 적지 않고 알아볼 수 없는 값으로 바꿔 적음
async function countTry(env, ip) {
  const place = ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip, k = await sha('try:' + place), t = now();
  const r = await env.DB.prepare(`INSERT INTO attempts (k, n, until) VALUES (?1, 1, ?2)
    ON CONFLICT (k) DO UPDATE SET n = CASE WHEN until < ?3 THEN 1 ELSE n + 1 END, until = CASE WHEN until < ?3 THEN ?2 ELSE until END RETURNING n`)
    .bind(k, later(TRY_MINUTES * 60e3), t).first();
  if (r && r.n > TRY_MAX) throw new Fail('too_many');
  return () => env.DB.prepare(`UPDATE attempts SET n = 0 WHERE k = ?`).bind(k).run();
}
async function openSession(env, m) {
  const token = random(32), expires = later(LOGIN_HOURS * 3600e3);
  await env.DB.prepare(`INSERT INTO sessions (hash, member_id, created, expires) VALUES (?, ?, ?, ?)`).bind(await sha(token), m.id, now(), expires).run();
  return { token, expires, user: { id: m.id, name: m.name, role: m.role } };
}
async function login(env, req, ctx) {
  const clear = await countTry(env, ctx.ip);
  let name, phone; try { name = cleanName(req.name); phone = cleanPhone(req.phone); } catch (e) { throw new Fail('bad_login'); }
  const m = await env.DB.prepare(`SELECT id, name, role FROM members WHERE name = ? AND phone = ? AND deleted = ''`).bind(name, phone).first();
  if (!m) throw new Fail('bad_login');
  await clear();
  return openSession(env, m);
}
async function whoIs(env, token) {
  if (!/^[0-9a-f]{64}$/.test(text(token))) return null;
  return env.DB.prepare(`SELECT m.id, m.name, m.role, s.hash FROM sessions s JOIN members m ON m.id = s.member_id
    WHERE s.hash = ? AND s.ended = '' AND s.expires > ? AND m.deleted = ''`).bind(await sha(token), now()).first();
}

// 첫 관리자 등록: 비밀 값 SETUP_KEY 를 아는 사람이, 관리자가 한 명도 없을 때만
async function setup(env, req, ctx) {
  if (await hasAdmin(env)) throw new Fail('has_admin');
  if (text(env.SETUP_KEY).length < 12) throw new Fail('no_setup_key');
  const clear = await countTry(env, ctx.ip);
  if (!(await sameSecret(text(req.key).trim(), env.SETUP_KEY.trim()))) throw new Fail('bad_key');
  const name = cleanName(req.name), phone = cleanPhone(req.phone), id = random(8);
  const [, r] = await env.DB.batch([
    markDb(env, ctx.role),
    env.DB.prepare(`INSERT INTO members (id, name, phone, role, added, added_by) SELECT ?, ?, ?, 'admin', ?, '첫 등록'
      WHERE NOT EXISTS (SELECT 1 FROM members WHERE role = 'admin' AND deleted = '') AND (SELECT v FROM meta WHERE k = 'db_role') = ?`).bind(id, name, phone, now(), ctx.role),
  ]);
  if (!r.meta.changes) throw new Fail('has_admin');
  await clear();
  return openSession(env, { id, name, role: 'admin' });
}

// ---------- 멤버 관리 (관리자만) ----------
const memberList = async env => ({ members: (await env.DB.prepare(`SELECT id, name, phone, role, updated FROM members WHERE deleted = '' ORDER BY name, id`).all()).results });

async function memberAdd(env, req, ctx) {
  const id = random(8);
  try {
    await env.DB.prepare(`INSERT INTO members (id, name, phone, role, added, added_by) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind(id, cleanName(req.name), cleanPhone(req.phone), cleanRole(req.role), now(), ctx.me.name).run();
  } catch (e) { if (isDup(e)) throw new Fail('dup'); throw e; }
  return { id };
}
// 관리자가 0명이 되지 않게: 자기 자신은 빼거나 내릴 수 없고, 마지막 관리자도 안 됨
const KEEP_ADMIN = `(role <> 'admin' OR (SELECT count(*) FROM members WHERE role = 'admin' AND deleted = '') > 1)`;

async function memberSet(env, req, ctx) {
  const id = text(req.id), name = cleanName(req.name), phone = cleanPhone(req.phone), role = cleanRole(req.role);
  const old = await env.DB.prepare(`SELECT phone, updated FROM members WHERE id = ? AND deleted = ''`).bind(id).first();
  if (!old) throw new Fail('no_member');
  if (old.updated !== text(req.updated)) throw new Fail('changed');   // 그 사이 다른 사람이 고침
  if (id === ctx.me.id && role !== 'admin') throw new Fail('self');
  let r;
  try {
    r = await env.DB.prepare(`UPDATE members SET name = ?1, phone = ?2, role = ?3, updated = ?4, updated_by = ?5
      WHERE id = ?6 AND deleted = '' AND updated = ?7 AND (?3 = 'admin' OR ${KEEP_ADMIN})`).bind(name, phone, role, now(), ctx.me.name, id, old.updated).run();
  } catch (e) { if (isDup(e)) throw new Fail('dup'); throw e; }
  if (!r.meta.changes) throw new Fail('changed');
  if (phone !== old.phone) await env.DB.prepare(`UPDATE sessions SET ended = ? WHERE member_id = ? AND ended = '' AND hash <> ?`).bind(now(), id, ctx.me.hash).run();   // 연락처가 바뀌면 예전 로그인은 끝냄
  return {};
}
// 줄을 지우지 않고 뺀 일시를 적음 → 그 사람의 로그인도 바로 안 됨
async function memberDel(env, req, ctx) {
  const id = text(req.id); if (id === ctx.me.id) throw new Fail('self');
  const r = await env.DB.prepare(`UPDATE members SET deleted = ?, deleted_by = ? WHERE id = ? AND deleted = '' AND ${KEEP_ADMIN}`).bind(now(), ctx.me.name, id).run();
  if (!r.meta.changes) throw new Fail('no_member');
  return {};
}

// ---------- 백업 · 테스트 DB 로 복사 ----------
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// 읽기만 (관리자). 표 이름이 없으면 표 목록 · 있으면 after 뒤의 줄을 순서대로
async function exportRows(env, req) {
  if (!req.table) return { tables: Object.keys(COPY) };
  const t = text(req.table); if (!own(COPY, t)) throw new Fail('bad_table');
  const limit = Math.min(200, Math.max(1, Number(req.limit) || 100));
  const rows = (await env.DB.prepare(`SELECT rowid AS seq, ${COPY[t].join(', ')} FROM ${t} WHERE rowid > ? ORDER BY rowid LIMIT ?`).bind(Number(req.after) || 0, limit).all()).results;
  return { table: t, n: rows.length, rows, next: rows.length === limit ? rows[rows.length - 1].seq : null };   // rows · next 는 늘 맨 끝 (도구가 글자로 잘라 읽음)
}
// 테스트 DB 를 비우고 배포 DB 의 줄을 넣음. 테스트 서버 + TEST_SYNC_KEY + 「prod」 표시가 없는 DB 일 때만
async function mirror(env, req, ctx) {
  if (ctx.role !== 'test' || !env.TEST_SYNC_KEY) throw new Fail('not_test');
  const clear = await countTry(env, ctx.ip);
  if (!(await sameSecret(req.key, env.TEST_SYNC_KEY))) throw new Fail('bad_key');
  await clear();
  const names = Object.keys(COPY);
  if (req.step === 'begin') {
    await env.DB.batch([markDb(env, 'test'), ...names.map(t => env.DB.prepare(`DELETE FROM ${t} WHERE (SELECT v FROM meta WHERE k = 'db_role') = 'test'`))]);
    return {};
  }
  if (req.step === 'done') {
    const counts = {}; for (const t of names) counts[t] = (await env.DB.prepare(`SELECT count(*) AS n FROM ${t}`).first()).n;
    return { counts };
  }
  const t = text(req.table); if (!own(COPY, t) || !Array.isArray(req.rows)) throw new Fail('bad_table');
  if ((await dbRole(env)) !== 'test') throw new Fail('not_test');
  await env.DB.prepare(`INSERT INTO ${t} (${COPY[t].join(', ')}) SELECT ${COPY[t].map(c => `COALESCE(json_extract(value, '$.${c}'), '')`).join(', ')} FROM json_each(?)`).bind(JSON.stringify(req.rows)).run();
  return { rows: req.rows.length };
}

// ---------- 동작 목록 ----------
// 새 업무의 동작은 MEMBER(로그인한 사람) 또는 ADMIN(관리자)에 더한다. 여기에 없는 동작은 모두 거절된다
const OPEN = { login, setup, mirror };
const MEMBER = {
  me: async (env, req, ctx) => ({ user: { id: ctx.me.id, name: ctx.me.name, role: ctx.me.role } }),
  logout: async (env, req, ctx) => { await env.DB.prepare(`UPDATE sessions SET ended = ? WHERE hash = ?`).bind(now(), ctx.me.hash).run(); return {}; },
};
const ADMIN = { memberList, memberAdd, memberSet, memberDel, export: exportRows };

export async function api(req, env, { role, ip = '' }) {
  try {
    if (!req || typeof req !== 'object') throw new Fail('bad_request');
    if (!role) throw new Fail('wrong_server');
    if (!env.DB) throw new Fail('no_db');
    await ensureTables(env);
    const mark = await dbRole(env);
    if (mark && mark !== role) throw new Fail('wrong_db');
    const a = text(req.action), ctx = { role, ip: ip || 'none', me: null };
    if (own(OPEN, a)) { if (!mark && a === 'login') throw new Fail('no_admin'); return { ok: true, server: role, ...(await OPEN[a](env, req, ctx)) }; }
    ctx.me = await whoIs(env, req.token);
    if (!ctx.me) throw new Fail('login');
    if (own(MEMBER, a)) return { ok: true, server: role, ...(await MEMBER[a](env, req, ctx)) };
    if (own(ADMIN, a)) { if (ctx.me.role !== 'admin') throw new Fail('admin_only'); return { ok: true, server: role, ...(await ADMIN[a](env, req, ctx)) }; }
    throw new Fail('bad_action');
  } catch (e) {
    if (e instanceof Fail) return { ok: false, server: role, error: e.code };
    console.error('api', e);
    return { ok: false, server: role, error: 'server' };
  }
}

export default {
  async fetch(request, env) {
    const role = roleOf(new URL(request.url).hostname), origin = request.headers.get('Origin') || '';
    // 우리 사이트에서 온 요청만. 이 컴퓨터(localhost)에서 띄운 화면은 테스트 서버만 쓸 수 있음
    const okOrigin = !origin || origin === 'https://hyunbin5786.github.io' || (role === 'test' && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin));
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin' };
    if (origin && okOrigin) { headers['Access-Control-Allow-Origin'] = origin; headers['Access-Control-Allow-Methods'] = 'GET, POST'; headers['Access-Control-Allow-Headers'] = 'Content-Type'; }
    const send = (o, code = 200) => new Response(JSON.stringify(o), { status: code, headers });
    if (!okOrigin) return send({ ok: false, error: 'origin' }, 403);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method === 'GET') return send(await status(env, role));
    if (request.method !== 'POST') return send({ ok: false, error: 'method' }, 405);
    let req = null;
    try { const body = await request.text(); if (body.length <= 3e6) req = JSON.parse(body); } catch (e) { req = null; }
    return send(await api(req, env, { role, ip: request.headers.get('CF-Connecting-IP') || '' }));
  },
};

export { status, SCHEMA };   // js/mock.js(이 컴퓨터에서만 쓰는 가짜 DB)가 씀
