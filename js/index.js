// 첫 화면: 로그인하지 않았으면 로그인 · 했으면 메뉴
(() => {
  const { el, field } = FR;
  const nameInput = () => el('input', { name: 'name', autocomplete: 'name', required: true, maxlength: 30 });
  const phoneInput = () => el('input', { name: 'phone', type: 'tel', inputmode: 'tel', autocomplete: 'tel', required: true, maxlength: 20 });
  const enter = r => { FR.keepLogin(r); location.reload(); };

  function loginBox(main) {
    const name = nameInput(), phone = phoneInput();
    const setupBtn = el('button', { class: 'btn text', type: 'button', hidden: true, onclick: () => setupBox(main) }, '첫 관리자 등록');
    main.replaceChildren(FR.form({ class: 'login card' }, [FR.art.trees(), el('h1', null, '로그인'), field('이름', name), field('연락처', phone), el('button', { class: 'btn main' }, '로그인'), setupBtn],
      async () => enter(await FR.send({ action: 'login', name: name.value, phone: phone.value }))));
    FR.send().then(s => { setupBtn.hidden = !s.needAdmin; }).catch(() => {});   // 관리자가 한 명도 없고 서버에 등록 열쇠가 있을 때만 보임
  }
  function setupBox(main) {
    const key = el('input', { type: 'password', autocomplete: 'off', required: true }), name = nameInput(), phone = phoneInput();
    main.replaceChildren(FR.form({ class: 'login card' }, [FR.art.trees(), el('h1', null, '첫 관리자 등록'), field('등록 열쇠', key), field('이름', name), field('연락처', phone), el('button', { class: 'btn main' }, '등록'),
      el('button', { class: 'btn text', type: 'button', onclick: () => loginBox(main) }, '취소')],
      async () => enter(await FR.send({ action: 'setup', key: key.value, name: name.value, phone: phone.value }))));
  }

  FR.start((main, user) => {
    const items = FR.menuOf(user), t = new Date(Date.now() + 9 * 3600e3), date = `${t.getUTCFullYear()}년 ${t.getUTCMonth() + 1}월 ${t.getUTCDate()}일 (${'일월화수목금토'[t.getUTCDay()]})`;
    main.replaceChildren(FR.hero('산림생태복원', date), el('nav', { class: 'menu', 'aria-label': '메뉴' }, items.map(m => el('a', { href: m.href }, FR.icon(m.icon), m.name))));
  }, { guest: loginBox });
})();
