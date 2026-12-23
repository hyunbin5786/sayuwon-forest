// 첫 화면: 로그인하지 않았으면 로그인 · 했으면 메뉴
(() => {
  const { el, field } = FR;
  const nameInput = () => el('input', { name: 'name', autocomplete: 'name', required: true, maxlength: 30 });
  const phoneInput = () => FR.phone('연락처', '', null, { name: 'phone', autocomplete: 'tel', required: true });
  const enter = r => { FR.keepLogin(r); location.reload(); };

  const link = (label, go) => el('button', { class: 'btn text', type: 'button', onclick: go }, label);
  const card = (main, title, kids, label, send) => main.replaceChildren(FR.form({ class: 'login card' }, [FR.art.trees(), el('h1', null, title), kids[0], el('button', { class: 'btn main' }, label), kids[1]], async () => enter(await FR.send(send()))));

  function loginBox(main) {   // 직원: 이름 + 연락처
    const name = nameInput(), phone = phoneInput();
    card(main, '로그인', [[field('이름', name), field('연락처', phone)], link('관리자 로그인', () => adminBox(main))], '로그인', () => ({ action: 'login', name: name.value, phone: phone.value }));
  }
  function adminBox(main) {   // 관리자 계정: 이름 + 비밀번호
    const name = el('input', { name: 'username', autocomplete: 'username', required: true, maxlength: 30 }), pass = el('input', { name: 'password', type: 'password', autocomplete: 'current-password', required: true, maxlength: 64 });
    const setupBtn = link('관리자 계정 등록', () => setupBox(main)); setupBtn.hidden = true;
    card(main, '관리자 로그인', [[field('이름', name), field('비밀번호', pass)], [setupBtn, link('직원 로그인', () => loginBox(main))]], '로그인', () => ({ action: 'login', name: name.value, pass: pass.value }));
    FR.send().then(s => { setupBtn.hidden = !s.setup; }).catch(() => {});   // 서버에 등록 열쇠가 있을 때만 보임 (처음 만들 때 · 비밀번호를 잊었을 때)
  }
  function setupBox(main) {
    const key = el('input', { type: 'password', autocomplete: 'off', required: true }), f = FR.passFields('관리자');
    card(main, '관리자 계정 등록', [[field('등록 열쇠', key), f.nodes], link('취소', () => adminBox(main))], '등록', () => ({ action: 'setup', key: key.value, ...f.read() }));
  }

  FR.start((main, user) => {
    const items = FR.menuOf(user), t = new Date(Date.now() + 9 * 3600e3), date = `${t.getUTCFullYear()}년 ${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 (${'일월화수목금토'[t.getUTCDay()]})`;
    main.replaceChildren(FR.hero('산림생태복원', date, user && FR.who(user)), el('nav', { class: 'menu', 'aria-label': '메뉴' }, items.map(m => el('a', { href: m.href }, FR.icon(m.icon), m.name))));
  }, { guest: loginBox });
})();
