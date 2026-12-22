// 멤버 관리: 모든 칸을 표에서 바로 고침 (고르거나 칸에서 나가면 저장). 근무일정표가 이 값으로 채워짐
(() => {
  const { el, field } = FR, DOW = '일월화수목금토', WEEK = [1, 2, 3, 4, 5, 6, 0], HEAD = ['이름', '팀', '직책', '기본 구분', '근무유형', '근무 요일', '공휴일', '유효기간', ''];
  let main, D, body, count, team = '', find = '', line = Promise.resolve(), busy = 0;
  const wait = new Map();   // 멤버 → 아직 안 보낸 칸
  const live = L => L.filter(x => !x.deleted);
  const korNow = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);

  // ---------- 칸 조각 (표와 추가 창이 같이 씀) ----------
  const select = (label, opts, cur, onchange) => { const s = el('select', { 'aria-label': label, onchange: onchange && (() => onchange(s.value)) }, opts.map(([v, t]) => el('option', { value: v }, t))); s.value = cur; if (s.selectedIndex < 0) s.selectedIndex = 0; return s; };
  const teamOpts = () => [['', '팀 없음'], ...live(D.teams).map(t => [t.id, t.name])];
  const posOpts = () => [['', '근무표에 넣지 않음'], ...live(D.pos).map(p => [p.id, p.name])];
  const typeOpts = cur => { const L = live(D.types).map(t => t.name); if (cur && !L.includes(cur)) L.push(cur); return L.sort().map(t => [t, t]); };   // 목록에서 뺀 유형을 쓰는 사람도 그대로 보임
  const JOB = [['', '팀원'], ['팀장', '팀장']], HOL = [['', '휴무'], ['1', '근무']];
  const typeOf = m => (m.t_in ? `${m.t_in}~${m.t_out}` : '08:00~18:00');
  const typeSet = v => ({ t_in: v.slice(0, 5), t_out: v.slice(6) });
  function daysBox(label, cur, onchange) {
    const L = WEEK.map(w => el('input', { type: 'checkbox', value: String(w), checked: cur.includes(w), 'aria-label': DOW[w], onchange: () => onchange && onchange(box.read()) }));
    const box = el('div', { class: 'days', role: 'group', 'aria-label': label }, L.map((c, i) => el('label', null, c, el('span', { 'aria-hidden': 'true' }, DOW[WEEK[i]]))));
    box.read = () => L.filter(c => c.checked).map(c => c.value).sort().join(''); box.write = v => L.forEach(c => { c.checked = v.includes(c.value); });
    return box;
  }
  function trash(label, onclick) {
    const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); p.setAttribute('d', 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6'); svg.append(p);
    return el('button', { class: 'btn icon', type: 'button', title: '빼기', 'aria-label': label, onclick }, svg);
  }

  // ---------- 표 ----------
  async function load() { D = await FR.call('memberList'); draw(); }
  function draw() {
    const teams = live(D.teams); if (team && team !== '-' && !teams.some(t => t.id === team)) team = '';
    const pick = select('팀', [['', '전체'], ...teams.map(t => [t.id, t.name]), ['-', '팀 없음']], team, v => { team = v; find = search.value = ''; fill(); });
    const search = el('input', { type: 'search', placeholder: '이름 찾기', 'aria-label': '이름 찾기', value: find, oninput: () => { find = search.value; pick.value = find.trim() ? '' : team; fill(); } });
    const btn = (label, fn, cls) => el('button', { class: 'btn' + (cls || ''), type: 'button', onclick: fn }, label);
    body = el('tbody'); count = el('span', { class: 'count' });
    main.replaceChildren(
      el('div', { class: 'head' }, el('h1', null, '멤버 관리 ', count), btn('멤버 추가', addOpen, ' main')),
      el('div', { class: 'bar' }, pick, search, btn('팀', () => names('team')), btn('구분', () => names('pos')), btn('근무유형', () => names('type'))),
      el('table', { class: 'mt' }, el('thead', null, el('tr', null, HEAD.map(h => el('th', { scope: 'col' }, h)))), body));
    fill();
  }
  function fill() {
    const q = find.trim(), L = D.members.filter(m => (q ? m.name.includes(q) : !team || (team === '-' ? !live(D.teams).some(t => t.id === m.team_id) : m.team_id === team)));
    count.textContent = L.length === D.members.length ? `${L.length}명` : `${L.length} / ${D.members.length}명`;
    body.replaceChildren(...(L.length ? L.map(row) : [el('tr', { class: 'none' }, el('td', { colspan: HEAD.length, class: 'empty' }, '멤버 없음'))]));
  }
  // 고친 칸만 보냄. 앞의 저장을 기다리는 동안 같은 멤버에서 고친 칸은 묶어서 한 번에. 안 되면 까닭을 알리고 저장된 값으로 되돌림
  function save(m, set) {
    if (wait.has(m)) { Object.assign(wait.get(m), set); return; }
    wait.set(m, set); busy++;
    line = line.then(async () => {
      const go = wait.get(m); wait.delete(m);
      try { Object.assign(m, (await FR.call('memberSet', { id: m.id, set: go })).member); FR.toast(`${m.name} · 저장됨`); }
      catch (e) { if (!e.code) console.error(e); FR.toast(FR.message(e)); try { await load(); } catch (_) {} } finally { busy--; }
    });
  }
  function row(m) {
    const n = t => `${m.name} ${t}`;
    const name = el('input', { class: 'nm', maxlength: 30, autocomplete: 'off', 'aria-label': n('이름'), value: m.name, onchange: () => { const v = name.value.trim(); if (!v) { name.value = m.name; return; } if (v !== m.name) save(m, { name: v }); }, onkeydown: e => { if (e.key === 'Enter' && !e.isComposing) name.blur(); } });
    const until = el('input', { type: 'date', class: m.until ? '' : 'no', min: korNow(), max: '2099-12-31', 'aria-label': n('유효기간'), value: m.until, onchange: () => {
      const v = until.value; if (until.validity.badInput || v === m.until || (v && v < '2020')) return;   // 연도를 치는 중에는 저장하지 않음
      if (v && v < korNow()) { until.value = m.until; FR.toast('오늘보다 앞 날짜는 넣을 수 없습니다.'); return; }
      until.className = v ? '' : 'no'; save(m, { until: v });
    } });
    const cells = [name, select(n('팀'), teamOpts(), m.team_id, v => save(m, { team_id: v })), select(n('직책'), JOB, m.job, v => save(m, { job: v })),
      select(n('기본 구분'), posOpts(), m.pos_id, v => save(m, { pos_id: v })), select(n('근무유형'), typeOpts(typeOf(m)), typeOf(m), v => save(m, typeSet(v))),
      daysBox(n('근무 요일'), m.days, v => save(m, { days: v })), select(n('공휴일'), HOL, m.hol_work ? '1' : '', v => save(m, { hol_work: !!v })), until, trash(n('빼기'), () => remove(m))];
    return el('tr', null, cells.map((c, i) => { const td = el('td', { class: `c${i}` }, c); if (HEAD[i]) td.dataset.h = HEAD[i]; return td; }));
  }
  const acts = (close, label, cls) => el('div', { class: 'acts' }, el('span', { class: 'left' }), el('button', { class: 'btn', type: 'button', onclick: close }, '취소'), el('button', { class: 'btn main' + (cls || '') }, label));
  function remove(m) {
    const d = FR.dialog(FR.form(null, [el('h2', null, `${m.name} 멤버를 뺄까요?`), acts(() => d.close(), '빼기', ' warn')], async () => { await FR.call('memberDel', { id: m.id }); d.close(); await load(); }));
  }

  // ---------- 멤버 추가: 팀을 고르면 손대지 않은 칸이 그 팀의 기본 값으로 ----------
  function addOpen() {
    const touched = new Set(), touch = k => () => touched.add(k), pos0 = live(D.pos)[0].id;
    const name = el('input', { required: true, maxlength: 30, autocomplete: 'off' }), tm = select('팀', teamOpts(), team === '-' ? '' : team, () => base()), job = select('직책', JOB, '');
    const ps = select('기본 구분', posOpts(), pos0, touch('pos')), ty = select('근무유형', typeOpts(), live(D.types)[0].name, touch('type')), days = daysBox('근무 요일', '12345', touch('days')), hol = select('공휴일', HOL, ''), until = el('input', { type: 'date', min: korNow(), max: '2099-12-31' });
    const base = () => {
      const t = D.teams.find(x => x.id === tm.value), b = t && t.base ? JSON.parse(t.base) : {};
      if (!touched.has('pos') && posOpts().some(([v]) => v && v === b.pos_id)) ps.value = b.pos_id;
      if (!touched.has('type') && typeOpts().some(([v]) => v === b.type)) ty.value = b.type;
      if (!touched.has('days') && b.days) days.write(b.days);
    };
    base();
    const d = FR.dialog(FR.form(null, [el('h2', null, '멤버 추가'), field('이름', name), el('div', { class: 'two' }, field('팀', tm), field('직책', job)), el('div', { class: 'two' }, field('기본 구분', ps), field('근무유형', ty)),
      el('div', { class: 'field' }, el('span', null, '근무 요일'), days), el('div', { class: 'two' }, field('공휴일', hol), field('유효기간', until)), acts(() => d.close(), '추가')],
    async () => {
      await FR.call('memberSave', { name: name.value, team_id: tm.value, job: job.value, pos_id: ps.value, ...typeSet(ty.value), days: days.read(), hol_work: !!hol.value, until: until.value });
      d.close(); await load();
    }));
  }

  // ---------- 팀(기본 값 함께) · 구분 · 근무유형 목록 ----------
  function names(kind) {
    const label = { team: '팀', pos: '구분', type: '근무유형' }[kind], old = live(D[{ team: 'teams', pos: 'pos', type: 'types' }[kind]]), del = [], rows = new Map(), box = el('div', { class: 'names' });
    const used = x => D.members.filter(m => (kind === 'team' ? m.team_id : m.pos_id) === x.id).length;
    const add = x => {
      const b = x && x.base ? JSON.parse(x.base) : {}, [a, z] = x ? x.name.split('~') : ['08:00', '18:00'];
      const nm = el('input', { required: true, maxlength: 30, autocomplete: 'off', 'aria-label': `${label} 이름`, value: x ? x.name : '' }), tin = el('input', { type: 'time', required: true, 'aria-label': '출근', value: a }), tout = el('input', { type: 'time', required: true, 'aria-label': '퇴근', value: z });
      const ps = select('기본 구분', [['', '구분 안 정함'], ...posOpts().slice(1)], b.pos_id || ''), ty = select('근무유형', [['', '유형 안 정함'], ...typeOpts(b.type)], b.type || ''), days = daysBox('근무 요일', b.days || '');
      const r = el('div', { class: 'name' + (kind === 'team' ? ' team' : '') }, kind === 'type' ? [tin, '~', tout] : nm,
        kind !== 'type' && el('button', { class: 'btn', type: 'button', 'aria-label': '위로', onclick: () => { if (r.previousElementSibling) r.previousElementSibling.before(r); } }, '↑'),
        trash(`${label} 빼기`, () => { const n = x && kind !== 'type' ? used(x) : 0; if (n) return FR.toast(`${n}명이 쓰고 있습니다. 먼저 옮겨 주세요.`); if (x) del.push(x.id); rows.delete(r); r.remove(); }),
        kind === 'team' && el('div', { class: 'base' }, ps, ty, days));
      rows.set(r, () => ({ id: x ? x.id : '', name: kind === 'type' ? `${tin.value}~${tout.value}` : nm.value, ...(kind === 'team' ? { base: { pos_id: ps.value, type: ty.value, days: days.read() } } : {}) }));
      box.append(r); return kind === 'type' ? tin : nm;
    };
    old.forEach(add);
    const d = FR.dialog(FR.form(null, [el('h2', null, label), box, el('button', { class: 'btn wide', type: 'button', onclick: () => add(null).focus() }, `＋ ${label}`), acts(() => d.close(), '저장')],
      async () => { await FR.call('listSave', { kind, del, items: [...box.children].map(r => rows.get(r)()) }); d.close(); await load(); }));
    if (kind === 'team') d.classList.add('big');
  }

  FR.start(box => {
    main = box; main.classList.add('wide');
    addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });   // 저장이 끝나기 전에 닫으면 물음
    document.addEventListener('visibilitychange', () => { if (!document.hidden && D && !busy && !document.querySelector('dialog') && !(body && body.contains(document.activeElement))) load().catch(() => {}); });   // 다른 창에 갔다 오면 새로 받음
    return load();
  }, { admin: true });
})();
