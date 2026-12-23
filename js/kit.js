// 공통 모듈 견본: 새 화면을 만들 때 여기 있는 조각을 가져다 쓴다. 메뉴에는 없고 배포 사이트에서는 열리지 않음 (주소: kit.html). 자료는 모두 보기용
FR.start(main => {
  const { el, btn, iconBtn, tag, card, field, select, stat } = FR, row = (...k) => el('div', { class: 'row' }, k), wide = (c, w = 'w2') => { c.classList.add(w); return c; };
  const chip = (name, cls, more) => el('button', { class: 'chip ' + (cls || ''), type: 'button' }, name, more && el('small', null, more));
  const ask = () => FR.confirm('기록을 저장할까요?', '저장', async () => FR.toast('저장됨'), { text: '12월 22일' });
  const del = () => FR.confirm('기록을 지울까요?', '지우기', async () => FR.toast('지움'), { warn: true });
  const bad = () => FR.confirm('저장되지 않는 창', '저장', async () => { throw Object.assign(new Error('network'), { code: 'network' }); });
  const form = () => { const w = FR.dialog('기록 추가', FR.form(null, [field('이름', el('input', { required: true })), field('구역', select('구역', [['1', '시험 구역']], '1')), FR.acts('추가')], async () => { w.close(); FR.toast('추가됨'); })); };
  const edit = () => { const w = FR.dialog('기록 고치기', FR.form(null, [field('이름', el('input', { required: true, value: '시험 작업' })), field('날짜', FR.date('날짜', '2026-12-22')), field('연락처', FR.phone('연락처', '')), el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: true }), '공휴일'), FR.acts('저장')], async () => { w.close(); FR.toast('저장됨'); }), { help: FR.help('기록', '제목 옆 설명') }); };
  const trash = () => FR.trashList('삭제된 기록', [{ id: '1', name: '시험 기록 1', deleted: '2026-12-22T01:00:00Z', deleted_by: '시험직원1' }, { id: '2', name: '시험 기록 2', deleted: '2026-12-21T01:00:00Z', deleted_by: '시험직원2' }], async x => { if (x.id === '2') throw Object.assign(new Error('same_name'), { code: 'same_name' }); });
  const lists = () => FR.listEdit('구분', [{ id: '1', name: '시험 구분 1' }, { id: '2', name: '시험 구분 2' }], async () => FR.toast('저장됨'));
  const L = [{ id: '1', name: '시험 구분 1' }], pick = FR.pickNew('구분', '구분 없음', () => {}, async name => { if (L.some(x => x.name === name)) throw Object.assign(new Error('same_name'), { code: 'same_name' }); const id = String(L.length + 1); L.push({ id, name }); pick.put(L, id); return id; }); pick.put(L, '');
  const long = FR.grow(el('textarea', { rows: 1, 'aria-label': '긴 글', value: Array.from({ length: 6 }, (_, i) => `시험 글 ${i + 1}줄`).join('\n') }), 3), more = btn('이름 더하기', () => FR.addName(more, '새 구분', async name => FR.toast(name)));
  main.replaceChildren(FR.bar('공통 모듈', btn('기록 추가', form, 'main'), btn('알림', () => FR.toast('저장됨'))),
    el('div', { class: 'cards' },
      stat('숫자 상자', 64, '그루', FR.meter(64, '숫자 상자')), stat('숫자 상자', 7, '곳', FR.meter(40, '숫자 상자')), stat('이름표', 5, '명', row(chip('시험직원1', 'lead', '출장'), chip('시험직원2'), chip('시험직원3', '', '초과 1시간'), chip('시험직원4', 'off'), chip('시험직원5', 'off', '연차'))),
      card('단추', row(btn('주 단추', null, 'main'), FR.saveBtn(), FR.saveBtn(true), btn('흰색'), btn('빼기', null, 'warn'), iconBtn('bin', '빼기'), FR.go('근무일정표', 'work.html')), row(btn('글자만', null, 'text'), el('button', { class: 'btn', disabled: true }, '막힘'))),
      wide(card('목록 · 상태표', FR.list([['시험 작업 1', tag('진행 중')], ['시험 작업 2', tag('대기')], ['시험 작업 3', tag('완료')], ['시험 작업 4', tag('지연')]]))),
      card('입력 칸', field('이름', el('input', { value: '시험 작업' })), field('구역', select('구역', [['1', '시험 구역']], '1')), field('연락처', FR.phone('연락처', '01000000001')), field('날짜', FR.date('날짜', '2026-12-22', null, { none: '없음' })), field('담당', FR.people('담당', [{ id: '1', name: '시험직원1' }, { id: '2', name: '시험직원2' }], ['1'], () => {})), field('요일', FR.days('요일', '12345')), field('하나 고르기', FR.seg('하나 고르기', [['1', '없음'], ['2', '매일'], ['3', '매주']], '1')), field('메모', el('textarea')), field('새로 만들 수 있는 고르기', pick), field('긴 글', long), el('label', { class: 'check' }, el('input', { type: 'checkbox', checked: true }), '공휴일')),
      card('창 · 오류', row(btn('확인 창', ask), btn('빼기 창', del, 'warn'), btn('오류 창', bad), btn('목록 창', lists), more, btn('고치는 창', edit), btn('삭제된 것', trash), btn('설정 창', () => FR.settings('시험 설정', [['첫째 항목', el('p', null, '첫째 내용')], ['둘째 항목', el('p', null, '둘째 내용')]])), btn('엑셀 내려받기', () => FR.xlsx('시험 자료', [{ name: '시험', cols: [14, 10], freeze: [0, 1], rows: [{ cells: ['날짜', '수량'].map(v => ({ v, b: true, fill: 'D9D9D9', line: 't t t t' })) }, { cells: [{ v: FR.xlDate('2026-12-22'), fmt: 'yyyy-mm-dd', line: 't t t t' }, { v: 12, line: 't t t t' }] }] }]))), FR.error('서버에 연결하지 못했습니다.')),
      card(null, FR.empty('기록 없음', btn('기록 추가', form))),
      card(null, el('div', { class: 'row' }, el('h2', null, '말풍선'), FR.help('말풍선', el('dl', null, el('dt', null, '근무'), el('dd', null, '일한 날'), el('dt', null, '휴무'), el('dd', null, '쉬는 날'))))),
      card('자리 표시', FR.wait(3)),
      card('열 제목 고정', FR.table(['이름', '수량'], Array.from({ length: 12 }, (_, i) => [`시험 자료 ${i + 1}`, String(i * 3)]), 'fix')),
      wide(card('아이콘', row(['home', 'work', 'members', 'log', 'leaf', 'photo', 'map', 'box', 'bin', 'left', 'right', 'up', 'down', 'plus', 'todo', 'repeat', 'grip', 'fold', 'out', 'close', 'enter', 'go', 'turn', 'trash', 'shut'].map(n => el('span', { class: 'tag' }, FR.icon(n), n)))), 'w3'),
      wide(FR.table(['이름', '수량', '상태'], [['시험 자료 1', '12', tag('완료')], ['시험 자료 2', '3', tag('대기')]]), 'w3')),
    el('div', { class: 'after' }, FR.hero('그림', '첫 화면')));
  long.fit();
}, { test: true, open: true });
