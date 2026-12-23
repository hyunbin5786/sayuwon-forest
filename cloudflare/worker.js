// 산림생태복원팀 시스템 · 서버 (Cloudflare Worker + D1)
// 이 파일 하나를 배포 서버(api)와 테스트 서버(api-test)가 같이 쓴다. 어느 서버인지는 주소의 맨 앞 이름으로 안다.
//   GET  /  → { ok, app, api, server, db, dbRole, dbMatch, … }  지금 상태 (자료는 주지 않음)
//   POST /  → 본문 JSON { action, token, … }  →  { ok:true, … } 또는 { ok:false, error }
// 연결(Bindings): DB = D1 (배포 = forest · 테스트 = forest-test)
// 비밀 값(Secret): SETUP_KEY = 관리자 계정을 처음 만들거나 비밀번호를 잊었을 때만 · TEST_SYNC_KEY = 테스트 서버에만 (배포 서버에는 절대 넣지 않음)
// 코드를 고치면 아래 api 번호를 하나 올린다 (올라갔는지 이 번호로 확인 · tools\deploy.ps1)
const INFO = { app: 'sayuwon-forest', api: 13 };
// 로그인: 직원은 이름 + 연락처(members) · 관리자 계정은 이름 + 비밀번호(accounts). 끄려면(false = 주소를 아는 사람은 누구나 보고 고침) js/common.js 의 LOGIN 도 함께
const LOGIN = true;

// ---------- DB 표 ----------
// 새 업무의 표도 여기에 더한다. 이미 있는 표는 그대로 두므로 자료가 지워지지 않는다. cloudflare/schema.sql 에도 똑같이 적는다 (tools\check.ps1 이 견줌)
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS members (id TEXT PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'member', added TEXT NOT NULL DEFAULT '', added_by TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', deleted_by TEXT NOT NULL DEFAULT '')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS members_login ON members (name, phone) WHERE deleted = ''`,
  `CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, pass TEXT NOT NULL, added TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '', updated_by TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, member_id TEXT NOT NULL, created TEXT NOT NULL, expires TEXT NOT NULL, ended TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS sessions_member ON sessions (member_id)`,
  `CREATE TABLE IF NOT EXISTS attempts (k TEXT PRIMARY KEY, n INTEGER NOT NULL, until TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS lists (id TEXT PRIMARY KEY, kind TEXT NOT NULL, name TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', base TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS member_info (member_id TEXT PRIMARY KEY, team_id TEXT NOT NULL DEFAULT '', pos_id TEXT NOT NULL DEFAULT '', t_in TEXT NOT NULL DEFAULT '', t_out TEXT NOT NULL DEFAULT '', days TEXT NOT NULL DEFAULT '', hol_work INTEGER NOT NULL DEFAULT 0, until TEXT NOT NULL DEFAULT '', job TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS work_months (ym TEXT PRIMARY KEY, made TEXT NOT NULL, fixed TEXT NOT NULL DEFAULT '', fixed_by TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS work_days (day TEXT PRIMARY KEY, label TEXT NOT NULL DEFAULT '', hol INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS work_entries (day TEXT NOT NULL, member_id TEXT NOT NULL, pos_id TEXT NOT NULL DEFAULT '', t_in TEXT NOT NULL DEFAULT '', t_out TEXT NOT NULL DEFAULT '', leave TEXT NOT NULL DEFAULT '', updated TEXT NOT NULL DEFAULT '', auto INTEGER NOT NULL DEFAULT 0, extra INTEGER NOT NULL DEFAULT 0, memo TEXT NOT NULL DEFAULT '', PRIMARY KEY (day, member_id))`,
  `CREATE TABLE IF NOT EXISTS work_rules (id TEXT NOT NULL, day TEXT NOT NULL, t_in TEXT NOT NULL DEFAULT '', t_out TEXT NOT NULL DEFAULT '', days TEXT NOT NULL DEFAULT '', hol_work INTEGER NOT NULL DEFAULT 0, pos_id TEXT NOT NULL DEFAULT '', PRIMARY KEY (id, day))`,
  `CREATE TABLE IF NOT EXISTS work_log (id TEXT PRIMARY KEY, ym TEXT NOT NULL, at TEXT NOT NULL, who TEXT NOT NULL DEFAULT '', what TEXT NOT NULL, reason TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS work_log_ym ON work_log (ym, at)`,
  `CREATE TABLE IF NOT EXISTS todos (id TEXT PRIMARY KEY, name TEXT NOT NULL, memo TEXT NOT NULL DEFAULT '', due TEXT NOT NULL DEFAULT '', repeat TEXT NOT NULL DEFAULT '', made TEXT NOT NULL, made_by TEXT NOT NULL, updated TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', deleted_by TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS todos_made ON todos (made_by)`,
  `CREATE TABLE IF NOT EXISTS todo_people (todo_id TEXT NOT NULL, member_id TEXT NOT NULL, list_id TEXT NOT NULL DEFAULT '', ord INTEGER NOT NULL DEFAULT 0, added TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '', PRIMARY KEY (todo_id, member_id))`,
  `CREATE INDEX IF NOT EXISTS todo_people_member ON todo_people (member_id)`,
  `CREATE TABLE IF NOT EXISTS todo_subs (id TEXT PRIMARY KEY, todo_id TEXT NOT NULL, name TEXT NOT NULL, done TEXT NOT NULL DEFAULT '', done_by TEXT NOT NULL DEFAULT '', made TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS todo_subs_todo ON todo_subs (todo_id)`,
  `CREATE TABLE IF NOT EXISTS todo_done (id TEXT PRIMARY KEY, todo_id TEXT NOT NULL, day TEXT NOT NULL DEFAULT '', at TEXT NOT NULL, by_id TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', undone TEXT NOT NULL DEFAULT '')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS todo_done_once ON todo_done (todo_id, day) WHERE undone = ''`,
  `CREATE TABLE IF NOT EXISTS todo_lists (id TEXT PRIMARY KEY, member_id TEXT NOT NULL, name TEXT NOT NULL, ord INTEGER NOT NULL DEFAULT 0, updated TEXT NOT NULL DEFAULT '', deleted TEXT NOT NULL DEFAULT '')`,
  `CREATE INDEX IF NOT EXISTS todo_lists_member ON todo_lists (member_id)`,
];
// 처음부터 있는 구분 하나와 근무 시간 넷 (고치거나 빼도 됨 · 뺀 것은 다시 생기지 않음)
const SEED = `INSERT OR IGNORE INTO lists (id, kind, name) VALUES ('pos0', 'pos', '근무'), ('typeA', 'type', '08:00~18:00'), ('typeB', 'type', '08:30~18:30'), ('typeC', 'type', '09:00~18:00'), ('typeD', 'type', '08:00~17:00')`;
// 이미 있는 표에 나중에 더한 칸 [표, 칸, 모양]. 새 DB 는 위의 SCHEMA 로 처음부터 있음. 더하기만 하고 없애지 않는다
const ADDED = [['lists', 'base', "TEXT NOT NULL DEFAULT ''"], ['member_info', 'job', "TEXT NOT NULL DEFAULT ''"], ['work_entries', 'auto', 'INTEGER NOT NULL DEFAULT 0'],
  ['work_entries', 'extra', 'INTEGER NOT NULL DEFAULT 0'], ['work_entries', 'memo', "TEXT NOT NULL DEFAULT ''"]];
// 백업하고 테스트 DB 로 복사하는 표 = 칸 목록. 새 업무의 표를 만들면 여기에도 꼭 더한다 (로그인 기록 · 서버 표시는 넣지 않음)
const COPY = {
  members: ['id', 'name', 'phone', 'role', 'added', 'added_by', 'updated', 'updated_by', 'deleted', 'deleted_by'],
  accounts: ['id', 'name', 'pass', 'added', 'updated', 'updated_by'],
  lists: ['id', 'kind', 'name', 'ord', 'updated', 'deleted', 'base'],
  member_info: ['member_id', 'team_id', 'pos_id', 't_in', 't_out', 'days', 'hol_work', 'until', 'job'],
  work_months: ['ym', 'made', 'fixed', 'fixed_by'],
  work_days: ['day', 'label', 'hol', 'updated'],
  work_entries: ['day', 'member_id', 'pos_id', 't_in', 't_out', 'leave', 'updated', 'auto', 'extra', 'memo'],
  work_rules: ['id', 'day', 't_in', 't_out', 'days', 'hol_work', 'pos_id'],
  work_log: ['id', 'ym', 'at', 'who', 'what', 'reason'],
  todos: ['id', 'name', 'memo', 'due', 'repeat', 'made', 'made_by', 'updated', 'deleted', 'deleted_by'],
  todo_people: ['todo_id', 'member_id', 'list_id', 'ord', 'added', 'deleted'],
  todo_subs: ['id', 'todo_id', 'name', 'done', 'done_by', 'made', 'deleted'],
  todo_done: ['id', 'todo_id', 'day', 'at', 'by_id', 'who', 'undone'],
  todo_lists: ['id', 'member_id', 'name', 'ord', 'updated', 'deleted'],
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

let tablesReady = false;
async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.batch([...SCHEMA, SEED].map(s => env.DB.prepare(s)));
  for (const [t, c, type] of ADDED) {
    const r = await env.DB.prepare(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`).bind(t).first();
    if (!new RegExp(`\\b${c}\\b`).test(r.sql)) try { await env.DB.prepare(`ALTER TABLE ${t} ADD COLUMN ${c} ${type}`).run(); } catch (e) { if (!/duplicate column/i.test(String(e && e.message))) throw e; }
  }
  if (!(await env.DB.prepare(`SELECT 1 AS x FROM meta WHERE k = 'work_auto'`).first())) await env.DB.batch([markAuto(env), env.DB.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('work_auto', ?)`).bind(now())]);   // 처음 한 번만
  tablesReady = true;
}

// ---------- 배포 DB 와 테스트 DB 가 바뀌어 연결된 것 알아내기 ----------
// 서버를 처음 쓸 때 DB 안에 「prod」 · 「test」 표시를 적어 둔다.
// 그 뒤 서버의 이름과 DB 의 표시가 다르면 모든 요청을 거절한다 (wrong_db)
const roleOf = host => (/^api\.[a-z0-9-]+\.workers\.dev$/.test(host) ? 'prod' : /^api-test\.[a-z0-9-]+\.workers\.dev$/.test(host) ? 'test' : '');
const dbRole = async env => { const r = await env.DB.prepare(`SELECT v FROM meta WHERE k = 'db_role'`).first(); return r ? r.v : ''; };
const markDb = (env, role) => env.DB.prepare(`INSERT OR IGNORE INTO meta (k, v) VALUES ('db_role', ?)`).bind(role);
const hasAdmin = async env => !!(await env.DB.prepare(`SELECT 1 AS x FROM members WHERE role = 'admin' AND phone <> '' AND deleted = '' UNION ALL SELECT 1 FROM accounts LIMIT 1`).first());
const ADMINS = `(SELECT count(*) FROM members WHERE role = 'admin' AND deleted = '') + (SELECT count(*) FROM accounts)`;   // 들어올 수 있는 관리자 수 (멤버 + 관리자 계정)

async function status(env, role) {
  const o = { ok: true, ...INFO, login: LOGIN, server: role, db: 'none', dbRole: '', dbMatch: null, needAdmin: false, setup: false, admin: false };
  if (env.TEST_SYNC_KEY) o.testSync = true;
  if (!env.DB) return o;
  try {
    await ensureTables(env);
    o.dbRole = await dbRole(env);
    if (o.dbRole) o.dbMatch = o.dbRole === role;
    o.admin = await hasAdmin(env);   // 로그인할 수 있는 관리자가 있는지 (배포 → 테스트 복사 전에 봄)
    o.setup = LOGIN && !!env.SETUP_KEY && o.dbMatch !== false;   // 등록 열쇠가 들어 있는 동안만 「관리자 계정 등록」 이 보임
    o.needAdmin = o.setup && !o.admin;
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
const userOf = m => ({ id: m.id, name: m.name, role: m.role, ...(m.account ? { account: true } : {}) });
async function openSession(env, m) {
  const token = random(32), expires = later(LOGIN_HOURS * 3600e3);
  await env.DB.prepare(`INSERT INTO sessions (hash, member_id, created, expires) VALUES (?, ?, ?, ?)`).bind(await sha(token), m.id, now(), expires).run();
  return { token, expires, user: userOf(m) };
}
async function login(env, req, ctx) {
  const clear = await countTry(env, ctx.ip);
  if (req.pass !== undefined) {   // 관리자 계정
    const a = await account(env); let name = ''; try { name = cleanName(req.name).replace(/ /g, ''); } catch (e) { /* 아래에서 거절 */ }
    if (!a || a.name.replace(/ /g, '') !== name || !(await passOk(text(req.pass), a.pass))) throw new Fail('bad_pass');
    await clear();
    return openSession(env, { id: ACCOUNT, name: a.name, role: 'admin', account: true });
  }
  let name, phone; try { name = cleanName(req.name); phone = cleanPhone(req.phone); } catch (e) { throw new Fail('bad_login'); }
  const m = await env.DB.prepare(`SELECT id, name, role FROM members WHERE replace(name, ' ', '') = ? AND phone = ? AND deleted = '' ORDER BY added LIMIT 1`).bind(name.replace(/ /g, ''), phone).first();   // 이름의 빈칸은 달라도 됨 · 연락처가 빈 멤버는 cleanPhone 에서 걸림
  if (!m) throw new Fail('bad_login');
  await clear();
  return openSession(env, m);
}
async function whoIs(env, token) {
  if (!/^[0-9a-f]{64}$/.test(text(token))) return null;
  return env.DB.prepare(`SELECT m.id, m.name, m.role, m.account, s.hash FROM sessions s JOIN (SELECT id, name, role, 0 AS account FROM members WHERE deleted = '' UNION ALL SELECT id, name, 'admin', 1 FROM accounts) m ON m.id = s.member_id
    WHERE s.hash = ? AND s.ended = '' AND s.expires > ?`).bind(await sha(token), now()).first();
}

// ---------- 관리자 계정 (하나 · 직원이 아님) ----------
// members 와 다른 표에 두어 근무표 · 담당 고르기 · 멤버 목록에 나오지 않음. 비밀번호는 그대로 적지 않고 「횟수:소금:값」 으로 바꿔 적음
const ACCOUNT = 'admin', PASS_ROUNDS = 10000;
const account = env => env.DB.prepare(`SELECT name, pass FROM accounts WHERE id = ?`).bind(ACCOUNT).first();
const cleanPass = v => { const s = text(v).normalize('NFC'); if (s.length < 8 || s.length > 64 || !/\d/.test(s) || !/\D/.test(s)) throw new Fail('weak_pass'); return s; };
async function passHash(pass, salt, rounds) {
  const enc = new TextEncoder(), k = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: rounds }, k, 256));
}
const passMake = async pass => { const salt = random(16); return `${PASS_ROUNDS}:${salt}:${await passHash(pass, salt, PASS_ROUNDS)}`; };
const passOk = async (pass, saved) => { const [n, salt, h] = saved.split(':'); return !!pass && sameSecret(await passHash(pass.normalize('NFC'), salt, Number(n)), h); };
const accountGet = async env => { const a = await account(env); return { account: a ? { name: a.name } : null }; };
// 이름 · 비밀번호 정하기. 비밀번호를 비우면 그대로 둠. 비밀번호가 바뀌면 다른 곳에서 열어 둔 관리자 계정은 로그아웃됨
async function accountSave(env, req, ctx) {
  const name = cleanName(req.name), old = await account(env), pass = old && !text(req.pass) ? old.pass : await passMake(cleanPass(req.pass)), at = now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO accounts (id, name, pass, added, updated, updated_by) VALUES (?1, ?2, ?3, ?4, ?4, ?5) ON CONFLICT (id) DO UPDATE SET name = ?2, pass = ?3, updated = ?4, updated_by = ?5`).bind(ACCOUNT, name, pass, at, ctx.me.name),
    env.DB.prepare(`UPDATE sessions SET ended = ?1 WHERE member_id = ?2 AND ended = '' AND hash <> ?3 AND ?4 = 1`).bind(at, ACCOUNT, ctx.me.hash || '', old && old.pass === pass ? 0 : 1),
  ]);
  return { account: { name } };
}

// 첫 관리자 등록: 비밀 값 SETUP_KEY 를 아는 사람이, 관리자가 한 명도 없을 때만
//   같은 이름의 멤버가 이미 있으면 새 줄을 만들지 않고 그 멤버에 연락처와 권한을 넣음 (근무표와 이어진 id 가 그대로)
// pass 가 오면(지금 화면): 관리자 계정을 만들거나, 비밀번호를 잊었을 때 다시 정함. 열쇠는 Cloudflare 에 들어갈 수 있는 사람만 넣을 수 있음
async function setup(env, req, ctx) {
  if (req.pass !== undefined) {
    if (text(env.SETUP_KEY).length < 12) throw new Fail('no_setup_key');
    const clear = await countTry(env, ctx.ip);
    if (!(await sameSecret(text(req.key).trim(), env.SETUP_KEY.trim()))) throw new Fail('bad_key');
    await markDb(env, ctx.role).run();
    const { account: a } = await accountSave(env, { name: req.name, pass: cleanPass(req.pass) }, { me: { name: '등록 열쇠', hash: '' } });
    await clear();
    return openSession(env, { id: ACCOUNT, name: a.name, role: 'admin', account: true });
  }
  if (await hasAdmin(env)) throw new Fail('has_admin');
  if (text(env.SETUP_KEY).length < 12) throw new Fail('no_setup_key');
  const clear = await countTry(env, ctx.ip);
  if (!(await sameSecret(text(req.key).trim(), env.SETUP_KEY.trim()))) throw new Fail('bad_key');
  const name = cleanName(req.name), phone = cleanPhone(req.phone), at = now();
  const ok = `NOT EXISTS (SELECT 1 FROM members WHERE role = 'admin' AND phone <> '' AND deleted = '') AND (SELECT v FROM meta WHERE k = 'db_role') = ?4`, same = `SELECT id FROM members WHERE replace(name, ' ', '') = replace(?1, ' ', '') AND deleted = '' ORDER BY name = ?1 DESC, added LIMIT 1`;
  const [, a, b] = await env.DB.batch([
    markDb(env, ctx.role),
    env.DB.prepare(`UPDATE members SET phone = ?2, role = 'admin', updated = ?3, updated_by = '첫 등록' WHERE id = (${same}) AND ${ok}`).bind(name, phone, at, ctx.role),
    env.DB.prepare(`INSERT INTO members (id, name, phone, role, added, added_by) SELECT ?5, ?1, ?2, 'admin', ?3, '첫 등록' WHERE NOT EXISTS (${same}) AND ${ok}`).bind(name, phone, at, ctx.role, random(8)),
  ]);
  if (!a.meta.changes && !b.meta.changes) throw new Fail('has_admin');
  await clear();
  return openSession(env, await env.DB.prepare(`SELECT id, name, role FROM members WHERE role = 'admin' AND phone = ? AND deleted = ''`).bind(phone).first());
}

// ---------- 멤버 관리 ----------
const all = async (env, sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
const cleanTime = v => { const t = text(v); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Fail('bad_time'); return t; };
const cleanDay = v => { const d = text(v); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d) throw new Fail('bad_day'); return d; };
const KINDS = { team: 'teams', pos: 'pos', type: 'types' };   // 팀 · 근무 구분 · 근무 시간(이름 = 「08:00~18:00」)
const lists = async env => { const L = await all(env, `SELECT id, kind, name, base, deleted FROM lists ORDER BY ord, rowid`), of = k => L.filter(x => x.kind === k); return { teams: of('team'), pos: of('pos'), types: of('type').sort((a, b) => (a.name < b.name ? -1 : 1)) }; };
const inList = async (env, kind, id) => !!(await env.DB.prepare(`SELECT 1 AS x FROM lists WHERE id = ? AND kind = ? AND deleted = ''`).bind(id, kind).first());
// 뺀 멤버도 함께 줌 (지난 근무표에 이름이 남아야 함) — deleted 로 가림
const MEMBER_ROW = `SELECT m.id, m.name, m.updated, m.deleted, COALESCE(i.team_id, '') AS team_id, COALESCE(i.pos_id, '') AS pos_id, COALESCE(i.t_in, '') AS t_in, COALESCE(i.t_out, '') AS t_out,
  COALESCE(i.days, '') AS days, COALESCE(i.hol_work, 0) AS hol_work, COALESCE(i.until, '') AS until, COALESCE(i.job, '') AS job FROM members m LEFT JOIN member_info i ON i.member_id = m.id`;
const members = env => all(env, `${MEMBER_ROW} ORDER BY m.name, m.id`);
// 연락처와 권한은 관리자가 쓰는 동작(memberList · memberSet)에서만 줌. 근무표처럼 모두가 받는 답에는 MEMBER_ROW 만
const ADMIN_ROW = MEMBER_ROW.replace('m.deleted,', 'm.deleted, m.phone, m.role,');
const memberList = async env => ({ members: await all(env, `${ADMIN_ROW} WHERE m.deleted = '' ORDER BY m.name, m.id`), ...(await lists(env)) });

const cleanDays = v => [...new Set(text(v).replace(/[^0-6]/g, ''))].sort().join('');
const cleanType = v => { const [a, b, c] = text(v).split('~'), t_in = cleanTime(a), t_out = cleanTime(b); if (c !== undefined || t_in >= t_out) throw new Fail('bad_time'); return `${t_in}~${t_out}`; };
const ROLES = ['member', 'admin'], somePhone = v => (text(v).trim() ? cleanPhone(v) : '');   // 연락처가 비면 로그인할 수 없음 · 관리자는 비울 수 없음
const JOBS = ['', '팀장'];   // '' = 팀원. 권한과는 상관없는 표시 (로그인 권한은 members.role)
async function memberSave(env, req, ctx) {
  const name = cleanName(req.name), team = text(req.team_id), pos = text(req.pos_id), [t_in, t_out] = cleanType(`${text(req.t_in)}~${text(req.t_out)}`).split('~'), at = now();
  const days = cleanDays(req.days), until = req.until ? cleanDay(req.until) : '', id = text(req.id) || random(8), job = req.job === undefined ? null : text(req.job);   // job 이 없으면(예전 화면) 그대로 둠
  const phone = somePhone(req.phone), role = req.role === undefined ? 'member' : text(req.role);   // 새 멤버일 때만 씀 (있는 멤버의 연락처 · 권한은 memberSet 으로)
  if ((job && !JOBS.includes(job)) || !ROLES.includes(role)) throw new Fail('bad_request');
  if (role === 'admin' && !phone) throw new Fail('admin_phone');
  if ((team && !(await inList(env, 'team', team))) || (pos && !(await inList(env, 'pos', pos)))) throw new Fail('gone');
  if (await env.DB.prepare(`SELECT 1 AS x FROM members WHERE name = ? AND id <> ? AND deleted = ''`).bind(name, id).first()) throw new Fail('same_name');
  await keepRules(env).run();
  if (req.id) {
    const r = await env.DB.prepare(`UPDATE members SET name = ?, updated = ?, updated_by = ? WHERE id = ? AND deleted = '' AND updated = ?`).bind(name, at, ctx.me.name, id, text(req.updated)).run();
    if (!r.meta.changes) throw new Fail('changed');
  } else await env.DB.prepare(`INSERT INTO members (id, name, phone, role, added, added_by) VALUES (?, ?, ?, ?, ?, ?)`).bind(id, name, phone, role, at, ctx.me.name).run();
  await env.DB.batch([env.DB.prepare(`INSERT INTO member_info (member_id, team_id, pos_id, t_in, t_out, days, hol_work, until, job) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, COALESCE(?9, ''))
    ON CONFLICT (member_id) DO UPDATE SET team_id = ?2, pos_id = ?3, t_in = ?4, t_out = ?5, days = ?6, hol_work = ?7, until = ?8, job = COALESCE(?9, job)`).bind(id, team, pos, t_in, t_out, days, req.hol_work ? 1 : 0, until, job), keepRules(env)]);
  return { id };
}
// 표의 칸 하나 고치기: set = 바꿀 칸만. 최신 값 위에 그 칸만 얹으므로 두 사람이 같은 멤버의 다른 칸을 고쳐도 서로 지우지 않음
const CELLS = ['name', 'phone', 'role', 'team_id', 'job', 'pos_id', 't_in', 't_out', 'days', 'hol_work', 'until'];
async function memberSet(env, req, ctx) {   // DB 에는 두 번만 다녀옴 (읽기 한 번 · 쓰기 한 번)
  const id = text(req.id), set = Object.fromEntries(Object.entries(req.set && typeof req.set === 'object' ? req.set : {}).filter(([k]) => CELLS.includes(k)));
  if (!Object.keys(set).length) throw new Fail('bad_request');
  if ('name' in set) set.name = cleanName(set.name);
  if ('until' in set) set.until = set.until ? cleanDay(set.until) : '';
  if ('days' in set) set.days = cleanDays(set.days);
  if ('hol_work' in set) set.hol_work = set.hol_work ? 1 : 0;
  if ('phone' in set) set.phone = somePhone(set.phone);
  if ('role' in set && !ROLES.includes(set.role)) throw new Fail('bad_request');
  if ('job' in set && !JOBS.includes(set.job)) throw new Fail('bad_request');
  for (let i = 0; i < 5; i++) {
    const [a, b, c, n] = await env.DB.batch([env.DB.prepare(`${ADMIN_ROW} WHERE m.id = ? AND m.deleted = ''`).bind(id), env.DB.prepare(`SELECT id, kind FROM lists WHERE deleted = ''`), env.DB.prepare(`SELECT id FROM members WHERE name = ? AND id <> ? AND deleted = ''`).bind(set.name || '', id), env.DB.prepare(`SELECT ${ADMINS} AS n`)]);
    const old = a.results[0], has = (kind, v) => b.results.some(x => x.kind === kind && x.id === v); if (!old) throw new Fail('no_member');
    if (c.results.length) throw new Fail('same_name');
    if (set.role === 'member' && old.role === 'admin') { if (id === ctx.me.id) throw new Fail('self'); if (n.results[0].n < 2) throw new Fail('last_admin'); }
    if ((set.role || old.role) === 'admin' && !(set.phone ?? old.phone)) throw new Fail('admin_phone');
    if (!old.t_in) { old.t_in = '08:00'; old.t_out = '18:00'; }
    if (!has('team', old.team_id)) old.team_id = '';
    const m = { ...old, ...set, updated: `${now()}~${random(3)}` };   // 뒤의 글자 = 같은 순간에 고친 두 사람을 가리기 위함
    [m.t_in, m.t_out] = cleanType(`${text(m.t_in)}~${text(m.t_out)}`).split('~');
    if ((m.team_id && !has('team', m.team_id)) || (set.pos_id && !has('pos', m.pos_id))) throw new Fail('gone');
    const run = [keepRules(env),   // 읽은 뒤 다른 사람이 고쳤으면(updated 가 다르면) 둘 다 쓰지 않고 다시
      env.DB.prepare(`UPDATE members SET name = ?1, phone = ?2, role = ?3, updated = ?4, updated_by = ?5 WHERE id = ?6 AND deleted = '' AND updated = ?7 AND (role <> 'admin' OR ?3 = 'admin' OR ${ADMINS} > 1)`).bind(m.name, m.phone, m.role, m.updated, ctx.me.name, id, old.updated),
      env.DB.prepare(`INSERT INTO member_info (member_id, team_id, pos_id, t_in, t_out, days, hol_work, until, job) SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9 WHERE EXISTS (SELECT 1 FROM members WHERE id = ?1 AND updated = ?10)
        ON CONFLICT (member_id) DO UPDATE SET team_id = ?2, pos_id = ?3, t_in = ?4, t_out = ?5, days = ?6, hol_work = ?7, until = ?8, job = ?9`).bind(id, m.team_id, m.pos_id, m.t_in, m.t_out, m.days, m.hol_work, m.until, m.job, m.updated),
      keepRules(env),
    ];
    if (m.phone !== old.phone) run.push(env.DB.prepare(`UPDATE sessions SET ended = ?1 WHERE member_id = ?2 AND ended = '' AND hash <> ?3 AND EXISTS (SELECT 1 FROM members WHERE id = ?2 AND updated = ?4)`).bind(now(), id, ctx.me.hash || '', m.updated));   // 연락처가 바뀌면 그 사람은 새 연락처로 다시 로그인
    const [, w] = await env.DB.batch(run);
    if (w.meta.changes) return { member: m };
  }
  throw new Fail('changed');
}
// 줄을 지우지 않고 뺀 일시를 적음. 로그인을 쓸 때: 자기 자신과 마지막 관리자는 뺄 수 없음
async function memberDel(env, req, ctx) {
  const id = text(req.id); if (id === ctx.me.id) throw new Fail('self');
  const r = await env.DB.prepare(`UPDATE members SET deleted = ?, deleted_by = ? WHERE id = ? AND deleted = '' AND (role <> 'admin' OR ${ADMINS} > 1)`).bind(now(), ctx.me.name, id).run();
  if (!r.meta.changes) throw new Fail('no_member');
  return {};
}
// 뺀 멤버 보기 · 되살리기. 같은 이름이 이미 있으면 되살리지 않음. 권한과 연락처는 빼기 전 그대로
//   빠져 있던 동안(뺀 날 ~ 어제)은 work_rules 에 t_in 이 빈 줄로 적어 근무표에 나오지 않게 하고, 오늘부터 등록된 값으로 다시 채워짐 (표는 바꾸지 않음)
const memberTrash = async env => ({ trash: await all(env, `SELECT id, name, deleted, deleted_by FROM members WHERE deleted <> '' ORDER BY deleted DESC LIMIT 200`) });
async function memberRestore(env, req, ctx) {
  const id = text(req.id), m = await env.DB.prepare(`SELECT name, deleted FROM members WHERE id = ? AND deleted <> ''`).bind(id).first(); if (!m) throw new Fail('changed');
  const same = () => env.DB.prepare(`SELECT 1 AS x FROM members WHERE name = ? AND deleted = ''`).bind(m.name).first(); if (await same()) throw new Fail('same_name');
  const from = korDay(m.deleted), to = today(), mark = `${now()}~${random(3)}`, done = `EXISTS (SELECT 1 FROM members WHERE id = ?1 AND deleted = '' AND updated = ?4)`;
  const [, w] = await env.DB.batch([keepRules(env),
    env.DB.prepare(`UPDATE members SET deleted = '', deleted_by = '', updated = ?1, updated_by = ?2 WHERE id = ?3 AND deleted = ?4 AND NOT EXISTS (SELECT 1 FROM members x WHERE x.name = members.name AND x.deleted = '')`).bind(mark, ctx.me.name, id, m.deleted),
    env.DB.prepare(`INSERT INTO work_rules (id, day) SELECT ?1, ?2 WHERE ?2 < ?3 AND ${done} ON CONFLICT (id, day) DO NOTHING`).bind(id, from, to, mark),
    env.DB.prepare(`UPDATE work_rules SET t_in = '', t_out = '', days = '', hol_work = 0 WHERE id = ?1 AND day >= ?2 AND day < ?3 AND ${done}`).bind(id, from, to, mark),
    keepRules(env)]);
  if (!w.meta.changes) throw new Fail((await same()) ? 'same_name' : 'changed');
  return {};
}
// 팀 · 구분 · 근무 시간 목록 저장: items = 순서대로 [{id, name, base}] (id 가 없으면 새것) · del = 뺄 id 들. 다른 사람이 그 사이 더한 것은 그대로 남음
//   base = 팀의 기본 값 {pos_id, type, days} (멤버를 추가할 때 빈칸을 채움). 쓰는 멤버가 있는 팀은 빼지 않음. 근무 시간의 시각을 고치면 그 시간을 쓰던 멤버도 함께 바뀜
async function listSave(env, req) {
  const kind = own(KINDS, req.kind) ? req.kind : ''; if (!kind || !Array.isArray(req.items) || !Array.isArray(req.del) || req.items.length > 40 || req.del.length > 40) throw new Fail('bad_request');
  const cleanBase = b => (kind !== 'team' || !b || typeof b !== 'object' ? null : JSON.stringify({ pos_id: text(b.pos_id).slice(0, 40), type: b.type ? cleanType(b.type) : '', days: cleanDays(b.days) }));
  const items = req.items.map((x, i) => ({ id: text(x && x.id) || random(6), name: kind === 'type' ? cleanType(x && x.name) : cleanName(x && x.name), ord: i, base: cleanBase(x && x.base) })), del = req.del.map(text), at = now();
  const L = await lists(env), old = L[KINDS[kind]].filter(x => !x.deleted), left = old.filter(x => !del.includes(x.id) && !items.some(y => y.id === x.id)).map(x => x.name).concat(items.map(x => x.name));
  if (new Set(left).size !== left.length) throw new Fail('same_name');
  if (kind !== 'team' && !left.length) throw new Fail(kind === 'pos' ? 'need_pos' : 'need_type');
  if (kind === 'team' && del.length && (await members(env)).some(m => !m.deleted && del.includes(m.team_id))) throw new Fail('in_use');
  const run = [
    env.DB.prepare(`INSERT INTO lists (id, kind, name, ord, updated, base) SELECT json_extract(value, '$.id'), ?1, json_extract(value, '$.name'), json_extract(value, '$.ord'), ?2, COALESCE(json_extract(value, '$.base'), '') FROM json_each(?3) WHERE true
      ON CONFLICT (id) DO UPDATE SET name = excluded.name, ord = excluded.ord, updated = excluded.updated, base = CASE WHEN excluded.base = '' THEN base ELSE excluded.base END WHERE kind = excluded.kind`).bind(kind, at, JSON.stringify(items)),
    env.DB.prepare(`UPDATE lists SET deleted = ?1 WHERE kind = ?2 AND deleted = '' AND id IN (SELECT value FROM json_each(?3))`).bind(at, kind, JSON.stringify(del)),
  ];
  if (kind === 'type') {
    const to = Object.fromEntries(items.map(x => [(old.find(y => y.id === x.id) || x).name, x.name]).filter(([a, b]) => a !== b));   // 예전 시각 → 새 시각
    if (Object.keys(to).length) {
      run.push(env.DB.prepare(`UPDATE member_info SET (t_in, t_out) = (SELECT substr(value, 1, 5), substr(value, 7) FROM json_each(?1) WHERE key = t_in || '~' || t_out) WHERE t_in || '~' || t_out IN (SELECT key FROM json_each(?1))`).bind(JSON.stringify(to)));
      for (const t of L.teams) { const b = t.base && JSON.parse(t.base); if (b && to[b.type]) run.push(env.DB.prepare(`UPDATE lists SET base = ? WHERE id = ?`).bind(JSON.stringify({ ...b, type: to[b.type] }), t.id)); }
    }
  }
  await env.DB.batch([keepRules(env), ...run, keepRules(env)]);
  return {};
}

// ---------- 근무일정표 ----------
// 근무표는 미리 만들어 두지 않는다. 볼 때마다 「멤버에 등록된 값(work_rules) + 사람이 고친 날(work_entries)」로 셈한다 — 여는 것만으로는 아무것도 저장하지 않음
//   work_rules   한 줄 = 그 날(day)부터 쓰는 값. id = 멤버 (출퇴근 · 요일 · 공휴일 근무) 또는 'pos' (저절로 들어갈 구분 = 목록의 맨 위). 값을 바꾸면 오늘 날짜로 한 줄이 늘어, 지난 날은 그때의 값으로 남는다. t_in 이 비면 그 날부터 멤버가 아니던 동안 (memberRestore 가 적음)
//   work_entries 한 줄 = 사람이 고친 하루. pos_id 가 비면 휴무 · leave = 휴가 종류 (구분은 그대로 남아 휴가를 없애면 다시 근무) · auto = 1 이면 이 줄을 쓰지 않고 등록된 대로 · extra = 퇴근 시각 뒤의 초과 근무(분) · memo = 사유
const LEAVES = ['연차', '오전 반차', '오후 반차', '반반차', '대체 휴무', '병가', '경조 휴가', '출장', '기타'], RESTS = ['연차', '대체 휴무', '병가', '경조 휴가'];   // RESTS = 하루를 쉬는 것
const HOLIDAYS = { '01-01': '신정', '03-01': '삼일절', '05-05': '어린이날', '06-06': '현충일', '08-15': '광복절', '10-03': '개천절', '10-09': '한글날', '12-25': '성탄절' };   // 날짜가 해마다 같은 것만 · 나머지는 화면에서 날짜를 눌러 적음
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);   // 한국 날짜
const dow = d => new Date(d + 'T00:00:00Z').getUTCDay();
const dayText = d => `${+d.slice(5, 7)}/${+d.slice(8)}(${'일월화수목금토'[dow(d)]})`;
const korDay = iso => (iso ? new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(0, 10) : '');
// 등록된 값이 마지막 이력과 다른 멤버 · 맨 위 구분만 이력에 적음. 이력이 없던 멤버는 추가한 날부터. 값을 바꾸는 동작의 앞(예전 값)과 뒤(새 값)에 함께 돌린다
const keepRules = env => env.DB.prepare(`INSERT INTO work_rules (id, day, t_in, t_out, days, hol_work, pos_id)
  SELECT c.id, CASE WHEN r.id IS NULL THEN c.start ELSE ?1 END, c.t_in, c.t_out, c.days, c.hol_work, c.pos_id FROM (
    SELECT m.id AS id, COALESCE(date(m.added, '+9 hours'), ?1) AS start, COALESCE(NULLIF(i.t_in, ''), '08:00') AS t_in, COALESCE(NULLIF(i.t_out, ''), '18:00') AS t_out, COALESCE(i.days, '') AS days, COALESCE(i.hol_work, 0) AS hol_work, '' AS pos_id
      FROM members m LEFT JOIN member_info i ON i.member_id = m.id
    UNION ALL SELECT 'pos', '', '', '', '', 0, COALESCE((SELECT id FROM lists WHERE kind = 'pos' AND deleted = '' ORDER BY ord, rowid LIMIT 1), '')
  ) c LEFT JOIN work_rules r ON r.id = c.id AND r.day = (SELECT MAX(x.day) FROM work_rules x WHERE x.id = c.id)
  WHERE r.id IS NULL OR r.t_in <> c.t_in OR r.t_out <> c.t_out OR r.days <> c.days OR r.hol_work <> c.hol_work OR r.pos_id <> c.pos_id
  ON CONFLICT (id, day) DO UPDATE SET t_in = excluded.t_in, t_out = excluded.t_out, days = excluded.days, hol_work = excluded.hol_work, pos_id = excluded.pos_id`).bind(today());
// 예전에 「만들기 · 채우기」로 저장된 칸 가리기 (오늘부터의 날만): 채우기는 여러 칸이 같은 일시(updated)를 갖고, 사람이 고친 것은 한 번에 많아야 4칸
//   그런 칸 가운데 휴가가 없고 맨 위 구분이나 휴무인 것만 등록된 대로 따르게 함. 가릴 수 없는 칸과 지난 날은 저장된 값 그대로. 줄은 지우지 않음
const markAuto = env => env.DB.prepare(`UPDATE work_entries SET auto = 1 WHERE day >= ? AND leave = '' AND (pos_id = '' OR pos_id = (SELECT id FROM lists WHERE kind = 'pos' AND deleted = '' ORDER BY ord, rowid LIMIT 1))
  AND updated IN (SELECT updated FROM work_entries GROUP BY updated HAVING count(*) > 4 UNION SELECT made FROM work_months)`).bind(today());
const cleanYm = v => { const y = text(v); if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(y)) throw new Fail('bad_day'); return y; };
const span = (a, b) => { const out = []; for (let t = Date.parse(a); t <= Date.parse(b); t += 864e5) out.push(new Date(t).toISOString().slice(0, 10)); return out; };
const log = (env, ctx, ym, what, reason) => env.DB.prepare(`INSERT INTO work_log (id, ym, at, who, what, reason) VALUES (?, ?, ?, ?, ?, ?)`).bind(random(8), ym, now(), ctx.me.name, what.slice(0, 500), reason);
const cleanReason = v => text(v).trim().slice(0, 100);

// from ~ to 의 근무표를 셈함 (읽기만). 칸 = { day, member_id, pos_id, t_in, t_out, leave, updated, auto, base }
//   근무 요일을 하나도 고르지 않은 동안은 칸이 없음 (휴무 줄에도 안 나옴). 사람이 고친 칸만 보임
//   auto = 1 등록된 대로 (updated 는 빈칸) · 0 사람이 고침      base = 그날 등록된 시각 「08:00~18:00」 (비면 등록되기 전이라 되돌릴 값이 없음) · plan = 1 등록된 대로면 일하는 날
//   terms = 멤버마다 마지막 날(to)에 쓰는 등록 값 (엑셀의 「주6일 · 근무 요일」)
async function board(env, from, to) {
  const q = (sql, ...a) => env.DB.prepare(sql).bind(...a);
  const [M, R, P, W, E] = (await env.DB.batch([q(`SELECT x.*, m.added FROM (${MEMBER_ROW}) x JOIN members m ON m.id = x.id ORDER BY x.name, x.id`), q(`SELECT * FROM work_rules ORDER BY day`), q(`SELECT id FROM lists WHERE kind = 'pos' AND deleted = '' ORDER BY ord, rowid LIMIT 1`),
    q(`SELECT day, label, hol FROM work_days WHERE day BETWEEN ? AND ?`, from, to), q(`SELECT day, member_id, pos_id, t_in, t_out, leave, updated, extra, memo FROM work_entries WHERE day BETWEEN ? AND ? AND auto <> 1`, from, to)])).map(r => r.results);
  const rules = new Map(), info = new Map(W.map(x => [x.day, x])), hand = new Map(E.map(e => [e.day + e.member_id, e])), entries = [], terms = [], days = span(from, to);
  for (const r of R) { if (!rules.has(r.id)) rules.set(r.id, []); rules.get(r.id).push(r); }
  const at = (L, d) => { let v = null; for (const r of L) { if (r.day > d) break; v = r; } return v; };
  for (const d of days) if (!info.has(d) && HOLIDAYS[d.slice(5)]) info.set(d, { day: d, label: HOLIDAYS[d.slice(5)], hol: 1 });
  const top = rules.get('pos') || [{ day: '', pos_id: P.length ? P[0].id : '' }];
  for (const m of M) {
    const L = rules.get(m.id) || [{ day: korDay(m.added) || today(), t_in: m.t_in || '08:00', t_out: m.t_out || '18:00', days: m.days, hol_work: m.hol_work }], end = korDay(m.deleted), z = at(L, to);
    { const { t_in, t_out, days: wd, hol_work } = z && z.t_in ? z : m; terms.push({ member_id: m.id, t_in, t_out, days: wd, hol_work }); }
    for (const d of days) {
      const r = !end || d < end ? at(L, d) : null; if (r && !r.t_in) continue;   // 뺐다가 되살린 멤버가 빠져 있던 동안
      const h = hand.get(d + m.id), base = r ? `${r.t_in}~${r.t_out}` : '', plan = r && r.days.includes(String(dow(d))) && (r.hol_work || !(info.get(d) || {}).hol) ? 1 : 0;
      if (h) entries.push({ ...h, auto: 0, base, plan });
      else if (r && r.days) entries.push({ day: d, member_id: m.id, pos_id: plan ? (at(top, d) || top[0]).pos_id : '', t_in: r.t_in, t_out: r.t_out, leave: '', updated: '', extra: 0, memo: '', auto: 1, base, plan });
    }
  }
  return { members: M.map(({ added, ...m }) => m), days: [...info.values()], entries, terms };
}
async function workGet(env, req) {
  const from = cleanDay(req.from), to = cleanDay(req.to); if (from > to || Date.parse(to) - Date.parse(from) > 62 * 864e5) throw new Fail('bad_day');
  const [L, B] = await Promise.all([lists(env), board(env, from, to)]);
  return { today: today(), leaves: LEAVES, ...L, ...B, months: [...new Set(span(from, to).map(d => d.slice(0, 7)))].map(ym => ({ ym, fixed: '' })) };   // months = 예전 화면(만들기 · 확정이 있던)이 늘 표를 보이게
}
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), long = n => [n >= 60 && `${Math.floor(n / 60)}시간`, n % 60 && `${n % 60}분`].filter(Boolean).join(' ');
const say = (L, o) => (o.pos_id || o.leave ? [(L.find(p => p.id === o.pos_id) || {}).name, o.leave, `${o.t_in}~${o.t_out}`, o.extra && `초과 ${long(o.extra)}`].filter(Boolean).join(' ') : '휴무') + (o.memo ? ` (${o.memo})` : '');
// 칸 고치기: items = [{day, member_id, pos_id, t_in, t_out, leave, extra, memo, updated(화면이 본 값)}] — 끌어 옮기기는 두 칸을 한 번에. 바뀐 것이 없는 칸은 저장하지 않음 (등록된 대로 남음)
async function workSet(env, req, ctx) {
  const reason = cleanReason(req.reason); if (!Array.isArray(req.items) || !req.items.length || req.items.length > 4) throw new Fail('bad_request');
  const items = req.items.map(x => ({ day: cleanDay(x && x.day), member_id: text(x.member_id), pos_id: text(x.pos_id), t_in: cleanTime(x.t_in), t_out: cleanTime(x.t_out), leave: text(x.leave), extra: x.extra, memo: x.memo, updated: text(x.updated) }));
  if (new Set(items.map(x => x.day + x.member_id)).size !== items.length) throw new Fail('bad_request');
  const L = (await lists(env)).pos, at = now(), out = [], logs = {}, seen = new Map();
  for (const x of items) {
    if (x.t_in >= x.t_out) throw new Fail('bad_time');
    if (x.leave && !LEAVES.includes(x.leave)) throw new Fail('bad_request');
    if (!seen.has(x.day)) seen.set(x.day, await board(env, x.day, x.day));
    const B = seen.get(x.day), m = B.members.find(y => y.id === x.member_id && !y.deleted), old = B.entries.find(e => e.member_id === x.member_id); if (!m) throw new Fail('no_member');
    if (!old) throw new Fail('no_cell');
    if (old.updated !== x.updated) throw new Fail('changed');
    x.extra = x.extra === undefined ? old.extra : x.extra; x.memo = x.memo === undefined ? old.memo : cleanReason(x.memo);   // 예전 화면은 보내지 않음 → 그대로 둠
    if (!Number.isInteger(x.extra) || x.extra < 0) throw new Fail('bad_request');
    if (!x.pos_id || RESTS.includes(x.leave)) x.extra = 0;   // 쉬는 날에는 초과가 없음
    if (mins(x.t_out) + x.extra >= 1440) throw new Fail('bad_time');
    if (x.pos_id && x.pos_id !== old.pos_id && !L.some(p => p.id === x.pos_id && !p.deleted)) throw new Fail('gone');
    if (['pos_id', 't_in', 't_out', 'leave', 'extra', 'memo'].every(k => x[k] === old[k])) continue;
    const a = say(L, old), b = say(L, x), ym = x.day.slice(0, 7);
    if (a !== b) (logs[ym] = logs[ym] || []).push(`${dayText(x.day)} ${m.name} : ${a} → ${b}`);
    out.push(env.DB.prepare(`INSERT INTO work_entries (day, member_id, pos_id, t_in, t_out, leave, updated, auto, extra, memo) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?9)
      ON CONFLICT (day, member_id) DO UPDATE SET pos_id = ?3, t_in = ?4, t_out = ?5, leave = ?6, updated = ?7, auto = 0, extra = ?8, memo = ?9`).bind(x.day, x.member_id, x.pos_id, x.t_in, x.t_out, x.leave, at, x.extra, x.memo));
  }
  for (const ym in logs) out.push(log(env, ctx, ym, logs[ym].join(' / '), reason));
  if (out.length) await env.DB.batch(out);
  return {};
}
// 고친 칸을 등록된 대로 되돌림. 줄은 지우지 않고 auto = 1 로
async function workAuto(env, req, ctx) {
  const day = cleanDay(req.day), id = text(req.member_id), L = (await lists(env)).pos, B = await board(env, day, day), m = B.members.find(y => y.id === id && !y.deleted), old = B.entries.find(e => e.member_id === id);
  if (!m) throw new Fail('no_member');
  if (!old || !old.base) throw new Fail('no_cell');
  if (old.updated !== text(req.updated)) throw new Fail('changed');
  if (old.auto) return {};
  const r = await env.DB.prepare(`UPDATE work_entries SET auto = 1 WHERE day = ? AND member_id = ? AND updated = ? AND auto <> 1`).bind(day, id, old.updated).run(); if (!r.meta.changes) throw new Fail('changed');
  const e = (await board(env, day, day)).entries.find(x => x.member_id === id);
  await log(env, ctx, day.slice(0, 7), `${dayText(day)} ${m.name} : ${say(L, old)} → 등록된 대로 (${e ? say(L, e) : '근무 요일 없음'})`, '').run();
  return {};
}
// 날 이름 · 공휴일. 등록된 대로인 칸은 저절로 따라 바뀌고, 사람이 고친 칸은 그대로
async function workDay(env, req, ctx) {
  const day = cleanDay(req.day), label = text(req.label).trim().slice(0, 20), hol = req.hol ? 1 : 0;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO work_days (day, label, hol, updated) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (day) DO UPDATE SET label = ?2, hol = ?3, updated = ?4`).bind(day, label, hol, now()),
    log(env, ctx, day.slice(0, 7), `${dayText(day)} 날 이름 : ${label || '없음'}${hol ? ' · 공휴일' : ''}`, cleanReason(req.reason))]);
  return {};
}
const nothing = async () => ({});   // 예전 화면에 남아 있는 「만들기 · 채우기(workFill)」 · 「확정(workFix)」: 받기만 하고 아무것도 하지 않음
const workLog = async (env, req) => ({ log: await all(env, `SELECT at, who, what, reason FROM work_log WHERE ym = ? ORDER BY at DESC LIMIT 300`, cleanYm(req.ym)) });

// ---------- 나의 할일 ----------
// 할 일(todos) 한 줄을 담당(todo_people) 여러 명이 함께 봄. 내가 담당이거나 내가 만든 것만 주고 고칠 수 있음
//   due    = 마감일 (비면 없음). 반복이 있으면 「이 날부터」
//   repeat = '' · 'd' 매일 · 'w135' 매주 월수금 · 'm31' 매달 31일 (없는 날은 그달 마지막 날)
//   완료(todo_done) 한 줄 = 끝낸 하루. day = 반복은 그 날짜 · 아니면 빈칸. 되돌리면 undone 에 일시 (줄은 남음)
//   세부 할 일(todo_subs)의 done = 체크한 날짜. 반복은 날짜가 넘어가면 저절로 풀림 · 반복이 아니면 'x'
//   구분(todo_lists)과 끈 순서(todo_people 의 list_id · ord)는 사람마다 따로
const DAY = 864e5, dayNo = d => Math.round(Date.parse(d) / DAY), noDay = n => new Date(n * DAY).toISOString().slice(0, 10), LOOK = 400;   // LOOK = 못 한 지난 날을 거슬러 찾는 날 수
const cleanRepeat = v => { const r = text(v); if (r === '' || r === 'd') return r; if (/^w[0-6]+$/.test(r)) return 'w' + cleanDays(r.slice(1)); if (/^m([1-9]|[12]\d|3[01])$/.test(r)) return r; throw new Fail('bad_request'); };
const cleanTodo = v => { const s = text(v).replace(/\s+/g, ' ').trim(); if (!s || s.length > 200) throw new Fail('bad_todo'); return s; };
const cleanMemo = v => { const s = text(v).replace(/\r\n/g, '\n').trim(); if (s.length > 5000) throw new Fail('bad_memo'); return s; };
// 반복하는 날들을 a 부터 b 까지 (날 번호로)
function turns(repeat, a, b) {
  const out = []; if (a > b) return out;
  if (repeat[0] === 'm') { const want = +repeat.slice(1), t = new Date(a * DAY); for (let y = t.getUTCFullYear(), m = t.getUTCMonth(); ; m++) { const n = Date.UTC(y, m, Math.min(want, new Date(Date.UTC(y, m + 1, 0)).getUTCDate())) / DAY; if (n > b) return out; if (n >= a) out.push(n); } }
  for (let n = a; n <= b; n++) if (repeat === 'd' || repeat.includes(String((n + 4) % 7))) out.push(n);   // 1970-01-01 = 목요일(4)
  return out;
}
// 지금 보일 날: 오늘 할 날이고 아직 안 했으면 오늘 · 아니면 가장 이른 못 한 지난 날 · 없으면 다음 날. more = 그 밖에 못 한 지난 날 수
function current(repeat, due, done) {
  const t = dayNo(today()), start = dayNo(due), past = turns(repeat, Math.max(start, t - LOOK), t).filter(n => !done.has(noDay(n)));
  if (past.length) { const now = past[past.length - 1] === t ? t : past[0]; return { day: noDay(now), more: past.length - 1 }; }
  return { day: noDay(turns(repeat, Math.max(start, t + 1), Math.max(start, t + 1) + LOOK).find(n => !done.has(noDay(n))) ?? t), more: 0 };
}
const MINE = `(t.made_by = ?1 OR EXISTS (SELECT 1 FROM todo_people p WHERE p.todo_id = t.id AND p.member_id = ?1 AND p.deleted = ''))`;
const mine = async (env, ctx, id, gone) => { const t = await env.DB.prepare(`SELECT t.* FROM todos t WHERE t.id = ?2 AND t.deleted ${gone ? '<>' : '='} '' AND ${MINE}`).bind(ctx.me.id, text(id)).first(); if (!t) throw new Fail('no_todo'); return t; };

async function todoGet(env, req, ctx) {
  const me = ctx.me.id, t0 = new Date(Date.parse(today()) - 9 * 3600e3).toISOString();   // 한국의 오늘 0시
  const T = `FROM todos t WHERE t.deleted = '' AND ${MINE} AND (t.repeat <> '' OR t.id = ?3 OR NOT EXISTS (SELECT 1 FROM todo_done d WHERE d.todo_id = t.id AND d.day = '' AND d.undone = '' AND d.at < ?2))`;   // 어제까지 끝낸 것은 빼고
  const q = sql => env.DB.prepare(sql).bind(me, t0, text(req.open)), IN = `IN (SELECT t.id ${T})`;
  const [L, P, S, D, G, M] = (await env.DB.batch([q(`SELECT t.* ${T} ORDER BY t.made DESC, t.rowid DESC`), q(`SELECT todo_id, member_id, list_id, ord FROM todo_people WHERE deleted = '' AND todo_id ${IN} ORDER BY added, rowid`), q(`SELECT id, todo_id, name, done, done_by FROM todo_subs WHERE deleted = '' AND todo_id ${IN} ORDER BY made, rowid`),
    q(`SELECT id, todo_id, day, at, who FROM todo_done WHERE undone = '' AND todo_id ${IN} ORDER BY at DESC`), env.DB.prepare(`SELECT id, name FROM todo_lists WHERE member_id = ? AND deleted = '' ORDER BY ord, rowid`).bind(me), env.DB.prepare(`SELECT id, name, deleted FROM members ORDER BY name, id`)])).map(r => r.results);
  const group = (A, k) => { const m = new Map(); for (const x of A) { if (!m.has(x[k])) m.set(x[k], []); m.get(x[k]).push(x); } return id => m.get(id) || []; }, people = group(P, 'todo_id'), subs = group(S, 'todo_id'), dones = group(D, 'todo_id');
  const todos = [], done = [];
  for (const t of L) {
    const pp = people(t.id), my = pp.find(p => p.member_id === me), dd = dones(t.id), end = !t.repeat && dd.find(d => d.day === '');
    const cur = t.repeat ? current(t.repeat, t.due, new Set(dd.map(d => d.day))) : { day: t.due, more: 0 }, key = t.repeat ? cur.day : 'x';
    const o = { id: t.id, name: t.name, memo: t.memo, due: t.due, repeat: t.repeat, day: cur.day, more: cur.more, made_by: t.made_by, people: pp.map(p => p.member_id), mine: !!my, list: my && G.some(g => g.id === my.list_id) ? my.list_id : '', ord: my ? my.ord : 0, subs: subs(t.id).map(s => ({ id: s.id, name: s.name, done: s.done === key, who: s.done === key ? s.done_by : '' })) };
    if (!end) todos.push(o);
    for (const d of dd) if (d.at >= t0 || (end && t.id === req.open)) done.push({ id: d.id, todo: t.id, name: t.name, day: d.day, at: d.at, who: d.who });
  }
  return { today: today(), me, todos, done: done.sort((a, b) => (a.at < b.at ? 1 : -1)), lists: G, members: M.filter(m => !m.deleted || P.some(p => p.member_id === m.id) || L.some(t => t.made_by === m.id)) };
}
const liveMembers = async (env, ids) => { const L = [...new Set((Array.isArray(ids) ? ids : []).map(text))]; if (L.length > 90) throw new Fail('bad_request'); if (L.length && (await all(env, `SELECT id FROM members WHERE deleted = '' AND id IN (SELECT value FROM json_each(?))`, JSON.stringify(L))).length !== L.length) throw new Fail('no_member'); return L; };
const joinTodo = (env, id, ids, at, list, me) => env.DB.prepare(`INSERT INTO todo_people (todo_id, member_id, list_id, added) SELECT ?1, value, CASE WHEN value = ?4 THEN ?5 ELSE '' END, ?3 FROM json_each(?2) WHERE true ON CONFLICT (todo_id, member_id) DO UPDATE SET deleted = '' WHERE deleted <> ''`).bind(id, JSON.stringify(ids), at, me || '', list || '');
async function todoAdd(env, req, ctx) {
  const id = random(8), at = now(), ids = await liveMembers(env, req.people), name = cleanTodo(req.name), due = req.due ? cleanDay(req.due) : ''; if (!ids.length) throw new Fail('need_person');
  await env.DB.batch([env.DB.prepare(`INSERT INTO todos (id, name, due, made, made_by, updated) VALUES (?1, ?2, ?3, ?4, ?5, ?4)`).bind(id, name, due, at, ctx.me.id), joinTodo(env, id, ids, at, text(req.list), ctx.me.id)]);
}
// 칸 고치기: set = 새 값 · was = 화면이 보던 값. 그 사이 다른 사람이 같은 칸을 고쳤으면 쓰지 않고 changed (다른 칸은 서로 상관없음)
const TODO_CELLS = { name: cleanTodo, memo: cleanMemo, due: v => (v ? cleanDay(v) : ''), repeat: cleanRepeat };
async function todoSet(env, req, ctx) {
  const t = await mine(env, ctx, req.id), set = req.set && typeof req.set === 'object' ? req.set : {}, was = req.was && typeof req.was === 'object' ? req.was : {}, keys = Object.keys(set); if (!keys.length || keys.some(k => !own(TODO_CELLS, k))) throw new Fail('bad_request');
  const v = Object.fromEntries(keys.map(k => [k, TODO_CELLS[k](set[k])])), end = v.repeat ?? t.repeat, at = now();
  if (end && !(v.due ?? t.due)) throw new Fail('need_day');
  const run = [env.DB.prepare(`UPDATE todos SET ${keys.map(k => `${k} = ?`).join(', ')}, updated = ? WHERE id = ? AND deleted = '' AND ${keys.map(k => `${k} = ?`).join(' AND ')}`).bind(...keys.map(k => v[k]), at, t.id, ...keys.map(k => text(was[k])))];
  if ('due' in v) run.push(env.DB.prepare(`UPDATE todo_people SET ord = 0 WHERE todo_id = ?1 AND EXISTS (SELECT 1 FROM todos WHERE id = ?1 AND updated = ?2)`).bind(t.id, at));   // 날짜가 바뀌면 그 날의 맨 위로
  if (!(await env.DB.batch(run))[0].meta.changes) throw new Fail('changed');
}
// 담당 더하고 빼기: 더할 사람 · 뺄 사람만 보내므로 두 사람이 함께 고쳐도 서로 지우지 않음. 한 명은 남아야 함
async function todoPeople(env, req, ctx) {
  const t = await mine(env, ctx, req.id), add = await liveMembers(env, req.add), del = JSON.stringify((Array.isArray(req.del) ? req.del : []).map(text).slice(0, 90)), run = [];
  if (add.length) run.push(joinTodo(env, t.id, add, now()));
  run.push(env.DB.prepare(`UPDATE todo_people SET deleted = ?1 WHERE todo_id = ?2 AND deleted = '' AND member_id IN (SELECT value FROM json_each(?3)) AND EXISTS (SELECT 1 FROM todo_people x WHERE x.todo_id = ?2 AND x.deleted = '' AND x.member_id NOT IN (SELECT value FROM json_each(?3)))`).bind(now(), t.id, del));
  const r = await env.DB.batch(run); if (del !== '[]' && !r[r.length - 1].meta.changes && (await env.DB.prepare(`SELECT 1 AS x FROM todo_people WHERE todo_id = ? AND deleted = '' AND member_id IN (SELECT value FROM json_each(?))`).bind(t.id, del).first())) throw new Fail('need_person');
}
// 끝내기: day = 화면에 보이던 날 (반복이 아니면 빈칸). 두 사람이 함께 눌러도 한 줄
async function todoDone(env, req, ctx) {
  const t = await mine(env, ctx, req.id), day = req.day ? cleanDay(req.day) : ''; if (!t.repeat !== !day) throw new Fail('changed');
  if (day && (day < t.due || !turns(t.repeat, dayNo(day), dayNo(day)).length)) throw new Fail('changed');
  await env.DB.prepare(`INSERT OR IGNORE INTO todo_done (id, todo_id, day, at, by_id, who) VALUES (?, ?, ?, ?, ?, ?)`).bind(random(8), t.id, day, now(), ctx.me.id, ctx.me.name).run();
}
async function todoUndo(env, req, ctx) {
  const d = await env.DB.prepare(`SELECT todo_id FROM todo_done WHERE id = ?`).bind(text(req.id)).first(); await mine(env, ctx, d && d.todo_id);
  await env.DB.prepare(`UPDATE todo_done SET undone = ? WHERE id = ? AND undone = ''`).bind(now(), text(req.id)).run();
}
// 반복에서 못 한 지난 날을 모두 넘김: 「이 날부터」 를 오늘로. 끝낸 기록은 그대로
async function todoSkip(env, req, ctx) { const t = await mine(env, ctx, req.id); if (t.repeat && t.due < today()) await env.DB.prepare(`UPDATE todos SET due = ?, updated = ? WHERE id = ? AND due = ?`).bind(today(), now(), t.id, t.due).run(); }
async function todoDel(env, req, ctx) { const t = await mine(env, ctx, req.id); await env.DB.prepare(`UPDATE todos SET deleted = ?, deleted_by = ? WHERE id = ? AND deleted = ''`).bind(now(), ctx.me.name, t.id).run(); }
async function todoRestore(env, req, ctx) { const t = await mine(env, ctx, req.id, true); await env.DB.prepare(`UPDATE todos SET deleted = '', deleted_by = '', updated = ? WHERE id = ?`).bind(now(), t.id).run(); }
const todoTrash = async (env, req, ctx) => ({ trash: await all(env, `SELECT t.id, t.name, t.due, t.deleted, t.deleted_by FROM todos t WHERE t.deleted <> '' AND ${MINE} ORDER BY t.deleted DESC LIMIT 200`, ctx.me.id) });
// 세부 할 일: name 만 = 더하기 · id + name = 이름 고치기(was 와 견줌) · id + on = 체크(day = 보이던 날) · id + del = 빼기
async function todoSub(env, req, ctx) {
  const t = await mine(env, ctx, req.todo), id = text(req.id), at = now(), q = (sql, ...a) => env.DB.prepare(sql).bind(...a).run(); let r;
  if (!id) {
    if ((await env.DB.prepare(`SELECT count(*) AS n FROM todo_subs WHERE todo_id = ? AND deleted = ''`).bind(t.id).first()).n >= 100) throw new Fail('bad_request');
    r = await q(`INSERT INTO todo_subs (id, todo_id, name, made) VALUES (?, ?, ?, ?)`, random(8), t.id, cleanTodo(req.name), at);
  } else if (req.del) r = await q(`UPDATE todo_subs SET deleted = ? WHERE id = ? AND todo_id = ?`, at, id, t.id);
  else if (req.name !== undefined) r = await q(`UPDATE todo_subs SET name = ? WHERE id = ? AND todo_id = ? AND deleted = '' AND name = ?`, cleanTodo(req.name), id, t.id, text(req.was));
  else { const day = t.repeat ? cleanDay(req.day) : 'x'; r = await q(`UPDATE todo_subs SET done = ?, done_by = ? WHERE id = ? AND todo_id = ? AND deleted = ''`, req.on ? day : '', req.on ? ctx.me.name : '', id, t.id); }
  if (!r.meta.changes) throw new Fail('changed');
}
// ---- 나만의 구분 · 순서
async function todoList(env, req, ctx) { const t = await mine(env, ctx, req.id); await env.DB.prepare(`UPDATE todo_people SET list_id = ? WHERE todo_id = ? AND member_id = ?`).bind(text(req.list), t.id, ctx.me.id).run(); }
const todoOrder = async (env, req, ctx) => { if (!Array.isArray(req.ids) || req.ids.length > 1000) throw new Fail('bad_request'); await env.DB.prepare(`UPDATE todo_people SET ord = (SELECT key + 1 FROM json_each(?1) WHERE value = todo_id) WHERE member_id = ?2 AND todo_id IN (SELECT value FROM json_each(?1))`).bind(JSON.stringify([...new Set(req.ids.map(text))]), ctx.me.id).run(); };
async function todoLists(env, req, ctx) {
  if (!Array.isArray(req.items) || !Array.isArray(req.del) || req.items.length > 40 || req.del.length > 40) throw new Fail('bad_request');
  const me = ctx.me.id, at = now(), items = req.items.map((x, i) => ({ id: text(x && x.id) || random(6), name: cleanName(x && x.name), ord: i })), del = JSON.stringify(req.del.map(text)); if (new Set(items.map(x => x.name)).size !== items.length) throw new Fail('same_name');
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO todo_lists (id, member_id, name, ord, updated) SELECT json_extract(value, '$.id'), ?1, json_extract(value, '$.name'), json_extract(value, '$.ord'), ?2 FROM json_each(?3) WHERE true ON CONFLICT (id) DO UPDATE SET name = excluded.name, ord = excluded.ord, updated = excluded.updated WHERE member_id = excluded.member_id`).bind(me, at, JSON.stringify(items)),
    env.DB.prepare(`UPDATE todo_lists SET deleted = ?1 WHERE member_id = ?2 AND deleted = '' AND id IN (SELECT value FROM json_each(?3))`).bind(at, me, del),
    env.DB.prepare(`UPDATE todo_people SET list_id = '' WHERE member_id = ?1 AND list_id IN (SELECT value FROM json_each(?2))`).bind(me, del)]);
}
const staff = ctx => { if (!ctx.me.id) throw new Fail('login'); if (ctx.me.account) throw new Fail('staff_only'); };   // 관리자 계정은 직원이 아니라서 할 일이 없음
// 고친 뒤 새 목록을 함께 돌려줌 (한 번만 다녀오게)
const TODO = Object.fromEntries(Object.entries({ todoAdd, todoSet, todoPeople, todoDone, todoUndo, todoSkip, todoDel, todoRestore, todoSub, todoList, todoOrder, todoLists }).map(([k, fn]) => [k, async (env, req, ctx) => { staff(ctx); await fn(env, req, ctx); return todoGet(env, req, ctx); }]));

// ---------- 백업 · 테스트 DB 로 복사 ----------
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// 읽기만 (관리자). 표 이름이 없으면 표 목록 · 있으면 after 뒤의 줄을 순서대로
async function exportRows(env, req) {
  if (!req.table) return { tables: Object.keys(COPY) };
  const t = text(req.table); if (!own(COPY, t)) throw new Fail('bad_table');
  const limit = Math.min(500, Math.max(1, Number(req.limit) || 500));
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
    await markAuto(env).run();   // 예전 서버에서 온 자료일 때
    const counts = {}; for (const t of names) counts[t] = (await env.DB.prepare(`SELECT count(*) AS n FROM ${t}`).first()).n;
    return { counts };
  }
  const t = text(req.table); if (!own(COPY, t) || !Array.isArray(req.rows)) throw new Fail('bad_table');
  if ((await dbRole(env)) !== 'test') throw new Fail('not_test');
  await env.DB.prepare(`INSERT OR REPLACE INTO ${t} (${COPY[t].join(', ')}) SELECT ${COPY[t].map(c => `COALESCE(json_extract(value, '$.${c}'), '')`).join(', ')} FROM json_each(?)`).bind(JSON.stringify(req.rows)).run();
  return { rows: req.rows.length };
}

// ---------- 동작 목록 ----------
// 새 업무의 동작은 MEMBER(로그인한 사람) 또는 ADMIN(관리자)에 더한다. 여기에 없는 동작은 모두 거절된다
const OPEN = { login, setup, mirror };
const MEMBER = {
  me: async (env, req, ctx) => ({ user: userOf(ctx.me) }),
  workGet, workSet, workAuto, workDay, workLog, workFill: nothing, workFix: nothing,
  todoGet: async (env, req, ctx) => { staff(ctx); return todoGet(env, req, ctx); }, todoTrash: async (env, req, ctx) => { staff(ctx); return todoTrash(env, req, ctx); }, ...TODO,
  logout: async (env, req, ctx) => { await env.DB.prepare(`UPDATE sessions SET ended = ? WHERE hash = ?`).bind(now(), ctx.me.hash).run(); return {}; },
};
const ADMIN = { memberList, memberSave, memberSet, memberDel, memberTrash, memberRestore, listSave, accountGet, accountSave, export: exportRows };

export async function api(req, env, { role, ip = '' }) {
  try {
    if (!req || typeof req !== 'object') throw new Fail('bad_request');
    if (!role) throw new Fail('wrong_server');
    if (!env.DB) throw new Fail('no_db');
    await ensureTables(env);
    const mark = await dbRole(env);
    if (mark && mark !== role) throw new Fail('wrong_db');
    const a = text(req.action), ctx = { role, ip: ip || 'none', me: null };
    if (!LOGIN) {   // 로그인을 쓰지 않는 동안
      if (a === 'mirror') return { ok: true, server: role, ...(await mirror(env, req, ctx)) };
      const go = own(ADMIN, a) ? ADMIN[a] : own(MEMBER, a) && a !== 'me' && a !== 'logout' ? MEMBER[a] : null; if (!go) throw new Fail('bad_action');
      if (!mark) await markDb(env, role).run();
      ctx.me = { id: '', name: '', role: 'admin' };
      return { ok: true, server: role, ...(await go(env, req, ctx)) };
    }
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
