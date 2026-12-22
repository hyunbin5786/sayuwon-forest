// 멤버 관리: 멤버의 팀 · 근무 기본(구분 · 출퇴근 시각 · 근무 요일 · 공휴일 · 유효기간). 근무일정표가 이 값으로 채워짐
(() => {
  const { el, field } = FR, DOW = '일월화수목금토', WEEK = [1, 2, 3, 4, 5, 6, 0];
  let main, D, team = '', find = '';
  const nameOf = (L, id) => { const x = L.find(y => y.id === id && !y.deleted); return x ? x.name : ''; };
  const live = L => L.filter(x => !x.deleted);
  const daysText = s => (s === '0123456' ? '매일' : s === '12345' ? '월~금' : WEEK.filter(w => s.includes(w)).map(w => DOW[w]).join('') || '요일 없음');

  async function load() { D = await FR.call('memberList'); draw(); }
  function draw() {
    const teams = live(D.teams); if (team && !teams.some(t => t.id === team)) team = '';
    const list = el('ul', { class: 'list' }), count = el('span', { class: 'count' });
    const fill = () => {
      const q = find.trim(), L = D.members.filter(m => (q ? m.name.includes(q) : !team || m.team_id === team));
      count.textContent = L.length === D.members.length ? String(L.length) : `${L.length} / ${D.members.length}`;
      list.replaceChildren(...(L.length ? L.map(row) : [el('li', { class: 'empty' }, '멤버 없음')]));
    };
    const pick = el('select', { 'aria-label': '팀', onchange: e => { team = e.target.value; find = search.value = ''; fill(); } }, el('option', { value: '' }, '전체 팀'), teams.map(t => el('option', { value: t.id }, t.name))); pick.value = team;
    const search = el('input', { type: 'search', placeholder: '이름 찾기', 'aria-label': '이름 찾기', value: find, oninput: e => { find = e.target.value; fill(); } });
    main.replaceChildren(
      el('div', { class: 'head' }, el('h1', null, '멤버 관리 ', count), el('button', { class: 'btn main', type: 'button', onclick: () => edit(null) }, '멤버 추가')),
      el('div', { class: 'bar' }, teams.length > 0 && pick, search, el('button', { class: 'btn', type: 'button', onclick: () => names('team') }, '팀'), el('button', { class: 'btn', type: 'button', onclick: () => names('pos') }, '구분')), list);
    fill();
  }
  function row(m) {
    const t = nameOf(D.teams, m.team_id), p = nameOf(D.pos, m.pos_id);
    return el('li', null, el('span', { class: 'who' }, m.name, t && el('span', { class: 'tag' }, t)),
      el('span', { class: 'sub' }, p ? `${p} · ${daysText(m.days)} · ${m.t_in}~${m.t_out}${m.hol_work ? ' · 공휴일 근무' : ''}` : '근무표에 넣지 않음', m.until && ` · ${m.until.replaceAll('-', '.')} 까지`),
      el('button', { class: 'btn', type: 'button', 'aria-label': `${m.name} 수정`, onclick: () => edit(m) }, '수정'));
  }

  function edit(m) {
    const teams = live(D.teams), pos = live(D.pos), v = m || { name: '', team_id: team, pos_id: pos[0].id, t_in: '08:00', t_out: '18:00', days: '12345', hol_work: 0, until: '' };
    const sel = (L, none, cur) => { const s = el('select', null, el('option', { value: '' }, none), L.map(x => el('option', { value: x.id }, x.name))); s.value = L.some(x => x.id === cur) ? cur : ''; return s; };
    const name = el('input', { required: true, maxlength: 30, autocomplete: 'off', value: v.name }), tm = sel(teams, '팀 없음', v.team_id), ps = sel(pos, '근무표에 넣지 않음', v.pos_id);
    const tin = el('input', { type: 'time', required: true, value: v.t_in || '08:00' }), tout = el('input', { type: 'time', required: true, value: v.t_out || '18:00' }), until = el('input', { type: 'date', value: v.until });
    const days = WEEK.map(w => el('input', { type: 'checkbox', value: String(w), checked: v.days.includes(w) })), hol = el('input', { type: 'checkbox', checked: !!v.hol_work });
    const f = FR.form(null, [el('h2', null, m ? '멤버 수정' : '멤버 추가'), field('이름', name), teams.length > 0 && field('팀', tm), field('기본 구분', ps),
      el('div', { class: 'two' }, field('출근', tin), field('퇴근', tout)),
      el('fieldset', { class: 'days' }, el('legend', null, '근무 요일'), days.map((c, i) => el('label', null, c, el('span', null, DOW[WEEK[i]])))),
      el('label', { class: 'check' }, hol, '공휴일에도 근무'), field('유효기간', until),
      el('div', { class: 'acts' }, !m && el('span', { class: 'left' }), m && el('button', { class: 'btn warn left', type: 'button', onclick: () => remove(m, d) }, '빼기'),
        el('button', { class: 'btn', type: 'button', onclick: () => d.close() }, '취소'), el('button', { class: 'btn main' }, '저장'))],
    async () => {
      await FR.call('memberSave', { id: m ? m.id : '', updated: m ? m.updated : '', name: name.value, team_id: tm.value, pos_id: ps.value, t_in: tin.value, t_out: tout.value, days: days.filter(c => c.checked).map(c => c.value).join(''), hol_work: hol.checked, until: until.value });
      d.close(); await load();
    });
    const d = FR.dialog(f);
  }
  function remove(m, parent) {
    const f = FR.form(null, [el('h2', null, `${m.name} 멤버를 뺄까요?`), el('div', { class: 'acts' }, el('button', { class: 'btn left', type: 'button', onclick: () => d.close() }, '취소'), el('button', { class: 'btn warn main' }, '빼기'))],
      async () => { await FR.call('memberDel', { id: m.id }); d.close(); parent.close(); await load(); });
    const d = FR.dialog(f);
  }
  // 팀 · 구분 목록 고치기
  function names(kind) {
    const old = live(kind === 'team' ? D.teams : D.pos), label = kind === 'team' ? '팀' : '구분', del = [], box = el('div', { class: 'names' });
    const add = x => {
      const i = el('input', { required: true, maxlength: 30, autocomplete: 'off', 'aria-label': `${label} 이름`, value: x ? x.name : '' }); i.dataset.id = x ? x.id : '';
      const r = el('div', { class: 'name' }, i, el('button', { class: 'btn', type: 'button', 'aria-label': '위로', onclick: () => { if (r.previousElementSibling) r.previousElementSibling.before(r); } }, '↑'),
        el('button', { class: 'btn warn', type: 'button', 'aria-label': `${label} 빼기`, onclick: () => { if (x) del.push(x.id); r.remove(); } }, '빼기'));
      box.append(r); return i;
    };
    old.forEach(add);
    const f = FR.form(null, [el('h2', null, label), box, el('button', { class: 'btn wide', type: 'button', onclick: () => add(null).focus() }, `＋ ${label}`),
      el('div', { class: 'acts' }, el('span', { class: 'left' }), el('button', { class: 'btn', type: 'button', onclick: () => d.close() }, '취소'), el('button', { class: 'btn main' }, '저장'))],
    async () => { await FR.call('listSave', { kind, del, items: [...box.querySelectorAll('input')].map(i => ({ id: i.dataset.id, name: i.value })) }); d.close(); await load(); });
    const d = FR.dialog(f);
  }

  FR.start(box => { main = box; return load(); }, { admin: true });
})();
