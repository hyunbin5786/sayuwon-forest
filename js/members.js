// 멤버 관리 (관리자만)
(() => {
  const { el, field } = FR;
  let main, me;

  async function draw() {
    const { members } = await FR.call('memberList');
    main.replaceChildren(
      el('div', { class: 'head' }, el('h1', null, '멤버 관리'), el('button', { class: 'btn main', type: 'button', onclick: () => edit(null) }, '멤버 추가')),
      el('ul', { class: 'list' }, members.map(m => el('li', null,
        el('span', { class: 'who' }, m.name, m.role === 'admin' && el('span', { class: 'tag' }, '관리자')),
        el('span', { class: 'sub' }, FR.phoneText(m.phone)),
        el('button', { class: 'btn', type: 'button', 'aria-label': `${m.name} 수정`, onclick: () => edit(m) }, '수정')))));
  }

  function edit(m) {
    const name = el('input', { required: true, maxlength: 30, autocomplete: 'off', value: m ? m.name : '' });
    const phone = el('input', { type: 'tel', inputmode: 'tel', required: true, maxlength: 20, autocomplete: 'off', value: m ? FR.phoneText(m.phone) : '' });
    const role = el('select', null, el('option', { value: 'member' }, '멤버'), el('option', { value: 'admin' }, '관리자'));
    role.value = m ? m.role : 'member';
    const mine = m && m.id === me.id; if (mine) role.disabled = true;
    const f = FR.form(null, [el('h2', null, m ? '멤버 수정' : '멤버 추가'), field('이름', name), field('연락처', phone), field('권한', role),
      el('div', { class: 'acts' },
        m && !mine && el('button', { class: 'btn warn left', type: 'button', onclick: () => remove(m, d) }, '빼기'),
        el('button', { class: 'btn', type: 'button', onclick: () => d.close() }, '취소'), el('button', { class: 'btn main' }, '저장'))],
      async () => {
        const v = { name: name.value, phone: phone.value, role: role.value };
        await (m ? FR.call('memberSet', { ...v, id: m.id, updated: m.updated }) : FR.call('memberAdd', v));
        d.close(); await draw();
      });
    const d = FR.dialog(f);
  }

  function remove(m, parent) {
    const f = FR.form(null, [el('h2', null, `${m.name} 멤버를 뺄까요?`),
      el('div', { class: 'acts' }, el('button', { class: 'btn left', type: 'button', onclick: () => d.close() }, '취소'), el('button', { class: 'btn warn main' }, '빼기'))],
      async () => { await FR.call('memberDel', { id: m.id }); d.close(); parent.close(); await draw(); });
    const d = FR.dialog(f);
  }

  FR.start((box, user) => { main = box; me = user; return draw(); }, { admin: true });
})();
