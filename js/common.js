// 모든 화면이 맨 먼저 읽는 공통 — 어느 사이트인지 · 브라우저 저장소 · 서버 요청 · 로그인 · 머리줄 · 창
const FR = (() => {
  // ---------- 메뉴: 새 화면을 만들면 여기에 한 줄 ----------
  const MENU = [
    { name: '근무일정표', href: 'work.html' },
    { name: '멤버 관리', href: 'members.html', admin: true },
  ];

  // 로그인: 아직 쓰지 않음. 켤 때는 cloudflare/worker.js 의 LOGIN 도 함께 true 로
  const LOGIN = false;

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
    bad_login: '이름 또는 연락처가 맞지 않습니다.', too_many: '틀린 횟수가 많아 잠시 막혔습니다. 15분 뒤에 다시 해 주세요.', login: '다시 로그인해 주세요.',
    no_admin: '아직 관리자가 등록되지 않았습니다.', has_admin: '관리자가 이미 등록되어 있습니다.', bad_key: '등록 열쇠가 맞지 않습니다.', no_setup_key: '서버에 등록 열쇠가 없습니다.',
    bad_name: '이름을 확인해 주세요.', bad_phone: '연락처를 확인해 주세요.', dup: '이름과 연락처가 같은 멤버가 이미 있습니다.', no_member: '이미 빠진 멤버입니다.',
    changed: '그 사이 다른 사람이 고쳤습니다. 다시 열어 주세요.', same_name: '같은 이름이 이미 있습니다.', bad_time: '출근 · 퇴근 시각을 확인해 주세요.', bad_day: '날짜를 확인해 주세요.',
    gone: '팀이나 구분이 그 사이 없어졌습니다. 다시 열어 주세요.', need_pos: '구분은 하나 이상 있어야 합니다.', need_type: '근무유형은 하나 이상 있어야 합니다.', in_use: '쓰는 멤버가 있어 뺄 수 없습니다. 먼저 다른 것으로 바꿔 주세요.', no_month: '그 달의 근무표가 없습니다.', need_reason: '확정한 근무표입니다. 사유를 골라 주세요.', self: '자기 자신은 멤버에서 빼거나 관리자에서 내릴 수 없습니다.', admin_only: '관리자만 할 수 있습니다.',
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
  // el('button', { class:'btn', onclick }, '글자', 다른 조각 …) — 글자는 늘 글자로만 들어가 안전함 (innerHTML 을 쓰지 않는다)
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'value') n.value = v; else n.setAttribute(k, v === true ? '' : v); }
    n.append(...kids.flat().filter(x => x != null && x !== false));
    return n;
  }
  const field = (label, input) => el('label', { class: 'field' }, el('span', null, label), input);
  const phoneText = p => { p = String(p || ''); const m = p.match(/^(02|\d{3})(\d{3,4})(\d{4})$/); return m ? m.slice(1).join('-') : p; };

  // 입력 묶음: 보내는 동안 단추를 막고, 안 되면 오류를 그 자리에 보임
  function form(attrs, kids, submit) {
    const err = el('p', { class: 'error', role: 'alert', hidden: true });
    const f = el('form', attrs, kids, err);
    const run = async fn => {
      const b = [...f.querySelectorAll('button')].filter(x => !x.disabled); err.hidden = true; b.forEach(x => { x.disabled = true; });
      try { await fn(); } catch (e) { if (!e.code) console.error(e); err.textContent = message(e); err.hidden = false; } finally { b.forEach(x => { x.disabled = false; }); }
    };
    f.addEventListener('submit', e => { e.preventDefault(); run(submit); });
    f.run = run;
    const acts = f.querySelector('.acts'); if (acts) acts.before(err);
    return f;
  }
  function dialog(...kids) { const d = el('dialog', null, ...kids); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d; }

  // 잠깐 떴다 사라지는 알림
  function toast(text) { document.querySelectorAll('.toast').forEach(n => n.remove()); const n = el('div', { class: 'toast', role: 'status' }, text); document.body.append(n); setTimeout(() => n.remove(), 3500); }

  function top(user) {
    document.querySelectorAll('.site-frame,.site-name,.top').forEach(n => n.remove());
    const parts = [];
    if (LABEL) { document.body.append(el('div', { class: 'site-frame', 'aria-hidden': 'true' }), el('div', { class: 'site-name' }, LABEL)); if (!document.title.startsWith('[')) document.title = `[테스트] ${document.title}`; }
    parts.push(el('header', { class: 'top' }, el('div', { class: 'top-in' }, el('a', { class: 'top-name', href: 'index.html' }, '산림생태복원'),
      user && el('span', { class: 'top-user' }, user.name),
      user && el('button', { class: 'btn', type: 'button', onclick: async () => { try { await call('logout'); } catch (_) {} store.del('login'); goHome(); } }, '로그아웃'))));
    document.body.prepend(...parts);
  }

  // 화면 시작: 로그인을 서버에 확인한 뒤에만 그림. opt.admin = 관리자만 · opt.guest = 로그인하지 않았을 때 그릴 것 (첫 화면만)
  async function start(draw, opt = {}) {
    const main = document.getElementById('main');
    top(null);
    if (!LOGIN) return show(main, null);
    const guest = () => (opt.guest ? opt.guest(main) : goHome());
    const l = store.get('login'); if (!l || !l.token) return guest();
    let user;
    try { user = (await send({ action: 'me', token: l.token })).user; }
    catch (e) {
      if (e.code === 'login' || e.code === 'no_admin') { store.del('login'); return guest(); }
      main.replaceChildren(el('p', { class: 'error', role: 'alert' }, message(e))); return;
    }
    if (opt.admin && user.role !== 'admin') return goHome();
    top(user); return show(main, user);

    async function show(box, who) { try { await draw(box, who); } catch (e) { if (!e.code) console.error(e); box.replaceChildren(el('p', { class: 'error', role: 'alert' }, message(e))); } }
  }

  return Object.freeze({ MENU, SITE, store, send, call, keepLogin, el, field, form, dialog, message, toast, phoneText, start });
})();
