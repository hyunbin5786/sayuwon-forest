// 나의 할일: 내가 담당인 할 일과 남에게 맡긴 일. 줄에서 바로 고치고 바로 저장. 규칙은 docs/화면/나의-할일.md
//   줄(row)은 한 번 만들어 두고 값만 새로 맞춘다(sync) — 다시 그려도 적던 글자 · 열어 둔 곳 · 스크롤이 그대로
(() => {
  const { el, btn, icon, iconBtn, tag, field, select, acts } = FR, W = '일월화수목금토';
  let main, D, view, list, tabs, add, seenW = 0, line = Promise.resolve(), busy = 0, openId = '', temp = '';   // temp = ?open= 으로 연 어제까지의 완료
  const rows = new Map();   // 할 일 → 줄

  // ---------- 서버 ----------
  // 한 줄로 세워 보냄. 답에 새 목록이 함께 와서 그대로 맞춤
  const act = (action, data) => { busy++; const p = line.then(() => FR.call(action, { ...data, open: temp })).then(r => { D = r; sync(); return r; }).finally(() => { busy--; }); line = p.catch(() => {}); return p; };
  const run = async (action, data) => { try { return await act(action, data); } catch (e) { if (!e.code) console.error(e); FR.toast(FR.message(e)); act('todoGet').catch(() => {}); return null; } };
  // 구분 하나 더하기 → 새 id. 먼저 새로 받아서, 다른 창에서 고친 구분을 예전 이름으로 되돌리지 않게 함
  const addList = async name => { await act('todoGet'); const old = D.lists.map(g => g.id); await act('todoLists', { items: [...D.lists, { id: '', name }], del: [] }); return (D.lists.find(g => !old.includes(g.id)) || { id: '' }).id; };
  const nameOf = id => (D.members.find(m => m.id === id) || {}).name || '';
  const left = d => Math.round((Date.parse(d) - Date.parse(D.today)) / 864e5);
  const when = d => { if (!d) return null; const n = left(d); return n < 0 ? tag(`${-n}일 지남`, 'red') : n ? tag(`${n}일 남음`, '') : tag('오늘', 'wait'); };
  const repeatText = r => (!r ? '' : r === 'd' ? '매일' : r[0] === 'w' ? `매주 ${[1, 2, 3, 4, 5, 6, 0].filter(n => r.includes(n)).map(n => W[n]).join('')}` : r === 'm31' ? '매달 말일' : `매달 ${r.slice(1)}일`);

  // 글자 칸: 나가면 저장. 저장하지 못한 글자는 칸에 남김. 그 사이 다른 사람이 같은 칸을 고쳤으면 물어봄
  function textBox(node, save) {
    let saved = '', draft = false;
    const go = async (v, was) => {
      draft = true;
      try { await save(v, was); saved = v; draft = false; }
      catch (e) {
        if (!e.code) console.error(e);
        if (e.code !== 'changed') { FR.toast(FR.message(e)); return; }
        try { await act('todoGet'); } catch (_) { return; }
        const theirs = saved; let mineToo = false;
        FR.confirm('그 사이 다른 사람이 고쳤습니다', '내 글로 저장', async () => { mineToo = true; await save(v, theirs); saved = v; draft = false; }, { text: theirs || '(비움)' }).addEventListener('close', () => { if (!mineToo) { draft = false; node.value = saved; node.dispatchEvent(new Event('input')); } });
      }
    };
    node.addEventListener('blur', () => { const v = node.value.trim(); if (v === saved) { draft = false; return; } if (!v && node.required) { node.value = saved; draft = false; return; } go(v, saved); });
    if (node.tagName === 'INPUT') node.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); node.blur(); } });
    node.put = v => { const same = node.value === saved; if (!draft && !same && node.value !== v && document.activeElement === node) return;   // 적는 중: 처음 본 값을 그대로 둬야 나갈 때 상대 글을 보여 주며 물음
      saved = v; if (!draft && (same || document.activeElement !== node)) { if (node.value !== v) node.value = v; } };
    node.dirty = () => draft || node.value.trim() !== saved;
    return node;
  }

  // ---------- 한 줄 ----------
  function makeRow(id) {
    let t; const say = s => `${t ? t.name : ''} ${s}`;
    const check = el('input', { type: 'checkbox', onchange: async () => { check.disabled = true; await run('todoDone', { id, day: t.repeat ? t.day : '' }); check.disabled = false; check.checked = false; } });
    const name = textBox(el('input', { class: 'flat nm', maxlength: 200, required: true, autocomplete: 'off', 'aria-label': '할 일' }), (v, was) => act('todoSet', { id, set: { name: v }, was: { name: was } }));
    const note = el('small', { class: 'note' }), state = el('span', { class: 'when' });
    const date = FR.date('마감일', '', v => run('todoSet', { id, set: { due: v }, was: { due: t.due } }), { none: '마감일 없음' }); date.classList.add('flat');
    const again = el('button', { class: 'btn flat', type: 'button', onclick: () => repeatOpen(t) });
    const who = FR.people('담당', [], [], (ids, plus, minus) => run('todoPeople', { id, add: plus, del: minus })); who.classList.add('flat');
    const mark = FR.pickNew('구분', '구분 없음', v => run('todoList', { id, list: v }), addList); mark.classList.add('flat');
    const grip = FR.grip('순서 바꾸기'), bin = iconBtn('bin', '빼기', () => FR.confirm(`「${t.name}」 을 뺄까요?`, '빼기', async () => { await act('todoDel', { id }); }, { warn: true, text: t.people.length > 1 || !t.mine ? '담당 모두의 목록에서 빠집니다.' : null }));
    const memo = textBox(el('textarea', { maxlength: 5000, rows: 1, placeholder: '메모', 'aria-label': '메모' }), (v, was) => act('todoSet', { id, set: { memo: v }, was: { memo: was } }));
    const long = FR.grow(memo, 3);
    const subs = el('ul', { class: 'subs' }), subRows = new Map(), plus = el('input', { class: 'plus', maxlength: 200, autocomplete: 'off', enterkeyhint: 'done', placeholder: '+ 세부 할 일', 'aria-label': '세부 할 일 더하기', onkeydown: async e => {
      if (e.key !== 'Enter' || e.isComposing) return; e.preventDefault(); const v = plus.value.trim(); if (!v) return; plus.value = '';   // 바로 비워서 이어 적을 수 있게 · 안 되면 적은 글자를 되돌려 놓음
      if (!await run('todoSub', { todo: id, name: v })) plus.value = [v, plus.value].filter(Boolean).join(' '); } });
    const skip = btn('', () => run('todoSkip', { id }), 'skip');
    const box = el('div', { class: 'inside' }, el('div', null, subs, plus), long, skip);
    const li = el('li', { class: 'todo', 'data-id': id }, el('div', { class: 'line' }, grip, el('label', { class: 'tick' }, check), el('div', { class: 'what' }, name, note), el('div', { class: 'meta' }, state, date, again, who, mark), bin), box);
    function subRow(sid) {
      let s; const c = el('input', { type: 'checkbox', onchange: () => run('todoSub', { todo: id, id: sid, on: c.checked, day: t.day }) });
      const n = textBox(el('input', { class: 'flat', maxlength: 200, required: true, autocomplete: 'off', 'aria-label': '세부 할 일' }), (v, was) => act('todoSub', { todo: id, id: sid, name: v, was })), by = el('small', { class: 'sub' });
      const node = el('li', null, el('label', { class: 'tick' }, c), n, by, iconBtn('bin', '세부 할 일 빼기', () => run('todoSub', { todo: id, id: sid, del: true })));
      return { node, n, put(x) { s = x; c.checked = s.done; c.setAttribute('aria-label', `${s.name} 끝냄`); n.put(s.name); n.classList.toggle('off', s.done); by.textContent = s.done && t.people.length > 1 ? s.who : ''; } };
    }
    return {
      li, fit: long.fit, open: long.open,
      dirty: () => name.dirty() || memo.dirty() || !!plus.value.trim() || [...subRows.values()].some(s => s.n.dirty()),
      put(x) {
        t = x; name.put(t.name); memo.put(t.memo); check.setAttribute('aria-label', say('끝냄'));
        state.replaceChildren(...[when(t.day)].filter(Boolean)); date.put(t.day); date.disabled = !!t.repeat; date.title = t.repeat ? '반복에서 바꿈' : '';
        again.replaceChildren(icon('repeat'), ...(t.repeat ? [el('span', null, repeatText(t.repeat))] : [])); again.title = t.repeat ? repeatText(t.repeat) : '반복'; again.setAttribute('aria-label', say(`반복 ${repeatText(t.repeat) || '없음'}`)); again.classList.toggle('none', !t.repeat);
        who.put(D.members, t.people, D.me);
        mark.hidden = !t.mine; mark.put(D.lists, t.list);
        const n = t.subs.filter(s => s.done).length, bits = [t.made_by !== D.me && nameOf(t.made_by) && `${nameOf(t.made_by)} 맡김`, t.more > 0 && `못 한 지난 날 ${t.more}일 더`, t.subs.length && `세부 ${n}/${t.subs.length}`].filter(Boolean);
        note.hidden = !bits.length; note.textContent = bits.join(' · '); box.classList.toggle('bare', !t.memo && !t.subs.length);
        skip.hidden = !(t.repeat && left(t.day) < 0 || t.more); skip.textContent = '못 한 지난 날 넘기기';
        for (const [k, r] of subRows) if (!t.subs.some(s => s.id === k)) { r.node.remove(); subRows.delete(k); }
        for (const s of t.subs) { if (!subRows.has(s.id)) { const r = subRow(s.id); subRows.set(s.id, r); subs.append(r.node); } subRows.get(s.id).put(s); }
        grip.hidden = !t.mine;
      },
    };
  }

  // ---------- 목록 ----------
  const VIEWS = () => [['today', '오늘까지', t => t.mine && t.day && t.day <= D.today], ['all', '전체', t => t.mine], ...D.lists.map(g => [g.id, g.name, t => t.mine && t.list === g.id]), ...(D.lists.length ? [['none', '구분 없음', t => t.mine && !t.list]] : []), ['sent', '맡긴 일', t => !t.mine], ['done', '오늘 완료', null]];
  const order = L => L.map((t, i) => [t, i]).sort(([a, i], [b, j]) => (a.day || '9999').localeCompare(b.day || '9999') || a.ord - b.ord || i - j).map(x => x[0]);   // 마감이 이른 것부터 · 같은 날은 끈 순서(끌지 않은 것 = 0 이 위) · 늦게 넣은 것이 위
  const show = v => { view = v; FR.store.set('todoView', v); add.turn(); sync(true); };
  const sync = top => FR.redraw(main, paint, { top });   // 다른 목록으로 가면 맨 위로 · 아니면 스크롤 자리 그대로
  function paint() {
    const V = VIEWS(), now = V.find(v => v[0] === view) || V[0]; view = now[0];
    tabs.replaceChildren(...V.map(([k, name, test]) => el('button', { class: 'pick', type: 'button', 'data-key': `pick-${k}`, 'aria-pressed': String(k === view), onclick: () => { temp = ''; show(k); } }, name, el('small', null, String(test ? D.todos.filter(test).length : D.done.length)))));
    add.put(); add.day();
    if (view === 'done') { list.replaceChildren(D.done.length ? FR.list(D.done.map(doneRow), 'dones') : FR.empty('오늘 완료한 일 없음')); return; }
    const L = order(D.todos.filter(now[2])), at = document.activeElement;
    for (const [id, r] of rows) if (!D.todos.some(t => t.id === id) && !(r.li.isConnected && r.li.contains(at) && r.dirty())) { r.li.remove(); rows.delete(id); }
    const nodes = L.map(t => { if (!rows.has(t.id)) rows.set(t.id, makeRow(t.id)); return rows.get(t.id).li; });
    let ul = list.querySelector('.todos');
    if (!nodes.length) { list.replaceChildren(FR.empty(view === 'today' ? '오늘까지 할 일 없음' : view === 'sent' ? '맡긴 일 없음' : '할 일 없음')); return; }
    if (!ul) { ul = el('ul', { class: 'todos' }); list.replaceChildren(ul); FR.sortable(ul, { can: (a, b) => dayOf(a) === dayOf(b), done: moved }); }
    // 글자를 적고 있는 줄은 옮기지 않고 나머지를 그 앞뒤로 (옮기면 적던 칸에서 나가짐)
    const keep = nodes.find(n => n.contains(at) && n.parentNode === ul), k = keep ? nodes.indexOf(keep) : -1;
    [...ul.children].forEach(n => { if (!nodes.includes(n) && !(n.contains(at) && rows.get(n.dataset.id)?.dirty())) n.remove(); });
    if ([...ul.children].filter(n => nodes.includes(n)).some((n, i) => n !== nodes[i]) || nodes.some(n => n.parentNode !== ul)) nodes.forEach((n, i) => { if (n !== keep) ul.insertBefore(n, i < k ? keep : null); });
    for (const t of L) rows.get(t.id).put(t);
    fitAll();
  }
  const fitAll = force => { for (const r of rows.values()) if (r.li.isConnected) r.fit(force); };   // 메모 칸의 높이 (다 넣은 뒤 한꺼번에)
  const dayOf = li => (D.todos.find(t => t.id === li.dataset.id) || {}).day;
  // 끌어 놓은 뒤: 그 날의 모든 할 일 가운데 지금 보이는 것들의 자리만 새 순서로 바꿔 보냄
  function moved(li) {
    const day = dayOf(li), all = order(D.todos.filter(t => t.mine && t.day === day)).map(t => t.id), seen = [...li.parentNode.children].map(n => n.dataset.id).filter(id => all.includes(id));
    let i = 0; run('todoOrder', { ids: all.map(id => (seen.includes(id) ? seen[i++] : id)) });
  }
  const clock = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(11, 16), date10 = iso => new Date(Date.parse(iso) + 9 * 3600e3).toISOString().slice(5, 10).replace('-', '/');
  const doneRow = d => [el('span', { class: 'what' + (d.todo === openId ? ' now' : '') }, d.name, el('small', { class: 'sub' }, [`${date10(d.at) === D.today.slice(5).replace('-', '/') ? '' : date10(d.at) + ' '}${clock(d.at)} ${d.who}`, d.day && `${+d.day.slice(5, 7)}월 ${+d.day.slice(8)}일 할 일`].filter(Boolean).join(' · '))), btn('되돌리기', () => run('todoUndo', { id: d.id }))];

  // ---------- 넣기 ----------
  // 사유원 운영 시스템의 나의 할일과 같은 모양 (사용자가 정함): 구분 · 이름 · ↵ / 반복 · 마감(매주는 요일 · 매달은 날짜). 담당은 넣은 뒤 줄에서 바꿈
  function addBar() {
    const name = el('input', { maxlength: 200, required: true, autocomplete: 'off', enterkeyhint: 'done', placeholder: '업무 직접 추가 (Enter)', 'aria-label': '새 할 일' });
    const mark = FR.pickNew('구분', '구분 없음', () => { marked = true; }, addList); let marked = false, touched = false;
    const date = FR.date('마감일', D.today); date.addEventListener('pick', () => { touched = true; });
    const due = el('label', { class: 'due' }, '마감', date), kind = FR.seg('반복', [['', '반복 없음'], ['x', '마감 없음'], ['d', '매일'], ['w', '매주'], ['m', '매달']], '', () => fit());
    let days = FR.days('요일', ''), num = dayPick(D.today); const more = el('div', { class: 'more-in' });
    const fit = () => more.replaceChildren(...{ '': [due], w: [days], m: [num] }[kind.read()] || []);
    const go = iconBtn('enter', '추가'); go.type = 'submit';
    const f = FR.form({ class: 'add card' }, [el('div', { class: 'top' }, mark, name, go), el('div', { class: 'how' }, kind, more)], async () => {
      const k = kind.read(), v = name.value, list = mark.read(), repeat = k === 'w' ? 'w' + days.read() : k === 'm' ? 'm' + num.value : k === 'd' ? k : '', day = k === 'x' ? '' : k ? D.today : date.read();
      if (repeat === 'w') throw Object.assign(new Error('need_dow'), { code: 'need_dow' });
      const old = new Set(D.todos.map(t => t.id)), find = () => D.todos.find(t => !old.has(t.id) && t.made_by === D.me && t.name === v.replace(/\s+/g, ' ').trim());
      await act('todoAdd', { name: v, due: day, people: [D.me], list });
      const t = find(); if (name.value === v) name.value = '';
      if (repeat && t) await run('todoSet', { id: t.id, set: { repeat, due: day }, was: { repeat: '', due: day } });   // 안 되면 반복 없는 할 일로 남고 까닭을 알림
      kind.put(''); days = FR.days('요일', ''); num = dayPick(D.today); touched = false; f.day(); fit(); name.focus();
      const x = find(), see = VIEWS().find(o => o[0] === view)[2]; if (x && !(see && see(x))) FR.toast(`추가했습니다 · ${[(D.lists.find(g => g.id === x.list) || {}).name, x.repeat ? repeatText(x.repeat) : x.due || '마감 없음'].filter(Boolean).join(' · ')}`);   // 지금 보는 목록에 없을 때만
    });
    f.put = () => { if (!marked && D.lists.some(g => g.id === view)) last = view; mark.put(D.lists, marked ? mark.read() : last); }; let last = '';
    f.day = () => { if (!touched) date.put(D.today); }; f.turn = () => { marked = false; last = ''; }; f.dirty = () => !!name.value.trim(); fit(); return f;
  }
  // 매달의 날짜: 31 = 말일 (그 달에 없는 날은 서버가 말일로 셈)
  const dayPick = (d, r) => select('날짜', Array.from({ length: 31 }, (_, i) => [String(i + 1), i === 30 ? '말일' : `${i + 1}일`]), r || String(+d.slice(8)));

  // ---------- 창 ----------
  function repeatOpen(t) {
    const r = t.repeat, days = FR.days('요일', r[0] === 'w' ? r.slice(1) : String(new Date(t.day || D.today).getUTCDay())), num = dayPick(t.day || D.today, r[0] === 'm' ? r.slice(1) : '');
    const from = FR.date('시작', t.due || D.today), kind = select('반복', [['', '없음'], ['d', '매일'], ['w', '매주'], ['m', '매달']], r[0] || '', () => fit());
    const a = field('요일', days), b = field('날짜', num), c = field('시작', from), fit = () => { a.hidden = kind.value !== 'w'; b.hidden = kind.value !== 'm'; c.hidden = !kind.value; };
    fit();
    const d = FR.dialog('반복', FR.form(null, [field('주기', kind), a, b, c, acts('저장')], async () => {
      const k = kind.value, v = k === 'w' ? 'w' + days.read() : k === 'm' ? 'm' + num.value : k; if (v === 'w') throw Object.assign(new Error('need_dow'), { code: 'need_dow' });
      await act('todoSet', { id: t.id, set: { repeat: v, due: k ? from.read() : r ? t.day : t.due }, was: { repeat: t.repeat, due: t.due } }); d.close();
    }));
  }
  async function trashOpen() {
    try { const { trash } = await FR.call('todoTrash'); FR.trashList('삭제된 할 일', trash, x => act('todoRestore', { id: x.id })); } catch (e) { if (!e.code) console.error(e); FR.toast(FR.message(e)); }
  }
  const listsOpen = () => FR.listEdit('구분', D.lists, (items, del) => act('todoLists', { items, del }));

  // todo.html?open=<id>: 그 할 일이 있는 목록을 열고 펼쳐 보임
  function openOne() {
    const t = D.todos.find(x => x.id === openId);
    if (!t) { if (D.done.some(x => x.todo === openId)) show('done'); else FR.toast('할 일을 찾지 못했습니다. 끝났거나 빠졌을 수 있습니다.'); return; }
    show(!t.mine ? 'sent' : t.day && t.day <= D.today ? 'today' : 'all'); const r = rows.get(openId); r.open(true); r.li.classList.add('now'); r.li.scrollIntoView({ block: 'center' });
  }

  FR.start(async box => {
    main = box; view = FR.store.get('todoView') || 'today'; openId = temp = new URLSearchParams(location.search).get('open') || '';
    D = await FR.call('todoGet', { open: openId });
    tabs = el('div', { class: 'tabs', role: 'group', 'aria-label': '목록' }); const more = el('button', { class: 'pick new', type: 'button', onclick: () => FR.addName(more, '새 구분', addList) }, icon('plus'), '구분 추가'); list = el('div', { class: 'todobox' }); add = addBar();
    main.replaceChildren(FR.bar('나의 할일', btn('삭제된 할 일', trashOpen), btn('구분', listsOpen)), add, el('div', { class: 'picks' }, tabs, more), list);
    add.day(); sync(); if (openId) openOne();
    new ResizeObserver(() => requestAnimationFrame(() => { if (list.offsetWidth !== seenW) { seenW = list.offsetWidth; fitAll(); } })).observe(list); document.fonts.addEventListener('loadingdone', () => fitAll(true));
    const quiet = () => !document.hidden && !busy && !document.querySelector('dialog,.pop,.dragging');
    const again = () => { if (quiet()) act('todoGet').catch(() => {}); };
    document.addEventListener('visibilitychange', again); setInterval(again, 60e3);   // 다른 사람이 고친 것을 받음
    addEventListener('beforeunload', e => { if (busy || add.dirty() || [...rows.values()].some(r => r.dirty())) e.preventDefault(); });
  }, { staff: true });
})();
