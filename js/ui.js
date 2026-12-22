// 화면 조각 (공통 모듈) — common.js 보다 먼저 읽는다. 쓸 때는 모두 FR.이름 으로 (common.js 가 FR 에 합침)
//   모양은 css/app.css · 색과 크기는 css/tokens.css · 견본은 kit.html · 규칙은 docs/디자인.md
const FR_UI = (() => {
  // ---------- 글씨체: 본문 프리텐다드 · 제목 고운바탕 (둘 다 무료 공개 글꼴). 따로 불러와서 글꼴 서버가 느려도 화면은 바로 보임. 버전을 바꾸면 integrity 도 함께 ----------
  for (const [name, version, file, integrity] of [
    ['gh/orioncactus/pretendard', 'v1.3.9', 'dist/web/variable/pretendardvariable-dynamic-subset.min.css', 'sha384-GIdEBaqGN9mNkDkMkzMHW8EKUqtpPIe/sLj1X7DIrnc9uPtLROJgmuDlh+3rBw0j'],
    ['npm/@fontsource/gowun-batang', '5.2.8', '700.css', 'sha384-EIZic2kT4Iyqg6Rn2tm4B7Ql9xDJWopYmx3ry1RafjC/gfDHItTLBMXp6jrmkxla'],
  ]) document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', crossOrigin: 'anonymous', integrity, href: `https://cdn.jsdelivr.net/${name}@${version}/${file}` }));

  // el('button', { class:'btn', onclick }, '글자', 다른 조각 …) — 글자는 늘 글자로만 들어가 안전함 (innerHTML 을 쓰지 않는다)
  const fill = (n, attrs, kids) => {
    for (const [k, v] of Object.entries(attrs || {})) { if (v == null || v === false) continue; if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'value') n.value = v; else n.setAttribute(k, v === true ? '' : v); }
    n.append(...kids.flat(Infinity).filter(x => x != null && x !== false)); return n;
  };
  const el = (tag, attrs, ...kids) => { const n = document.createElement(tag), { value, ...rest } = attrs || {}; fill(n, rest, kids); if (value != null) n.value = value; return n; };   // value 는 option 을 넣은 뒤에
  const svg = (tag, attrs, ...kids) => fill(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, kids);

  // ---------- 아이콘 (선 그림 24 × 24): 새 메뉴는 여기에 한 줄 ----------
  const ICONS = {
    home: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z', work: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4M9 14h2M14 14h2',
    members: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.5 2.6-6 6-6s6 2.5 6 6M16 5a3 3 0 0 1 0 6M18 14.5c2 .8 3 2.8 3 5.5',
    log: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7', leaf: 'M12 21v-9M12 15c-5 0-7-3-7-7 5 0 7 3 7 7zM12 12c0-5 3-8 8-8 0 5-3 8-8 8z', photo: 'M4 7h4l2-3h4l2 3h4v13H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
    map: 'M9 4L3 7v13l6-3 6 3 6-3V4l-6 3zM9 4v13M15 7v13', box: 'M4 8l8-4 8 4v9l-8 4-8-4zM4 8l8 4 8-4M12 12v9',
    fold: 'M4 5h16v14H4zM9.5 5v14', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', up: 'M12 19V5M6 11l6-6 6 6', plus: 'M12 5v14M5 12h14', out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  };
  const icon = name => svg('svg', { class: 'ic', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: ICONS[name] || ICONS.leaf }));

  // ---------- 숲 그림: 사진 없이 코드로 그림. 색은 CSS 의 t1(뒤) · t2 · t3(앞) ----------
  const P = n => n.toFixed(1), rnd = seed => () => ((seed = seed * 16807 % 2147483647) - 1) / 2147483646;   // 늘 같은 숲이 나오게
  function fir(x, base, h) {
    let l = '', r = '';
    for (let i = 1; i <= 5; i++) {
      const y = base - h * (1 - .18 * i), w = h * .2 * (.16 + .168 * i), up = y - h * .035;
      l += `L${P(x - w)} ${P(y)}L${P(x - w / 2)} ${P(up)}`; r = `L${P(x + w / 2)} ${P(up)}L${P(x + w)} ${P(y)}` + r;
    }
    return `M${P(x)} ${P(base - h)}${l}L${P(x - h * .02)} ${P(base - h * .1)}V${P(base)}H${P(x + h * .02)}V${P(base - h * .1)}${r}Z`;
  }
  const firs = (w, base, n, lo, hi, seed) => { const r = rnd(seed); return Array.from({ length: n }, (_, i) => fir((i + .2 + r() * .6) * w / n, base + 2, lo + (hi - lo) * r())).join(''); };
  const scene = (w, h, layers, attrs) => svg('svg', { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'xMidYMax slice', 'aria-hidden': 'true', ...attrs }, layers.map((d, i) => svg('path', { class: `t${i + 1}`, d })));
  const art = {
    side: () => scene(212, 300, [firs(212, 300, 7, 120, 190, 5), firs(212, 300, 8, 80, 140, 21), firs(212, 300, 11, 40, 84, 43)]),   // 왼쪽 메뉴 아래 · 휴대폰 머리줄
    hero: () => scene(1600, 210, [firs(1600, 210, 32, 72, 122, 5), firs(1600, 210, 42, 50, 96, 23), firs(1600, 210, 58, 30, 70, 41)]),   // 첫 화면
    trees: () => scene(92, 72, [firs(92, 72, 4, 34, 66, 3)], { class: 'trees', viewBox: '-8 0 100 72', preserveAspectRatio: 'xMidYMax meet' }),   // 빈 화면 · 로그인
    logo: () => svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: fir(8, 22, 16) + fir(16, 22, 20) })),
  };

  // ---------- 단추 · 입력 칸 ----------
  // btn('저장', 할 일, 'main') — 모양: main(주) · warn(빼기 · 지우기) · text(글자만) · wide(한 줄 전체). iconBtn 은 그림만 있어 label 을 읽어 줌
  const btn = (label, onclick, cls) => el('button', { class: 'btn' + (cls ? ' ' + cls : ''), type: 'button', onclick }, label);
  const iconBtn = (name, label, onclick) => el('button', { class: 'btn icon', type: 'button', title: label, 'aria-label': label, onclick }, icon(name));
  const field = (label, input) => el(input.matches('input,select,textarea') ? 'label' : 'div', { class: 'field' }, el('span', null, label), input);
  // select('직책', [['값','글자'], …], 지금 값, 바뀌면)
  const select = (label, opts, cur, onchange) => { const s = el('select', { 'aria-label': label, onchange: onchange && (() => onchange(s.value)) }, opts.map(([v, t]) => el('option', { value: v }, t))); s.value = cur; if (s.selectedIndex < 0) s.selectedIndex = 0; return s; };
  // 요일 고르기: days('근무 요일', '12345', 바뀌면) → .read() = '12345' (일요일 0)
  function days(label, cur, onchange) {
    const W = [1, 2, 3, 4, 5, 6, 0], name = w => '일월화수목금토'[w], L = W.map(w => el('input', { type: 'checkbox', value: String(w), checked: cur.includes(w), 'aria-label': name(w), onchange: () => onchange && onchange(box.read()) }));
    const box = el('div', { class: 'days', role: 'group', 'aria-label': label }, L.map((c, i) => el('label', null, c, el('span', { 'aria-hidden': 'true' }, name(W[i])))));
    box.read = () => L.filter(c => c.checked).map(c => c.value).sort().join(''); return box;
  }

  // 전화번호: phone('연락처', '01000000001', 바뀌면) → .read() = 숫자만. 빈 칸을 누르면 010- · 치는 동안 - 가 저절로 · 더 치지 않고 나가면 비움
  const digits = v => String(v || '').replace(/\D/g, '').replace(/^82/, '0').slice(0, 11);
  const phoneText = v => { const d = digits(v), a = d.startsWith('02') ? 2 : 3, b = d.length > (d.startsWith('010') ? 0 : a + 7) ? a + 4 : a + 3; return [d.slice(0, a), d.slice(a, b), d.slice(b)].filter(Boolean).join('-'); };
  function phone(label, cur, onchange, attrs) {
    let last = digits(cur);
    const i = el('input', { type: 'tel', inputmode: 'tel', autocomplete: 'off', maxlength: 20, 'aria-label': label, ...attrs, value: phoneText(last),
      onfocus: () => { if (!i.value) i.value = '010-'; },
      oninput: () => { const left = digits(i.value.slice(0, i.selectionStart)).length; i.value = phoneText(i.value); let p = 0; for (let n = 0; p < i.value.length && n < left; p++) if (/\d/.test(i.value[p])) n++; i.setSelectionRange(p, p); },
      onblur: () => { if (digits(i.value).length < 4) i.value = ''; const v = i.read(); if (v !== last) { last = v; if (onchange) onchange(v); } },
      onkeydown: e => { if (e.key === 'Enter' && onchange) i.blur(); } });
    i.read = () => { const d = digits(i.value); return d.length < 4 ? '' : d; }; return i;
  }

  // ---------- 보여 주는 조각 ----------
  const STATES = { 완료: '', '진행 중': 'info', 대기: 'wait', 지연: 'red' };
  const tag = (text, cls) => el('span', { class: 'tag ' + (cls ?? STATES[text] ?? '') }, text);   // 상태 이름이면 색이 저절로
  const bar = (title, ...kids) => el('div', { class: 'bar' }, el('h1', null, title), el('span', { class: 'gap' }), kids);   // 화면 맨 위: 제목 + 오른쪽 단추
  const card = (title, ...kids) => el('section', { class: 'card' }, title && el('h2', null, title), kids);
  const meter = (percent, label) => { const i = el('i'); i.style.width = Math.max(0, Math.min(100, percent)) + '%'; return el('div', { class: 'meter', role: 'img', 'aria-label': `${label} ${percent}%` }, i); };
  const stat = (label, value, unit, ...kids) => el('section', { class: 'card stat' }, el('p', null, label), el('b', null, String(value)), ' ', el('span', { class: 'sub' }, unit), kids);
  const list = (rows, cls) => el('ul', { class: 'list' + (cls ? ' ' + cls : '') }, rows.map(r => el('li', null, r.map((x, i) => (i === 0 && typeof x === 'string' ? el('span', null, x) : x)))));   // rows = [['글자', 조각], …] — 첫 칸이 남는 자리를 채움
  // table(['이름','근무'], [['가', '3'], …], 'sum') — 둘째 값으로 tbody 나 tr 들을 줘도 됨. 각 줄의 첫 칸이 그 줄의 이름
  const table = (heads, rows, cls) => el('div', { class: 'tb' + (cls ? ' ' + cls : '') }, el('table', null, el('thead', null, el('tr', null, heads.map(h => el('th', { scope: 'col' }, h)))),
    Array.isArray(rows) ? el('tbody', null, rows.map(r => (Array.isArray(r) ? el('tr', null, r.map((c, i) => el(i ? 'td' : 'th', i ? null : { scope: 'row' }, c))) : r))) : rows));
  const empty = (text, action) => el('div', { class: 'empty' }, art.trees(), el('p', null, text), action);
  const error = text => el('p', { class: 'error', role: 'alert' }, text);
  const hero = (title, sub) => el('div', { class: 'hero' }, art.hero(), el('h1', null, title), el('p', null, sub));

  // ---------- 창 · 알림 ----------
  function dialog(...kids) { const d = el('dialog', null, ...kids); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); return d; }
  // 창 아래 단추 줄: acts(닫기, '저장') · 왼쪽에 하나 더 두려면 { left: 단추 } · 빼기 · 지우기는 { warn: true }
  const acts = (close, label, { left, warn } = {}) => { if (left) left.classList.add('left'); return el('div', { class: 'acts' }, left, btn(label ? '취소' : '닫기', close), label && el('button', { class: 'btn main' + (warn ? ' warn' : '') }, label)); };
  // 잠깐 떴다 사라지는 알림
  function toast(text) { document.querySelectorAll('.toast').forEach(n => n.remove()); const n = el('div', { class: 'toast', role: 'status' }, text); document.body.append(n); setTimeout(() => n.remove(), 3500); }

  return { el, icon, art, btn, iconBtn, field, select, days, phone, phoneText, tag, bar, card, meter, stat, list, table, empty, error, hero, dialog, acts, toast };
})();
