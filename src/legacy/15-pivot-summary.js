// 유형별 합계 표 (엑셀 피벗테이블처럼) — 자산 관리, 부채 관리
//  - 위 표에 있는 항목을 '유형'별로 묶어서 건수와 합계, 비중(%)을 바로 보여주고 맨 아래에 합계 줄을 붙입니다.
//  - '정리 기준'을 바꿔서 소유자·금융기관 등으로도 묶어 볼 수 있습니다. (기본은 유형)
//  - 항목을 추가·수정·삭제하거나 월을 바꾸면 바로 갱신됩니다. 위 표의 정렬과는 관계없이 전체 항목 기준입니다.
//  - 자산은 선택한 달의 항목(이월 자산 포함)이라 위쪽 '자산 합계'와 같은 기준입니다.
//    '합계 제외'에 체크한 자산은 이 표에서도 빠집니다.
(function () {
  const CFG = {
    assets: {
      data: () => monthAssets().filter((x) => !x.excludeTotal),
      excluded: () => monthAssets().filter((x) => x.excludeTotal).length,
      groups: [['category', '유형'], ['owner', '소유자'], ['institution', '금융기관'], ['interest', '이자 지급주기']],
      values: [['amount', '금액 합계']],
      mount(box) { const h = document.getElementById('v77AssetHistory'); if (h) h.parentNode.insertBefore(box, h); },
    },
    debts: {
      data: () => db.debts || [],
      groups: [['type', '유형'], ['institution', '기관'], ['method', '상환 방식']],
      values: [['balance', '현재 잔액 합계'], ['payment', '월 상환액 합계']],
      mount(box) { const w = document.getElementById('debtRows').closest('.table-wrap'); w.after(box); },
    },
  };
  const groupBy = { assets: 'category', debts: 'type' };   // 현재 정리 기준
  const boxes = {};

  const style = document.createElement('style');
  style.id = 'pivot-style';
  style.textContent = `
.pivot-box{margin-top:22px;padding-top:18px;border-top:1px solid #edf0f5}
.pivot-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.pivot-head .card-title{margin:0}
.pivot-by{display:flex;align-items:center;gap:6px;font-size:12px;color:#667085}
.pivot-by select{border:1px solid #d0d5dd;border-radius:8px;padding:5px 9px;font-size:12px;font-family:inherit;background:#fff}
.pivot-table td.num,.pivot-table th.num{text-align:right}
.pivot-table tr.pivot-total td{font-weight:800;background:#f6f8fc;border-top:2px solid #d0d5dd}
.pivot-table td.pivot-share{min-width:110px}
.pivot-note{margin:8px 0 0;font-size:12px;color:#98a2b3}
`;
  document.head.appendChild(style);

  function ensureBox(key) {
    if (boxes[key]) return boxes[key];
    const cfg = CFG[key];
    const box = document.createElement('div');
    box.className = 'pivot-box';
    box.id = key + 'Pivot';
    const head = document.createElement('div');
    head.className = 'pivot-head';
    const title = document.createElement('div');
    title.className = 'card-title';
    const label = document.createElement('label');
    label.className = 'pivot-by';
    label.append('정리 기준 ');
    const select = document.createElement('select');
    cfg.groups.forEach(([k, name]) => { const o = document.createElement('option'); o.value = k; o.textContent = name; select.appendChild(o); });
    select.value = groupBy[key];
    select.addEventListener('change', () => { groupBy[key] = select.value; render(key); });
    label.appendChild(select);
    head.append(title, label);
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    const note = document.createElement('p');
    note.className = 'pivot-note';
    box.append(head, wrap, note);
    cfg.mount(box);
    boxes[key] = { box, title, wrap, note, select };
    return boxes[key];
  }

  function render(key) {
    const cfg = CFG[key];
    const ui = ensureBox(key);
    const gk = groupBy[key];
    const gname = cfg.groups.find((g) => g[0] === gk)[1];
    ui.title.textContent = '📊 ' + gname + '별 합계';
    ui.select.value = gk;

    // 묶어서 합계 내기
    const map = new Map();
    const items = cfg.data();
    items.forEach((x) => {
      const raw = String(x[gk] == null ? '' : x[gk]).trim();
      const name = raw && raw !== '-' ? raw : '(없음)';
      if (!map.has(name)) map.set(name, { name, count: 0, sums: cfg.values.map(() => 0) });
      const g = map.get(name);
      g.count += 1;
      cfg.values.forEach(([field], i) => { g.sums[i] += num(x[field]); });
    });
    const rows = [...map.values()].sort((a, b) => (b.sums[0] - a.sums[0]) || a.name.localeCompare(b.name, 'ko'));
    const totals = cfg.values.map((_, i) => rows.reduce((s, r) => s + r.sums[i], 0));
    const totalCount = rows.reduce((s, r) => s + r.count, 0);

    // 표 그리기
    ui.wrap.textContent = '';
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'note';
      empty.textContent = '등록된 항목이 없습니다.';
      ui.wrap.appendChild(empty);
      ui.note.textContent = '';
      return;
    }
    const table = document.createElement('table');
    table.className = 'data-table pivot-table';
    const thead = document.createElement('thead');
    const hr = document.createElement('tr');
    [[gname, ''], ['건수', 'num'], ...cfg.values.map(([, label]) => [label, 'num']), ['비중(%)', 'num']].forEach(([text, cls]) => {
      const th = document.createElement('th');
      th.textContent = text;
      if (cls) th.className = cls;
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    const tbody = document.createElement('tbody');
    const addRow = (cells, isTotal) => {
      const tr = document.createElement('tr');
      if (isTotal) tr.className = 'pivot-total';
      cells.forEach(({ text, cls, bg }) => {
        const td = document.createElement('td');
        td.textContent = text;
        if (cls) td.className = cls;
        if (bg) td.style.background = bg;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    };
    rows.forEach((r) => {
      const pct = totals[0] ? r.sums[0] / totals[0] * 100 : 0;
      addRow([
        { text: r.name },
        { text: r.count + '건', cls: 'num' },
        ...r.sums.map((v) => ({ text: won(v), cls: 'num' })),
        { text: totals[0] ? pct.toFixed(1) + '%' : '-', cls: 'num pivot-share', bg: totals[0] ? 'linear-gradient(90deg,#dbe7ff ' + pct + '%,transparent ' + pct + '%)' : '' },
      ], false);
    });
    addRow([
      { text: '합계' },
      { text: totalCount + '건', cls: 'num' },
      ...totals.map((v) => ({ text: won(v), cls: 'num' })),
      { text: totals[0] ? '100.0%' : '-', cls: 'num' },
    ], true);
    table.append(thead, tbody);
    ui.wrap.appendChild(table);
    const ex = cfg.excluded ? cfg.excluded() : 0;
    ui.note.textContent = '위 표의 항목을 ' + gname + ' 기준으로 모은 합계입니다. 비중은 ' + cfg.values[0][1].replace(' 합계', '') + ' 기준입니다.' + (ex ? ' ‘합계 제외’로 체크한 ' + ex + '건은 빠져 있습니다.' : '');
  }

  // 표를 다시 그릴 때마다 합계도 다시 계산
  const _pivotOrigRenderAssets = renderAssets;
  renderAssets = function () { _pivotOrigRenderAssets(); render('assets'); };
  const _pivotOrigRenderDebts = renderDebts;
  renderDebts = function () { _pivotOrigRenderDebts(); render('debts'); };
  renderAssets();
  renderDebts();
})();
