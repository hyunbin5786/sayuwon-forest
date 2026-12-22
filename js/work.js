// 근무일정표: PC = 한 주 표(이름표를 끌어 옮김) · 휴대폰 = 한 달 달력 + 고른 날의 근무자
(() => {
  const { el, field } = FR, DOW = '일월화수목금토', PHONE = matchMedia('(max-width:700px)');
  const FULL = ['연차', '대체 휴무', '병가', '경조 휴가'];   // 하루를 쉬는 휴가 (휴무 줄에 보임) · 반차 · 출장 · 기타는 근무 줄에
  const HALF = { '오전 반차': 0.5, '오후 반차': 0.5, '반반차': 0.25 };
  const REASONS = ['개인 사정', '병가', '연차 · 휴가', '근무 교대', '인원 부족 · 충원', '날씨', '일정 착오 정정', '기타'];
  let main, D, day, team = FR.store.get('workTeam') || '', cells, info, months, seq = 0;

  // ---------- 날짜 (글자 YYYY-MM-DD 로만 다룸) ----------
  const utc = d => new Date(d + 'T00:00:00Z'), str = t => t.toISOString().slice(0, 10), dow = d => utc(d).getUTCDay();
  const add = (d, n) => { const t = utc(d); t.setUTCDate(t.getUTCDate() + n); return str(t); };
  const monday = d => add(d, -((dow(d) + 6) % 7)), ymOf = d => d.slice(0, 7);
  const last = ym => { const t = new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5), 0)); return str(t); };
  const addMonth = (ym, n) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5) - 1 + n, 1)).toISOString().slice(0, 7);
  const range = (a, b) => { const out = []; for (let d = a; d <= b; d = add(d, 1)) out.push(d); return out; };
  const ymText = ym => `${ym.slice(0, 4)}년 ${+ym.slice(5)}월`, dayText = d => `${+d.slice(5, 7)}월 ${+d.slice(8)}일 (${DOW[dow(d)]})`;
  const kst = iso => str(new Date(Date.parse(iso) + 9 * 3600e3));
  const korNow = () => str(new Date(Date.now() + 9 * 3600e3));

  // ---------- 자료 ----------
  async function load() {
    const my = ++seq, ym = ymOf(day), r = await FR.call('workGet', { from: add(ym + '-01', -7), to: add(last(ym), 7) });
    if (my !== seq) return;   // 그 사이 다른 달로 넘어감
    D = r; cells = new Map(r.entries.map(e => [e.day + e.member_id, e])); info = new Map(r.days.map(x => [x.day, x])); months = new Map(r.months.map(m => [m.ym, m]));
    draw();
  }
  const teams = () => D.teams.filter(t => !t.deleted);
  const cell = (d, m) => cells.get(d + m.id);
  const isOff = e => !e || !e.pos_id || FULL.includes(e.leave);
  // 그날 근무표에 보이는 사람: 뺀 날부터 · 유효기간 뒤에는 보이지 않음
  const people = d => D.members.filter(m => cell(d, m) && (!team || m.team_id === team) && (!m.deleted || d < kst(m.deleted)) && (!m.until || d <= m.until));
  // 보일 구분: 지금 있는 구분 + 뺐지만 이 날들에 이름이 남은 구분
  const posOf = days => D.pos.filter(p => !p.deleted || days.some(d => people(d).some(m => { const e = cell(d, m); return !isOff(e) && e.pos_id === p.id; })));
  const hasPos = m => !m.deleted && D.pos.some(p => p.id === m.pos_id && !p.deleted);   // 근무표에 넣는 사람
  const usual = m => m.t_in && m.t_out;
  const missing = ym => (months.has(ym) && last(ym) >= D.today ? D.members.filter(m => hasPos(m)
    && range(D.today > ym + '-01' ? D.today : ym + '-01', last(ym)).some(d => (!m.until || d <= m.until) && !cell(d, m))) : []);

  // ---------- 저장 ----------
  function askReason(title) {   // 확정한 달을 고칠 때 · 취소하면 null
    return new Promise(ok => {
      let val = null; const etc = el('input', { maxlength: 60, autocomplete: 'off' }), etcBox = field('직접 입력', etc), sel = el('select', { onchange: () => { etcBox.hidden = sel.value !== '기타'; } }, REASONS.map(r => el('option', { value: r }, r))); etcBox.hidden = true;
      const d = FR.dialog(FR.form(null, [el('h2', null, title), field('변경 사유', sel), etcBox, acts(() => d.close(), '저장')], async () => { val = sel.value === '기타' ? etc.value.trim() || '기타' : sel.value; d.close(); }));
      d.addEventListener('close', () => ok(val));
    });
  }
  const acts = (close, label, extra, cls) => el('div', { class: 'acts' }, extra || el('span', { class: 'left' }), el('button', { class: 'btn', type: 'button', onclick: close }, '취소'), el('button', { class: 'btn main' + (cls || '') }, label));
  // 고치기: 확정한 달이면 먼저 사유를 물음. 사유 창에서 취소하면 false
  async function change(action, data, yms) {
    let reason = ''; if (yms.some(ym => months.has(ym) && months.get(ym).fixed)) { reason = await askReason('확정한 근무표를 고칩니다'); if (reason === null) return false; }
    await FR.call(action, { ...data, reason }); await load(); return true;
  }
  const item = (d, m, v) => { const e = cell(d, m) || { pos_id: '', t_in: usual(m) ? m.t_in : '08:00', t_out: usual(m) ? m.t_out : '18:00', leave: '', updated: '' }; return { day: d, member_id: m.id, pos_id: e.pos_id, t_in: e.t_in, t_out: e.t_out, leave: e.leave, updated: e.updated, ...v }; };

  // 끌어 놓기: 같은 날 = 구분을 바꿈 · 다른 날 = 원래 날은 휴무로, 놓은 날에 근무로
  async function drop(from, id, to, pos) {
    const m = D.members.find(x => x.id === id); if (!m || (from === to && !isOff(cell(from, m)) && cell(from, m).pos_id === pos) || (from === to && !pos && isOff(cell(from, m)))) return;
    if (from !== to && !cell(to, m)) return FR.toast('그날 근무표에 없는 사람입니다.');
    if (from !== to && !pos) return FR.toast('휴무로 바꾸려면 같은 날의 휴무 줄에 놓아 주세요.');
    const src = item(from, m), items = [item(to, m, { pos_id: pos, leave: '' })];
    if (from !== to && !isOff(cell(from, m))) { items[0].t_in = src.t_in; items[0].t_out = src.t_out; items.push({ ...src, pos_id: '', leave: '' }); }
    try { if (await change('workSet', { items }, items.map(x => ymOf(x.day)))) FR.toast(`${m.name} · ${dayText(to)} ${pos ? D.pos.find(p => p.id === pos).name : '휴무'}`); } catch (e) { FR.toast(FR.message(e)); await load(); }
  }

  // ---------- 이름표 창 ----------
  function editCell(d, m) {
    const e = item(d, m), pos = D.pos.filter(p => !p.deleted || p.id === e.pos_id);
    const ps = el('select', null, pos.map(p => el('option', { value: p.id }, p.name)), el('option', { value: '' }, '휴무')); ps.value = e.pos_id;
    const lv = el('select', null, el('option', { value: '' }, '없음'), D.leaves.map(x => el('option', { value: x }, x))); lv.value = e.leave;
    const tin = el('input', { type: 'time', required: true, value: e.t_in }), tout = el('input', { type: 'time', required: true, value: e.t_out });
    const f = FR.form(null, [el('h2', null, `${m.name} · ${dayText(d)}`), field('구분', ps), field('휴가 · 출장', lv), el('div', { class: 'two' }, field('출근', tin), field('퇴근', tout)), acts(() => w.close(), '저장')],
      async () => { if (await change('workSet', { items: [{ ...e, pos_id: ps.value, leave: lv.value, t_in: tin.value, t_out: tout.value }] }, [ymOf(d)])) w.close(); });
    const w = FR.dialog(f);
  }
  function editDay(d) {
    const x = info.get(d) || { label: '', hol: 0 }, label = el('input', { maxlength: 20, autocomplete: 'off', value: x.label }), hol = el('input', { type: 'checkbox', checked: !!x.hol });
    const w = FR.dialog(FR.form(null, [el('h2', null, dayText(d)), field('날 이름', label), el('label', { class: 'check' }, hol, '공휴일'), acts(() => w.close(), '저장')],
      async () => { if (await change('workDay', { day: d, label: label.value, hol: hol.checked }, [ymOf(d)])) w.close(); }));
  }

  // ---------- 그리기 ----------
  const chip = (d, m, ed) => {
    const e = cell(d, m), tm = !isOff(e) && (e.t_in !== m.t_in || e.t_out !== m.t_out) ? `${e.t_in}~${e.t_out}` : '', can = ed && !m.deleted;
    const b = el('button', { class: 'chip' + (isOff(e) ? ' off' : '') + (e.leave ? ' lv' : ''), type: 'button', disabled: !can, draggable: can && !PHONE.matches ? 'true' : null, title: isOff(e) ? null : `${m.name} ${e.t_in}~${e.t_out}`, onclick: () => editCell(d, m) }, m.name, (e.leave || tm) && el('small', null, [e.leave, tm].filter(Boolean).join(' ')));
    b.addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/plain', JSON.stringify([d, m.id])); ev.dataTransfer.effectAllowed = 'move'; });
    return b;
  };
  const dayCls = d => ((info.get(d) || {}).hol || dow(d) === 0 ? ' sun' : dow(d) === 6 ? ' sat' : '') + (d === D.today ? ' today' : '');

  function week() {
    const days = range(monday(day), add(monday(day), 6)), rows = [...posOf(days), { id: '', name: '휴무' }];
    const slot = (d, p) => {
      const ed = months.has(ymOf(d)), td = el('td', { class: (ed ? '' : 'none') + dayCls(d) }, people(d).filter(m => { const e = cell(d, m); return p.id ? !isOff(e) && e.pos_id === p.id : isOff(e); }).map(m => chip(d, m, ed)));
      if (ed && !p.deleted) {
        td.addEventListener('dragover', ev => { ev.preventDefault(); td.classList.add('over'); }); td.addEventListener('dragleave', () => td.classList.remove('over'));
        td.addEventListener('drop', ev => { ev.preventDefault(); td.classList.remove('over'); let v; try { v = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch (_) { return; } if (Array.isArray(v)) drop(v[0], v[1], d, p.id); });
      }
      return td;
    };
    return el('table', { class: 'week' }, el('thead', null, el('tr', null, el('th', { scope: 'col' }, '구분'), days.map(d => el('th', { scope: 'col', class: dayCls(d).trim() }, el('button', { type: 'button', disabled: !months.has(ymOf(d)), 'aria-label': `${dayText(d)} 날 이름`, onclick: () => editDay(d) }, `${DOW[dow(d)]} ${+d.slice(8)}`, info.get(d) && info.get(d).label && el('small', null, info.get(d).label)))))),
      el('tbody', null, rows.map(p => el('tr', { class: p.id ? '' : 'rest' }, el('th', { scope: 'row' }, p.name), days.map(d => slot(d, p))))));
  }
  function month() {
    const ym = ymOf(day), ed = months.has(ym), days = range(ym + '-01', last(ym)), L = people(day), x = info.get(day);
    const line = (name, M, off) => el('li', { class: off ? 'rest' : '' }, el('span', { class: 'pos' }, name), el('span', { class: 'chips' }, M.map(m => chip(day, m, ed))));
    return [el('div', { class: 'cal' }, [...DOW].map((w, i) => el('span', { class: 'dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') }, w)), Array.from({ length: dow(days[0]) }, () => el('span')),
      days.map(d => { const n = people(d).filter(m => !isOff(cell(d, m))).length, i = info.get(d); return el('button', { type: 'button', class: 'd' + dayCls(d) + (d === day ? ' sel' : ''), 'aria-pressed': String(d === day), 'aria-label': `${dayText(d)} 근무 ${n}명`, onclick: () => { day = d; draw(); } }, el('b', null, String(+d.slice(8))), el('small', null, i && i.label ? i.label : `${n}명`)); })),
    el('div', { class: 'dayhead' }, el('h2', null, dayText(day), x && x.label && el('small', null, x.label)), el('button', { class: 'btn', type: 'button', onclick: () => editDay(day) }, '날 이름')),
    el('ul', { class: 'daylist' }, posOf([day]).map(p => [p, L.filter(m => !isOff(cell(day, m)) && cell(day, m).pos_id === p.id)]).filter(([, M]) => M.length).map(([p, M]) => line(p.name, M)), L.some(m => isOff(cell(day, m))) && line('휴무', L.filter(m => isOff(cell(day, m))), true))];
  }
  async function move(n) { day = n === 0 ? korNow() : PHONE.matches ? addMonth(ymOf(day), n) + '-01' : add(monday(day), n * 7); await safe(load); }
  const safe = async fn => { try { await fn(); } catch (e) { if (!e.code) console.error(e); FR.toast(FR.message(e)); } };

  function draw() {
    const ym = ymOf(day), M = months.get(ym), phone = PHONE.matches, T = teams(), miss = missing(ym); if (team && !T.some(t => t.id === team)) team = '';
    const pick = el('select', { 'aria-label': '팀', onchange: e => { team = e.target.value; FR.store.set('workTeam', team); draw(); } }, el('option', { value: '' }, '전체 팀'), T.map(t => el('option', { value: t.id }, t.name))); pick.value = team;
    const btn = (label, fn, cls) => el('button', { class: 'btn' + (cls || ''), type: 'button', onclick: fn }, label), fill = (data, yms) => safe(() => change('workFill', { ym, ...data }, yms));
    const a = monday(day), b = add(a, 6), title = phone ? ymText(ym) : `${ymText(ymOf(a))} ${+a.slice(8)}일 ~ ${ymOf(a) === ymOf(b) ? '' : `${+b.slice(5, 7)}월 `}${+b.slice(8)}일`;
    main.replaceChildren(
      el('div', { class: 'bar work' }, el('span', { class: 'nav' }, el('button', { class: 'btn', type: 'button', 'aria-label': phone ? '지난달' : '지난주', onclick: () => move(-1) }, '‹'), el('h1', null, title), el('button', { class: 'btn', type: 'button', 'aria-label': phone ? '다음 달' : '다음 주', onclick: () => move(1) }, '›'), btn('오늘', () => move(0))),
        M && el('span', { class: 'tag' + (M.fixed ? '' : ' wait') }, `${+ym.slice(5)}월 ${M.fixed ? '확정' : '작성 중'}`), el('span', { class: 'gap' }),
        T.length > 0 && pick, M && miss.length > 0 && btn(`새 멤버 채우기 ${miss.length}`, () => fill({}, [ym])), M && btn('월 집계', () => safe(sum)), M && btn('수정 기록', () => safe(logs)),
        M && last(ym) >= D.today && btn('다시 채우기', refill), M && btn(M.fixed ? '확정 취소' : '확정', () => fix(!M.fixed), M.fixed ? '' : ' main')),
      ...(M || (!phone && range(a, b).some(d => months.has(ymOf(d)))) ? [phone ? month() : week()].flat() : []),
      ...(M ? [] : [el('div', { class: 'empty' }, el('p', null, `${ymText(ym)} 근무표 없음`), D.members.some(hasPos) ? btn('근무표 만들기', () => fill({}, []), ' main') : el('a', { class: 'btn main', href: 'members.html' }, '멤버 추가'))]));
  }

  // ---------- 확정 · 다시 채우기 · 집계 · 기록 ----------
  function fix(on) {
    const ym = ymOf(day), w = FR.dialog(FR.form(null, [el('h2', null, `${ymText(ym)} 근무표를 ${on ? '확정할까요?' : '다시 작성 중으로 바꿀까요?'}`), acts(() => w.close(), on ? '확정' : '확정 취소')], async () => { await FR.call('workFix', { ym, on }); w.close(); await load(); }));
  }
  function refill() {
    const ym = ymOf(day), who = el('select', null, el('option', { value: '' }, '모두'), D.members.filter(hasPos).map(m => el('option', { value: m.id }, m.name)));
    const from = D.today > ym + '-01' ? D.today : ym + '-01';
    const w = FR.dialog(FR.form(null, [el('h2', null, '근무 기본대로 다시 채우기'), el('p', { class: 'sub' }, `${dayText(from)} ~ ${dayText(last(ym))}`), field('멤버', who), acts(() => w.close(), '다시 채우기', null, ' warn')],
      async () => { if (await change('workFill', { ym, reset: true, member: who.value }, [ym])) w.close(); }));
  }
  const closeRow = w => el('div', { class: 'acts' }, el('span', { class: 'left' }), el('button', { class: 'btn', type: 'button', onclick: () => w().close() }, '닫기'));
  async function sum() {
    const ym = ymOf(day), days = range(ym + '-01', last(ym)), all = D.members.filter(m => days.some(d => people(d).includes(m))), n = v => (v ? String(v) : '-');
    const rows = all.map(m => {
      const c = { work: 0, rest: 0, leave: 0, sick: 0, trip: 0, etc: 0 };
      for (const d of days) { if (!people(d).includes(m)) continue; const e = cell(d, m), l = e.leave;
        if (l === '연차') c.leave += 1; else if (HALF[l]) c.leave += HALF[l]; else if (l === '병가') c.sick++; else if (l === '출장') c.trip++; else if (l === '경조 휴가' || l === '기타') c.etc++;
        if (!isOff(e)) c.work += 1 - (HALF[l] || 0); else if (!e.leave || l === '대체 휴무') c.rest++; }
      return el('tr', null, el('th', { scope: 'row' }, m.name), [c.work, c.rest, c.leave, c.sick, c.trip, c.etc].map(v => el('td', null, n(v))));
    });
    const w = FR.dialog(el('h2', null, `${ymText(ym)} 집계`), el('div', { class: 'scroll' }, el('table', { class: 'sum' }, el('thead', null, el('tr', null, ['이름', '근무', '휴무', '연차', '병가', '출장', '기타'].map(t => el('th', { scope: 'col' }, t)))), el('tbody', null, rows))), closeRow(() => w)); w.classList.add('big');
  }
  async function logs() {
    const ym = ymOf(day), { log } = await FR.call('workLog', { ym }), at = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ').replace('-', '/');
    const w = FR.dialog(el('h2', null, `${ymText(ym)} 수정 기록`), el('ul', { class: 'log' }, log.map(x => el('li', null, el('span', { class: 'sub' }, [at(x.at), x.who].filter(Boolean).join(' · ')), el('span', null, x.what), x.reason && el('span', { class: 'tag' }, x.reason)))), closeRow(() => w)); w.classList.add('big'); w.scrollTop = 0;   // 최근 것부터 보이게
  }

  FR.start(box => {
    main = box; main.classList.add('wide'); day = korNow();
    PHONE.addEventListener('change', () => D && draw());
    document.addEventListener('visibilitychange', () => { if (!document.hidden && D && !document.querySelector('dialog')) load().catch(() => {}); });   // 다른 창에 갔다 오면 새로 받음
    return load();
  });
})();
