// 멤버 관리: 모든 칸을 표에서 바로 고침 (고르거나 칸에서 나가면 저장). 근무일정표가 이 값으로 채워짐
(() => {
  const { el, field, btn, select, acts } = FR, HEAD = ['이름', '직책', '연락처', '권한', '근무 시간', '근무 요일', '공휴일', ''];
  let main, D, body, count, find = '', line = Promise.resolve(), busy = 0;
  const wait = new Map();   // 멤버 → 아직 안 보낸 칸
  const live = L => L.filter(x => !x.deleted);

  // ---------- 칸 조각 (표와 추가 창이 같이 씀) ----------
  const typeOpts = cur => { const L = live(D.types).map(t => t.name); if (cur && !L.includes(cur)) L.push(cur); return L.sort().map(t => [t, t]); };   // 목록에서 뺀 시간을 쓰는 사람도 그대로 보임
  const JOB = [['', '팀원'], ['팀장', '팀장']], ROLE = [['member', '직원'], ['admin', '관리자']], HOL = [['', '휴무'], ['1', '근무']];
  const typeOf = m => (m.t_in ? `${m.t_in}~${m.t_out}` : '08:00~18:00');
  const typeSet = v => ({ t_in: v.slice(0, 5), t_out: v.slice(6) });
  const trash = (label, onclick) => { const b = FR.iconBtn('bin', label, onclick); b.title = '빼기'; return b; };

  // ---------- 표 ----------
  async function load() { D = await FR.call('memberList'); FR.redraw(main, draw); }
  function draw() {
    const search = el('input', { type: 'search', placeholder: '이름 찾기', 'aria-label': '이름 찾기', value: find, oninput: () => { find = search.value; fill(); body.closest('.tb').scrollTop = 0; } });
    body = el('tbody'); count = el('span', { class: 'count' });
    main.replaceChildren(
      FR.bar(['멤버 관리 ', count], search, btn('멤버 추가', addOpen, 'main'), btn('삭제된 멤버', trashOpen), btn('구분', () => names('pos')), btn('근무 시간', () => names('type')), btn('관리자 계정', accountOpen)),
      FR.table(HEAD, body, 'mt fix'));
    fill();
  }
  function fill() {
    const q = find.trim(), L = D.members.filter(m => m.name.includes(q));
    count.textContent = L.length === D.members.length ? `${L.length}명` : `${L.length} / ${D.members.length}명`;
    body.replaceChildren(...(L.length ? L.map(row) : [el('tr', { class: 'none' }, el('td', { colspan: HEAD.length }, FR.empty('멤버 없음')))]));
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
    const cells = [name, select(n('직책'), JOB, m.job, v => save(m, { job: v })), FR.phone(n('연락처'), m.phone, v => save(m, { phone: v })), select(n('권한'), ROLE, m.role, v => save(m, { role: v })),
      select(n('근무 시간'), typeOpts(typeOf(m)), typeOf(m), v => save(m, typeSet(v))),
      FR.days(n('근무 요일'), m.days, v => save(m, { days: v })), select(n('공휴일'), HOL, m.hol_work ? '1' : '', v => save(m, { hol_work: !!v })), trash(n('빼기'), () => remove(m))];
    return el('tr', null, cells.map((c, i) => { const td = el('td', { class: `c${i}` }, c); if (HEAD[i]) td.dataset.h = HEAD[i]; return td; }));
  }
  const remove = m => FR.confirm(`${m.name} 멤버를 뺄까요?`, '빼기', async () => { await FR.call('memberDel', { id: m.id }); await load(); }, { warn: true });

  // ---------- 멤버 추가 ----------
  function addOpen() {
    const name = el('input', { required: true, maxlength: 30, autocomplete: 'off' }), job = select('직책', JOB, ''), phone = FR.phone('연락처', ''), role = select('권한', ROLE, 'member');
    const ty = select('근무 시간', typeOpts(), live(D.types)[0].name), days = FR.days('근무 요일', '12345'), hol = select('공휴일', HOL, '');
    const d = FR.dialog('멤버 추가', FR.form(null, [field('이름', name), el('div', { class: 'two' }, field('직책', job), field('권한', role)), field('연락처', phone), field('근무 시간', ty),
      field('근무 요일', days), field('공휴일', hol), acts('추가')],
    async () => {
      await FR.call('memberSave', { name: name.value, job: job.value, phone: phone.read(), role: role.value, ...typeSet(ty.value), days: days.read(), hol_work: !!hol.value });
      d.close(); await load();
    }));
  }

  // 뺀 멤버를 보고 되살림 (지난 근무표는 그대로 · 빠져 있던 동안은 비어 있고 오늘부터 다시 채워짐 — 서버의 memberRestore)
  async function trashOpen() {
    try { const { trash } = await FR.call('memberTrash'); FR.trashList('삭제된 멤버', trash, async x => { await FR.call('memberRestore', { id: x.id }); await load(); }); } catch (e) { if (!e.code) console.error(e); FR.toast(FR.message(e)); }
  }

  // ---------- 관리자 계정 (직원이 아닌 로그인 하나) ----------
  async function accountOpen() {
    let a; try { a = (await FR.call('accountGet')).account; } catch (e) { FR.toast(FR.message(e)); return; }
    const f = FR.passFields(a ? a.name : '관리자', !!a);
    const d = FR.dialog('관리자 계정', FR.form(null, [f.nodes, acts('저장')], async () => { await FR.call('accountSave', f.read()); d.close(); FR.toast('저장됨'); }));
  }

  // ---------- 구분 · 근무 시간 목록 ----------
  function names(kind) {
    const type = kind === 'type', save = async (items, del) => { await FR.call('listSave', { kind, items, del }); await load(); };
    const make = x => {
      const [a, z] = x ? x.name.split('~') : ['08:00', '18:00'], tin = el('input', { type: 'time', required: true, 'aria-label': '출근', value: a }), tout = el('input', { type: 'time', required: true, 'aria-label': '퇴근', value: z });
      return { nodes: [tin, '~', tout], first: tin, read: () => `${tin.value}~${tout.value}` };
    };
    FR.listEdit(type ? '근무 시간' : '구분', live(type ? D.types : D.pos), save, type ? { make, sort: false } : {});
  }

  FR.start(box => {
    main = box;
    addEventListener('beforeunload', e => { if (busy) e.preventDefault(); });   // 저장이 끝나기 전에 닫으면 물음
    document.addEventListener('visibilitychange', () => { if (!document.hidden && D && !busy && !document.querySelector('dialog') && !(body && body.contains(document.activeElement))) load().catch(() => {}); });   // 다른 창에 갔다 오면 새로 받음
    return load();
  }, { admin: true });
})();
