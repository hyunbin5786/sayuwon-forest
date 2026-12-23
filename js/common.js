// 모든 화면이 맨 먼저 읽는 공통 — 어느 사이트인지 · 브라우저 저장소 · 서버 요청 · 로그인 · 왼쪽 메뉴. 화면 조각은 js/ui.js
const FR = (() => {
  const { el, icon, art, error, dialog, acts, redraw } = FR_UI;

  // ---------- 메뉴: 새 화면을 만들면 여기에 한 줄 → 왼쪽 메뉴와 첫 화면에 함께 나옴 (icon 은 js/ui.js 의 ICONS). 나의 할일은 메뉴가 아니라 머리줄의 단추 (js/todo.js) ----------
  const MENU = [
    { name: '근무일정표', href: 'work.html', icon: 'work' },
    { name: '멤버 관리', href: 'members.html', icon: 'members', admin: true },
  ];

  // 로그인: 끄고 켤 때는 cloudflare/worker.js 의 LOGIN 도 함께
  const LOGIN = true;

  // ---------- 어느 사이트인지 ----------
  // 배포 사이트의 주소와 똑같을 때만 배포 서버. 그 밖(테스트 사이트 · 이 컴퓨터)은 모두 테스트 서버
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const MAIN = location.hostname === 'hyunbin5786.github.io' && /^\/sayuwon-forest\/(?!test(\/|$))/.test(location.pathname);
  const SERVER = MAIN ? { role: 'prod', url: 'https://api.forest-sayuwon.workers.dev/' } : { role: 'test', url: 'https://api-test.forest-sayuwon.workers.dev/' };

  // ---------- 브라우저 저장소 ----------
  // 사유원의 다른 사이트와 저장소를 함께 쓰므로 이름 앞에 「forest:사이트:」 를 붙인다. localStorage 를 직접 쓰지 않고 늘 FR.store 로
  const box = site => ({
    get(k) { try { return JSON.parse(localStorage.getItem(`forest:${site}:${k}`)); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(`forest:${site}:${k}`, JSON.stringify(v)); } catch (_) {} },
    del(k) { try { localStorage.removeItem(`forest:${site}:${k}`); } catch (_) {} },
  });
  // 가짜 DB: 이 컴퓨터에서만. 주소 끝에 ?mock=1 켜기 · ?mock=empty 빈 DB 로 새로 · ?mock=0 끄기
  const MOCK = LOCAL && (() => {
    const s = box('local'), q = new URLSearchParams(location.search).get('mock');
    if (q === '0') s.del('mock'); else if (q) s.set('mock', 1);
    return !!s.get('mock');
  })();
  const SITE = MAIN ? 'main' : MOCK ? 'mock' : LOCAL ? 'local' : 'test';
  const LABEL = { main: '', test: '테스트 사이트 · 테스트 DB', local: '내 컴퓨터 · 테스트 DB', mock: '내 컴퓨터 · 가짜 DB' }[SITE];
  const store = box(SITE);

  // ---------- 서버 요청 ----------
  const MESSAGES = {
    bad_login: '이름 또는 연락처가 맞지 않습니다.', bad_pass: '이름 또는 비밀번호가 맞지 않습니다.', weak_pass: '비밀번호는 8자 이상, 글자와 숫자를 섞어 주세요.', diff_pass: '두 비밀번호가 다릅니다.', staff_only: '직원으로 로그인해야 쓸 수 있습니다.', too_many: '틀린 횟수가 많아 잠시 막혔습니다. 15분 뒤에 다시 해 주세요.', login: '다시 로그인해 주세요.',
    no_admin: '아직 관리자가 등록되지 않았습니다.', has_admin: '관리자가 이미 등록되어 있습니다.', bad_key: '등록 열쇠가 맞지 않습니다.', no_setup_key: '서버에 등록 열쇠가 없습니다.',
    bad_name: '이름을 확인해 주세요.', bad_phone: '연락처를 확인해 주세요.', dup: '이름과 연락처가 같은 멤버가 이미 있습니다.', no_member: '이미 빠진 멤버입니다.',
    changed: '그 사이 다른 사람이 고쳤습니다. 다시 열어 주세요.', same_name: '같은 이름이 이미 있습니다.', bad_time: '출근 · 퇴근 시각을 확인해 주세요.', bad_day: '날짜를 확인해 주세요.', need_memo: '사유를 적어 주세요.',
    gone: '구분이 그 사이 없어졌습니다. 다시 열어 주세요.', need_pos: '구분은 하나 이상 있어야 합니다.', need_type: '근무 시간은 하나 이상 있어야 합니다.', in_use: '쓰는 멤버가 있어 뺄 수 없습니다. 먼저 다른 것으로 바꿔 주세요.', no_cell: '그날 근무표에 없는 사람입니다.', bad_todo: '할 일을 200자까지 적어 주세요.', bad_memo: '메모가 너무 깁니다.', no_todo: '이미 빠졌거나 담당이 바뀐 할 일입니다.', need_person: '담당은 한 명 이상이어야 합니다.', need_day: '시작 날짜를 골라 주세요.', need_dow: '요일을 하나 이상 골라 주세요.',
    last_admin: '권한이 관리자인 멤버가 한 명은 있어야 합니다.', admin_phone: '관리자는 연락처가 있어야 합니다.', self: '자기 자신은 멤버에서 빼거나 관리자에서 내릴 수 없습니다.', admin_only: '관리자만 할 수 있습니다.',
    wrong_db: '서버와 DB 연결이 맞지 않아 멈췄습니다. 관리자에게 알려 주세요.', wrong_server: '서버 연결이 맞지 않아 멈췄습니다. 관리자에게 알려 주세요.', no_db: '서버에 DB 가 연결되지 않았습니다.',
    network: '서버에 연결하지 못했습니다.',
  };
  const message = e => MESSAGES[e && e.code] || '처리하지 못했습니다. 잠시 뒤 다시 해 주세요.';
  const fail = code => Object.assign(new Error(code), { code });

  let mock = null;
  const useMock = () => mock || (mock = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'js/mock.js?t=' + Date.now();
    s.onload = () => ok(window.FR_MOCK); s.onerror = () => no(fail('network')); document.head.append(s);
  }));
  async function send(body) {   // body 가 없으면 서버 상태(GET)
    let j;
    try {
      if (MOCK) j = await (await useMock()).send(body);
      else j = await (await fetch(SERVER.url, body ? { method: 'POST', body: JSON.stringify(body) } : {})).json();   // Content-Type 을 붙이지 않아야 사전 확인 요청 없이 바로 감
    } catch (e) { console.warn('서버 요청 실패', e); throw fail('network'); }
    if (j && j.server && j.server !== SERVER.role) throw fail('wrong_server');
    if (!j || !j.ok) throw fail((j && j.error) || 'server');
    return j;
  }
  // 로그인을 붙여 보냄. 로그인이 끝났으면 로그인 화면으로
  async function call(action, data) {
    const l = store.get('login');
    try { return await send({ ...data, action, token: l && l.token }); }
    catch (e) { if (e.code === 'login') { store.del('login'); goHome(); } throw e; }
  }
  const keepLogin = r => store.set('login', { token: r.token });
  const goHome = () => location.replace('index.html');

  // ---------- 화면 조각 ----------
  // 입력 묶음: 보내는 동안 단추를 막고, 안 되면 오류를 그 자리에 보임. 주 단추가 「저장」 이면 처음 값과 다를 때만 노란 점 (칸이 아닌 것도 견주려면 { state: () => 지금 값 })
  function form(attrs, kids, submit, { state } = {}) {
    const err = el('p', { class: 'error', role: 'alert', hidden: true });
    const f = el('form', attrs, kids, err);
    const run = async fn => {
      const w = f.closest('dialog'), at = document.activeElement, b = [...f.querySelectorAll('button'), ...(w ? w.querySelectorAll('.dhead .x') : [])].filter(x => !x.disabled); err.hidden = true; b.forEach(x => { x.disabled = true; });
      try { await fn(); } catch (e) { if (!e.code) console.error(e); err.textContent = message(e); err.hidden = false; } finally { b.forEach(x => { x.disabled = false; }); if (at && at.isConnected && document.activeElement === document.body) at.focus({ preventScroll: true }); }
    };
    f.addEventListener('submit', e => { e.preventDefault(); run(async () => { await submit(); if (dot) { first = now(); look(); } }); });
    const dot = f.querySelector('.acts .dot'), now = state || (() => JSON.stringify([...f.querySelectorAll('input,select,textarea,.people')].filter(n => !n.closest('[hidden],.pop')).map(n => (n.now ? n.now() : /^(checkbox|radio)$/.test(n.type) ? n.checked : n.value))));
    let first = dot && now(); const look = () => { dot.hidden = now() === first; };
    if (dot) { for (const t of ['input', 'change', 'pick', 'focusout', 'keyup']) f.addEventListener(t, look); new MutationObserver(look).observe(f, { childList: true, subtree: true }); }   // 줄을 더하고 빼고 옮긴 것도
    f.run = run;
    const acts = f.querySelector('.acts'); if (acts) acts.before(err);
    return f;
  }
  // 확인 창: confirm('○○ 멤버를 뺄까요?', '빼기', 할 일, { warn: true, text: '덧붙일 말' })
  function confirm(title, label, fn, { warn, text } = {}) { const d = dialog(title, form(null, [text && el('p', { class: 'ask' }, text), acts(label, { warn })], async () => { await fn(); d.close(); })); return d; }

  // 이름 목록 고치는 창 (더하기 · 이름 · 끌어서 순서 · 빼기): listEdit('구분', [{ id, name }], (새 목록, 뺀 id 들) => 저장, 줄 만드는 법)
  function listEdit(title, items, save, { make, sort = true } = {}) {
    const del = [], rows = new Map(), list = el('div', { class: 'names' });
    make = make || (x => { const i = el('input', { required: true, maxlength: 30, autocomplete: 'off', 'aria-label': `${title} 이름`, value: x ? x.name : '' }); return { nodes: i, first: i, read: () => i.value }; });
    const add = x => {
      const m = make(x), r = el('div', { class: 'name' }, sort && FR_UI.grip(`${title} 순서`), m.nodes, FR_UI.iconBtn('bin', `${title} 빼기`, () => { if (x) del.push(x.id); rows.delete(r); r.remove(); }));
      rows.set(r, () => ({ id: x ? x.id : '', name: m.read() })); list.append(r); return m.first;
    };
    items.forEach(add); if (sort) FR_UI.sortable(list);
    const read = () => [...list.children].map(r => rows.get(r)());
    const d = dialog(title, form(null, [list, FR_UI.btn([icon('plus'), title], () => add(null).focus(), 'wide'), acts('저장')], async () => { await save(read(), del); d.close(); }, { state: () => JSON.stringify(read()) }));
  }

  // 이름 하나를 그 자리에서 더하기: addName(누른 단추나 칸, '새 구분', async 이름 => 더함). 칸 아래에 이름 칸이 뜸 · Enter 나 「추가」. 안 되면 까닭을 그 아래에 보이고 적은 글자는 그대로
  let naming = null;
  function addName(anchor, label, save) {
    if (naming && naming.anchor === anchor) return naming.input.focus();
    let wait = false; const err = el('p', { class: 'error', role: 'alert', hidden: true });
    const go = async () => {
      const v = input.value.trim(); if (!v) return input.focus(); if (wait) return; wait = true; err.hidden = true;
      try { await save(v); const mine = box.contains(document.activeElement) || document.activeElement === document.body; close(); if (mine) anchor.focus({ preventScroll: true }); }
      catch (e) { if (!e.code) console.error(e); err.textContent = message(e); err.hidden = false; if (box.isConnected) input.focus(); else FR_UI.toast(message(e)); }
      finally { wait = false; }
    };
    const input = el('input', { maxlength: 30, autocomplete: 'off', enterkeyhint: 'done', placeholder: label, 'aria-label': `${label} 이름`, onkeydown: e => { if (e.key !== 'Enter') return; e.preventDefault(); if (!e.isComposing) go(); } });
    const box = el('div', { class: 'namepop' }, input, FR_UI.btn('추가', go), err), me = { anchor, input };
    const close = FR_UI.pop(anchor, box, () => { if (naming === me) naming = null; }); naming = me; input.focus({ preventScroll: true });
  }
  // 목록에서 하나 고르기 · 맨 아래에서 새로 만들기: pickNew('구분', '구분 없음', 고른 id => …, async 이름 => 새 id) → .put([{ id, name }], 지금 id) · .read()
  function pickNew(label, none, onchange, make) {
    let cur = '', last = ''; const NEW = '+';
    const set = v => { s.value = v; if (s.selectedIndex < 0) s.value = ''; cur = s.value; s.classList.toggle('none', !cur); };
    const s = el('select', { 'aria-label': label, onchange: () => {
      if (s.value !== NEW) { set(s.value); return onchange(cur); }
      s.value = cur; addName(s, `새 ${label}`, async name => { const id = await make(name); set(id); await onchange(id); });
    } });
    s.put = (L, v) => { const k = JSON.stringify(L.map(x => [x.id, x.name])); if (k !== last) { last = k; s.replaceChildren(el('option', { value: '' }, none), ...L.map(x => el('option', { value: x.id }, x.name)), el('option', { value: NEW }, `+ 새 ${label}`)); } set(v); };
    s.read = () => cur; return s;
  }

  // 삭제된 것을 보고 되살리는 창: trashList('삭제된 할 일', [{ id, name, deleted, deleted_by }], async 한 줄 => 되살림). 안 되면 까닭을 그 자리에 보이고 줄은 그대로. 창 없이 상자만 = trashBox
  function trashBox(title, items, restore) {
    let L = items; const box = el('div'), at = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');
    const back = async x => { const i = L.indexOf(x); await f.run(async () => { await restore(x); L = L.filter(y => y !== x); draw(); FR_UI.toast('되살렸습니다.'); }); if (L.includes(x)) return; const b = box.querySelectorAll('.btn'), n = b[Math.min(i, b.length - 1)] || (f.closest('dialog') || f).querySelector('.dhead .x'); if (n) n.focus({ preventScroll: true }); };
    const draw = () => redraw(box, () => box.replaceChildren(L.length ? FR_UI.list(L.map(x => [el('span', { class: 'what' }, x.name, el('small', { class: 'sub' }, `${at(x.deleted)} ${x.deleted_by} 뺌`)), FR_UI.btn('되살리기', () => back(x))])) : FR_UI.empty(`${title} 없음`)));
    draw(); const f = form(null, [box], () => {}); f.prepend(f.querySelector('.error')); return f;
  }
  const trashList = (title, items, restore) => dialog(title, trashBox(title, items, restore), { big: true });

  // 관리자 계정의 이름 · 비밀번호 칸 (등록 화면과 멤버 관리가 같이 씀): passFields(지금 이름, 비워도 되는지) → { nodes, read() }
  function passFields(cur, keep) {
    const pw = () => el('input', { type: 'password', autocomplete: 'new-password', maxlength: 64, required: !keep });
    const name = el('input', { required: true, maxlength: 30, autocomplete: 'username', value: cur }), a = pw(), b = pw();
    return { nodes: [FR_UI.field('이름', name), FR_UI.field(keep ? '새 비밀번호' : '비밀번호', a), FR_UI.field('비밀번호 한 번 더', b)], read: () => { if (a.value !== b.value) throw fail('diff_pass'); return { name: name.value, pass: a.value }; } };
  }

  // ---------- 뼈대: 왼쪽 메뉴 (휴대폰은 머리줄) · 컴퓨터는 본문 위에 머리줄. 머리줄에는 「나의 할일」 (직원만 · 관리자 계정에는 없음) ----------
  const menuOf = user => MENU.filter(m => !LOGIN || (user && (!m.admin || user.role === 'admin')));
  function shell(user, wait) {   // wait = 로그인을 확인하는 동안: 본문이 나중에 밀리지 않게 머리줄 자리만
    document.querySelectorAll('.site-frame,.site-name,.side,.top').forEach(n => n.remove());
    if (LABEL) { document.body.classList.add('is-test'); document.body.append(el('div', { class: 'site-frame', 'aria-hidden': 'true' }), el('div', { class: 'site-name' }, LABEL)); if (!document.title.startsWith('[')) document.title = `[테스트] ${document.title}`; }
    const my = user && !user.account && window.FR_TODO, file = location.pathname.split('/').pop(), here = !file || file === 'todo.html' ? 'index.html' : file, items = menuOf(user), out = async () => { try { await call('logout'); } catch (_) {} store.del('login'); goHome(); };
    // 메뉴 접기 (컴퓨터에서만 · 이 브라우저가 기억함): 펼친 메뉴는 오른쪽 위 단추로 접고, 접은 메뉴는 나무 그림을 눌러 폄 (어느 것이 보일지는 app.css 의 .folded)
    const setFold = () => document.body.classList.toggle('folded', !!store.get('fold') && items.length > 0);
    const turn = (on, next) => () => { store.set('fold', on); setFold(); next().focus({ preventScroll: true }); };
    const fold = FR_UI.iconBtn('fold', '메뉴 접기', turn(true, () => unfold)); fold.classList.add('fold');
    const unfold = FR_UI.btn(art.logo(), turn(false, () => fold), 'unfold'); unfold.title = '메뉴 펴기'; unfold.setAttribute('aria-label', '메뉴 펴기');
    setFold();
    const bye = FR_UI.btn([icon('out'), el('span', null, '로그아웃')], out, 'out'); bye.title = '로그아웃'; bye.setAttribute('aria-label', '로그아웃');   // 접은 메뉴 · 휴대폰에서는 그림만 보임
    document.body.prepend(el('header', { class: 'side' + (user ? ' has-user' : '') }, el('a', { class: 'brand', href: 'index.html', 'aria-label': '산림생태복원 첫 화면' }, art.logo(), el('span', null, '산림생태복원')),
      items.length > 0 && [unfold, fold],
      items.length > 0 && el('nav', { class: 'nav', 'aria-label': '메뉴' }, [{ name: '첫 화면', href: 'index.html', icon: 'home' }, ...items].map(m => el('a', { href: m.href, title: m.name, 'aria-label': m.name, 'aria-current': m.href === here ? 'page' : null }, icon(m.icon), el('span', null, m.name)))),
      my && my.button(),
      here !== 'index.html' && el('a', { class: 'btn home', href: 'index.html', 'aria-label': '첫 화면' }, icon('home'), el('span', null, '첫 화면')),
      el('div', { class: 'art' }, art.side()),
      user && el('div', { class: 'who' }, el('span', { title: user.name }, user.name), bye)));   // 늘 메뉴의 맨 아래
    document.body.classList.toggle('has-top', !!(my || wait));
    if (my || wait) document.querySelector('.side').after(el('div', { class: 'top' }, my && my.button()));
  }

  // 화면 시작: 로그인을 서버에 확인한 뒤에만 그림. opt.admin = 관리자만 · opt.guest = 로그인하지 않았을 때 그릴 것 (첫 화면만) · opt.test = 배포 사이트에서는 열리지 않음 · opt.open = 로그인 없이 (자료가 없는 견본만)
  async function start(draw, opt = {}) {
    const main = document.getElementById('main');
    if (opt.test && MAIN) return goHome();
    shell(null);
    if (!LOGIN || opt.open) return show(main, null);
    const guest = () => { if (!opt.guest) return goHome(); document.body.classList.add('guest'); return opt.guest(main); };   // guest = 로그인 화면: 컴퓨터에서 왼쪽 메뉴를 숨김
    const l = store.get('login'); if (!l || !l.token) return guest();
    shell(null, true); if (!main.childElementCount) main.replaceChildren(FR_UI.wait());   // 회색 자리 표시: 화면이 그려지거나 오류가 보이면 사라짐
    let user;
    try { user = (await send({ action: 'me', token: l.token })).user; }
    catch (e) {
      if (e.code === 'login' || e.code === 'no_admin') { store.del('login'); shell(null); return guest(); }
      main.replaceChildren(error(message(e))); return;
    }
    if (opt.admin && user.role !== 'admin') return goHome();
    shell(user); if (window.FR_TODO && !user.account) window.FR_TODO.start(user);
    return show(main, user);

    async function show(box, who) { try { await draw(box, who); } catch (e) { if (!e.code) console.error(e); box.replaceChildren(error(message(e))); } }
  }

  return Object.freeze({ ...FR_UI, menuOf, SITE, store, send, call, keepLogin, form, confirm, listEdit, addName, pickNew, trashBox, trashList, passFields, message, start });
})();
