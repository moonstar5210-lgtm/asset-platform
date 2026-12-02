// 엑셀 다운로드 — 선택한 달의 기록을 엑셀 파일(.xlsx)로 받습니다. 구분(메뉴)마다 시트가 하나씩 만들어집니다.
//  - 새 메뉴 '엑셀 다운로드': 연·월을 고르고 포함할 구분을 체크해서 받습니다.
//  - 대시보드의 '엑셀 다운로드(전체)': 선택한 기준월의 모든 구분을 한 파일로 받습니다.
//  - 각 화면(자산 관리·재무목표·수입지출·부채·월별 자산변동·일정)의 '엑셀 다운로드': 그 구분 시트 하나만 받습니다.
//  - 금액은 숫자 서식(천 단위 콤마)이라 엑셀에서 바로 합계·필터를 쓸 수 있습니다.
//  - 엑셀 파일을 만드는 도구(ExcelJS)는 처음 다운로드를 누를 때만 인터넷에서 불러옵니다.
(function () {
  const EXCEL_SRC = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
  const EXCEL_SRI = 'sha384-Pqp51FUN2/qzfxZxBCtF0stpc9ONI6MYZpVqmo8m20SoaQCzf+arZvACkLkirlPz';

  const SHEETS = [
    { id: 'dashboard', name: '대시보드', file: '대시보드', scope: '월 기준', build: buildDashboard },
    { id: 'assets', name: '자산 관리', file: '자산관리', scope: '월 기준', build: buildAssets },
    { id: 'goals', name: '재무목표관리', file: '재무목표관리', scope: '전체 현황', build: buildGoals },
    { id: 'cashflow', name: '수입·지출 관리', file: '수입지출관리', scope: '월 기준', build: buildPersonal },
    { id: 'debts', name: '부채 관리', file: '부채관리', scope: '전체 현황', build: buildDebts },
    { id: 'asset-history', name: '월별 자산변동 분석', file: '월별자산변동분석', scope: '전체 현황', build: buildHistory },
    { id: 'reports', name: '재무 분석 리포트', file: '재무분석리포트', scope: '전체 현황', build: buildReports },
    { id: 'calendar', name: '일정 캘린더', file: '일정캘린더', scope: '월 기준', build: buildCalendar },
  ];

  // ---------- 공통 도우미 ----------
  const pad = (n) => String(n).padStart(2, '0');
  const monthLabel = (m) => m.slice(0, 4) + '년 ' + Number(m.slice(5, 7)) + '월';
  const shiftMonth = (m, d) => { const t = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + d, 1); return t.getFullYear() + '-' + pad(t.getMonth() + 1); };
  const toDate = (s) => { const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || '')); return x ? new Date(Date.UTC(+x[1], +x[2] - 1, +x[3])) : null; };
  const digits = (s) => Number(String(s == null ? '' : s).replace(/[^0-9\-]/g, '')) || 0;
  const el = (id) => document.getElementById(id);
  const txt = (id) => (el(id) ? el(id).textContent : '');
  const stamp = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const strW = (v) => {
    if (v == null) return 0;
    if (v instanceof Date) return 10;
    return [...String(v)].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? 2 : 1), 0);
  };
  const C = { head: 'FFEEF4FF', total: 'FFF6F8FC', line: 'FFD0D5DD', soft: 'FFEAECF0', sub: 'FF667085', title: 'FF101828', blue: 'FF155EEF' };
  const FMT = { money: '#,##0', int: '#,##0', pct: '0.0%', rate: '0.00%', date: 'yyyy-mm-dd' };
  const border = (side, color) => ({ [side]: { style: 'thin', color: { argb: color } } });

  // 선택한 달로 잠시 바꿔서 계산한 뒤 원래 달로 되돌립니다. (같은 작업 안에서 끝나므로 화면에 깜빡임이 없습니다.)
  function withMonth(month, fn) {
    const orig = selectedMonth;
    if (month === orig) return fn();
    selectedMonth = month;
    try { renderAll(); return fn(); } finally { selectedMonth = orig; renderAll(); }
  }

  // ---------- 시트 작성기 ----------
  function makeSheet(wb, name, title, sub) {
    const ws = wb.addWorksheet(name);
    const sh = { ws, row: 1, widths: [] };
    const a1 = ws.getCell('A1');
    a1.value = title;
    a1.font = { bold: true, size: 15, color: { argb: C.title } };
    const a2 = ws.getCell('A2');
    a2.value = sub + (sub ? '  ·  ' : '') + '내려받은 시각 ' + stamp();
    a2.font = { size: 10, color: { argb: C.sub } };
    sh.row = 4;
    return sh;
  }
  const fit = (sh, i, v) => { sh.widths[i] = Math.max(sh.widths[i] || 0, strW(v)); };
  function heading(sh, text) {
    const c = sh.ws.getCell('A' + sh.row);
    c.value = text;
    c.font = { bold: true, size: 12, color: { argb: C.blue } };
    sh.row += 1;
  }
  function noteLine(sh, text) {
    const c = sh.ws.getCell('A' + sh.row);
    c.value = text;
    c.font = { size: 10, italic: true, color: { argb: C.sub } };
    sh.row += 1;
  }
  function setCell(cell, v, t) {
    if (v == null || v === '') return;
    if (t === 'date') { cell.value = v instanceof Date ? v : toDate(v) || String(v); cell.numFmt = FMT.date; cell.alignment = { horizontal: 'center' }; return; }
    if (FMT[t]) { cell.value = Number(v); cell.numFmt = FMT[t]; return; }
    cell.value = v;
  }
  const fmtShow = (v, t) => (t === 'money' || t === 'int') && v != null && v !== '' ? Number(v).toLocaleString('en-US') : t === 'pct' || t === 'rate' ? '00.00%' : v;

  // columns: [{ h: '머리글', t: 'text'|'money'|'int'|'pct'|'rate'|'date', sum?: true }], rows: 값 배열의 배열
  // opts: { total: '합계', filter: true, freeze: true, fn: 'SUBTOTAL'|'SUM', exclCol: '제외'가 적힌 줄을 합계에서 뺄 열 번호(0부터) }
  function table(sh, columns, rows, opts = {}) {
    const ws = sh.ws, hr = sh.row;
    columns.forEach((c, i) => {
      const cell = ws.getCell(hr, i + 1);
      cell.value = c.h;
      cell.font = { bold: true, color: { argb: C.title } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.head } };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = { ...border('bottom', C.line), ...border('top', C.line) };
      fit(sh, i, c.h);
    });
    rows.forEach((r, ri) => {
      r.forEach((v, i) => {
        const cell = ws.getCell(hr + 1 + ri, i + 1);
        setCell(cell, v, columns[i].t);
        cell.border = border('bottom', C.soft);
        fit(sh, i, fmtShow(v, columns[i].t));
      });
    });
    const first = hr + 1, last = hr + rows.length;
    let totalRow = null;
    if (opts.total && rows.length) {
      totalRow = last + 1;
      const fn = opts.fn || 'SUM';
      columns.forEach((c, i) => {
        const cell = ws.getCell(totalRow, i + 1);
        if (i === 0) cell.value = opts.total;
        if (c.sum) {
          const letter = ws.getColumn(i + 1).letter;
          const counted = (r) => opts.exclCol == null || r[opts.exclCol] !== '제외';
          const result = rows.reduce((s, r) => s + (counted(r) ? Number(r[i]) || 0 : 0), 0);
          let formula = (fn === 'SUBTOTAL' ? 'SUBTOTAL(109,' : 'SUM(') + letter + first + ':' + letter + last + ')';
          if (opts.exclCol != null) {   // 필터를 걸어도 맞게 계산되고, '제외' 표시된 줄은 뺍니다.
            const ex = ws.getColumn(opts.exclCol + 1).letter;
            formula = fn === 'SUBTOTAL'
              ? 'SUMPRODUCT(SUBTOTAL(109,OFFSET(' + letter + first + ',ROW(' + letter + first + ':' + letter + last + ')-ROW(' + letter + first + '),0,1)),--(' + ex + first + ':' + ex + last + '<>"제외"))'
              : 'SUMIF(' + ex + first + ':' + ex + last + ',"<>제외",' + letter + first + ':' + letter + last + ')';
          }
          cell.value = { formula, result };
          cell.numFmt = FMT[c.t] || FMT.money;
          fit(sh, i, fmtShow(result, c.t));
        }
        cell.font = { bold: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.total } };
        cell.border = { ...border('top', C.line), ...border('bottom', C.line) };
      });
    }
    if (opts.filter && rows.length) ws.autoFilter = { from: { row: hr, column: 1 }, to: { row: last, column: columns.length } };
    if (opts.freeze) ws.views = [{ state: 'frozen', ySplit: hr }];
    sh.row = (totalRow || last) + 2;
    return { header: hr, first, last, totalRow };
  }
  // 항목 / 값 두 칸 표
  function kv(sh, rows, opts = {}) {
    return table(sh, [{ h: opts.k || '항목', t: 'text' }, { h: opts.v || '값', t: opts.t || 'money' }], rows);
  }
  function emptyNote(sh, text) { noteLine(sh, text); sh.row += 1; }
  function finish(sh) { sh.widths.forEach((w, i) => { sh.ws.getColumn(i + 1).width = Math.min(60, Math.max(9, w + 3)); }); }
  const byDesc = (rows) => rows.sort((a, b) => b[2] - a[2] || String(a[0]).localeCompare(String(b[0]), 'ko'));

  // ---------- 시트: 대시보드 ----------
  function buildDashboard(wb, m) {
    const sh = makeSheet(wb, '대시보드', '대시보드 · ' + monthLabel(m), '화면의 대시보드와 같은 기준입니다.');
    const total = digits(txt('sumAssets')), debt = digits(txt('sumDebts')), cashA = digits(txt('sumCashAssets'));
    heading(sh, '요약');
    kv(sh, [['총자산', total], ['총부채', debt], ['순자산 (총자산 − 총부채)', total - debt], ['현금성자산 (예금·적금·채권·목적성자금)', cashA], ['월 저축액', digits(txt('sumSaving'))], ['월 투자액', digits(txt('sumInvesting'))]], { v: '금액(원)' });
    const goalTxt = (document.querySelector('#page-dashboard .goal-progress-amount') || {}).textContent || '';
    const tgt = digits((/\/\s*([\d,]+)/.exec(goalTxt) || [0, '100000000'])[1]) || 100000000;
    heading(sh, '현금성자산 목표');
    const g = kv(sh, [['현재 현금성자산', digits(txt('goalCurrent'))], ['목표 금액', tgt], ['달성률', digits(txt('goalCurrent')) / tgt]], { v: '값' });
    sh.ws.getCell(g.last, 2).numFmt = FMT.pct;   // 마지막 줄(달성률)만 비율 서식
    // 자산 구성 비중
    const list = monthAssets().filter((x) => !x.excludeTotal);   // ‘합계 제외’ 항목은 구성 비중에서도 뺍니다.
    const names = [...cats, ...new Set(list.map((x) => x.category).filter((c) => !cats.includes(c)))];
    const sum = list.reduce((s, x) => s + num(x.amount), 0);
    heading(sh, '자산 구성 비중');
    table(sh, [{ h: '유형', t: 'text' }, { h: '금액(원)', t: 'money', sum: true }, { h: '비중', t: 'pct', sum: true }],
      byDesc(names.map((c) => { const v = list.filter((x) => x.category === c).reduce((s, x) => s + num(x.amount), 0); return [c, v, v]; })).filter((r) => r[1] > 0 || cats.includes(r[0])).map((r) => [r[0], r[1], sum ? r[1] / sum : 0]),
      { total: '합계' });
    // 총자산 추이
    heading(sh, '총자산 추이 (최근 12개월)');
    const trend = [];
    for (let i = 11; i >= 0; i--) { const mm = shiftMonth(m, -i); trend.push([mm, assetsOfMonth(mm).filter((x) => !x.excludeTotal).reduce((s, x) => s + num(x.amount), 0)]); }
    table(sh, [{ h: '월', t: 'text' }, { h: '총자산(원)', t: 'money' }], trend);
    // AI 인사이트
    const insight = ((el('aiInsight') || {}).innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
    if (insight.length) { heading(sh, 'AI 재무비서 인사이트'); insight.forEach((line) => { sh.ws.getCell('A' + sh.row).value = line; sh.row += 1; }); }
    finish(sh);
  }

  // ---------- 시트: 자산 관리 ----------
  function buildAssets(wb, m) {
    const sh = makeSheet(wb, '자산 관리', '자산 관리 · ' + monthLabel(m), '월말 기준 자산 기록입니다. 이월 항목은 이전 달에서 이어진 자산이고, ‘합계 제외’로 표시한 항목은 합계에서 빠집니다.');
    const items = assetsOfMonth(m).slice().sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
    const cols = [
      { h: '만기 완료', t: 'text' }, { h: '유형', t: 'text' }, { h: '자산명', t: 'text' }, { h: '금융기관', t: 'text' }, { h: '소유자', t: 'text' },
      { h: '금액(원)', t: 'money', sum: true }, { h: '금리', t: 'rate' }, { h: '가입일', t: 'date' }, { h: '만기일', t: 'date' },
      { h: '만기금액(예상)(원)', t: 'money', sum: true }, { h: '이자 지급주기', t: 'text' }, { h: '메모', t: 'text' }, { h: '합계 제외', t: 'text' }, { h: '이월', t: 'text' },
    ];
    const rows = items.map((x) => [
      x.completed ? '완료' : '', x.category || '', x.name || '', x.institution || '', x.owner || '', num(x.amount), num(x.rate) / 100,
      x.start || '', x.maturity || '', x.maturityAmount != null && x.maturityAmount !== '' ? num(x.maturityAmount) : '', x.interest || '', x.memo || '', x.excludeTotal ? '제외' : '', x._carried ? '이월' : '',
    ]);
    if (!rows.length) emptyNote(sh, '이 달에 등록된 자산이 없습니다.');
    else table(sh, cols, rows, { total: '합계', filter: true, freeze: true, fn: 'SUBTOTAL', exclCol: 12 });
    heading(sh, '유형별 합계');
    const counted = items.filter((x) => !x.excludeTotal);   // ‘합계 제외’ 항목은 유형별 합계에서도 뺍니다.
    const sum = counted.reduce((s, x) => s + num(x.amount), 0), map = new Map();
    counted.forEach((x) => { const k = (x.category || '').trim() || '(없음)'; const g = map.get(k) || [k, 0, 0]; g[1] += 1; g[2] += num(x.amount); map.set(k, g); });
    const grp = [...map.values()].sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0], 'ko')).map((g) => [g[0], g[1], g[2], sum ? g[2] / sum : 0]);
    table(sh, [{ h: '유형', t: 'text' }, { h: '건수', t: 'int', sum: true }, { h: '금액 합계(원)', t: 'money', sum: true }, { h: '비중', t: 'pct', sum: true }], grp, { total: '합계' });
    finish(sh);
  }

  // ---------- 시트: 재무목표관리 ----------
  function buildGoals(wb, m) {
    const sh = makeSheet(wb, '재무목표관리', '재무목표관리', '목표는 월과 무관하게 현재 등록된 전체 목록입니다.');
    const goals = db.goals || [];
    const active = goals.filter((g) => num(g.current) < num(g.target));
    const avg = goals.length ? goals.reduce((s, g) => s + Math.min(1, num(g.current) / Math.max(1, num(g.target))), 0) / goals.length : 0;
    const monthsLeft = (g) => { try { const v = g.end ? goalMonthsLeft(g.end) : NaN; return Number.isFinite(v) ? v : null; } catch (e) { return null; } };
    const monthly = (g) => { const k = monthsLeft(g); return k ? Math.max(0, num(g.target) - num(g.current)) / k : 0; };
    heading(sh, '요약');
    const t = kv(sh, [['진행 중 목표', active.length], ['달성한 목표', goals.length - active.length], ['전체 달성률(평균)', avg], ['월 필요 저축액(합계)', active.reduce((s, g) => s + monthly(g), 0)]], { v: '값' });
    sh.ws.getCell(t.first, 2).numFmt = FMT.int; sh.ws.getCell(t.first + 1, 2).numFmt = FMT.int; sh.ws.getCell(t.first + 2, 2).numFmt = FMT.pct;
    sh.ws.getCell(t.first + 3, 2).numFmt = FMT.money;
    [0, 1, 2, 3].forEach((i) => { const c = sh.ws.getCell(t.first + i, 2); if (c.value != null) c.alignment = { horizontal: 'right' }; });
    heading(sh, '목표 목록');
    const rows = goals.map((g) => [g.title || '', g.description || '', g.owner || '', num(g.current), num(g.target), Math.min(1, num(g.current) / Math.max(1, num(g.target))), Math.max(0, num(g.target) - num(g.current)), g.start || '', g.end || '', monthly(g), num(g.current) >= num(g.target) ? '달성' : '진행 중']);
    if (!rows.length) emptyNote(sh, '등록된 재무 목표가 없습니다.');
    else table(sh, [{ h: '목표', t: 'text' }, { h: '설명', t: 'text' }, { h: '담당', t: 'text' }, { h: '현재 금액(원)', t: 'money', sum: true }, { h: '목표 금액(원)', t: 'money', sum: true }, { h: '달성률', t: 'pct' }, { h: '남은 금액(원)', t: 'money', sum: true }, { h: '시작일', t: 'date' }, { h: '종료일', t: 'date' }, { h: '월 필요 저축액(원)', t: 'money', sum: true }, { h: '상태', t: 'text' }], rows, { total: '합계', filter: true });
    finish(sh);
  }

  // ---------- 시트: 수입·지출 관리 ----------
  function buildPersonal(wb, m) {
    const sh = makeSheet(wb, '수입·지출 관리', '수입·지출 관리 · ' + monthLabel(m), '월 급여(세후)와 개인별 지출·저축·투자 배분입니다.');
    const grpOf = (c) => (typeof personalCatGroup === 'function' ? personalCatGroup(c) : ({ 저축: '저축', 투자: '투자' })[c] || '지출');
    let salaryAll = 0, spend = 0, save = 0, allocAll = 0;
    ['경태', '서희'].forEach((person) => {
      const items = personalMonthItems(person), salary = num((items.find((x) => x.kind === 'salary') || {}).amount || 0);
      const rows = items.filter((x) => x.kind === 'item');
      const alloc = rows.reduce((s, x) => s + num(x.amount), 0);
      salaryAll += salary; allocAll += alloc;
      heading(sh, person);
      kv(sh, [['월 급여(세후)', salary], ['총 배분 금액', alloc], ['월 잔액 (급여 − 배분)', salary - alloc]], { v: '금액(원)' });
      if (!rows.length) emptyNote(sh, person + '의 ' + monthLabel(m) + ' 항목이 없습니다. (수입·지출 관리에서 등록하거나 전월 기록을 불러오세요.)');
      else table(sh, [{ h: '분류', t: 'text' }, { h: '세부 항목', t: 'text' }, { h: '금액(원)', t: 'money', sum: true }], rows.map((x) => [x.category || '', x.name || '', num(x.amount)]), { total: '총 배분 금액' });
      const byCat = personalCategories.map((c) => { const v = rows.filter((x) => x.category === c).reduce((s, x) => s + num(x.amount), 0); if (grpOf(c) === '지출') spend += v; else save += v; return [c, grpOf(c), v, alloc ? v / alloc : 0]; });
      heading(sh, person + ' · 분류별 합계');
      table(sh, [{ h: '분류', t: 'text' }, { h: '성격', t: 'text' }, { h: '금액 합계(원)', t: 'money', sum: true }, { h: '비중', t: 'pct', sum: true }], byCat, { total: '합계' });
    });
    heading(sh, '우리 부부 합산 요약');
    kv(sh, [['부부 합산 세후 급여', salaryAll], ['지출 합계 (고정비·변동비·기타 등)', spend], ['저축·투자 합계', save], ['부부 합산 월 잔액', salaryAll - allocAll]], { v: '금액(원)' });
    const memo = (db.personal || []).find((x) => x.kind === 'memo');
    if (memo && memo.text) { heading(sh, '메모'); memo.text.split('\n').forEach((line) => { sh.ws.getCell('A' + sh.row).value = line; sh.row += 1; }); }
    finish(sh);
  }

  // ---------- 시트: 부채 관리 ----------
  function buildDebts(wb, m) {
    const sh = makeSheet(wb, '부채 관리', '부채 관리', '부채는 월별로 저장되지 않아 현재 등록된 목록입니다.');
    const items = db.debts || [];
    const rows = items.map((x) => [x.type || '', x.name || '', x.institution || '', num(x.balance), num(x.rate) / 100, x.start || '', x.maturity || '', x.method || '', num(x.payment), x.memo || '']);
    if (!rows.length) emptyNote(sh, '등록된 부채가 없습니다.');
    else table(sh, [{ h: '유형', t: 'text' }, { h: '대출명', t: 'text' }, { h: '기관', t: 'text' }, { h: '현재 잔액(원)', t: 'money', sum: true }, { h: '금리', t: 'rate' }, { h: '대출 실행일', t: 'date' }, { h: '만기일', t: 'date' }, { h: '상환 방식', t: 'text' }, { h: '월 상환액(원)', t: 'money', sum: true }, { h: '메모', t: 'text' }], rows, { total: '합계', filter: true, freeze: true, fn: 'SUBTOTAL' });
    heading(sh, '유형별 합계');
    const map = new Map(), sum = items.reduce((s, x) => s + num(x.balance), 0);
    items.forEach((x) => { const k = (x.type || '').trim() || '(없음)'; const g = map.get(k) || [k, 0, 0, 0]; g[1] += 1; g[2] += num(x.balance); g[3] += num(x.payment); map.set(k, g); });
    const grp = [...map.values()].sort((a, b) => b[2] - a[2] || a[0].localeCompare(b[0], 'ko')).map((g) => [g[0], g[1], g[2], g[3], sum ? g[2] / sum : 0]);
    table(sh, [{ h: '유형', t: 'text' }, { h: '건수', t: 'int', sum: true }, { h: '현재 잔액 합계(원)', t: 'money', sum: true }, { h: '월 상환액 합계(원)', t: 'money', sum: true }, { h: '비중(잔액 기준)', t: 'pct', sum: true }], grp, { total: '합계' });
    finish(sh);
  }

  // ---------- 시트: 월별 자산변동 분석 ----------
  function buildHistory(wb, m) {
    const sh = makeSheet(wb, '월별 자산변동 분석', '월별 자산변동 분석', '저장된 월말 스냅샷만 표시합니다. (과거 기록이 없는 월은 추정하지 않습니다.)');
    const h = (db.assetHistory || []).slice().sort((a, b) => String(a.month).localeCompare(String(b.month)));
    if (!h.length) { emptyNote(sh, '저장된 월말 스냅샷이 없습니다. (월별 자산변동 분석에서 "이번 달 자산 스냅샷 저장"을 눌러 주세요.)'); finish(sh); return; }
    const rows = h.map((x, i) => { const net = num(x.total) - num(x.debt), prev = i ? num(h[i - 1].total) - num(h[i - 1].debt) : null; return [x.month, num(x.total), num(x.debt), net, prev == null ? '' : net - prev, x.savedAt ? String(x.savedAt).replace('T', ' ').slice(0, 16) : '']; });
    table(sh, [{ h: '월', t: 'text' }, { h: '총자산(원)', t: 'money' }, { h: '총부채(원)', t: 'money' }, { h: '순자산(원)', t: 'money' }, { h: '전월 대비 순자산 증감(원)', t: 'money' }, { h: '저장 시각', t: 'text' }], rows, { filter: true, freeze: true });
    finish(sh);
  }

  // ---------- 시트: 재무 분석 리포트 ----------
  function buildReports(wb, m) {
    const sh = makeSheet(wb, '재무 분석 리포트', '재무 분석 리포트', '월과 무관한 전체 누적 기준입니다. (화면의 리포트와 같은 계산입니다.)');
    const c = db.cash || [], a = db.assets || [], pr = db.products || [];
    const by = (t) => c.filter((x) => x.type === t).reduce((s, x) => s + num(x.amount), 0);
    const interest = [...a, ...pr].reduce((s, x) => s + num(x.amount != null ? x.amount : x.principal) * num(x.rate) / 100, 0);
    heading(sh, '가계 현금흐름 및 금융상품 분석');
    kv(sh, [['기록 수입', by('수입')], ['기록 지출', by('지출')], ['저축·투자', by('저축') + by('투자')], ['등록 자산', a.reduce((s, x) => s + num(x.amount), 0)], ['단순 연 이자 추정', interest]], { v: '금액(원)' });
    noteLine(sh, '예상 이자는 등록된 원금·금리·기간을 이용한 단순 추정치이며 세금·복리·중도해지 조건은 반영하지 않습니다.');
    finish(sh);
  }

  // ---------- 시트: 일정 캘린더 ----------
  function buildCalendar(wb, m) {
    const sh = makeSheet(wb, '일정 캘린더', '일정 캘린더 · ' + monthLabel(m), '금융상품 만기·상환일과 직접 등록한 일정입니다.');
    const days = ['일', '월', '화', '수', '목', '금', '토'];
    const ev = allEvents().filter((e) => String(e.date || '').startsWith(m)).sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.title).localeCompare(String(b.title), 'ko'));
    if (!ev.length) { emptyNote(sh, monthLabel(m) + '에 등록된 일정이 없습니다.'); finish(sh); return; }
    table(sh, [{ h: '날짜', t: 'date' }, { h: '요일', t: 'text' }, { h: '제목', t: 'text' }, { h: '구분', t: 'text' }, { h: '담당', t: 'text' }, { h: '반복', t: 'text' }, { h: '메모', t: 'text' }, { h: '등록', t: 'text' }],
      ev.map((e) => { const d = toDate(e.date); return [e.date, d ? days[d.getUTCDay()] : '', e.title || '', e.type || '기타', e.owner || '', e.repeat || '', e.memo || '', e.source ? '자동' : '직접']; }), { filter: true, freeze: true });
    finish(sh);
  }

  // ---------- 엑셀 도구 불러오기 / 파일 만들기 ----------
  let loading = null;
  function loadExcelJS() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = EXCEL_SRC;
      s.integrity = EXCEL_SRI;
      s.crossOrigin = 'anonymous';
      s.onload = () => (window.ExcelJS ? resolve(window.ExcelJS) : reject(new Error('엑셀 도구를 찾지 못했습니다.')));
      s.onerror = () => { loading = null; s.remove(); reject(new Error('LOAD')); };
      document.head.appendChild(s);
    });
    return loading;
  }
  function buildWorkbook(ExcelJS, ids, m) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Road to Rich';
    wb.created = new Date();
    withMonth(m, () => { SHEETS.filter((s) => ids.includes(s.id)).forEach((s) => s.build(wb, m)); });
    return wb;
  }
  function saveBlob(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  async function runExport(ids, month, btn) {
    if (!ids.length) { alert('내려받을 구분을 하나 이상 선택해 주세요.'); return; }
    const label = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = '엑셀 만드는 중…'; }
    try {
      const ExcelJS = await loadExcelJS();
      const wb = buildWorkbook(ExcelJS, ids, month);
      const buf = await wb.xlsx.writeBuffer();
      const all = ids.length === SHEETS.length;
      const part = all ? '전체' : ids.length === 1 ? SHEETS.find((s) => s.id === ids[0]).file : '선택';
      saveBlob(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'RoadToRich_' + month + '_' + part + '.xlsx');
    } catch (e) {
      console.error(e);
      alert(e && e.message === 'LOAD'
        ? '엑셀 파일을 만드는 도구를 불러오지 못했습니다.\n인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
        : '엑셀 파일을 만들지 못했습니다.\n' + (e && e.message ? e.message : e));
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = label; }
    }
  }
  window.exportExcel = runExport;   // 다른 곳에서도 호출할 수 있게 공개

  // ---------- 화면: 새 메뉴 + 각 화면 버튼 ----------
  const style = document.createElement('style');
  style.id = 'excel-export-style';
  style.textContent = `
.export-btn{white-space:nowrap}
.export-bar{display:flex;align-items:center;justify-content:flex-end;gap:10px;margin:0 0 14px;flex-wrap:wrap}
.export-bar small{color:#667085}
.export-card{padding:22px;display:grid;gap:18px}
.export-row{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.export-row label.t{font-weight:800;font-size:13px;margin-right:4px}
.export-sheets{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px}
.export-sheets label{display:flex;align-items:center;gap:8px;border:1px solid #e5eaf2;border-radius:10px;padding:10px 12px;cursor:pointer;font-size:13px}
.export-sheets label:hover{background:#f6f8fc}
.export-sheets input{margin:0;width:auto}
.export-sheets .sc{margin-left:auto;color:#98a2b3;font-size:11px}
`;
  document.head.appendChild(style);

  const mkBtn = (text, cls) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + (cls || 'export-btn'); b.textContent = text; return b; };

  // 1) 새 메뉴 '엑셀 다운로드' + 페이지
  const reportsNav = document.querySelector('.nav[data-page="reports"]');
  const anyPage = document.querySelector('.page');
  if (reportsNav && anyPage) {
    const nav = document.createElement('a');
    nav.className = 'nav';
    nav.dataset.page = 'export';
    nav.innerHTML = '<span class="ico">⬇</span><span class="nav-label">엑셀 다운로드</span>';
    reportsNav.after(nav);

    const page = document.createElement('section');
    page.className = 'page';
    page.id = 'page-export';
    page.innerHTML = `
<div class="section-head"><div><h2>엑셀 다운로드</h2><p>선택한 달의 기록을 엑셀 파일(.xlsx)로 받습니다. 구분마다 시트가 하나씩 만들어집니다.</p></div></div>
<div class="card export-card">
  <div class="export-row"><label class="t" for="exportYear">기준월</label><select id="exportYear" class="month" aria-label="연도"></select><select id="exportMonth" class="month" aria-label="월"></select></div>
  <div><div class="export-row" style="margin-bottom:8px"><span class="t" style="font-weight:800;font-size:13px">포함할 구분</span><button type="button" class="btn" id="exportAll" style="padding:4px 10px;font-size:12px">전체 선택</button><button type="button" class="btn" id="exportNone" style="padding:4px 10px;font-size:12px">전체 해제</button></div><div class="export-sheets" id="exportSheets"></div></div>
  <div class="export-row"><button type="button" class="btn primary-btn" id="exportRun">⬇ 엑셀 파일 받기</button></div>
  <p class="note">'월 기준' 구분은 위에서 고른 달의 기록이 담기고, '전체 현황' 구분(재무목표·부채·월별 자산변동 분석·재무 분석 리포트)은 월과 상관없이 현재 전체 내용이 담깁니다. 금액은 숫자 서식이라 엑셀에서 바로 합계·필터를 쓸 수 있습니다.</p>
</div>`;
    anyPage.parentNode.appendChild(page);

    const yearSel = page.querySelector('#exportYear'), monthSel = page.querySelector('#exportMonth'), box = page.querySelector('#exportSheets');
    for (let y = 2020; y <= 2040; y++) yearSel.add(new Option(y + '년', String(y)));
    for (let k = 1; k <= 12; k++) monthSel.add(new Option(k + '월', String(k)));
    SHEETS.forEach((s) => {
      const l = document.createElement('label');
      const c = document.createElement('input');
      c.type = 'checkbox'; c.checked = true; c.value = s.id;
      const t = document.createElement('span'); t.textContent = s.name;
      const sc = document.createElement('span'); sc.className = 'sc'; sc.textContent = s.scope;
      l.append(c, t, sc); box.appendChild(l);
    });
    const checks = () => [...box.querySelectorAll('input')];
    page.querySelector('#exportAll').addEventListener('click', () => checks().forEach((c) => { c.checked = true; }));
    page.querySelector('#exportNone').addEventListener('click', () => checks().forEach((c) => { c.checked = false; }));
    page.querySelector('#exportRun').addEventListener('click', (e) => {
      const month = yearSel.value + '-' + pad(Number(monthSel.value));
      runExport(checks().filter((c) => c.checked).map((c) => c.value), month, e.currentTarget);
    });
    const syncSel = () => { yearSel.value = selectedMonth.slice(0, 4); monthSel.value = String(Number(selectedMonth.slice(5, 7))); };
    syncSel();
    // 기존 메뉴 이동 동작과 같게 처리
    nav.addEventListener('click', () => {
      document.querySelectorAll('.nav').forEach((x) => x.classList.remove('active'));
      nav.classList.add('active');
      document.querySelectorAll('.page').forEach((x) => x.classList.remove('active'));
      page.classList.add('active');
      const main = document.querySelector('.main'); if (main) main.scrollTop = 0;
      window.scrollTo({ top: 0, behavior: 'auto' });
      const g = el('greeting'); if (g) g.innerHTML = '우리 가족 <em>엑셀 다운로드</em><br>차근차근 관리해 볼까요?';
      syncSel();
    });
  }

  // 2) 대시보드: 전체 다운로드 버튼
  const dash = el('page-dashboard');
  if (dash) {
    const bar = document.createElement('div');
    bar.className = 'export-bar';
    const hint = document.createElement('small');
    const b = mkBtn('⬇ 엑셀 다운로드 (전체)', 'export-btn primary-btn');
    b.addEventListener('click', () => runExport(SHEETS.map((s) => s.id), selectedMonth, b));
    bar.append(hint, b);
    dash.prepend(bar);
    const upd = () => { hint.textContent = monthLabel(selectedMonth) + ' 기준 · 모든 구분을 시트별로 담습니다'; };
    upd();
    const _exportOrigRenderAll = renderAll;
    renderAll = function () { _exportOrigRenderAll(); upd(); };
  }

  // 3) 각 화면: 그 구분만 받는 버튼
  [['assets', 'assets'], ['goals', 'goals'], ['cashflow', 'cashflow'], ['debts', 'debts'], ['asset-history', 'asset-history'], ['reports', 'reports'], ['calendar', 'calendar']].forEach(([pid, sid]) => {
    const page = el('page-' + pid);
    const head = page && page.querySelector('.section-head');
    if (!head) return;
    let tb = head.querySelector(':scope > .toolbar');
    if (!tb) {
      tb = document.createElement('div');
      tb.className = 'toolbar';
      [...head.children].filter((c) => c.tagName === 'BUTTON').forEach((c) => tb.appendChild(c));
      head.appendChild(tb);
    }
    const b = mkBtn('⬇ 엑셀 다운로드');
    b.title = SHEETS.find((s) => s.id === sid).name + ' 시트 한 개를 받습니다 (기준월 기준)';
    b.addEventListener('click', () => runExport([sid], selectedMonth, b));
    tb.prepend(b);
  });
})();
