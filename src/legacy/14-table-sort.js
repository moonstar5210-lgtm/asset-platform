// 표 정렬 (자산 표, 부채 표) — 엑셀처럼 여러 기준을 겹쳐서 정렬할 수 있습니다.
//  - 열 제목을 누르면 그 열 하나로 정렬합니다. (오름차순 ▲ → 내림차순 ▼ → 해제)
//  - Shift를 누른 채 다른 열 제목을 누르면 정렬 기준이 추가됩니다. 최대 3개까지, 앞 기준이 우선입니다.
//    (예: 유형 ▲ + 금액 ▲ → 같은 유형끼리 묶고, 각 유형 안에서 금액이 작은 순)
//  - 표 위 안내 줄의 '＋ 정렬 기준 추가'로도 추가할 수 있어 휴대폰에서도 쓸 수 있습니다.
//    기준 이름을 누르면 방향이 바뀌고, ‹로 우선순위를 올리고, ✕로 뺄 수 있고, '정렬 해제'로 모두 풀 수 있습니다.
//  - 숫자(금액·금리 등)는 크기순, 날짜는 날짜순, 글자는 가나다순입니다.
//  - 값이 비어 있는('-') 줄은 기준마다 오름차순·내림차순과 관계없이 맨 아래에 둡니다.
//  - 화면에서만 바뀌는 정렬이라 저장된 순서와 다른 사람 화면에는 영향이 없습니다.
//  - 정렬 중에는 자산 표의 줄 끌기(순서 변경)를 잠급니다. 정렬을 해제하면 다시 쓸 수 있습니다.
//  - 정렬 상태는 월을 바꾸거나 항목을 수정해도 유지되고, 새로고침하면 해제됩니다.
(function () {
  const MAX_KEYS = 3;
  const NUM = new Set(['금액', '금리', '만기금액(예상)', '현재 잔액', '월 상환액']);
  const DATE = new Set(['가입일', '만기일']);
  const CHECK = new Set(['만기']);
  const typeOf = (label) => (label === '관리' ? null : CHECK.has(label) ? 'check' : NUM.has(label) ? 'number' : DATE.has(label) ? 'date' : 'text');

  const sortState = { assets: [], debts: [] };   // [{ col: 열 번호, dir: 'asc' | 'desc' }, ...] 앞에 있을수록 우선
  const CFG = {
    assets: { tbody: 'assetRows', render: () => renderAssets(), lockDrag: true },
    debts: { tbody: 'debtRows', render: () => renderDebts(), lockDrag: false },
  };
  const parts = {};   // 표마다 만든 화면 요소

  const style = document.createElement('style');
  style.id = 'table-sort-style';
  style.textContent = `
th.sortable{cursor:pointer;user-select:none;white-space:nowrap}
th.sortable:hover,th.sortable:focus-visible{color:#155eef;outline:none}
th.sortable .sort-ind{margin-left:4px;font-size:10px;color:#b8c2d2}
th.sortable.active,th.sortable.active .sort-ind{color:#155eef}
.sort-note{display:none}
.sort-note.on{display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:#eef4ff;color:#155eef;border-radius:10px;padding:8px 12px;font-size:12px;margin:0 0 10px}
.sort-note .sort-label{font-weight:800}
.sort-chip{display:inline-flex;align-items:center;background:#fff;border:1px solid #c7d7fe;border-radius:999px;overflow:hidden}
.sort-chip button{border:0;background:transparent;color:#155eef;font-size:12px;cursor:pointer;padding:4px 9px;font-family:inherit}
.sort-chip button:hover{background:#eef4ff}
.sort-chip .sort-x{padding:4px 8px 4px 4px;color:#667085}
.sort-chip .sort-up{padding:4px 2px 4px 9px;color:#667085;font-size:14px;line-height:1}
.sort-arrow{color:#98a2b3}
.sort-note select{border:1px solid #c7d7fe;border-radius:8px;padding:4px 8px;font-size:12px;background:#fff;color:#155eef;font-family:inherit}
.sort-note .sort-reset{margin-left:auto;padding:4px 10px;font-size:12px;flex-shrink:0}
.sort-note .sort-hint{color:#667085;flex-basis:100%}
`;
  document.head.appendChild(style);

  // 셀에서 정렬에 쓸 값을 꺼냅니다. 비어 있으면 null
  function cellValue(td, type) {
    if (type === 'check') { const c = td.querySelector('input[type="checkbox"]'); return c && c.checked ? 1 : 0; }
    const clone = td.cloneNode(true);
    clone.querySelectorAll('.carry-tag').forEach((e) => e.remove());   // '이월' 표시는 이름에서 제외
    const text = clone.textContent.trim();
    if (text === '' || text === '-') return null;
    if (type === 'number') { const n = Number(text.replace(/[^0-9.\-]/g, '')); return Number.isFinite(n) ? n : null; }
    return text;
  }
  const compare = (a, b, type) => {
    if (type === 'number' || type === 'check') return a - b;
    if (type === 'date') return a < b ? -1 : a > b ? 1 : 0;
    return a.localeCompare(b, 'ko', { numeric: true });
  };

  // 안내 줄: 현재 정렬 순서 + 기준 추가/제거/방향 바꾸기
  function renderNote(key) {
    const p = parts[key];
    const list = sortState[key];
    p.note.classList.toggle('on', list.length > 0);
    if (!list.length) return;
    p.chips.textContent = '';
    list.forEach((s, idx) => {
      const label = p.ths[s.col].dataset.sortLabel;
      const chip = document.createElement('span');
      chip.className = 'sort-chip';
      const main = document.createElement('button');
      main.type = 'button';
      main.title = '누르면 오름차순/내림차순이 바뀝니다.';
      main.textContent = (list.length > 1 ? (idx + 1) + '순위 ' : '') + label + ' ' + (s.dir === 'asc' ? '▲' : '▼');
      main.addEventListener('click', () => { s.dir = s.dir === 'asc' ? 'desc' : 'asc'; CFG[key].render(); });
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'sort-x';
      x.title = '이 기준 빼기';
      x.textContent = '✕';
      x.addEventListener('click', () => { list.splice(idx, 1); CFG[key].render(); });
      if (idx > 0) {   // 앞 순위와 자리 바꾸기
        const up = document.createElement('button');
        up.type = 'button';
        up.className = 'sort-up';
        up.title = '우선순위 올리기 (앞 순위와 바꾸기)';
        up.textContent = '‹';
        up.addEventListener('click', () => { const t = list[idx - 1]; list[idx - 1] = list[idx]; list[idx] = t; CFG[key].render(); });
        chip.append(up);
      }
      chip.append(main, x);
      p.chips.appendChild(chip);
      if (idx < list.length - 1) {
        const arrow = document.createElement('span');
        arrow.className = 'sort-arrow';
        arrow.textContent = '→';
        p.chips.appendChild(arrow);
      }
    });
    // 기준 추가 선택 상자 (아직 쓰지 않은 열만)
    p.add.textContent = '';
    const first = document.createElement('option');
    first.value = '';
    first.textContent = '＋ 정렬 기준 추가';
    p.add.appendChild(first);
    p.ths.forEach((th, i) => {
      if (!th.dataset.sortType || list.some((s) => s.col === i)) return;
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = th.dataset.sortLabel;
      p.add.appendChild(o);
    });
    p.add.style.display = list.length >= MAX_KEYS ? 'none' : '';
    const tips = [];
    if (list.length >= 2) tips.push('앞 순위 기준이 먼저 적용되고, 값이 같은 줄끼리만 다음 순위로 정렬됩니다. 순위는 ‹ 버튼으로 바꿀 수 있습니다. (예: 유형 → 금액이면 유형별로 묶고 그 안에서 금액순)');
    if (list.length >= MAX_KEYS) tips.push('정렬 기준은 최대 ' + MAX_KEYS + '개까지입니다.');
    if (CFG[key].lockDrag) tips.push('정렬 중에는 줄 끌기를 사용할 수 없습니다. 정렬을 해제하면 다시 쓸 수 있습니다.');
    p.hint.textContent = tips.join(' ');
    p.hint.style.display = p.hint.textContent ? '' : 'none';
  }

  function apply(key) {
    const p = parts[key];
    if (!p) return;
    const list = sortState[key];
    // 제목 줄 표시
    p.ths.forEach((th, i) => {
      const idx = list.findIndex((s) => s.col === i);
      th.classList.toggle('active', idx !== -1);
      th.setAttribute('aria-sort', idx === -1 ? 'none' : (list[idx].dir === 'asc' ? 'ascending' : 'descending'));
      const ind = th.querySelector('.sort-ind');
      if (ind) ind.textContent = idx === -1 ? '↕' : (list[idx].dir === 'asc' ? '▲' : '▼') + (list.length > 1 ? idx + 1 : '');
    });
    renderNote(key);
    // 줄 정렬 (빈 표 안내 줄은 건드리지 않음)
    const rows = [...p.tbody.querySelectorAll('tr')].filter((tr) => tr.children.length === p.ths.length);
    if (CFG[key].lockDrag && list.length) rows.forEach((tr) => { tr.draggable = false; });
    if (!list.length || !rows.length) return;
    const keys = list.map((s) => ({ ...s, type: p.ths[s.col].dataset.sortType }));
    rows.map((tr, i) => ({ tr, i, vals: keys.map((k) => cellValue(tr.children[k.col], k.type)) }))
      .sort((x, y) => {
        for (let n = 0; n < keys.length; n++) {
          const a = x.vals[n], b = y.vals[n];
          if (a == null && b == null) continue;
          if (a == null) return 1;          // 빈 값은 항상 맨 아래
          if (b == null) return -1;
          const c = compare(a, b, keys[n].type);
          if (c !== 0) return keys[n].dir === 'asc' ? c : -c;
        }
        return x.i - y.i;                   // 모두 같으면 원래 순서 유지
      })
      .forEach((o) => p.tbody.appendChild(o.tr));
  }
  window.tableSortApply = apply;

  // 제목 클릭: 보통 클릭 = 그 열 하나로 정렬, Shift+클릭 = 정렬 기준 추가/방향 바꾸기/빼기
  function click(key, col, shift) {
    const list = sortState[key];
    const i = list.findIndex((s) => s.col === col);
    if (shift) {
      if (i === -1) { if (list.length < MAX_KEYS) list.push({ col, dir: 'asc' }); }
      else if (list[i].dir === 'asc') list[i].dir = 'desc';
      else list.splice(i, 1);
    } else if (list.length === 1 && i === 0) {
      if (list[0].dir === 'asc') list[0].dir = 'desc'; else list.length = 0;
    } else {
      sortState[key] = [{ col, dir: 'asc' }];
    }
    CFG[key].render();   // 다시 그리면 원래 순서가 복원되고, 그 위에 정렬이 적용됩니다.
  }

  function setup(key) {
    const tbody = document.getElementById(CFG[key].tbody);
    if (!tbody) return;
    const table = tbody.closest('table');
    const wrap = table.closest('.table-wrap') || table;
    const ths = [...table.querySelectorAll('thead th')];
    ths.forEach((th) => {
      const label = th.textContent.trim();
      const type = typeOf(label);
      if (!type) return;
      th.dataset.sortType = type;
      th.dataset.sortLabel = label;
      th.classList.add('sortable');
      th.tabIndex = 0;
      th.title = '누르면 오름차순 → 내림차순 → 해제 순서로 정렬됩니다. Shift+클릭하면 정렬 기준이 추가됩니다.';
      th.textContent = '';
      const name = document.createElement('span');
      name.textContent = label;
      const ind = document.createElement('span');
      ind.className = 'sort-ind';
      ind.textContent = '↕';
      th.append(name, ind);
    });
    // 안내 줄
    const note = document.createElement('div');
    note.className = 'sort-note';
    const lead = document.createElement('span');
    lead.className = 'sort-label';
    lead.textContent = '정렬';
    const chips = document.createElement('span');
    chips.style.cssText = 'display:inline-flex;flex-wrap:wrap;align-items:center;gap:6px';
    const add = document.createElement('select');
    add.setAttribute('aria-label', '정렬 기준 추가');
    add.addEventListener('change', () => {
      const col = Number(add.value);
      if (add.value !== '' && sortState[key].length < MAX_KEYS) sortState[key].push({ col, dir: 'asc' });
      CFG[key].render();
    });
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'btn sort-reset';
    reset.textContent = '정렬 해제';
    reset.addEventListener('click', () => { sortState[key] = []; CFG[key].render(); });
    const hint = document.createElement('span');
    hint.className = 'sort-hint';
    note.append(lead, chips, add, reset, hint);
    wrap.parentNode.insertBefore(note, wrap);
    parts[key] = { tbody, ths, note, chips, add, hint };

    const head = table.querySelector('thead');
    head.addEventListener('click', (e) => {
      const th = e.target.closest('th.sortable');
      if (th) click(key, ths.indexOf(th), e.shiftKey);
    });
    head.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const th = e.target.closest('th.sortable');
      if (th) { e.preventDefault(); click(key, ths.indexOf(th), e.shiftKey); }
    });
    // 정렬 중에는 기존 '줄 끌기' 동작이 실행되지 않게 막습니다.
    if (CFG[key].lockDrag) tbody.addEventListener('dragstart', (e) => { if (sortState[key].length) { e.preventDefault(); e.stopPropagation(); } }, true);
  }

  setup('assets');
  setup('debts');

  // 다른 스크립트(열 제목 ▼ 필터 메뉴)에서 정렬을 걸고 읽을 수 있게 공개합니다.
  //  tableSortSet(표, 열 번호, 'asc' | 'desc' | '') — 그 열 하나로 정렬하거나(빈 값이면 그 열 정렬 해제)
  window.tableSortSet = (key, col, dir) => {
    if (!sortState[key]) return;
    sortState[key] = dir ? [{ col, dir }] : sortState[key].filter((s) => s.col !== col);
    CFG[key].render();
  };
  window.tableSortGet = (key) => (sortState[key] || []).map((s) => ({ ...s }));

  // 표를 다시 그릴 때마다 정렬을 다시 적용
  const _sortOrigRenderAssets = renderAssets;
  renderAssets = function () { _sortOrigRenderAssets(); apply('assets'); };
  const _sortOrigRenderDebts = renderDebts;
  renderDebts = function () { _sortOrigRenderDebts(); apply('debts'); };
})();
