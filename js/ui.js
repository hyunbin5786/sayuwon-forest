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
    todo: 'M4 5h16v14H4zM8 12l3 3 5-6', repeat: 'M5 11a7 7 0 0 1 12-4l2 2M19 4v5h-5M19 13a7 7 0 0 1-12 4l-2-2M5 20v-5h5', down: 'M6 9l6 6 6-6', shut: 'M6 15l6-6 6 6', grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
    fold: 'M4 5h16v14H4zM9.5 5v14', bin: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13', left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', up: 'M12 19V5M6 11l6-6 6 6', plus: 'M12 5v14M5 12h14', close: 'M6 6l12 12M18 6L6 18', enter: 'M19 5v8H6M10.5 8.5L6 13l4.5 4.5', turn: 'M17 2l4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3', trash: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5.5M14 11v5.5', go: 'M8 16l9-9M9.5 7H17v7.5', out: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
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
  // 저장 단추: 고친 것이 남으면 글자 뒤에 노란 점 (FR.form 안에 두면 켜고 끄는 것이 저절로 · 점이 있든 없든 폭과 양쪽 여백이 같음). 창에서는 acts('저장') 이 이것을 씀. true = 점이 켜진 채로
  const saveBtn = on => el('button', { class: 'btn main save' }, '저장', el('i', { class: 'dot', role: 'img', 'aria-label': '고친 것이 남음', hidden: !on }));
  const iconBtn = (name, label, onclick) => el('button', { class: 'btn icon', type: 'button', title: label, 'aria-label': label, onclick }, icon(name));
  // 다른 화면으로 가는 단추 (테두리 있는 ↗): go('근무일정표', 'work.html')
  const go = (label, href) => el('a', { class: 'btn icon', href, title: `${label} 열기`, 'aria-label': `${label} 열기` }, icon('go'));
  const field = (label, input) => el(input.matches('input,select,textarea') ? 'label' : 'div', { class: 'field' }, el('span', null, label), input);
  // select('직책', [['값','글자'], …], 지금 값, 바뀌면)
  const select = (label, opts, cur, onchange) => { const s = el('select', { 'aria-label': label, onchange: onchange && (() => onchange(s.value)) }, opts.map(([v, t]) => el('option', { value: v }, t))); s.value = cur; if (s.selectedIndex < 0) s.selectedIndex = 0; return s; };
  // 한 줄에서 하나 고르기: seg('반복', [['', '반복 없음'], ['d', '매일']], 지금 값, 바뀌면) → .read() · .put(값)
  function seg(label, opts, cur, onchange) {
    const L = opts.map(([v, t]) => el('button', { type: 'button', onclick: () => { box.put(v); if (onchange) onchange(v); } }, t)), box = el('div', { class: 'seg', role: 'group', 'aria-label': label }, L);
    box.put = v => { cur = v; L.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === v))); }; box.read = box.now = () => cur; box.put(cur); return box;
  }
  // 요일 고르기: days('근무 요일', '12345', 바뀌면) → .read() = '12345' (일요일 0) · .put(값)
  function days(label, cur, onchange) {
    const W = [1, 2, 3, 4, 5, 6, 0], name = w => '일월화수목금토'[w], L = W.map(w => el('input', { type: 'checkbox', value: String(w), checked: cur.includes(w), 'aria-label': name(w), onchange: () => onchange && onchange(box.read()) }));
    const box = el('div', { class: 'days', role: 'group', 'aria-label': label }, L.map((c, i) => el('label', null, c, el('span', { 'aria-hidden': 'true' }, name(W[i])))));
    box.read = () => L.filter(c => c.checked).map(c => c.value).sort().join(''); box.put = v => L.forEach(c => { c.checked = v.includes(c.value); }); return box;
  }

  // 전화번호: phone('연락처', '01000000001', 바뀌면) → .read() = 숫자만. 빈 칸을 누르면 010- (뒤에 010 부터 다시 적어도 한 번만 남음) · 치는 동안 - 가 저절로 · 더 치지 않고 나가면 비움
  const digits = v => String(v || '').replace(/\D/g, '').replace(/^82/, '0').slice(0, 11);
  const phoneText = v => { const d = digits(v), a = d.startsWith('02') ? 2 : 3, b = d.length > (d.startsWith('010') ? 0 : a + 7) ? a + 4 : a + 3; return [d.slice(0, a), d.slice(a, b), d.slice(b)].filter(Boolean).join('-'); };
  // 미리 적힌 010- 뒤에 번호를 처음부터(010… · +82 10…) 치거나 붙여 넣었을 때 겹친 자릿수
  const twice = r => (/^010010/.test(r) ? 3 : /^0108210\d{8}$/.test(r) ? 4 : 0);
  function phone(label, cur, onchange, attrs) {
    let last = digits(cur);
    const i = el('input', { type: 'tel', inputmode: 'tel', autocomplete: 'off', maxlength: 20, 'aria-label': label, ...attrs, value: phoneText(last),
      onfocus: () => { if (!i.value) i.value = '010-'; },
      oninput: e => {
        const raw = i.value.replace(/\D/g, ''), cut = /^delete/.test(e.inputType || '') ? 0 : twice(raw), head = i.value.slice(0, i.selectionStart), left = cut ? head.replace(/\D/g, '').length - cut : digits(head).length;
        i.value = phoneText(cut ? raw[0] + raw.slice(1 + cut) : i.value); if (cut && i.value === '010') { i.value = '010-'; return; }
        let p = 0; for (let n = 0; p < i.value.length && n < left; p++) if (/\d/.test(i.value[p])) n++; i.setSelectionRange(p, p);
      },
      onblur: () => { if (digits(i.value).length < 4) i.value = ''; const v = i.read(); if (v !== last) { last = v; if (onchange) onchange(v); } },
      onkeydown: e => { if (e.key === 'Enter' && onchange) i.blur(); } });
    i.read = i.now = () => { const d = digits(i.value); return d.length < 4 ? '' : d; }; return i;
  }

  // 칸 바로 아래에 뜨는 작은 상자: pop(칸, 내용, 닫힌 뒤) → 닫기. 바깥을 누르거나 Esc 로 닫힘. 창 안에서도 됨
  let popClose = null;
  function pop(anchor, content, onclose) {
    if (popClose) popClose();
    const p = el('div', { class: 'pop', popover: 'manual' }, content); anchor.after(p); if (p.showPopover) p.showPopover();
    const place = () => { if (!anchor.isConnected) return close(); const r = anchor.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, H = innerHeight; p.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - w - 8)) + 'px'; p.style.top = (r.bottom + h + 12 > H && r.top - h - 4 >= 8 ? r.top - h - 4 : Math.max(8, Math.min(r.bottom + 4, H - h - 8))) + 'px'; };
    const inside = n => p.contains(n) || anchor.contains(n), out = e => { if (!inside(e.target)) close(); }, leave = e => { if (e.relatedTarget && !inside(e.relatedTarget)) close(); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); anchor.focus(); } };
    const on = [[document, 'pointerdown', out, true], [document, 'keydown', key, true], [document, 'focusout', leave, true], [window, 'scroll', place, true], [window, 'resize', place, false]];
    function close(esc) { if (popClose !== close) return; popClose = null; on.forEach(([n, t, f, c]) => n.removeEventListener(t, f, c)); p.remove(); if (onclose) onclose(esc === true); }
    popClose = close; on.forEach(([n, t, f, c]) => n.addEventListener(t, f, c)); place(); return close;
  }

  // 「?」 말풍선: help('월 집계', 내용) — 제목 바로 오른쪽에. 올리거나 키보드로 가면 뜨고 휴대폰은 누를 때. 바깥을 누르거나 Esc 로 닫힘. 셈법처럼 꼭 필요한 설명에만
  function help(label, ...kids) {
    let close = null, quiet = false, timer = 0;
    const stay = () => clearTimeout(timer), shut = () => { stay(); if (close) close(); }, later = e => { if (e.pointerType === 'mouse' && !b.matches(':focus-visible')) { stay(); timer = setTimeout(shut, 150); } };
    const open = () => { stay(); if (close || quiet) return; close = pop(b, el('div', { class: 'tip', role: 'note', onpointerenter: stay, onpointerleave: later }, kids), () => { close = null; b.setAttribute('aria-expanded', 'false'); quiet = true; setTimeout(() => { quiet = false; }); }); b.setAttribute('aria-expanded', 'true'); };   // quiet: Esc 로 닫으며 초점이 돌아올 때 다시 뜨지 않게
    const b = el('button', { class: 'help', type: 'button', 'aria-label': `${label} 설명`, 'aria-expanded': 'false', onpointerenter: e => { if (e.pointerType === 'mouse') open(); }, onpointerleave: later, onfocus: () => { if (b.matches(':focus-visible')) open(); }, onblur: shut, onclick: e => { if (close && e.pointerType !== 'mouse') shut(); else open(); } }, '?');
    return b;
  }

  // 날짜 (글자 YYYY-MM-DD · 비면 없음): date('마감일', '2026-12-22', 바뀌면, { none: '마감일 없음' }) → .read() · .put(값)
  //   누르면 달력 · 다시 누르거나 숫자를 치면 직접 입력 (12/5 · 1205 · 25 · 2026-12-05). none 이 없으면 비울 수 없음
  const DOW = '일월화수목금토', iso = t => t.toISOString().slice(0, 10), utc = d => new Date(d + 'T00:00:00Z'), korToday = () => iso(new Date(Date.now() + 9 * 3600e3));
  const dateText = d => (d ? `${d} (${DOW[utc(d).getUTCDay()]})` : '');
  function readDate(s) {
    const now = korToday(), t = s.replace(/\(.*$/, '').trim(), n = t.split(/\D+/).filter(Boolean), d = n.length === 1 ? n[0] : ''; let y, m, a;
    if (n.length === 3) [y, m, a] = n; else if (n.length === 2) [m, a] = n; else if (d.length === 8) [y, m, a] = [d.slice(0, 4), d.slice(4, 6), d.slice(6)]; else if (d.length === 6) [y, m, a] = [d.slice(0, 2), d.slice(2, 4), d.slice(4)]; else if (d.length === 4 || d.length === 3) [m, a] = [d.slice(0, -2), d.slice(-2)]; else if (d.length) [y, m, a] = [now.slice(0, 4), now.slice(5, 7), d]; else return null;
    const make = Y => { const v = `${Y}-${String(m).padStart(2, '0')}-${String(a).padStart(2, '0')}`, x = utc(v); return !Number.isNaN(+x) && iso(x) === v ? v : null; };
    if (y) return make(y.length === 2 ? '20' + y : y);
    const v = make(now.slice(0, 4)); return !v || (Date.parse(now) - Date.parse(v)) / 864e5 > 90 ? make(+now.slice(0, 4) + 1) : v;   // 해를 적지 않았고 석 달 넘게 지난 날이면 내년
  }
  function date(label, cur, onchange, { none } = {}) {
    let val = cur || '', close = null, typed = false, view;
    const set = v => { const was = val; val = v; typed = false; i.value = dateText(v); if (v !== was) { i.dispatchEvent(new CustomEvent('pick', { bubbles: true })); if (onchange) onchange(v); } };
    const commit = () => { if (!typed) return; const s = i.value.trim(), v = s ? readDate(s) : none ? '' : null; if (v == null) { toast('날짜를 확인해 주세요.'); set(val); } else set(v); };
    const choose = v => { set(v); if (close) close(); i.focus({ preventScroll: true }); };
    function calendar() {
      const box = el('div', { class: 'calpop' }), draw = to => {
        const [y, m] = view.split('-').map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), go = k => { view = iso(new Date(Date.UTC(y, m - 1 + k, 1))).slice(0, 7); draw(); }, now = korToday();
        box.replaceChildren(el('div', { class: 'row' }, iconBtn('left', '지난달', () => go(-1)), el('b', null, `${y}년 ${m}월`), iconBtn('right', '다음 달', () => go(1))),
          el('div', { class: 'grid', onkeydown: e => { const k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; if (!k || !e.target.dataset.d) return; e.preventDefault(); const t = utc(e.target.dataset.d); t.setUTCDate(t.getUTCDate() + k); view = iso(t).slice(0, 7); draw(iso(t)); } },
            [...DOW].map((w, k) => el('span', { class: k ? k === 6 ? 'sat' : '' : 'sun' }, w)), Array.from({ length: utc(view + '-01').getUTCDay() }, () => el('i')),
            Array.from({ length: n }, (_, k) => { const d = `${view}-${String(k + 1).padStart(2, '0')}`, w = utc(d).getUTCDay(); return el('button', { type: 'button', 'data-d': d, class: [w === 0 && 'sun', w === 6 && 'sat', d === now && 'today'].filter(Boolean).join(' '), 'aria-label': dateText(d), 'aria-pressed': String(d === val), onclick: () => choose(d) }, String(k + 1)); })),
          el('div', { class: 'row' }, btn('오늘', () => choose(now)), none && btn('없음', () => choose(''))));
        if (to) box.querySelector(`[data-d="${to}"]`).focus();
      }; view = (val || korToday()).slice(0, 7); draw(); return box;
    }
    const open = () => { if (!close && !i.disabled) { close = pop(i, calendar(), esc => { close = null; if (esc) { typed = false; i.value = dateText(val); } else commit(); i.inputMode = 'none'; }); i.select(); } };
    const i = el('input', { class: 'date', type: 'text', inputmode: 'none', autocomplete: 'off', maxlength: 20, 'aria-label': label, placeholder: none || '',
      onclick: () => { if (!close) open(); else if (!typed) { typed = true; i.inputMode = 'numeric'; i.value = val; i.blur(); i.focus(); i.select(); } },
      oninput: () => { typed = true; }, onblur: e => { if (!close) commit(); },
      onkeydown: e => { if (e.key === 'Enter') { if (typed || close) { e.preventDefault(); commit(); if (close) close(); } } else if (e.key === 'ArrowDown') { e.preventDefault(); open(); const b = i.nextSibling && i.nextSibling.querySelector('[aria-pressed=true],.today,[data-d]'); if (b) b.focus(); } } });
    i.value = dateText(val); i.read = () => { commit(); return val; }; i.now = () => (typed ? i.value : val); i.put = v => { if (typed || close) return; val = v || ''; i.value = dateText(val); }; return i;
  }

  // 담당 고르기 (여러 명 · 한 명 이상): people('담당', [{ id, name, deleted }], ['id'], (고른 id, 더한 id, 뺀 id) => …) → .put(멤버, 고른 id, 내 id)
  function people(label, all, cur, onchange) {
    let L = all, ids = cur, me = '';
    const b = el('button', { class: 'btn people', type: 'button', onclick: () => {
      const boxes = L.filter(m => !m.deleted || ids.includes(m.id)).map(m => el('input', { type: 'checkbox', value: m.id, checked: ids.includes(m.id) })), names = boxes.map(c => el('label', { class: 'check' }, c, text(c.value)));
      if (open) return open(); b.setAttribute('aria-expanded', 'true');
      open = pop(b, el('div', { class: 'peoplepop', role: 'group', 'aria-label': label }, names), esc => {
        open = null; b.setAttribute('aria-expanded', 'false'); const v = boxes.filter(c => c.checked).map(c => c.value), plus = v.filter(x => !ids.includes(x)), minus = ids.filter(x => !v.includes(x));
        if (esc || (!plus.length && !minus.length)) return; if (!v.length) return toast('담당은 한 명 이상이어야 합니다.'); ids = [...ids.filter(x => v.includes(x)), ...plus]; draw(); b.dispatchEvent(new CustomEvent('pick', { bubbles: true })); onchange(ids, plus, minus);
      });
      if (boxes[0]) boxes[0].focus();
    } }); let open = null;
    const text = id => { const m = L.find(x => x.id === id); return id === me ? `${m ? m.name : ''} (나)` : m ? m.name : '?'; }, draw = () => { const t = ids.map(id => (id === me ? '나' : text(id))).join(', '); b.replaceChildren(icon('members'), el('span', null, t)); b.title = t; b.setAttribute('aria-label', `${label} ${t}`); };
    b.put = (m, v, who) => { if (open) return; L = m; ids = v; me = who || ''; draw(); }; b.read = b.now = () => ids; draw(); return b;
  }

  // 글에 맞춰 높아지는 글 칸: grow(textarea, 3) → 상자. 3줄이 넘으면 3줄만 보이고(아래쪽이 흐려짐) 「더 보기」 로 펼침 · 접힌 채로 고치면 칸 안에서 스크롤
  //   화면에 넣은 뒤와 값 · 폭이 바뀐 뒤에 .fit() (바뀐 것이 없으면 아무것도 하지 않음 · 글꼴이 바뀌면 .fit(true)) · .open() = 펼침
  function grow(t, lines) {
    let wide = false, last = '';
    const b = el('button', { class: 'more', type: 'button', onclick: () => { wide = !wide; fit(); } }), box = el('div', { class: 'grow' }, t, b);
    function fit(force) {
      const w = t.offsetWidth, k = `${w}|${wide}|${t.value}`; if (!w || (k === last && force !== true)) return; last = k;
      box.style.height = box.offsetHeight + 'px'; t.style.height = 'auto';   // 재는 동안 페이지가 짧아져 스크롤이 튀지 않게
      const s = getComputedStyle(t), full = t.scrollHeight + 2, cap = Math.ceil(parseFloat(s.lineHeight) * lines + parseFloat(s.paddingTop) + parseFloat(s.paddingBottom)) + 2, long = full > cap + 2;
      t.style.height = (long && !wide ? cap : full) + 'px'; if (!wide && document.activeElement !== t) t.scrollTop = 0; box.style.height = '';
      box.classList.toggle('folded', long && !wide); b.hidden = !long; b.replaceChildren(wide ? '접기' : '더 보기', icon(wide ? 'shut' : 'down')); b.setAttribute('aria-expanded', String(wide)); b.setAttribute('aria-label', `${t.getAttribute('aria-label') || '글'} ${wide ? '접기' : '더 보기'}`);
    }
    t.addEventListener('input', fit);
    b.hidden = true; box.fit = fit; box.open = () => { wide = true; fit(); }; return box;
  }

  // 상자를 품은 스크롤 상자 (없으면 null = 화면 전체)
  const scroller = n => { for (; n && n !== document.documentElement; n = n.parentElement) if (/auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight) return n; return null; };

  // 끌어서 순서 바꾸기: 줄마다 grip('순서') 를 넣고 sortable(줄을 담은 상자, { can: (줄, 넘어갈 줄) => 될지, done: 줄 => 바뀐 뒤 }). 키보드는 손잡이에서 ↑ ↓
  const grip = label => { const b = iconBtn('grip', label); b.classList.add('grip'); return b; };
  function sortable(box, { can = () => true, done } = {}) {
    const rowOf = n => { while (n && n.parentNode !== box) n = n.parentNode; return n; };
    const step = (it, up) => { const o = up ? it.previousElementSibling : it.nextElementSibling; if (!o || !can(it, o)) return false; if (up) o.before(it); else o.after(it); return true; };
    box.addEventListener('keydown', e => { const g = e.target.closest('.grip'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); const it = rowOf(g); if (step(it, e.key === 'ArrowUp')) { g.focus(); if (done) done(it); } });
    box.addEventListener('pointerdown', e => {
      const g = e.target.closest('.grip'); if (!g || e.button) return; e.preventDefault();
      const it = rowOf(g), first = it.nextElementSibling, at = document.activeElement; let y = e.clientY, on = true; if (at && at !== document.body && at.blur) at.blur();
      it.classList.add('dragging');
      const mid = n => { const r = n.getBoundingClientRect(); return r.top + r.height / 2; };
      const fit = () => { for (let n = 0, p; n < 200; n++) { if ((p = it.previousElementSibling) && y < mid(p) && step(it, true)) continue; if ((p = it.nextElementSibling) && y > mid(p) && step(it, false)) continue; break; } };
      const sc = scroller(box), roll = () => { if (!on) return; const r = sc ? sc.getBoundingClientRect() : { top: 0, bottom: innerHeight }, near = Math.min(70, (r.bottom - r.top) / 4), d = y < r.top + near ? -8 : y > r.bottom - near ? 8 : 0; if (d) { (sc || window).scrollBy(0, d); fit(); } requestAnimationFrame(roll); };
      const move = v => { if (v.pointerId === e.pointerId) { y = v.clientY; fit(); } };
      const end = v => { if (v.pointerId !== e.pointerId) return; on = false; it.classList.remove('dragging'); for (const t of ['pointermove', 'pointerup', 'pointercancel']) document.removeEventListener(t, t === 'pointermove' ? move : end); if (it.nextElementSibling !== first && done) done(it); };
      document.addEventListener('pointermove', move); document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end); requestAnimationFrame(roll);
    });
  }

  // ---------- 보여 주는 조각 ----------
  const STATES = { 완료: '', '진행 중': 'info', 대기: 'wait', 지연: 'red' };
  const tag = (text, cls) => el('span', { class: 'tag ' + (cls ?? STATES[text] ?? '') }, text);   // 상태 이름이면 색이 저절로
  const bar = (title, ...kids) => el('div', { class: 'bar' }, el('h1', null, title), el('span', { class: 'gap' }), kids);   // 화면 맨 위: 제목 + 오른쪽 단추
  const card = (title, ...kids) => el('section', { class: 'card' }, title && el('h2', null, title), kids);
  const meter = (percent, label) => { const i = el('i'); i.style.width = Math.max(0, Math.min(100, percent)) + '%'; return el('div', { class: 'meter', role: 'img', 'aria-label': `${label} ${percent}%` }, i); };
  const stat = (label, value, unit, ...kids) => el('section', { class: 'card stat' }, el('p', null, label), el('b', null, String(value)), ' ', el('span', { class: 'sub' }, unit), kids);
  const list = (rows, cls) => el('ul', { class: 'list' + (cls ? ' ' + cls : '') }, rows.map(r => el('li', null, r.map((x, i) => (i === 0 && typeof x === 'string' ? el('span', null, x) : x)))));   // rows = [['글자', 조각], …] — 첫 칸이 남는 자리를 채움
  // table(['이름','근무'], [['가', '3'], …], 'sum') — 'fix' = 열 제목 고정 · 화면 바로 아래에 두면 PC 에서 표 안만 스크롤 · 둘째 값으로 tbody 나 tr 들을 줘도 됨. 각 줄의 첫 칸이 그 줄의 이름
  const table = (heads, rows, cls) => el('div', { class: 'tb' + (cls ? ' ' + cls : '') }, el('table', null, el('thead', null, el('tr', null, heads.map(h => el('th', { scope: 'col' }, h)))),
    Array.isArray(rows) ? el('tbody', null, rows.map(r => (Array.isArray(r) ? el('tr', null, r.map((c, i) => el(i ? 'td' : 'th', i ? null : { scope: 'row' }, c))) : r))) : rows));
  const empty = (text, action) => el('div', { class: 'empty' }, art.trees(), el('p', null, text), action);
  const error = text => el('p', { class: 'error', role: 'alert' }, text);
  // 회색 자리 표시: 처음 불러와 보여 줄 것이 없을 때만. FR.start 가 저절로 넣고 치움
  const wait = (rows = 6) => el('div', { class: 'skel', role: 'status', 'aria-label': '불러오는 중' }, el('i', { class: 'head' }), el('div', { class: 'card' }, Array.from({ length: rows }, () => el('i'))));
  const hero = (title, sub) => el('div', { class: 'hero' }, art.hero(), el('h1', null, title), el('p', null, sub));

  // ---------- 창 · 알림 ----------
  // dialog('제목', 내용, { big: 넓게, help: help(…) }) — 제목 줄 오른쪽 끝에 × 가 저절로. × 나 Esc 로 닫힘 (「닫기」 · 「취소」 단추를 따로 두지 않는다)
  //   { cls: 모양 이름 } · { bare: true } = 제목 줄 없이 내용만 (× 는 내용 안에 직접 · 처음 초점은 창에)
  function dialog(title, content, { big, help: tip, cls, bare } = {}) {
    const from = document.activeElement, back = spot(from), x = iconBtn('close', '닫기', () => d.close()), body = el('div', { class: 'dbody' }, content); x.classList.add('x');
    const d = el('dialog', { class: [big && 'big', cls].filter(Boolean).join(' ') || null, 'aria-label': title }, bare ? content : [el('div', { class: 'dhead' }, el('h2', null, title), tip, x), body]);
    d.addEventListener('cancel', e => { if (e.target === d && x.disabled) e.preventDefault(); });   // 저장하는 동안에는 닫히지 않음 (form 이 × 를 막음)
    d.addEventListener('close', e => { if (e.target !== d) return; d.remove(); const n = back() || (from !== document.body && document.querySelector('#main .bar button')); if (n && document.activeElement === document.body) n.focus({ preventScroll: true }); });   // 화면을 다시 그렸어도 열었던 단추로 초점이 돌아감
    document.body.append(d); d.showModal(); if (bare) { d.tabIndex = -1; d.focus({ preventScroll: true }); return d; }
    ([...body.querySelectorAll('input,select,textarea,button,a[href]')].find(n => !n.disabled && !n.closest('.acts,[hidden]')) || x).focus({ preventScroll: true });   // 첫 칸에. 칸이 없는 확인 창은 × 에 (Enter 로 바로 지워지지 않게)
    return d;
  }
  // 창 아래 단추 줄 (오른쪽 끝이 주 단추): acts('저장') · 왼쪽에 하나 더 두려면 { left: 단추 } · 빼기 · 지우기는 { warn: true }. 「저장」 이면 고친 것이 남았을 때 노란 점이 저절로 (form 이 켜고 끔)
  const acts = (label, { left, warn } = {}) => { if (left) left.classList.add('left'); return el('div', { class: 'acts' }, left, label === '저장' ? saveBtn() : el('button', { class: 'btn main' + (warn ? ' warn' : '') }, label)); };
  // 설정 창: 왼쪽에 항목 · 오른쪽에 그 항목 (휴대폰은 위에 항목): settings('나의 할일 설정', [['구분', 상자, 열 때마다 할 일], …])
  function settings(title, parts) {
    const tabs = parts.map(([name], i) => el('button', { type: 'button', onclick: () => show(i) }, name)), secs = parts.map(([name, box]) => el('section', null, el('h3', null, name), box));
    const show = i => { tabs.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); secs.forEach((s, k) => { s.hidden = k !== i; }); if (parts[i][2]) parts[i][2](); };
    show(0); return dialog(title, [el('nav', { class: 'setnav', 'aria-label': '설정 항목' }, tabs), el('div', { class: 'setbody' }, secs)], { cls: 'setwin' });
  }
  // 잠깐 떴다 사라지는 알림 (popover = 열려 있는 창보다도 위에)
  function toast(text) { document.querySelectorAll('.toast').forEach(n => n.remove()); const n = el('div', { class: 'toast', role: 'status', popover: 'manual' }, text); document.body.append(n); if (n.showPopover) n.showPopover(); setTimeout(() => n.remove(), 3500); }

  // ---------- 다시 그리기 ----------
  // 지금 초점이 있는 곳을 기억했다가, 다시 그린 뒤 같은 것(data-key · 읽어 주는 이름 · 글자)을 찾음
  function spot(n) {
    if (!n || n === document.body) return () => null;
    const key = x => x.dataset.key || x.getAttribute('aria-label') || x.textContent.trim(), k = key(n), same = () => (k ? [...document.querySelectorAll(n.tagName)].filter(x => key(x) === k) : []), i = same().indexOf(n);
    return () => { if (n.isConnected) return n; const L = same(); return L[Math.min(i, L.length - 1)] || null; };
  }
  let entered = ''; document.addEventListener('focusin', e => { entered = e.target.value; });   // 칸에 들어갈 때의 값 (그 뒤에 적었는지 알기 위함)
  // redraw(상자, () => 상자를 다시 그림, { top: 새 내용이면 true }) — 스크롤 자리 · 초점 · 적던 글자를 그대로 둠. top 이면 맨 위로
  function redraw(box, draw, { top } = {}) {
    const at = document.activeElement, mine = at && at !== box && box.contains(at), find = mine && spot(at), text = mine && at.matches('textarea,input:not([type=checkbox],[type=radio],[type=time])') && { v: at.value, typed: at.value !== entered, a: at.selectionStart, b: at.selectionEnd };
    const up = []; for (let p = box; p; p = p.parentElement) up.push(p);
    const like = n => `${n.tagName}.${n.className}`, inside = () => [...box.querySelectorAll('*')].filter(n => !(n instanceof SVGElement)), old = inside();
    const rolled = [...up, ...old].filter(n => n.scrollTop || n.scrollLeft).map(n => ({ n, x: n.scrollLeft, y: n.scrollTop, k: like(n), i: old.filter(o => like(o) === like(n)).indexOf(n) }));
    draw();
    const n = mine && !at.isConnected && find();
    if (n) {
      n.focus({ preventScroll: true });
      if (text) {
        if (text.typed && n.value !== text.v) {
          let sent = false; n.value = text.v; n.dispatchEvent(new Event('input', { bubbles: true })); n.addEventListener('change', () => { sent = true; }, { once: true });
          n.addEventListener('blur', () => { if (!sent) n.dispatchEvent(new Event('change', { bubbles: true })); }, { once: true });   // 더 적지 않고 나가도 저장되게
        }
        if (text.a != null) n.setSelectionRange(text.a, text.b);
      }
    }
    for (const r of rolled) { const to = r.n.isConnected ? r.n : inside().filter(o => like(o) === r.k)[r.i]; if (to) { to.scrollTop = top ? 0 : r.y; to.scrollLeft = top ? 0 : r.x; } }
  }

  // ---------- 붙여넣기: 붙이는 글의 맨 앞 · 맨 뒤 빈칸과 빈 줄만 없앰 (가운데는 그대로). 모든 글자 칸에 저절로 · 빼려면 그 칸에 data-raw ----------
  document.addEventListener('paste', e => {
    const n = e.target; if (e.defaultPrevented || !e.clipboardData || !n.matches || !n.matches('textarea,input:is([type=text],[type=search],[type=tel],[type=url],[type=password],:not([type]))') || n.readOnly || n.disabled || n.closest('[data-raw]')) return;
    const raw = e.clipboardData.getData('text/plain'); let t = raw.trim(); if (t === raw) return;
    e.preventDefault(); if (n.tagName === 'INPUT') t = t.replace(/\r\n|\r|\n/g, ' ');
    if (!t || document.execCommand('insertText', false, t)) return;   // execCommand: Ctrl+Z 로 되돌릴 수 있음
    const room = n.maxLength < 0 ? Infinity : n.maxLength - n.value.length + (n.selectionEnd - n.selectionStart); n.setRangeText(t.slice(0, room), n.selectionStart, n.selectionEnd, 'end'); n.dispatchEvent(new Event('input', { bubbles: true }));
  });

  // ---------- 엑셀 파일 내려받기: xlsx('파일 이름', [시트 …]) — 바깥 도구 없이 브라우저에서 바로 만듦 (.xlsx 는 XML 여러 장을 묶은 zip) ----------
  //   시트 = { name, tab: 이름표 색, cols: [열 너비], freeze: [왼쪽 열 수, 위 줄 수], merge: ['A1:H1'], rows: [{ h: 줄 높이, cells: [칸 …] }] } · 칸 = 비움(null) 또는 { v: 글자나 숫자, …모양 }
  //   모양 = { b: 굵게, sz: 글자 크기, fill: 'D9D9D9', line: '왼 오른 위 아래'(- 없음 · t 얇게 · m 굵게), fmt: 'yyyy-mm-dd', left, wrap }. 날짜와 시각은 숫자로 (xlDate · xlTime)
  const xlDate = d => Date.parse(d + 'T00:00:00Z') / 864e5 + 25569, xlTime = t => (+t.slice(0, 2) * 60 + +t.slice(3)) / 1440;
  const xe = v => String(v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  function zip(files) {   // 압축하지 않고 묶기만 함
    const enc = new TextEncoder(), out = [], dir = []; let at = 0, size = 0;
    const head = (sig, more) => { const b = new DataView(new ArrayBuffer(more.reduce((n, [w]) => n + w, 4))); let i = 4; b.setUint32(0, sig, true); for (const [w, v] of more) { if (w === 2) b.setUint16(i, v, true); else b.setUint32(i, v, true); i += w; } return new Uint8Array(b.buffer); };
    for (const [name, text] of files) {
      const n = enc.encode(name), d = enc.encode(text); let c = 0xFFFFFFFF; for (const x of d) c = CRC[(c ^ x) & 255] ^ (c >>> 8); c = (c ^ 0xFFFFFFFF) >>> 0;
      const same = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, c], [4, d.length], [4, d.length], [2, n.length], [2, 0]], h = head(0x04034b50, same);
      out.push(h, n, d); dir.push(head(0x02014b50, [[2, 20], ...same, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), n); at += h.length + n.length + d.length;
    }
    for (const x of dir) size += x.length;
    return [...out, ...dir, head(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0]])];
  }
  function xlsx(file, sheets) {
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', M = `xmlns="${NS}spreadsheetml/2006/main"`, R = `${NS}officeDocument/2006/relationships`, PR = `${NS}package/2006/relationships`;
    const set = first => { const L = [...first]; return { L, id: x => { const i = L.indexOf(x); return i < 0 ? L.push(x) - 1 : i; } }; }, col = i => (i > 25 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
    const font = (sz, b) => `<font>${b ? '<b/>' : ''}<sz val="${sz}"/><name val="맑은 고딕"/><family val="3"/><charset val="129"/></font>`, side = (tag, c) => (c === 't' || c === 'm' ? `<${tag} style="${c === 't' ? 'thin' : 'medium'}"><color auto="1"/></${tag}>` : `<${tag}/>`);
    const edge = s => { const [l, r, t, b] = s.split(' '); return `<border>${side('left', l)}${side('right', r)}${side('top', t)}${side('bottom', b)}<diagonal/></border>`; };
    const fonts = set([font(11)]), fills = set(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>']), edges = set([edge('- - - -')]), fmts = set([]), xfs = set(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>']);
    const style = c => xfs.id(`<xf numFmtId="${c.fmt ? 164 + fmts.id(c.fmt) : 0}" fontId="${fonts.id(font(c.sz || 11, c.b))}" fillId="${c.fill ? fills.id(`<fill><patternFill patternType="solid"><fgColor rgb="FF${c.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0}" borderId="${edges.id(edge(c.line || '- - - -'))}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${c.left ? 'left' : 'center'}" vertical="center"${c.wrap ? ' wrapText="1"' : ''}/></xf>`);
    const cell = (c, r, i) => { if (!c) return ''; const at = `r="${col(i)}${r}" s="${style(c)}"`; return c.v == null || c.v === '' ? `<c ${at}/>` : typeof c.v === 'number' ? `<c ${at}><v>${c.v}</v></c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xe(c.v)}</t></is></c>`; };
    const used = new Set(), names = sheets.map(s => { const n = (s.name.replace(/[\[\]:*?/\\]/g, ' ').replace(/^'+|'+$/g, '').trim() || '시트').slice(0, 27); let k = n; for (let i = 2; used.has(k.toLowerCase()); i++) k = `${n}(${i})`; used.add(k.toLowerCase()); return k; });   // 엑셀은 같은 이름의 시트를 받지 않음
    const pages = sheets.map(({ tab, cols, freeze: [fx, fy], merge = [], rows }, i) => `${X}<worksheet ${M}><sheetPr>${tab ? `<tabColor rgb="FF${tab}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView${i ? '' : ' tabSelected="1"'} workbookViewId="0"><pane${fx ? ` xSplit="${fx}"` : ''} ySplit="${fy}" topLeftCell="${col(fx)}${fy + 1}" activePane="${fx ? 'bottomRight' : 'bottomLeft'}" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="16.5"/><cols>${cols.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map(({ h, cells }, r) => `<row r="${r + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cells.map((c, k) => cell(c, r + 1, k)).join('')}</row>`).join('')}</sheetData>${merge.length ? `<mergeCells count="${merge.length}">${merge.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.25" right="0.25" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToHeight="0"/></worksheet>`);   // 인쇄하면 A4 세로 한 장 폭에 맞음
    const list = (tag, L) => `<${tag} count="${L.length}">${L.join('')}</${tag}>`, rel = (id, type, to) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${to}"/>`, part = (name, type) => `<Override PartName="/${name}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;
    const blob = new Blob(zip([
      ['[Content_Types].xml', `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('xl/workbook.xml', 'sheet.main')}${part('xl/styles.xml', 'styles')}${pages.map((_, i) => part(`xl/worksheets/sheet${i + 1}.xml`, 'worksheet')).join('')}</Types>`],
      ['_rels/.rels', `${X}<Relationships xmlns="${PR}">${rel('rId1', 'officeDocument', 'xl/workbook.xml')}</Relationships>`],
      ['xl/workbook.xml', `${X}<workbook ${M} xmlns:r="${R}"><sheets>${names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${PR}">${pages.map((_, i) => rel(`rId${i + 1}`, 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('')}${rel(`rId${pages.length + 1}`, 'styles', 'styles.xml')}</Relationships>`],
      ['xl/styles.xml', `${X}<styleSheet ${M}>${fmts.L.length ? list('numFmts', fmts.L.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${xe(f)}"/>`)) : ''}${list('fonts', fonts.L)}${list('fills', fills.L)}${list('borders', edges.L)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${list('cellXfs', xfs.L)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`],
      ...pages.map((p, i) => [`xl/worksheets/sheet${i + 1}.xml`, p]),
    ]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob), a = el('a', { href: url, download: file.replace(/[\\/:*?"<>|]/g, ' ') + '.xlsx' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60e3);
  }

  return { el, icon, art, btn, iconBtn, saveBtn, go, help, redraw, wait, field, select, seg, days, phone, phoneText, pop, date, dateText, people, grip, sortable, grow, tag, bar, card, meter, stat, list, table, empty, error, hero, dialog, settings, acts, toast, xlsx, xlDate, xlTime };
})();
