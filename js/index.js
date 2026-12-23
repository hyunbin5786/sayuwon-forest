// 첫 화면: 로그인하지 않았으면 로그인 · 했으면 메뉴. todo.html 도 이 화면이고 그 위에 나의 할일 창이 열림 (js/todo.js)
(() => {
  const { el, field } = FR;
  const nameInput = cur => el('input', { name: 'name', autocomplete: 'name', required: true, maxlength: 30, value: cur });
  const phoneInput = cur => FR.phone('연락처', cur, null, { name: 'phone', autocomplete: 'tel', required: true });
  // 로그인 정보 기억하기: 체크하고 로그인했을 때만 이름과 연락처를 이 브라우저에 적음 (비밀번호는 적지 않음). 값이 이상하면 없는 것으로 봄
  const kept = () => { const k = FR.store.get('keep'); return k && typeof k.name === 'string' && /^\d{9,11}$/.test(k.phone) ? k : null; };
  const enter = r => { FR.keepLogin(r); location.reload(); };

  const link = (label, go) => el('button', { class: 'btn text', type: 'button', onclick: go }, label);
  const card = (main, title, kids, label, send, done) => main.replaceChildren(FR.form({ class: 'login card' }, [FR.art.trees(), el('h1', null, title), kids[0], el('button', { class: 'btn main' }, label), kids[1]], async () => { const r = await FR.send(send()); if (done) done(); enter(r); }));

  function loginBox(main) {   // 모두 이름 + 연락처. 관리자는 멤버 관리의 「권한」 으로
    const k = kept(), name = nameInput(k ? k.name : ''), phone = phoneInput(k ? k.phone : ''), keep = el('input', { type: 'checkbox', name: 'keep', checked: !!k }), pass = link('관리자 로그인', () => adminBox(main)), key = link('관리자 계정 등록', () => setupBox(main, loginBox)); pass.hidden = key.hidden = true;
    // 로그인할 수 있는 관리자 멤버가 없을 때만 비밀번호 로그인이 보임 (아무도 못 들어오는 일을 막음) · 있으면 서버에 등록 열쇠가 있을 때만 되찾는 길이 보임
    FR.send().then(s => { pass.hidden = !!s.staffAdmin; key.hidden = !s.staffAdmin || !s.setup; }).catch(() => { pass.hidden = false; });
    card(main, '로그인', [[field('이름', name), field('연락처', phone), el('label', { class: 'check' }, keep, '로그인 정보 기억하기')], [pass, key]], '로그인', () => ({ action: 'login', name: name.value, phone: phone.value }),
      () => (keep.checked ? FR.store.set('keep', { name: name.value.trim(), phone: phone.read() }) : FR.store.del('keep')));
  }
  function adminBox(main) {   // 관리자 계정: 이름 + 비밀번호
    const name = el('input', { name: 'username', autocomplete: 'username', required: true, maxlength: 30 }), pass = el('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true, maxlength: 64 });
    const setupBtn = link('관리자 계정 등록', () => setupBox(main, adminBox)); setupBtn.hidden = true;
    card(main, '관리자 로그인', [[field('이름', name), field('비밀번호', pass)], [setupBtn, link('직원 로그인', () => loginBox(main))]], '로그인', () => ({ action: 'login', name: name.value, pass: pass.value }));
    FR.send().then(s => { setupBtn.hidden = !s.setup; }).catch(() => {});   // 서버에 등록 열쇠가 있을 때만 보임 (처음 만들 때 · 비밀번호를 잊었을 때)
  }
  function setupBox(main, back) {
    const key = el('input', { type: 'password', autocomplete: 'off', required: true }), f = FR.passFields('관리자');
    card(main, '관리자 계정 등록', [[field('등록 열쇠', key), f.nodes], link('취소', () => back(main))], '등록', () => ({ action: 'setup', key: key.value, ...f.read() }));
  }

  FR.start((main, user) => {
    const items = FR.menuOf(user), t = new Date(Date.now() + 9 * 3600e3), date = `${t.getUTCFullYear()}년 ${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 (${'일월화수목금토'[t.getUTCDay()]})`;
    main.replaceChildren(FR.hero('산림생태복원', date), el('nav', { class: 'menu', 'aria-label': '메뉴' }, items.map(m => el('a', { href: m.href }, FR.icon(m.icon), m.name))));
  }, { guest: loginBox });
})();
