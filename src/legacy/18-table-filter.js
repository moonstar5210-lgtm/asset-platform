// 표 필터 (자산 표, 부채 표) — 엑셀 자동필터처럼 열 제목의 ▼ 메뉴에서 값을 골라 봅니다.
//  - 각 열 제목 옆 ▼ 버튼 → 오름차순/내림차순 정렬, 값 고르기(체크), 범위 입력을 한곳에서 합니다.
//    · 글자 열(유형·자산명·금융기관·소유자·이자 지급주기·메모)과 만기 열: 값 목록에 체크해서 보기
//    · 숫자·날짜 열(금액·금리·가입일·만기일·잔액 등): '이상 ~ 이하' 범위로 보기
//  - 여러 열에 동시에 필터를 걸 수 있습니다. (예: 유형 = 예금 그리고 소유자 = 경태)
//  - 표 위 안내 줄에 걸려 있는 필터, 결과 건수와 합계가 표시되고 '필터 모두 지우기'가 있습니다.
//  - 필터는 화면에서만 걸리고 저장되지 않습니다. 새로고침하거나 기준월을 바꾸면 해제됩니다.
//  - 필터 중에는 자산 표의 줄 끌기를 잠급니다. 아래 '유형별 합계' 표는 필터와 상관없이 전체 항목 기준입니다.
//  - '유형' 칸은 유형마다 정해진 색의 배지로 보여줍니다. (자산은 대시보드 도넛 그래프와 같은 색)
// 14-table-sort.js 다음에 실행되어야 합니다.
(function () {
  const CFG = {
    assets: { tbody: 'assetRows', render: () => renderAssets(), sumLabel: '금액', sumName: '금액 합계', lockDrag: true },
    debts: { tbody: 'debtRows', render: () => renderDebts(), sumLabel: '현재 잔액', sumName: '잔액 합계', lockDrag: false },
  };
  const EMPTY = '(빈 값)';
  const state = { assets: {}, debts: {} };   // { 열 번호: { kind: 'set', blocked: Set } | { kind: 'range', min, max } }
  const parts = {};
  let menu = null;                            // 지금 열려 있는 메뉴 { el, key, col, btn }

  // ---- 스타일 ----
  const style = document.createElement('style');
  style.id = 'table-filter-style';
  style.textContent = `
th.sortable .th-filter{margin-left:3px;border:0;background:transparent;color:#b8c2d2;font-size:9px;padding:3px 4px;border-radius:5px;cursor:pointer;line-height:1;font-family:inherit}
th.sortable .th-filter:hover{background:#eef4ff;color:#155eef}
th.sortable .th-filter.on{background:#155eef;color:#fff}
.filter-note{display:none}
.filter-note.on{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#fff8eb;color:#93370d;border:1px solid #fedf89;border-radius:10px;padding:8px 12px;font-size:12px;margin:0 0 10px}
.filter-note .f-label{font-weight:800}
.f-chip{display:inline-flex;align-items:center;background:#fff;border:1px solid #fedf89;border-radius:999px;overflow:hidden}
.f-chip span{padding:4px 4px 4px 10px}
.f-chip button{border:0;background:transparent;color:#667085;font-size:12px;cursor:pointer;padding:4px 9px 4px 4px;font-family:inherit}
.filter-note .f-result{color:#475467}
.filter-note .f-clear{margin-left:auto;padding:4px 10px;font-size:12px;flex-shrink:0}
.filter-note .f-hint{color:#667085;flex-basis:100%}
.type-badge{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:700;line-height:1.55;white-space:nowrap}
.fmenu{position:fixed;z-index:99990;width:250px;max-height:70vh;overflow:auto;background:#fff;border:1px solid #d0d5dd;border-radius:12px;box-shadow:0 14px 40px #10182822;padding:8px;font-size:13px;color:#344054;text-align:left}
.fmenu button.f-item{display:block;width:100%;text-align:left;border:0;background:transparent;padding:7px 9px;border-radius:7px;cursor:pointer;font-family:inherit;font-size:13px;color:#344054}
.fmenu button.f-item:hover{background:#f2f4f7}
.fmenu button.f-item.cur{background:#eef4ff;color:#155eef;font-weight:800}
.fmenu hr{border:0;border-top:1px solid #edf0f5;margin:6px 0}
.fmenu input[type=search],.fmenu input[type=number],.fmenu input[type=date]{width:100%;box-sizing:border-box;border:1px solid #d0d5dd;border-radius:8px;padding:7px 9px;font-size:13px;font-family:inherit}
.fmenu .f-list{max-height:220px;overflow:auto;margin:6px 0}
.fmenu label.f-opt{display:flex;align-items:center;gap:8px;padding:5px 6px;border-radius:6px;cursor:pointer}
.fmenu label.f-opt:hover{background:#f2f4f7}
.fmenu label.f-opt input{margin:0;width:auto}
.fmenu label.f-opt .cnt{margin-left:auto;color:#98a2b3;font-size:12px}
.fmenu .f-range{display:grid;grid-template-columns:42px 1fr;gap:6px 8px;align-items:center;margin:6px 0}
.fmenu .f-foot{display:flex;gap:6px;margin-top:4px}
.fmenu .f-foot button{flex:1;padding:7px;font-size:12px}
`;
  document.head.appendChild(style);

  // ---- 색 배지 ----
  const DEBT_COLORS = { 주택담보대출: '#155eef', 전세자금대출: '#12b76a', 학자금대출: '#f79009', 신용대출: '#9747f5', '자동차 할부': '#ee46bc', 기타: '#98a2b3' };
  const FALLBACK = ['#06aed4', '#f04438', '#84cc16', '#c4320a', '#5925dc', '#0e9384'];
  function typeColor(key, name) {
    if (key === 'assets') { const i = cats.indexOf(name); if (i >= 0) return colors[i]; }
    else if (DEBT_COLORS[name]) return DEBT_COLORS[name];
    let h = 0;
    for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return FALLBACK[h % FALLBACK.length];
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  function decorateBadges(key) {
    const p = parts[key];
    if (!p) return;
    const col = p.ths.findIndex((th) => th.dataset.sortLabel === '유형');
    if (col < 0) return;
    p.rows().forEach((tr) => {
      const td = tr.children[col];
      if (td.querySelector('.type-badge')) return;
      const name = td.textContent.trim();
      if (!name || name === '-') return;
      const [r, g, b] = rgb(typeColor(key, name));
      const badge = document.createElement('span');
      badge.className = 'type-badge';
      badge.textContent = name;
      badge.style.background = 'rgba(' + r + ',' + g + ',' + b + ',.15)';
      badge.style.color = 'rgb(' + Math.round(r * .55) + ',' + Math.round(g * .55) + ',' + Math.round(b * .55) + ')';
      td.textContent = '';
      td.appendChild(badge);
    });
  }

  // ---- 셀 값 읽기 ----
  function cellInfo(td, type) {
    if (type === 'check') { const c = td.querySelector('input[type="checkbox"]'); return { key: c && c.checked ? '완료' : '미완료' }; }
    const clone = td.cloneNode(true);
    clone.querySelectorAll('.carry-tag').forEach((e) => e.remove());
    const t = clone.textContent.trim();
    const blank = t === '' || t === '-';
    if (type === 'number') { const n = blank ? null : Number(t.replace(/[^0-9.\-]/g, '')); return { key: blank ? EMPTY : t, num: Number.isFinite(n) ? n : null }; }
    if (type === 'date') return { key: blank ? EMPTY : t, date: blank ? null : t };
    return { key: blank ? EMPTY : t };
  }
  const isRange = (type) => type === 'number' || type === 'date';

  function rowPasses(p, key, tr) {
    for (const [ci, f] of Object.entries(state[key])) {
      const type = p.ths[ci].dataset.sortType;
      const info = cellInfo(tr.children[ci], type);
      if (f.kind === 'set') { if (f.blocked.has(info.key)) return false; continue; }
      if (type === 'date') {
        if (info.date == null) return false;
        if (f.min && info.date < f.min) return false;
        if (f.max && info.date > f.max) return false;
      } else {
        if (info.num == null) return false;
        if (f.min != null && info.num < f.min) return false;
        if (f.max != null && info.num > f.max) return false;
      }
    }
    return true;
  }

  // ---- 안내 줄 ----
  const fmtNum = (n) => Number(n).toLocaleString('en-US');
  function describe(p, key, ci, f) {
    const label = p.ths[ci].dataset.sortLabel;
    if (f.kind === 'set') {
      const vals = [...p.distinct(ci).keys()].filter((v) => !f.blocked.has(v));
      const shown = vals.length > 3 ? vals.slice(0, 3).join(', ') + ' 외 ' + (vals.length - 3) + '개' : vals.join(', ');
      return label + ': ' + (shown || '(선택 없음)');
    }
    const isD = p.ths[ci].dataset.sortType === 'date';
    const a = f.min != null && f.min !== '' ? (isD ? f.min : fmtNum(f.min)) : '', b = f.max != null && f.max !== '' ? (isD ? f.max : fmtNum(f.max)) : '';
    return label + ': ' + (a ? a + ' 이상' : '') + (a && b ? ' ~ ' : '') + (b ? b + ' 이하' : '');
  }

  function apply(key) {
    const p = parts[key];
    if (!p) return;
    decorateBadges(key);
    const st = state[key];
    const cols = Object.keys(st);
    const rows = p.rows();
    let shown = 0, sum = 0;
    const sumCol = p.ths.findIndex((th) => th.dataset.sortLabel === CFG[key].sumLabel);
    rows.forEach((tr) => {
      const pass = !cols.length || rowPasses(p, key, tr);
      tr.style.display = pass ? '' : 'none';
      if (pass) {
        shown++;
        const n = sumCol >= 0 && !tr.classList.contains('asset-excluded') ? cellInfo(tr.children[sumCol], 'number').num : null;   // '합계 제외' 줄은 합계에서 뺍니다
        if (n != null) sum += n;
      }
      if (cols.length && CFG[key].lockDrag) tr.draggable = false;
    });
    // 제목 줄 ▼ 표시
    p.ths.forEach((th, i) => { const b = th.querySelector('.th-filter'); if (b) b.classList.toggle('on', !!st[i]); });
    // 안내 줄
    p.note.classList.toggle('on', cols.length > 0);
    if (!cols.length) return;
    p.chips.textContent = '';
    cols.forEach((ci) => {
      const chip = document.createElement('span');
      chip.className = 'f-chip';
      const t = document.createElement('span');
      t.textContent = describe(p, key, ci, st[ci]);
      const x = document.createElement('button');
      x.type = 'button';
      x.title = '이 열 필터 지우기';
      x.textContent = '✕';
      x.addEventListener('click', () => { delete st[ci]; apply(key); });
      chip.append(t, x);
      p.chips.appendChild(chip);
    });
    p.result.textContent = shown ? '→ ' + shown + '건 · ' + CFG[key].sumName + ' ' + fmtNum(sum) + '원' : '→ 조건에 맞는 항목이 없습니다.';
    p.hint.textContent = CFG[key].lockDrag ? '필터 중에는 줄 끌기를 사용할 수 없습니다. 필터를 지우면 다시 쓸 수 있습니다.' : '';
    p.hint.style.display = p.hint.textContent ? '' : 'none';
  }

  // ---- ▼ 메뉴 ----
  function closeMenu() { if (menu) { menu.el.remove(); menu = null; } }

  function openMenu(key, col, btn) {
    if (menu && menu.btn === btn) { closeMenu(); return; }
    closeMenu();
    const p = parts[key];
    const th = p.ths[col];
    const type = th.dataset.sortType;
    const el = document.createElement('div');
    el.className = 'fmenu';
    el.addEventListener('click', (e) => e.stopPropagation());

    // 정렬
    const cur = (window.tableSortGet(key).find((s) => s.col === col) || {}).dir;
    const mk = (text, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'f-item' + (cls ? ' ' + cls : ''); b.textContent = text; b.addEventListener('click', fn); return b; };
    el.append(
      mk('▲ 오름차순 정렬', cur === 'asc' ? 'cur' : '', () => { closeMenu(); window.tableSortSet(key, col, 'asc'); }),
      mk('▼ 내림차순 정렬', cur === 'desc' ? 'cur' : '', () => { closeMenu(); window.tableSortSet(key, col, 'desc'); }),
    );
    if (cur) el.append(mk('✕ 이 열 정렬 해제', '', () => { closeMenu(); window.tableSortSet(key, col, ''); }));
    el.append(document.createElement('hr'));

    if (isRange(type)) {
      // 범위 필터
      const f = state[key][col] && state[key][col].kind === 'range' ? state[key][col] : { min: null, max: null };
      const box = document.createElement('div');
      box.className = 'f-range';
      const mkIn = (label, val) => {
        const l = document.createElement('span'); l.textContent = label;
        const i = document.createElement('input'); i.type = type === 'date' ? 'date' : 'number'; if (type === 'number') i.step = 'any';
        i.value = val == null ? '' : val; i.setAttribute('aria-label', th.dataset.sortLabel + ' ' + label);
        box.append(l, i); return i;
      };
      const lo = mkIn('이상', f.min), hi = mkIn('이하', f.max);
      const commit = () => {
        const conv = (v) => (v === '' ? null : type === 'date' ? v : Number(v));
        const min = conv(lo.value), max = conv(hi.value);
        if (min == null && max == null) delete state[key][col]; else state[key][col] = { kind: 'range', min, max };
        apply(key);
      };
      lo.addEventListener('input', commit); hi.addEventListener('input', commit);
      el.append(box);
    } else {
      // 값 목록 필터
      const counts = p.distinct(col);
      const f = state[key][col] && state[key][col].kind === 'set' ? state[key][col] : { kind: 'set', blocked: new Set() };
      const search = document.createElement('input');
      search.type = 'search'; search.placeholder = '값 검색'; search.setAttribute('aria-label', th.dataset.sortLabel + ' 값 검색');
      const list = document.createElement('div'); list.className = 'f-list';
      const allLabel = document.createElement('label'); allLabel.className = 'f-opt';
      const allBox = document.createElement('input'); allBox.type = 'checkbox';
      allLabel.append(allBox, document.createTextNode('(모두 선택)'));
      const opts = [];
      [...counts.entries()].forEach(([val, n]) => {
        const l = document.createElement('label'); l.className = 'f-opt';
        const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !f.blocked.has(val); c.dataset.val = val;
        const t = document.createElement('span'); t.textContent = val;
        const cn = document.createElement('span'); cn.className = 'cnt'; cn.textContent = n + '건';
        l.append(c, t, cn); list.appendChild(l); opts.push({ l, c, val });
      });
      const sync = () => { const vis = opts.filter((o) => o.l.style.display !== 'none'); allBox.checked = vis.length > 0 && vis.every((o) => o.c.checked); };
      const commit = () => {
        const blocked = new Set(opts.filter((o) => !o.c.checked).map((o) => o.val));
        if (!blocked.size) delete state[key][col]; else state[key][col] = { kind: 'set', blocked };
        apply(key); sync();
      };
      opts.forEach((o) => o.c.addEventListener('change', commit));
      allBox.addEventListener('change', () => { opts.filter((o) => o.l.style.display !== 'none').forEach((o) => { o.c.checked = allBox.checked; }); commit(); });
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        opts.forEach((o) => { o.l.style.display = !q || o.val.toLowerCase().includes(q) ? '' : 'none'; });
        sync();
      });
      sync();
      el.append(search, allLabel, list);
    }
    const foot = document.createElement('div'); foot.className = 'f-foot';
    const clr = document.createElement('button'); clr.type = 'button'; clr.className = 'btn'; clr.textContent = '이 열 필터 지우기';
    clr.addEventListener('click', () => { delete state[key][col]; apply(key); closeMenu(); });
    foot.appendChild(clr); el.append(foot);

    document.body.appendChild(el);
    const r = btn.getBoundingClientRect();
    el.style.left = Math.max(8, Math.min(r.left, window.innerWidth - el.offsetWidth - 8)) + 'px';
    el.style.top = Math.min(r.bottom + 4, Math.max(8, window.innerHeight - el.offsetHeight - 8)) + 'px';
    menu = { el, key, col, btn };
    const first = el.querySelector('input'); if (first && first.type === 'search') first.focus();
  }
  document.addEventListener('click', () => closeMenu());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  window.addEventListener('resize', closeMenu);
  // 페이지가 스크롤되면 메뉴를 닫습니다. (메뉴 안의 값 목록을 스크롤할 때는 닫지 않습니다.)
  window.addEventListener('scroll', (e) => { if (menu && e.target instanceof Node && menu.el.contains(e.target)) return; closeMenu(); }, true);

  // ---- 설치 ----
  function setup(key) {
    const tbody = document.getElementById(CFG[key].tbody);
    if (!tbody) return;
    const table = tbody.closest('table');
    const wrap = table.closest('.table-wrap') || table;
    const ths = [...table.querySelectorAll('thead th')];
    const rows = () => [...tbody.querySelectorAll('tr')].filter((tr) => tr.children.length === ths.length);
    const distinct = (ci) => {
      const type = ths[ci].dataset.sortType;
      const m = new Map();
      rows().forEach((tr) => { const k = cellInfo(tr.children[ci], type).key; m.set(k, (m.get(k) || 0) + 1); });
      return new Map([...m.entries()].sort((a, b) => (a[0] === EMPTY) - (b[0] === EMPTY) || a[0].localeCompare(b[0], 'ko', { numeric: true })));
    };
    ths.forEach((th, i) => {
      if (!th.classList.contains('sortable')) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'th-filter'; b.textContent = '▼';
      b.title = '필터 / 정렬 메뉴'; b.setAttribute('aria-label', th.dataset.sortLabel + ' 필터');
      const stop = (e) => e.stopPropagation();
      b.addEventListener('keydown', stop);
      b.addEventListener('click', (e) => { e.stopPropagation(); openMenu(key, i, b); });
      th.appendChild(b);
    });
    const note = document.createElement('div');
    note.className = 'filter-note';
    const lead = document.createElement('span'); lead.className = 'f-label'; lead.textContent = '필터';
    const chips = document.createElement('span'); chips.style.cssText = 'display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px';
    const result = document.createElement('span'); result.className = 'f-result';
    const clear = document.createElement('button'); clear.type = 'button'; clear.className = 'btn f-clear'; clear.textContent = '필터 모두 지우기';
    clear.addEventListener('click', () => { state[key] = {}; apply(key); });
    const hint = document.createElement('span'); hint.className = 'f-hint';
    note.append(lead, chips, result, clear, hint);
    wrap.parentNode.insertBefore(note, wrap);
    parts[key] = { tbody, ths, rows, distinct, note, chips, result, hint };
    // 필터 중에는 줄 끌기 동작이 실행되지 않게 막습니다.
    if (CFG[key].lockDrag) tbody.addEventListener('dragstart', (e) => { if (Object.keys(state[key]).length) { e.preventDefault(); e.stopPropagation(); } }, true);
  }
  setup('assets');
  setup('debts');

  // 표를 다시 그릴 때마다 배지와 필터를 다시 적용
  const _filterOrigRenderAssets = renderAssets;
  renderAssets = function () { _filterOrigRenderAssets(); apply('assets'); };
  const _filterOrigRenderDebts = renderDebts;
  renderDebts = function () { _filterOrigRenderDebts(); apply('debts'); };
  // 기준월을 바꾸면 필터는 해제 (정렬은 유지)
  const _filterOrigSetMonth = setMonth;
  setMonth = function (v) { _filterOrigSetMonth(v); state.assets = {}; state.debts = {}; closeMenu(); apply('assets'); apply('debts'); };
  apply('assets');
  apply('debts');
})();
