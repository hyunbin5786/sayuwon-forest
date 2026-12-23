// 근무일정표: PC = 한 달 표(주마다 날짜 줄 · 구분 줄 · 이름표를 끌어 옮김) · 휴대폰 = 한 달 달력 + 고른 날의 근무자
(() => {
  const { el, field, btn, acts } = FR, DOW = '일월화수목금토', PHONE = matchMedia('(max-width:700px)');
  const FULL = ['연차', '대체 휴무', '병가', '경조 휴가'];   // 하루를 쉬는 휴가 (휴무 줄에 보임) · 반차 · 출장 · 기타는 근무 줄에
  const HALF = { '오전 반차': 0.5, '오후 반차': 0.5, '반반차': 0.25 };
  let main, admin, me = '', D, day, cells, info, seq = 0, drawn = '';   // me = 로그인한 멤버의 id (관리자 계정은 멤버가 아니라 빈 칸) · drawn = 지금 그려져 있는 달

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
    const my = ++seq, ym = ymOf(day), r = await FR.call('workGet', { from: ym + '-01', to: last(ym) });
    if (my !== seq) return;   // 그 사이 다른 달로 넘어감
    D = r; cells = new Map(r.entries.map(e => [e.day + e.member_id, e])); info = new Map(r.days.map(x => [x.day, x]));
    draw();
  }
  const cell = (d, m) => cells.get(d + m.id);
  const isOff = e => !e || !e.pos_id || FULL.includes(e.leave);
  // 초과(분) = 그날 일한 길이(출근~퇴근)가 멤버에 등록된 길이보다 긴 만큼. 따로 적지 않고 퇴근 시각을 고치면 저절로
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), long = t => mins(t.slice(6)) - mins(t.slice(0, 5));
  const extraOf = e => (isOff(e) || !e.base ? 0 : Math.max(0, long(`${e.t_in}~${e.t_out}`) - long(e.base)));
  const hours = n => [n >= 60 && `${Math.floor(n / 60)}시간`, n % 60 && `${n % 60}분`].filter(Boolean).join(' ');
  // 칸은 서버가 셈해 줌: auto = 멤버에 등록된 대로 · base = 그날 등록된 시각
  // 그날 근무표에 보이는 사람: 뺀 날부터는 보이지 않음
  const people = d => D.members.filter(m => cell(d, m) && (!m.deleted || d < kst(m.deleted)));
  // 보일 구분: 지금 있는 구분 + 뺐지만 이 날들에 이름이 남은 구분
  const posOf = days => D.pos.filter(p => !p.deleted || days.some(d => people(d).some(m => { const e = cell(d, m); return !isOff(e) && e.pos_id === p.id; })));

  // ---------- 저장 ----------
  const change = async (action, data) => { await FR.call(action, data); await load(); };
  const item = (d, m, v) => { const e = cell(d, m); return { day: d, member_id: m.id, pos_id: e.pos_id, t_in: e.t_in, t_out: e.t_out, leave: e.leave, memo: e.memo, updated: e.updated, ...v }; };

  // 끌어 놓기: 바로 저장하지 않고 눌렀을 때와 같은 창을 놓은 자리의 구분으로 엶. 다른 날 = 원래 날은 휴무로, 놓은 날에 근무로
  function drop(from, id, to, pos) {
    const m = D.members.find(x => x.id === id), c = m && cell(from, m), same = from === to; if (!c || (same && (isOff(c) ? !pos : c.pos_id === pos))) return;
    if (!same && !cell(to, m)) return FR.toast('그날 근무표에 없는 사람입니다.');
    if (!same && !pos) return FR.toast('휴무로 바꾸려면 같은 날의 휴무 줄에 놓아 주세요.');
    editCell(to, m, { pos, from: same || isOff(c) ? '' : from });
  }

  // ---------- 이름표 창 ----------
  // put = 끌어 놓은 것 { pos: 놓은 구분, from: 함께 휴무가 될 원래 날 }. 출장과 초과인 날만 사유를 꼭 적음 (서버는 예전 화면을 위해 막지 않음)
  function editCell(d, m, put) {
    const c = cell(d, m), e = item(d, m), src = put && put.from ? item(put.from, m) : null, old = e.memo || '', pos = D.pos.filter(p => !p.deleted || p.id === e.pos_id);
    const ps = el('select', null, pos.map(p => el('option', { value: p.id }, p.name)), el('option', { value: '' }, '휴무')); ps.value = e.pos_id;
    const lv = el('select', null, el('option', { value: '' }, '없음'), D.leaves.map(x => el('option', { value: x }, x))); lv.value = e.leave;
    const tin = el('input', { type: 'time', required: true, value: e.t_in }), tout = el('input', { type: 'time', required: true, value: e.t_out });
    const memo = el('input', { maxlength: 100, autocomplete: 'off', value: old }), ot = el('p', { class: 'ot', role: 'status' });
    let moved = false, auto = old, mine = false;   // auto = 사유 칸에 저절로 들어간 글 · mine = 사람이 고쳐 적음
    const cur = () => ({ ...c, pos_id: ps.value, leave: lv.value, t_in: tin.value, t_out: tout.value }), trip = x => x.leave === '출장', need = () => trip(cur()) || extraOf(cur()) > 0;
    const fresh = () => (moved && !!src) || isOff(c) !== isOff(cur()) || (trip(cur()) && !trip(c)) || (extraOf(cur()) > 0 && !extraOf(c));   // 예전 사유가 맞지 않게 되는 변경
    const over = () => {
      const n = extraOf(cur()) || 0; ot.hidden = !n; ot.textContent = n ? `초과 ${hours(n)}` : '';
      auto = fresh() ? '' : old; if (!mine) memo.value = auto; memo.setAttribute('aria-required', String(need()));   // 근무 · 휴무를 건너가거나 새로 출장 · 초과가 되면 예전 사유를 비우고, 되돌리면 다시 보임
    };
    memo.addEventListener('input', () => { mine = memo.value !== auto; });
    for (const x of [ps, lv, tin, tout]) x.addEventListener('input', over); over();   // 시각을 고치는 동안 바로 보임
    const f = FR.form(null, [field('구분', ps), field('휴가 · 출장', lv), el('div', { class: 'two' }, field('출근', tin), field('퇴근', tout)), ot, field('사유 · 메모', memo), acts('저장')],
      async () => {
        if (need() && !memo.value.trim()) { memo.focus(); throw Object.assign(new Error('need_memo'), { code: 'need_memo' }); }
        const items = [{ ...e, pos_id: ps.value, leave: lv.value, t_in: tin.value, t_out: tout.value, memo: memo.value }]; if (src) items.push({ ...src, pos_id: '', leave: '', memo: memo.value });
        await change('workSet', { items }); w.close();
      }, { state: () => JSON.stringify([ps.value, lv.value, tin.value, tout.value, memo.value, moved]) });
    if (put) {   // 처음 값과 다른 것으로 보이게(노란 점) 창을 만든 뒤에 놓은 자리의 값을 넣음. 같은 날 구분만 바꾸면 반차 · 출장은 그대로
      moved = !!src; ps.value = put.pos; if (src || !put.pos || isOff(c)) lv.value = ''; if (src) { tin.value = src.t_in; tout.value = src.t_out; }
      ps.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const w = FR.dialog(`${m.name} · ${src ? dayText(put.from) + ' → ' : ''}${dayText(d)}`, f);
  }
  function editDay(d) {
    const x = info.get(d) || { label: '', hol: 0 }, label = el('input', { maxlength: 20, autocomplete: 'off', value: x.label }), hol = el('input', { type: 'checkbox', checked: !!x.hol });
    const w = FR.dialog(dayText(d), FR.form(null, [field('날 이름', label), el('label', { class: 'check' }, hol, '공휴일'), acts('저장')],
      async () => { await change('workDay', { day: d, label: label.value, hol: hol.checked }); w.close(); }));
  }

  // ---------- 그리기 ----------
  const chip = (d, m) => {
    const e = cell(d, m), t = `${e.t_in}~${e.t_out}`, tm = !isOff(e) && t !== (e.base || `${m.t_in}~${m.t_out}`) ? t : '', can = !m.deleted, ex = extraOf(e) > 0 && `초과 ${hours(extraOf(e))}`, same = ex && e.t_in === e.base.slice(0, 5);   // 색은 근무 · 휴무와 본인(me)인지로만. lv · ot 는 색이 없는 표시
    const b = el('button', { class: 'chip' + (isOff(e) ? ' off' : '') + (e.leave ? ' lv' : '') + (extraOf(e) ? ' ot' : '') + (m.id === me ? ' me' : ''), type: 'button', 'data-key': d + m.id, disabled: !can, draggable: can && !PHONE.matches ? 'true' : null, title: [m.name, m.job, !isOff(e) && t, ex, e.memo && `· ${e.memo}`].filter(Boolean).join(' '), onclick: () => editCell(d, m) }, m.name, (e.leave || tm || ex) && el('small', null, [e.leave, !same && tm, ex].filter(Boolean).join(' ')));
    b.addEventListener('dragstart', ev => { ev.dataTransfer.setData('text/plain', JSON.stringify([d, m.id])); ev.dataTransfer.effectAllowed = 'move'; });
    return b;
  };
  const dayCls = d => ((info.get(d) || {}).hol || dow(d) === 0 ? ' sun' : dow(d) === 6 ? ' sat' : '') + (d === D.today ? ' today' : '');

  const num = d => el('span', { class: 'num' }, String(+d.slice(8)));   // 오늘은 동그라미

  function grid() {
    const ym = ymOf(day), days = range(ym + '-01', last(ym)), rows = [...posOf(days), { id: '', name: '휴무' }], weeks = [];
    for (let a = monday(days[0]); a <= days[days.length - 1]; a = add(a, 7)) weeks.push(range(a, add(a, 6)));
    const out = d => ymOf(d) !== ym;   // 앞뒤 달의 날은 빈 칸
    const slot = (d, p) => {
      if (out(d)) return el('td', { class: 'none' });
      const td = el('td', { class: dayCls(d).trim() }, people(d).filter(m => { const e = cell(d, m); return p.id ? !isOff(e) && e.pos_id === p.id : isOff(e); }).map(m => chip(d, m)));
      if (!p.deleted) {
        for (const n of ['dragenter', 'dragover']) td.addEventListener(n, ev => { ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; td.classList.add('over'); }); td.addEventListener('dragleave', () => td.classList.remove('over'));
        td.addEventListener('drop', ev => { ev.preventDefault(); td.classList.remove('over'); let v; try { v = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch (_) { return; } if (Array.isArray(v)) drop(v[0], v[1], d, p.id); });
      }
      return td;
    };
    const date = d => (out(d) ? el('td', { class: 'none' }) : el('th', { scope: 'col', class: dayCls(d).trim() }, el('button', { type: 'button', 'aria-label': `${dayText(d)} 날 이름`, 'aria-current': d === D.today ? 'date' : null, onclick: () => editDay(d) }, num(d), info.get(d) && info.get(d).label && el('small', null, info.get(d).label))));
    const roll = ev => { const t = ev.currentTarget, r = t.getBoundingClientRect(), y = ev.clientY; if (y < r.top + 60) t.scrollTop -= 14; else if (y > r.bottom - 40) t.scrollTop += 14; };   // 끄는 동안 표의 위 · 아래 가장자리에 대면 표가 넘어감
    return el('div', { class: 'tb fix', ondragover: roll }, el('table', { class: 'week' }, el('thead', null, el('tr', null, el('th', { scope: 'col' }, '구분'), weeks[0].map(d => el('th', { scope: 'col', class: dow(d) === 0 ? 'sun' : dow(d) === 6 ? 'sat' : '' }, DOW[dow(d)])))),
      weeks.map(w => el('tbody', null, el('tr', { class: 'dates' }, el('th'), w.map(date)), rows.map(p => el('tr', { class: p.id ? '' : 'rest' }, el('th', { scope: 'row' }, p.name), w.map(d => slot(d, p))))))));
  }
  function month() {
    const ym = ymOf(day), days = range(ym + '-01', last(ym)), L = people(day), x = info.get(day);
    const line = (name, M) => [el('span', { class: 'pos' }, name), el('span', { class: 'chips' }, M.map(m => chip(day, m)))];
    return [el('div', { class: 'cal' }, [...DOW].map((w, i) => el('span', { class: 'dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') }, w)), Array.from({ length: dow(days[0]) }, () => el('span')),
      days.map(d => { const n = people(d).filter(m => !isOff(cell(d, m))).length, i = info.get(d); return el('button', { type: 'button', class: 'd' + dayCls(d) + (d === day ? ' sel' : ''), 'aria-pressed': String(d === day), 'aria-current': d === D.today ? 'date' : null, 'aria-label': `${dayText(d)} 근무 ${n}명`, onclick: () => { day = d; draw(); } }, num(d), el('small', null, i && i.label ? i.label : `${n}명`)); })),
    el('div', { class: 'dayhead' }, el('h2', null, dayText(day), x && x.label && el('small', null, x.label)), btn('날 이름', () => editDay(day))),
    FR.list([...posOf([day]).map(p => [p, L.filter(m => !isOff(cell(day, m)) && cell(day, m).pos_id === p.id)]).filter(([, M]) => M.length).map(([p, M]) => line(p.name, M)), ...(L.some(m => isOff(cell(day, m))) ? [line('휴무', L.filter(m => isOff(cell(day, m))))] : [])], 'card daylist')];
  }
  async function move(n) {
    day = n === 0 ? korNow() : addMonth(ymOf(day), n) + '-01'; await safe(load);
    const t = n === 0 && !PHONE.matches && main.querySelector('.week .dates .today'); if (t) t.scrollIntoView({ block: 'center' });
  }
  const safe = async fn => { try { await fn(); } catch (e) { if (!e.code) console.error(e); FR.toast(FR.message(e)); } };

  function draw() { const ym = ymOf(day), top = ym !== drawn; drawn = ym; FR.redraw(main, paint, { top }); }   // 다른 달이면 맨 위로
  function paint() {
    const ym = ymOf(day), any = D.entries.length > 0 || D.members.some(m => !m.deleted);
    main.replaceChildren(
      el('div', { class: 'bar work' }, FR.iconBtn('left', '지난달', () => move(-1)), el('h1', null, ymText(ym)), FR.iconBtn('right', '다음 달', () => move(1)), btn('오늘', () => move(0)),
        el('span', { class: 'gap' }), any && btn('월 집계', () => safe(sum)), any && btn('수정 기록', () => safe(logs))),
      ...(any ? [PHONE.matches ? month() : grid()].flat() : [FR.empty('멤버 없음', admin && el('a', { class: 'btn main', href: 'members.html' }, '멤버 추가'))]));
  }

  // ---------- 집계 · 기록 ----------
  async function sum() {
    const ym = ymOf(day), days = range(ym + '-01', last(ym)), all = D.members.filter(m => days.some(d => people(d).includes(m))), n = v => (v ? String(v) : '-');
    const rows = all.map(m => {
      const c = { work: 0, rest: 0, leave: 0, sick: 0, trip: 0, etc: 0, extra: 0 };
      for (const d of days) { if (!people(d).includes(m)) continue; const e = cell(d, m), l = e.leave; c.extra += extraOf(e);
        if (l === '연차') c.leave += 1; else if (HALF[l]) c.leave += HALF[l]; else if (l === '병가') c.sick++; else if (l === '출장') c.trip++; else if (l === '경조 휴가' || l === '기타') c.etc++;
        if (!isOff(e)) c.work += 1 - (HALF[l] || 0); else if (!e.leave || l === '대체 휴무') c.rest++; }
      return [m.name, ...[c.work, c.rest, c.leave, c.sick, c.trip, c.etc].map(n), c.extra ? `${+(c.extra / 60).toFixed(2)}시간` : '-'];
    });
    const how = FR.help('월 집계', el('dl', null, [['근무', '일한 날. 반차는 0.5일, 반반차는 0.75일로 셈. 출장 · 기타인 날도 들어감'], ['휴무', '쉬는 날 + 대체 휴무'], ['연차', '연차 1일 · 반차 0.5일 · 반반차 0.25일'], ['병가 · 출장', '그런 날의 수'], ['기타', '경조 휴가 + 기타'], ['초과', '멤버에 등록된 근무 시간보다 길게 일한 시간']].map(([a, b]) => [el('dt', null, a), el('dd', null, b)])), el('p', { class: 'sub' }, '아직 오지 않은 날도 그달 끝까지 셈'));
    FR.dialog(`${ymText(ym)} 집계`, [el('div', { class: 'scroll' }, rows.length ? FR.table(['이름', '근무', '휴무', '연차', '병가', '출장', '기타', '초과'], rows, 'sum') : FR.empty('근무 없음')), rows.length > 0 && el('div', { class: 'acts' }, btn('엑셀 내려받기', () => safe(async () => excel(all)), 'main'))], { big: true, help: how });
  }
  // 엑셀: 팀이 제출하던 「근무 현황」 파일의 모양 그대로. 첫 시트 = 날짜 × 사람 · 다음 = 사람마다 한 시트. 지난 날(오늘까지)은 회색, 초과는 주황, 공휴일은 분홍
  function excel(all) {
    const TEAM = '산림생태복원팀', GRAY = 'D9D9D9', OVER = 'FCD5B5', HOL = 'E6B9B8', HEAD = 'E6E0EC', NAME = 'C3D69B', BOX = 't t t t', ym = ymOf(day), days = range(ym + '-01', last(ym)), yy = ym.slice(2, 4), mm = +ym.slice(5), code = yy + ym.slice(5);
    const L = [...all].sort((a, b) => (b.job === '팀장') - (a.job === '팀장')), asOf = D.today.slice(2).replace(/-/g, '') + ' 기준';   // 팀장 먼저 · 나머지는 이름 순
    const look = (d, m) => {   // 한 사람의 하루를 엑셀의 말로
      const e = people(d).includes(m) ? cell(d, m) : null, x = info.get(d) || {}, soon = d > D.today, end = soon ? '(예정)' : ''; if (!e) return { kind: '', state: '', leave: '', memo: '', text: '', fill: soon ? null : GRAY };
      const off = isOff(e), t = `${e.t_in}~${e.t_out}`, leave = e.leave.replace('대체 휴무', '대체휴무'), over = extraOf(e) > 0;
      return { kind: x.hol ? `공휴일${x.label ? ` (${x.label})` : ''}` : e.plan ? '근무일' : '휴무일', state: leave ? leave + (over ? ' · 초과' : '') : off ? '휴무' : !e.plan ? `휴일근무${over ? ' · 초과' : ''}${end}` : over ? '초과' + end : soon ? '예정' : '정상', leave, memo: e.memo, t_in: off ? '' : e.t_in, t_out: off ? '' : e.t_out, text: off ? '휴' : t + (leave && `(${leave})`), fill: soon ? null : over ? OVER : GRAY };
    };
    const seen = L.map(m => days.map(d => look(d, m))), n = L.length, wide = seen.flat().some(x => x.text.length > 15) ? 23 : 17.375;
    const first = { name: '종합 요약', cols: [7.25, 7.875, ...L.map(() => wide)], freeze: [2, 3], merge: [`A${days.length + 4}:B${days.length + 4}`], rows: [
      { h: 17.25, cells: [{ v: `${yy}년 ${mm}월 1일 ~ ${yy}년 ${mm}월 ${days.length}일 ${TEAM} 근무 현황`, b: true, sz: 12, left: true }] },
      { h: 18, cells: [...Array(n + 1).fill(null), { v: asOf }] },
      { h: 25.5, cells: [{ v: yy + '년', b: true, fill: GRAY, line: 'm t m m' }, { v: mm + '월', b: true, fill: GRAY, line: 't t m m' }, ...L.map((m, i) => ({ v: m.name, b: true, line: i === n - 1 ? 't m m m' : 't t m m' }))] },
      ...days.map((d, k) => { const fill = (info.get(d) || {}).hol ? HOL : null; return { cells: [{ v: DOW[dow(d)], fill, line: 'm t t t' }, { v: k + 1, fill, line: BOX }, ...seen.map(S => ({ v: S[k].text, fill: S[k].fill, line: 'm m t t' }))] }; }),
      { h: 17.25, cells: [{ v: '서명', b: true, line: 'm t m m' }, { line: '- t m m' }, ...L.map((m, i) => ({ line: i === n - 1 ? 't m m m' : 't t m m' }))] }] };
    const each = L.map((m, i) => {
      const r = D.terms.find(x => x.member_id === m.id), wd = [...'1234560'].filter(x => r.days.includes(x));
      return { name: m.name, tab: '92D050', cols: [12, 6, 16.75, 8, 8, 16, 12, 34], freeze: [0, 4], merge: ['A1:H1'], rows: [
        { h: 20.25, cells: [{ v: `[${code}] ${TEAM} 근태 현황`, b: true, sz: 14 }] },
        { h: 20.25, cells: [...Array(7).fill(null), { v: asOf }] },
        { cells: [{ v: m.name, b: true, fill: NAME }, ...(wd.length ? [{ v: `주${wd.length}일` }, { v: '근무 : ' + wd.map(x => DOW[x]).join('') }, { v: FR.xlTime(r.t_in), fmt: 'h:mm' }, { v: FR.xlTime(r.t_out), fmt: 'h:mm' }, { v: `공휴일 ${r.hol_work ? '근무' : '휴무'} 계약` }] : [])] },
        { cells: ['날짜', '요일', '구분', '출근', '퇴근', '상태', '휴가 구분', '사유 · 메모'].map(v => ({ v, b: true, fill: HEAD, line: BOX })) },
        ...days.map((d, k) => { const x = seen[i][k], s = { fill: x.fill, line: BOX }, time = t => (t ? { v: FR.xlTime(t), fmt: 'hh:mm', ...s } : s); return { cells: [{ v: FR.xlDate(d), fmt: 'yyyy-mm-dd', ...s }, { v: DOW[dow(d)], ...s }, { v: x.kind, ...s }, time(x.t_in), time(x.t_out), { v: x.state, ...s }, { v: x.leave, ...s }, { v: x.memo, wrap: true, ...s }] }; })] };
    });
    FR.xlsx(`(제출용) ${code} ${TEAM} 근무 현황(${asOf.slice(0, 6)})`, [first, ...each]);
  }
  async function logs() {
    const ym = ymOf(day), { log } = await FR.call('workLog', { ym }), at = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(5, 16).replace('T', ' ').replace('-', '/');
    FR.dialog(`${ymText(ym)} 수정 기록`, log.length ? FR.list(log.map(x => [el('span', { class: 'sub' }, [at(x.at), x.who].filter(Boolean).join(' · ')), el('span', null, x.what), x.reason && FR.tag(x.reason, '')]), 'log') : FR.empty('기록 없음'), { big: true });
  }

  FR.start((box, user) => {
    main = box; admin = !user || user.role === 'admin'; me = user && !user.account ? user.id : ''; FR.store.del('workTeam');   // 예전 화면이 남긴 팀 고르기 값
    day = korNow();
    PHONE.addEventListener('change', () => D && draw());
    document.addEventListener('visibilitychange', () => { if (!document.hidden && D && !document.querySelector('dialog')) load().catch(() => {}); });   // 다른 창에 갔다 오면 새로 받음
    return load();
  });
})();
