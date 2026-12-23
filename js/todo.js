// 나의 할일: 머리줄의 「나의 할일 · 과업 n」 단추와 그 단추로 여는 큰 창. 모든 화면이 읽고 common.js 가 로그인한 뒤 start 를 부름. 규칙은 docs/화면/나의-할일.md
//   창과 과업 카드는 한 번 만들어 두고 값만 새로 맞춘다(sync) — 창을 닫았다 열어도 적던 글자 · 펼친 곳 · 스크롤이 그대로
window.FR_TODO = (() => {
  const { el, btn, icon, select } = FR, W = '일월화수목금토', NONE = 'none', KINDS = [['', '반복 없음'], ['x', '마감 없음'], ['d', '매일'], ['w', '매주'], ['m', '매달']];
  let me, D = null, win = null, dlg = null, tab = 'main', line = Promise.resolve(), busy = 0, openId = '', temp = '';   // temp = ?open= 으로 연 어제까지의 완료
  const buttons = new Set(), lists = new Set();   // lists = 만들어 둔 과업 목록 모두

  // ---------- 서버 ----------
  // 한 줄로 세워 보냄. 답에 새 목록이 함께 와서 그대로 맞춤
  const act = (action, data) => { busy++; const p = line.then(() => FR.call(action, { ...data, open: temp })).then(r => { D = r; sync(); return r; }).finally(() => { busy--; }); line = p.catch(() => {}); return p; };
  const oops = e => { if (!e.code) console.error(e); FR.toast(FR.message(e)); };
  const run = async (action, data) => { try { return await act(action, data); } catch (e) { oops(e); act('todoGet').catch(() => {}); return null; } };
  const nameOf = id => (D.members.find(m => m.id === id) || {}).name || '';

  // ---------- 셈 ----------
  const left = d => Math.round((Date.parse(d) - Date.parse(D.today)) / 864e5), isDue = t => !!t.day && t.day <= D.today, isLate = t => !!t.day && t.day < D.today;
  const mine = () => D.todos.filter(t => t.mine), catOf = t => t.list || NONE;
  const kindOf = t => (t.repeat ? t.repeat[0] : t.due ? '' : 'x'), dayText = d => `${+d.slice(5, 7)}/${+d.slice(8)}(${W[new Date(d).getUTCDay()]})`;
  const repeatText = r => (r === 'd' ? '매일' : r[0] === 'w' ? `매주 ${[1, 2, 3, 4, 5, 6, 0].filter(n => r.includes(n)).map(n => W[n]).join('')}` : r === 'm31' ? '매달 말일' : `매달 ${r.slice(1)}일`);
  const order = L => L.map((t, i) => [t, i]).sort(([a, i], [b, j]) => (a.day || '9999').localeCompare(b.day || '9999') || a.ord - b.ord || i - j).map(x => x[0]);   // 마감이 이른 것부터 · 같은 날은 끈 순서(끌지 않은 것 = 0 이 위) · 늦게 넣은 것이 위
  // 구분들과 「구분 없음」 을 정한 차례로. 「구분 없음」 의 자리는 서버에 없어 이 브라우저가 기억 (처음은 맨 끝)
  const cats = () => { const L = D.lists.map(g => [g.id, g.name]), at = FR.store.get('todoNone'); L.splice(Number.isInteger(at) ? Math.min(at, L.length) : L.length, 0, [NONE, '구분 없음']); return L; };
  const catName = c => (cats().find(x => x[0] === c) || ['', ''])[1];

  // ---------- 하는 일 ----------
  async function finish(t, text) { if (await run('todoDone', { id: t.id, day: t.repeat ? t.day : '' })) FR.toast(text || '완료로 표시했습니다.'); }
  // 완료를 풂: 반복이 아니고 마감이 지났으면 오늘로
  async function undo(done, id) {
    if (!await run('todoUndo', { id: done })) return; const t = D.todos.find(x => x.id === id);
    if (t && !t.repeat && t.due && t.due < D.today) await run('todoSet', { id, set: { due: D.today }, was: { due: t.due } }); FR.toast('완료를 취소했습니다.');
  }

  // 글자 칸: 나가면 저장. 저장하지 못한 글자는 칸에 남김. 그 사이 다른 사람이 같은 칸을 고쳤으면 물어봄
  function textBox(node, save) {
    let saved = '', draft = false;
    const go = async (v, was) => {
      draft = true;
      try { await save(v, was); saved = v; draft = false; }
      catch (e) {
        if (e.code !== 'changed') return oops(e);
        try { await act('todoGet'); } catch (_) { return; }
        const theirs = saved; let mineToo = false;
        FR.confirm('그 사이 다른 사람이 고쳤습니다', '내 글로 저장', async () => { mineToo = true; await save(v, theirs); saved = v; draft = false; }, { text: theirs || '(비움)' }).addEventListener('close', () => { if (!mineToo) { draft = false; node.value = saved; node.dispatchEvent(new Event('input')); } });
      }
    };
    node.leave = async () => { const v = node.value.trim(); if (v === saved) { draft = false; return; } if (!v && node.required) { node.value = saved; draft = false; FR.toast('이름을 적어 주세요.'); return; } await go(v, saved); };
    if (node.tagName === 'INPUT') node.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); node.blur(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); node.value = saved; draft = false; node.blur(); } });   // Esc = 고치던 것을 그만둠 (창은 닫히지 않음)
    node.addEventListener('blur', () => { node.saving = node.leave(); });
    node.put = v => { const same = node.value === saved; if (!draft && !same && node.value !== v && document.activeElement === node) return;   // 적는 중: 처음 본 값을 그대로 둬야 나갈 때 상대 글을 보여 주며 물음
      saved = v; if (!draft && (same || document.activeElement !== node)) { if (node.value !== v) node.value = v; } };
    node.dirty = () => draft || node.value.trim() !== saved;
    return node;
  }

  // ---------- 과업 한 장 ----------
  const catSelect = onchange => { let last = ''; const s = el('select', { 'aria-label': '구분', onchange: onchange && (() => onchange(s.value === NONE ? '' : s.value)) }); s.put = v => { const L = [[NONE, '구분 없음'], ...D.lists.map(g => [g.id, g.name])], k = JSON.stringify(L); if (k !== last) { last = k; s.replaceChildren(...L.map(([a, b]) => el('option', { value: a }, b))); } s.value = v || NONE; if (s.selectedIndex < 0) s.value = NONE; }; return s; };
  const datesOf = Array.from({ length: 31 }, (_, i) => [String(i + 1), i === 30 ? '말일' : `${i + 1}일`]);   // 매달의 날짜: 31 = 말일 (그 달에 없는 날은 서버가 말일로 셈)
  const say = d => { const n = left(d); return n > 0 ? `${n}일 남음` : el('b', null, n ? `${-n}일 지남` : '오늘'); };

  function makeCard(id) {
    let t, wide = false;
    const set = (v, was) => run('todoSet', { id, set: v, was });
    const check = el('input', { type: 'checkbox', onchange: async () => { check.disabled = true; if (t.end) await undo(t.end, id); else await finish(t); check.disabled = false; check.checked = !!t.end; } });
    const title = btn('', () => { wide = true; look(); name.focus(); name.setSelectionRange(name.value.length, name.value.length); }, 'tk-title'); title.title = '눌러서 이름 고치기';
    const name = textBox(el('input', { class: 'tk-name', maxlength: 200, required: true, autocomplete: 'off', enterkeyhint: 'done', placeholder: '과업 이름', 'aria-label': '과업 이름' }), (v, was) => act('todoSet', { id, set: { name: v }, was: { name: was } }));
    name.addEventListener('blur', () => { wide = false; look(); name.saving.then(look); });
    const look = () => { const on = wide || name.dirty(); name.hidden = !on; title.hidden = on; };
    const again = el('span', { class: 'tk-repic' }), count = el('small', { class: 'tk-cnt' }), grip = FR.grip('순서 바꾸기');
    const bin = FR.iconBtn('trash', '이 과업 삭제', () => FR.confirm(`「${t.name}」 업무를 삭제할까요?`, '삭제', async () => { await act('todoDel', { id }); FR.toast(`「${t.name}」 삭제했습니다.`); }, { warn: true, text: [t.repeat && '반복 업무면 앞으로의 날짜도 모두 없어집니다.', (t.people.length > 1 || !t.mine) && '담당 모두의 목록에서 없어집니다.'].filter(Boolean).join(' ') || null })); bin.classList.add('tk-x');
    const cat = catSelect(v => run('todoList', { id, list: v }));
    // 반복을 바꾸면 요일 · 날짜는 오늘 것으로 시작. 반복이 없던 과업은 오늘(앞날이면 그 마감)부터
    const kind = select('반복', KINDS, '', k => {
      const now = new Date(D.today), repeat = k === 'w' ? `w${now.getUTCDay()}` : k === 'm' ? `m${now.getUTCDate()}` : k === 'd' ? k : '';
      return set({ repeat, due: k === 'x' ? '' : !k ? (t.repeat ? t.day : t.due) || D.today : t.repeat ? t.due : t.due > D.today ? t.due : D.today }, { repeat: t.repeat, due: t.due });
    });
    const days = FR.days('요일', '', v => { if (v) return set({ repeat: 'w' + v }, { repeat: t.repeat }); days.put(t.repeat.slice(1)); FR.toast('요일을 하나 이상 골라 주세요.'); });
    const num = select('매달 날짜', datesOf, '1', v => set({ repeat: 'm' + v }, { repeat: t.repeat }));
    const date = FR.date('마감', '', v => set({ due: v }, { due: t.due }), { none: '날짜 고르기' }), rest = el('small'), due = el('span', { class: 'tk-due' }, date, rest), when = el('span', { class: 'tk-when' });
    const past = btn('', () => run('todoSkip', { id }), 'tk-past');
    const who = FR.people('담당', [], [], (ids, plus, minus) => run('todoPeople', { id, add: plus, del: minus }));
    const subs = el('div', { class: 'tk-subs' }), subRows = new Map(), plus = el('input', { class: 'tk-subin', maxlength: 200, autocomplete: 'off', enterkeyhint: 'done', placeholder: '+ 세부 과업 추가 (적고 Enter)', 'aria-label': '세부 과업 추가', onkeydown: async e => {
      if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); const v = plus.value.trim(); if (!v) return; plus.value = '';   // 바로 비워서 이어 적을 수 있게 · 안 되면 적은 글자를 되돌려 놓음
      if (!await run('todoSub', { todo: id, name: v })) plus.value = [v, plus.value].filter(Boolean).join(' '); } }); subs.append(plus);
    const memo = textBox(el('textarea', { maxlength: 5000, rows: 1, placeholder: '메모', 'aria-label': '메모' }), (v, was) => act('todoSet', { id, set: { memo: v }, was: { memo: was } })), long = FR.grow(memo, 3);
    const li = el('li', { class: 'tk', 'data-id': id }, bin, el('div', { class: 'tk-main' }, grip, el('label', { class: 'tk-ck' }, check), title, name, again, count), el('div', { class: 'tk-meta' }, cat, kind, days, num, due, when, past, who), subs, long);
    function subRow(sid) {
      let s; const c = el('input', { type: 'checkbox', onchange: async () => {
        const on = c.checked, end = t.end, day = t.day; if (!await run('todoSub', { todo: id, id: sid, on, day })) return;
        if (!on && end) return undo(end, id);   // 하나라도 풀면 다시 열림
        const x = D.todos.find(y => y.id === id); if (on && x && x.day === day && x.subs.every(y => y.done)) await finish(x, '세부 과업을 모두 끝내 그날 완료로 표시했습니다.');
      } }), text = el('span'), x = btn('×', () => run('todoSub', { todo: id, id: sid, del: true }), 'tk-subx');
      return { node: el('div', { class: 'tk-sub' }, el('label', null, c, text), x), put(v) { s = v; c.checked = s.done; text.textContent = s.name; text.title = s.done && t.people.length > 1 ? s.who : ''; x.title = '세부 과업 빼기'; x.setAttribute('aria-label', `${s.name} 빼기`); this.node.classList.toggle('on', s.done); } };
    }
    return {
      li, fit: long.fit, open: long.open, dirty: () => name.dirty() || memo.dirty() || !!plus.value.trim(),
      put(x, mv) {
        t = x; const k = kindOf(t), day = t.end ? '' : t.day, seen = t.subs.filter(s => s.done).length;
        li.className = ['tk', t.end ? 'done' : isLate(t) ? 'late' : day === D.today ? 'today' : '', mv && 'mv', t.id === openId && 'now'].filter(Boolean).join(' '); grip.hidden = !mv;
        check.checked = !!t.end; check.setAttribute('aria-label', `${t.name} 완료`); check.title = t.end ? '체크를 풀면 다시 열림' : '체크하면 그날 완료';
        name.put(t.name); title.textContent = t.name; look(); memo.put(t.memo);
        again.hidden = !t.repeat; if (t.repeat) { again.replaceChildren(icon('turn'), KINDS.find(o => o[0] === k)[1]); again.title = `반복 · ${repeatText(t.repeat)}`; }
        count.hidden = !t.subs.length; count.textContent = `세부 ${seen}/${t.subs.length}`;
        cat.hidden = !t.mine; cat.put(t.list); kind.value = k; days.hidden = k !== 'w'; if (k === 'w') days.put(t.repeat.slice(1)); num.hidden = k !== 'm'; if (k === 'm') num.value = t.repeat.slice(1);
        due.hidden = !!t.repeat; date.put(t.due); rest.replaceChildren(t.due ? say(t.due) : '마감 없음');
        when.hidden = k !== 'd' && k !== 'm'; if (!when.hidden) when.replaceChildren(dayText(t.day), ' ', el('small', null, say(t.day)));
        const n = t.more + (isLate(t) ? 1 : 0); past.hidden = !t.repeat || !t.more; past.textContent = `지난 ${n}일 모두 완료`;
        who.put(D.members, t.people, D.me); const by = t.made_by !== D.me && nameOf(t.made_by); if (by && !who.title.endsWith('맡김')) who.title += ` · ${by} 맡김`;
        for (const [key, r] of subRows) if (!t.subs.some(s => s.id === key)) { r.node.remove(); subRows.delete(key); }
        for (const s of t.subs) { if (!subRows.has(s.id)) { const r = subRow(s.id); subRows.set(s.id, r); plus.before(r.node); } subRows.get(s.id).put(s); }
      },
    };
  }
  // 오늘 완료한 과업: 이름만. 체크를 풀면 다시 열림
  const clock = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(5, 16).replace('-', '/').replace('T', ' ');
  function doneCard(id) {
    let d; const check = el('input', { type: 'checkbox', checked: true, title: '체크를 풀면 다시 열림', onchange: async () => { check.disabled = true; await undo(d.id, d.todo); check.disabled = false; check.checked = true; } }), text = el('s'), li = el('li', { class: 'tk done', 'data-id': id }, el('div', { class: 'tk-main' }, el('label', { class: 'tk-ck' }, check), el('span', { class: 'tk-title' }, text)));
    return { li, fit() {}, dirty: () => false, put(x) { d = x; text.textContent = d.name; check.setAttribute('aria-label', `${d.name} 완료 취소`); li.title = [`${clock(d.at)} ${d.who}`, d.day && dayText(d.day)].filter(Boolean).join(' · '); li.classList.toggle('now', d.todo === openId); } };
  }

  // ---------- 과업 목록: put(보일 과업) — 카드는 다시 쓰고 자리만 맞춤 ----------
  function taskList(empty, { make = makeCard, drag } = {}) {
    const cards = new Map(), ul = el('ul', { class: 'tk-list' }), none = empty && el('p', { class: 'td-hint' }, empty), box = el('div', null, none, ul);
    if (drag) FR.sortable(ul, { can: (a, b) => dayOf(a) === dayOf(b), done: moved });
    box.put = L => {
      const at = document.activeElement, kept = c => c.li.isConnected && c.li.contains(at) && c.dirty(), mv = !!drag && L.filter(t => t.mine).length > 1;
      for (const [id, c] of cards) if (!L.some(t => t.id === id) && !kept(c)) { c.li.remove(); if (!c.dirty() || !D.todos.some(t => t.id === id)) cards.delete(id); }
      const nodes = L.map(t => { if (!cards.has(t.id)) cards.set(t.id, make(t.id)); return cards.get(t.id).li; });
      // 글자를 적고 있는 카드는 옮기지 않고 나머지를 그 앞뒤로 (옮기면 적던 칸에서 나가짐)
      const keep = nodes.find(n => n.contains(at) && n.parentNode === ul), k = keep ? nodes.indexOf(keep) : -1;
      if ([...ul.children].filter(n => nodes.includes(n)).some((n, i) => n !== nodes[i]) || nodes.some(n => n.parentNode !== ul)) nodes.forEach((n, i) => { if (n !== keep) ul.insertBefore(n, i < k ? keep : null); });
      for (const t of L) cards.get(t.id).put(t, mv && t.mine);
      ul.hidden = !ul.childElementCount; if (none) none.hidden = !ul.hidden;
    };
    box.cards = cards; lists.add(box); return box;
  }
  const dayOf = li => (D.todos.find(t => t.id === li.dataset.id) || {}).day;
  // 끌어 놓은 뒤: 그 날의 모든 과업 가운데 지금 보이는 것들의 자리만 새 순서로 바꿔 보냄
  function moved(li) {
    const day = dayOf(li), all = order(mine().filter(t => t.day === day)).map(t => t.id), seen = [...li.parentNode.children].map(n => n.dataset.id).filter(id => all.includes(id));
    let i = 0; run('todoOrder', { ids: all.map(id => (seen.includes(id) ? seen[i++] : id)) });
  }
  const fitAll = force => { for (const l of lists) for (const c of l.cards.values()) if (c.li.isConnected) c.fit(force); };   // 메모 칸의 높이 (다 넣은 뒤 한꺼번에)

  // ---------- 칸 조각 ----------
  const heading = sub => { const h = el('h3', { class: 'td-h' + (sub ? ' sub' : '') }); h.put = (name, text, late) => h.replaceChildren(name, ' ', el('small', null, text, late ? [' · ', el('b', null, late)] : null)); return h; };
  const fold = (label, list) => { const s = el('summary'), d = el('details', { class: 'td-more', ontoggle: () => fitAll() }, s, list); d.put = (L, show = L.length) => { d.hidden = !show; s.textContent = label(L.length); list.put(L); }; return d; };
  const column = (top, body, cls) => el('section', { class: 'td-col' + (cls ? ' ' + cls : '') }, el('div', { class: 'td-fix' }, top), el('div', { class: 'td-scroll' }, body));
  const doneFold = label => fold(label, taskList(null, { make: doneCard })), doneOf = test => D.done.filter(test);
  // 한 구분의 목록들. all = 앞으로 할 것까지 (구분 탭 · 맡긴 일) · 아니면 오늘까지만 + 「내 업무 전체」 (메인의 두 칸)
  function catLists(all) {
    const now = taskList(all ? '할 업무가 없습니다.' : '오늘 할 업무가 없습니다.', { drag: true }), head = el('h4', { class: 'td-cat' }), later = taskList(null, { drag: true }), done = doneFold(n => `오늘 완료한 것 ${n}개`), whole = !all && fold(n => `내 업무 전체 ${n}개`, taskList('아직 업무가 없습니다. 위에서 추가하세요.'));
    return { nodes: [now, head, later, done, whole], put(L, h, name, ended, dones) {
      const a = order(L.filter(t => (all ? t.day : isDue(t)))), b = order(L.filter(t => !t.day)), late = a.filter(t => isLate(t) || t.more).length;
      h.put(name, `할 일 ${a.length}개`, late && `밀린 것 ${late}개`); now.put(a); head.hidden = !b.length; head.replaceChildren('마감 없음 ', el('small', null, `${b.length}개`)); later.put(b); done.put(dones);
      if (whole) whole.put([...L, ...ended].sort((x, y) => x.name.localeCompare(y.name, 'ko')), true);
    } };
  }

  // ---------- 개인 업무 입력 ----------
  // 구분 · 이름 · ↵ / 반복 · 마감(매주는 요일 · 매달은 날짜). 늘 나에게 들어가고 담당은 넣은 뒤 카드에서 바꿈
  function addBar() {
    const name = el('input', { maxlength: 200, required: true, autocomplete: 'off', enterkeyhint: 'done', placeholder: '업무 직접 추가 (Enter)', 'aria-label': '새 업무' }), cat = catSelect(); let touched = false;
    const date = FR.date('마감', D.today), due = el('label', { class: 'due' }, '마감', date), kind = FR.seg('반복', KINDS, '', () => fit()), more = el('div', { class: 'more-in' }); date.addEventListener('pick', () => { touched = true; });
    const now = () => new Date(D.today), days = FR.days('요일', String(now().getUTCDay())), num = select('날짜', datesOf, String(now().getUTCDate()));
    const fit = () => more.replaceChildren(...{ '': [due], w: [days], m: [num] }[kind.read()] || []), go = FR.iconBtn('enter', '추가'); go.type = 'submit';
    const f = FR.form({ class: 'td-add' }, [el('div', { class: 'top-in' }, cat, name, go), el('div', { class: 'how' }, kind, more)], async () => {
      const k = kind.read(), v = name.value, list = cat.value === NONE ? '' : cat.value, repeat = k === 'w' ? 'w' + days.read() : k === 'm' ? 'm' + num.value : k === 'd' ? k : '', day = k === 'x' ? '' : k ? D.today : date.read();
      if (repeat === 'w') throw Object.assign(new Error('need_dow'), { code: 'need_dow' });
      const old = new Set(D.todos.map(t => t.id)), clean = v.replace(/\s+/g, ' ').trim();
      await act('todoAdd', { name: v, due: day, people: [D.me], list });
      const t = D.todos.find(x => !old.has(x.id) && x.made_by === D.me && x.name === clean); if (name.value === v) name.value = '';
      const ok = !repeat || !t || await run('todoSet', { id: t.id, set: { repeat, due: day }, was: { repeat: '', due: day } });   // 안 되면 반복 없는 과업으로 남고 까닭을 알림
      kind.put(''); days.put(String(now().getUTCDay())); num.value = String(now().getUTCDate()); touched = false; f.put(); fit(); name.focus();
      if (ok) FR.toast(`「${clean}」 추가했습니다${repeat ? ` · ${repeatText(repeat)}` : k === 'x' ? ' · 마감 없음' : ''}`);
    });
    f.cat = v => { cat.put(v); }; f.put = () => { cat.put(cat.value); if (!touched) date.put(D.today); }; f.dirty = () => !!name.value.trim(); f.cat(''); fit(); return f;
  }

  // ---------- 탭마다의 화면 ----------
  const adds = new Set();
  function mainView() {
    const add = addBar(), head = heading(true), due = taskList('오늘 마감인 과업이 없습니다.', { drag: true }), done = doneFold(n => `오늘 완료한 과업 ${n}개 (체크를 풀면 다시 열림)`); adds.add(add);
    const side = i => {
      const key = `todoCol${i + 2}`, s = el('select', { 'aria-label': `구분 (${i + 2}째 칸)`, onchange: () => { FR.store.set(key, s.value); sync(); } }), h = heading(), body = catLists(false); let last = '';
      return { node: column([el('label', { class: 'td-pick' }, '구분', s), h], body.nodes, 'pickcol'), put() {
        const L = cats(), k = JSON.stringify(L); if (k !== last) { last = k; s.replaceChildren(...L.map(([a, b]) => el('option', { value: a }, b))); }
        const want = FR.store.get(key), c = (L.find(x => x[0] === want) || L[Math.min(i, L.length - 1)])[0]; s.value = c;
        body.put(mine().filter(t => catOf(t) === c), h, catName(c), (D.ended || []).filter(t => t.mine && catOf(t) === c), doneOf(d => d.mine && (d.list || NONE) === c));
      } };
    }, a = side(0), b = side(1), top = heading(); top.put('개인 업무 입력', ''); top.classList.add('first');
    return { node: el('div', { class: 'td-cols three' }, column([top, add, head], [due, done]), a.node, b.node), done, put() {
      const L = order(mine().filter(isDue)), late = L.filter(isLate).length; add.put(); head.put('오늘까지', `${L.length}개`, late && `지난 마감 ${late}개`); due.put(L); done.put(doneOf(d => d.mine !== false)); a.put(); b.put();
    } };
  }
  function catView(c) {   // c = 구분 · 'none' = 구분 없음 · 'sent' = 맡긴 일
    const sent = c === 'sent', add = !sent && addBar(), h = heading(), body = catLists(true); if (add) { adds.add(add); add.cat(c === NONE ? '' : c); }
    return { node: el('div', { class: 'td-cols' }, column([h, add], body.nodes)), done: body.nodes[3], put() { if (add) add.put(); body.put(D.todos.filter(t => (sent ? !t.mine : t.mine && catOf(t) === c)), h, sent ? '맡긴 일' : catName(c), [], doneOf(d => (sent ? d.mine === false : d.mine && (d.list || NONE) === c))); } };
  }
  const views = new Map();
  const drop = k => { const v = views.get(k); views.delete(k); if (v) for (const l of lists) if (v.node.contains(l)) lists.delete(l); };

  // ---------- 큰 창 ----------
  function build() {
    const title = el('h2', null, `나의 할일 · ${me.name}`), tabs = el('div', { class: 'td-tabs' }), pick = el('select', { 'aria-label': '구분', onchange: () => go(pick.value) }), sum = el('small', { class: 'td-sum' }), body = el('div', { class: 'td-body' }, FR.wait(4));
    const reload = btn('↻ 새로고침', async () => {
      reload.disabled = true; reload.textContent = '불러오는 중…';
      try { await act('todoGet'); FR.toast(`최신 내용으로 다시 불러왔습니다 (${new Date(Date.now() + 9 * 3600e3).toISOString().slice(11, 16)}).`); } catch (e) { oops(e); } finally { reload.disabled = false; reload.textContent = '↻ 새로고침'; }
    }), set = btn('설정', () => { if (!D) return; set.classList.add('main'); settingsOpen().addEventListener('close', () => set.classList.remove('main')); }), x = FR.iconBtn('close', '닫기', close); x.classList.add('td-x');
    reload.setAttribute('aria-label', '새로고침');
    const node = el('div', { class: 'td' }, el('div', { class: 'td-head' }, title, tabs, el('label', { class: 'td-pick phone' }, '구분', pick), sum, el('div', { class: 'td-btns' }, reload, set, x)), body); let last = '', shown = null;
    new ResizeObserver(() => requestAnimationFrame(() => { if (body.offsetWidth !== node.seen) { node.seen = body.offsetWidth; fitAll(); } })).observe(body); document.fonts.addEventListener('loadingdone', () => fitAll(true));
    return { node, body, put() {
      const T = [['main', '메인'], ...cats(), ['sent', '맡긴 일']], k = JSON.stringify(T); if (!T.some(o => o[0] === tab)) tab = 'main';
      if (k !== last) { last = k; tabs.replaceChildren(FR.seg('구분', T, tab, go)); pick.replaceChildren(...T.map(([a, b], i) => el('option', { value: a }, i ? b : '오늘까지'))); for (const v of [...views.keys()]) if (!T.some(o => o[0] === v)) drop(v); }
      tabs.firstChild.put(tab); pick.value = tab;
      if (!views.has(tab)) views.set(tab, tab === 'main' ? mainView() : catView(tab));
      if (shown !== views.get(tab)) { shown = views.get(tab); body.replaceChildren(shown.node); }
      for (const v of views.values()) v.put();
      const n = tab === 'main' ? null : D.todos.filter(t => isDue(t) && (tab === 'sent' ? !t.mine : t.mine && catOf(t) === tab)).length; sum.textContent = n == null ? '' : `${T.find(o => o[0] === tab)[1]} 남은 것 ${n}개`;
    } };
  }
  const go = k => { tab = k; openId = temp = ''; if (!D) return; win.put(); fitAll(); if (dlg) dlg.scrollTop = 0; };
  function sync() {
    const n = mine().filter(isDue).length; for (const b of buttons) b.count(n);
    if (dlg) { FR.redraw(win.node, () => win.put()); fitAll(); if (setBox) setBox.put(); }
  }

  let rolled = [];   // 닫을 때의 스크롤 자리
  const rolls = () => [dlg, ...win.node.querySelectorAll('*')].filter(n => n.scrollTop);
  const close = () => { if (dlg) { leaving(); dlg.close(); } };
  const leaving = () => { rolled = rolls().map(n => [n === dlg ? null : n, n.scrollTop]); const at = document.activeElement; if (at && win.node.contains(at)) at.blur(); };   // 적던 칸에서 나가야 저장됨
  async function open(id) {
    if (dlg) return; if (!win) win = build();
    const d = dlg = FR.dialog('나의 할일', win.node, { bare: true, cls: 'todowin' });
    d.addEventListener('cancel', e => { if (e.target === d) leaving(); });
    d.addEventListener('close', e => { if (e.target !== d) return; dlg = null; win.node.remove(); if (/\/todo\.html$/.test(location.pathname)) { history.replaceState(null, '', 'index.html'); document.title = document.title.replace('나의 할일 · ', ''); } });   // 닫은 뒤 새로고침하면 창 없이 첫 화면
    // 창 밖을 누르면 닫힘 (떠 있던 달력 · 담당 상자를 닫으려고 누른 것은 빼고)
    const out = e => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); }; let down = false;
    const press = e => { down = out(e) && !document.querySelector('.pop'); }; addEventListener('pointerdown', press, true); d.addEventListener('click', e => { if (down && out(e)) close(); }); d.addEventListener('close', () => removeEventListener('pointerdown', press, true));
    if (D) { sync(); for (const [n, y] of rolled) (n || d).scrollTop = y; }
    try { await act('todoGet'); } catch (e) { if (!D) { if (!e.code) console.error(e); win.body.replaceChildren(FR.error(FR.message(e))); } }
    if (id && D && dlg === d) openOne(id);
  }
  // 그 과업이 있는 탭을 열고 그 카드를 보여 줌
  function openOne(id) {
    const t = D.todos.find(x => x.id === id), d = D.done.find(x => x.todo === id); if (!t && !d) return FR.toast('할 일을 찾지 못했습니다. 끝났거나 빠졌을 수 있습니다.');
    tab = t ? (!t.mine ? 'sent' : isDue(t) ? 'main' : catOf(t)) : d.mine === false ? 'sent' : 'main'; openId = id; sync(); if (!t) views.get(tab).done.open = true;
    const li = views.get(tab).node.querySelector('.tk.now'); if (!li) return; for (const l of lists) { const c = l.cards.get(id); if (c && c.li === li && c.open) c.open(); } li.scrollIntoView({ block: 'center' });
  }

  // ---------- 설정 ----------
  let setBox = null;
  function settingsOpen() {
    const ul = el('div', { class: 'cat-list' }), addBox = el('div'), trash = el('div');
    // 구분은 고칠 때마다 먼저 새로 받아서, 다른 창에서 고친 것을 예전 값으로 되돌리지 않게 함
    const save = async change => { try { await act('todoGet'); await act('todoLists', { items: change(D.lists), del: [] }); } catch (e) { oops(e); } };
    const row = ([id, name]) => {
      const box = id === NONE ? el('span', { class: 'cat-nm' }, name) : textBox(el('input', { class: 'cat-nm', maxlength: 30, required: true, autocomplete: 'off', 'aria-label': '구분 이름' }), async v => { await act('todoGet'); await act('todoLists', { items: D.lists.map(g => (g.id === id ? { id, name: v } : g)), del: [] }); });
      if (id !== NONE) box.put(name);
      return el('div', { class: 'cat-row', 'data-id': id }, FR.grip('구분 순서'), box, id !== NONE && btn('×', () => { const n = D.todos.filter(t => t.mine && t.list === id).length; FR.confirm(`구분 「${name}」을 삭제할까요?`, '삭제', async () => { await act('todoGet'); await act('todoLists', { items: D.lists.filter(g => g.id !== id), del: [id] }); }, { warn: true, text: `이 구분의 업무 ${n}개는 지워지지 않고 「구분 없음」으로 옮겨집니다.` }); }, 'cat-x'));
    };
    FR.sortable(ul, { done: async () => { const ids = [...ul.children].map(n => n.dataset.id); FR.store.set('todoNone', ids.indexOf(NONE)); await save(L => L.map((g, i) => [g, i]).sort(([a, i], [b, j]) => (ids.indexOf(a.id) + 1 || 99) - (ids.indexOf(b.id) + 1 || 99) || i - j).map(x => x[0])); } });
    const plus = () => {
      const i = el('input', { maxlength: 30, required: true, autocomplete: 'off', enterkeyhint: 'done', placeholder: '새 구분 이름', 'aria-label': '새 구분 이름' });
      addBox.replaceChildren(FR.form({ class: 'cat-add' }, [i, el('button', { class: 'btn main' }, '추가')], async () => { await act('todoGet'); await act('todoLists', { items: [...D.lists, { id: '', name: i.value }], del: [] }); base(); addBox.firstChild.focus(); })); i.focus();
    }, base = () => addBox.replaceChildren(btn('＋ 구분 추가', plus, 'wide cat-new')); base();
    let last = ''; const put = () => { const L = cats(), k = JSON.stringify(L); if (k === last) return; last = k; FR.redraw(ul, () => ul.replaceChildren(...L.map(row))); };
    setBox = { put }; put();
    const old = async () => { trash.replaceChildren(FR.wait(2)); try { const r = await FR.call('todoTrash'); trash.replaceChildren(FR.trashBox('삭제된 할 일', r.trash, x => act('todoRestore', { id: x.id }))); } catch (e) { trash.replaceChildren(FR.error(FR.message(e))); } };
    const d = FR.settings('나의 할일 설정', [['구분', el('div', null, ul, addBox)], ['삭제된 할 일', trash, old]]); d.addEventListener('close', () => { setBox = null; }); return d;
  }

  // ---------- 머리줄의 단추 · 시작 ----------
  function button() {
    const n = el('span', { class: 'n', hidden: true }), b = el('button', { class: 'todobtn', type: 'button', 'aria-label': '나의 할일', onclick: () => open() }, '나의 할일', n);
    b.count = k => { n.hidden = !k; n.textContent = `과업 ${k}`; b.setAttribute('aria-label', k ? `나의 할일 · 오늘까지 과업 ${k}개` : '나의 할일'); }; if (D) b.count(mine().filter(isDue).length);
    buttons.add(b); return b;
  }
  function start(user) {
    me = user; const q = new URLSearchParams(location.search), here = /\/todo\.html$/.test(location.pathname); FR.store.del('todoView');   // 예전 화면이 남긴 목록 고르기 값
    if (here) { temp = q.get('open') || ''; open(temp); } else act('todoGet').catch(() => {});
    const quiet = () => !document.hidden && !busy && !document.querySelector('.pop,.dragging') && ![...document.querySelectorAll('dialog[open]')].some(d => d !== dlg);
    const again = () => { if (quiet()) act('todoGet').catch(() => {}); };
    document.addEventListener('visibilitychange', again); setInterval(again, 60e3);   // 다른 사람이 고친 것을 받음
    addEventListener('beforeunload', e => { if (busy || [...adds].some(f => f.dirty()) || [...lists].some(l => [...l.cards.values()].some(c => c.dirty()))) e.preventDefault(); });
  }
  return { button, start, open };
})();
