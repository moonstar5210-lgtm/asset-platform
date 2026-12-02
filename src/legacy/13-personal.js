// 수입·지출 관리 > 개인 재무 현황
//  - 월별로 독립 저장: 선택한 달의 급여·항목만 보이고, '전월 기록 불러오기'로 이전 달 기록을 복사합니다.
//  - 항목 '수정' 팝업, 급여·항목 변경 내용을 변동 이력에 기록
//  - 항목 표 드래그 앤 드롭 순서 변경 (사람별로 따로, 클라우드에 저장)
//  - 도넛 그래프에 마우스를 올리면 분류·금액·비중 표시
//  - 범례(고정비·변동비 ...)를 누르면 해당 항목이 아래로 펼쳐짐
//  - 안내 문구 자리를 직접 쓰는 메모로 교체 (두 분이 함께 보는 메모 1개)

// ---- 스타일 ----
(function () {
  const style = document.createElement('style');
  style.id = 'personal-extra-style';
  style.textContent = `
.personal-edit{padding:4px 9px;font-size:11px;margin-right:6px}
.personal-copyrow{margin-top:9px;display:flex}
.personal-copy{padding:6px 10px;font-size:12px}
tr.personal-row{cursor:grab}
tr.personal-dragging{opacity:.45}
.personal-legend-row .pl-caret{font-size:11px;color:#98a2b3;transition:transform .15s}
.personal-legend-row.open .pl-caret{transform:rotate(180deg)}
.personal-legend-row.open{background:#eef4ff}
.personal-legend-detail{margin:-3px 0 2px 22px;padding:8px 10px;background:#f8fafc;border-radius:8px;display:grid;gap:5px;font-size:12px}
.pld-row{display:flex;justify-content:space-between;gap:10px}
.pld-row span{overflow-wrap:anywhere;color:#475467}
.pld-row b{white-space:nowrap}
.pld-empty{color:#98a2b3}
.memo-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px}
.memo-actions{display:flex;gap:6px;justify-content:flex-end;margin-top:8px}
.memo-head .memo-actions{margin-top:0}
.memo-view{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;line-height:1.7;margin:0;text-align:left}
.memo-view.empty{color:#98a2b3}
#personalMemoText{width:100%;box-sizing:border-box;border:1px solid #d0d5dd;border-radius:10px;padding:10px;font:inherit;font-size:13px;line-height:1.6;resize:vertical}
`;
  document.head.appendChild(style);
})();

// ---- 월별 데이터 ----
const _personalSortKey = (x) => (x.sortOrder == null ? 0 : x.sortOrder);

// 선택한 달의 해당 사람 기록 (항목은 저장된 순서대로)
personalMonthItems = function (person) {
  return (db.personal || [])
    .filter((x) => x.month === selectedMonth && x.person === person && x.kind !== 'memo')
    .sort((a, b) => _personalSortKey(a) - _personalSortKey(b));
};

function personalPrevMonthOf(m) {
  const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 2, 1);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

savePersonalSalary = function (person) {
  const el = document.getElementById('salary-' + person);
  const next = num(el.value);
  const existing = (db.personal || []).find((x) => x.month === selectedMonth && x.person === person && x.kind === 'salary');
  if (existing) {
    const prev = num(existing.amount);
    existing.amount = next;
    if (prev !== next) addActivity('급여 수정', person + ' ' + selectedMonth + ' 월 급여(세후) ' + won(prev) + ' → ' + won(next));
  } else {
    db.personal = db.personal || [];
    db.personal.push({ id: crypto.randomUUID(), month: selectedMonth, person, kind: 'salary', category: '급여', name: '월 급여(세후)', amount: next });
    addActivity('급여 등록', person + ' ' + selectedMonth + ' 월 급여(세후) ' + won(next));
  }
  save();
};

addPersonalEntry = function (e, person) {
  e.preventDefault();
  const f = new FormData(e.target);
  const item = {
    id: crypto.randomUUID(), month: selectedMonth, person, kind: 'item',
    category: f.get('category'), name: String(f.get('name') || '').trim(), amount: num(f.get('amount')),
    sortOrder: Date.now(),   // 새 항목은 맨 아래에
  };
  db.personal = db.personal || [];
  db.personal.push(item);
  addActivity('개인 항목 추가', person + ' ' + selectedMonth + ' · ' + item.category + ' ' + item.name + ' ' + won(item.amount));
  e.target.reset();
  save();
};

deletePersonalEntry = function (id) {
  const x = (db.personal || []).find((v) => v.id === id);
  if (!confirm('이 내역을 삭제할까요?')) return;
  db.personal = (db.personal || []).filter((v) => v.id !== id);
  if (x) addActivity('개인 항목 삭제', x.person + ' ' + x.month + ' · ' + x.category + ' ' + x.name + ' ' + won(x.amount));
  save();
};

// ---- 전월 기록 불러오기 ----
function personalCopyFromPrev(person) {
  const target = selectedMonth;
  const all = (db.personal || []).filter((x) => x.person === person && x.kind !== 'memo' && x.month);
  const earlier = [...new Set(all.filter((x) => x.month < target).map((x) => x.month))].sort();
  if (!earlier.length) { alert('불러올 이전 달 기록이 없습니다.'); return; }
  const prev = personalPrevMonthOf(target);
  let src = prev;
  if (!earlier.includes(prev)) {
    const latest = earlier[earlier.length - 1];
    if (!confirm('전월(' + prev + ')에는 ' + person + ' 님의 기록이 없습니다.\n가장 최근 기록이 있는 ' + latest + ' 기록을 불러올까요?')) return;
    src = latest;
  }
  const srcItems = all.filter((x) => x.month === src)
    .sort((a, b) => (a.kind === 'salary' ? -1 : b.kind === 'salary' ? 1 : 0) || _personalSortKey(a) - _personalSortKey(b));
  const existing = all.filter((x) => x.month === target);
  if (existing.length && !confirm(target + '에 이미 ' + person + ' 님의 기록이 있습니다.\n현재 기록을 ' + src + ' 기록으로 바꿀까요?')) return;
  db.personal = (db.personal || []).filter((x) => !(x.person === person && x.kind !== 'memo' && x.month === target));
  let order = 0;
  srcItems.forEach((x) => {
    const copy = { ...x, id: crypto.randomUUID(), month: target };
    if (x.kind === 'item') copy.sortOrder = ++order;   // 보이던 순서 그대로 유지
    db.personal.push(copy);
  });
  addActivity('개인 기록 불러오기', person + ' ' + src + ' → ' + target + ' (급여·항목 ' + srcItems.length + '건)');
  save();
}

// ---- 항목 수정 팝업 ----
let personalEditId = null;

function openPersonalEditor(x) {
  personalEditId = x.id;
  let modal = document.getElementById('personalEditModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'personalEditModal';
    modal.className = 'v78-modal-backdrop';
    modal.innerHTML = `
 <div class="v78-modal" role="dialog" aria-modal="true" aria-labelledby="personalEditTitle">
  <div class="v78-modal-head"><div><h2 id="personalEditTitle">항목 수정</h2><p>변경할 내용을 수정한 뒤 완료를 눌러주세요.</p></div><button type="button" class="v78-close" id="personalEditClose">×</button></div>
  <form id="personalEditForm"><div class="v78-form-grid">
   <label>분류<select name="category"><option>고정비</option><option>변동비</option><option>저축</option><option>투자</option><option>기타</option></select></label>
   <label>금액 (원)<input name="amount" type="number" min="0" step="1" required></label>
   <label class="v78-full">세부 항목<input name="name" required></label>
  </div><div class="v78-modal-actions"><button type="button" class="btn" id="personalEditCancel">취소</button><button type="submit" class="btn primary-btn">완료 · 수정사항 저장</button></div></form>
 </div>`;
    document.body.appendChild(modal);
    const close = () => modal.classList.remove('open');
    modal.querySelector('#personalEditClose').addEventListener('click', close);
    modal.querySelector('#personalEditCancel').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    modal.querySelector('#personalEditForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      // 팝업을 열어 둔 사이 다른 사람이 지웠을 수 있으니 저장 시점의 최신 기록을 다시 찾습니다.
      const target = (db.personal || []).find((v) => v.id === personalEditId);
      if (!target) { alert('이 항목이 다른 곳에서 삭제되어 수정할 수 없습니다.'); close(); return; }
      const name = String(f.get('name') || '').trim();
      const amount = Number(f.get('amount'));
      if (!name || !Number.isFinite(amount) || amount < 0) { alert('세부 항목과 0 이상의 금액을 확인해 주세요.'); return; }
      const before = target.category + ' ' + target.name + ' ' + won(target.amount);
      target.category = f.get('category');
      target.name = name;
      target.amount = amount;
      addActivity('개인 항목 수정', target.person + ' ' + target.month + ' · ' + before + ' → ' + target.category + ' ' + name + ' ' + won(amount));
      close();
      save();
    });
  }
  const form = modal.querySelector('#personalEditForm');
  ['category', 'amount', 'name'].forEach((k) => { form.elements[k].value = x[k] ?? ''; });
  modal.classList.add('open');
}

// ---- 드래그 앤 드롭 순서 변경 ----
function personalBindDrag(tbody, person) {
  if (tbody.dataset.dragBound) return;
  tbody.dataset.dragBound = '1';
  let dragging = null, before = [], dropped = false;
  const ids = () => [...tbody.querySelectorAll('tr[data-personal-id]')].map((tr) => tr.dataset.personalId);
  tbody.addEventListener('dragstart', (e) => {
    const tr = e.target.closest('tr[data-personal-id]');
    if (!tr) return;
    dragging = tr; dropped = false; before = ids();
    tr.classList.add('personal-dragging');
    e.dataTransfer.effectAllowed = 'move';
    try { e.dataTransfer.setData('text/plain', tr.dataset.personalId); } catch (err) { /* 무시 */ }
  });
  tbody.addEventListener('dragover', (e) => {
    if (!dragging) return;
    e.preventDefault();
    const rows = [...tbody.querySelectorAll('tr[data-personal-id]:not(.personal-dragging)')];
    const after = rows.find((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    if (after) tbody.insertBefore(dragging, after); else tbody.appendChild(dragging);
  });
  tbody.addEventListener('drop', (e) => {
    if (!dragging) return;
    e.preventDefault();
    dropped = true;
    const now = ids();
    if (now.join() === before.join()) return;
    now.forEach((id, i) => { const x = (db.personal || []).find((v) => v.id === id); if (x) x.sortOrder = i + 1; });
    addActivity('개인 항목 순서 변경', person + ' ' + selectedMonth + ' 항목 순서를 변경했습니다.');
    save();
  });
  tbody.addEventListener('dragend', () => {
    if (dragging) dragging.classList.remove('personal-dragging');
    const cancelled = dragging && !dropped;
    dragging = null;
    if (cancelled) renderPersonal();   // 표 밖에 놓았다면 원래 순서로 되돌림
  });
}

// ---- 범례 펼치기 ----
const personalLegendOpen = {};   // 펼친 상태 기억: { 경태: { 고정비: true } }

function personalDecorateLegend(person) {
  const box = document.getElementById('personalLegend-' + person);
  if (!box) return;
  box.querySelectorAll('.personal-legend-detail').forEach((d) => d.remove());
  const items = personalMonthItems(person).filter((x) => x.kind === 'item');
  [...box.querySelectorAll('.legend-row')].forEach((row, i) => {
    const cat = personalCategories[i];
    const open = !!(personalLegendOpen[person] && personalLegendOpen[person][cat]);
    row.classList.add('personal-legend-row');
    row.classList.toggle('open', open);
    row.setAttribute('role', 'button');
    row.setAttribute('aria-expanded', String(open));
    row.tabIndex = 0;
    row.dataset.cat = cat;
    if (!row.querySelector('.pl-caret')) {
      const caret = document.createElement('span');
      caret.className = 'pl-caret';
      caret.textContent = '▾';
      row.appendChild(caret);
    }
    if (!open) return;
    const detail = document.createElement('div');
    detail.className = 'personal-legend-detail';
    const list = items.filter((x) => x.category === cat);
    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'pld-empty';
      empty.textContent = '등록된 항목이 없습니다.';
      detail.appendChild(empty);
    } else {
      list.forEach((x) => {
        const r = document.createElement('div');
        r.className = 'pld-row';
        const n = document.createElement('span');
        n.textContent = x.name;
        const b = document.createElement('b');
        b.textContent = won(x.amount);
        r.append(n, b);
        detail.appendChild(r);
      });
    }
    row.after(detail);
  });
  if (!box.dataset.bound) {
    box.dataset.bound = '1';
    const toggle = (row) => {
      const cat = row.dataset.cat;
      personalLegendOpen[person] = personalLegendOpen[person] || {};
      personalLegendOpen[person][cat] = !personalLegendOpen[person][cat];
      personalDecorateLegend(person);
    };
    box.addEventListener('click', (e) => { const row = e.target.closest('.personal-legend-row'); if (row && box.contains(row)) toggle(row); });
    box.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const row = e.target.closest('.personal-legend-row');
      if (row && box.contains(row)) { e.preventDefault(); toggle(row); }
    });
  }
}

// ---- 표/버튼 꾸미기 (표를 그릴 때마다 실행) ----
function personalDecorate(person) {
  // 1) 항목 표: 수정 버튼, 드래그 가능하게
  const tbody = document.getElementById('personalRows-' + person);
  if (tbody) {
    tbody.querySelectorAll('button.personal-delete').forEach((del) => {
      const m = /deletePersonalEntry\('([^']+)'\)/.exec(del.getAttribute('onclick') || '');
      if (!m) return;
      const id = m[1];
      const tr = del.closest('tr');
      tr.draggable = true;
      tr.dataset.personalId = id;
      tr.classList.add('personal-row');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn personal-edit';
      btn.textContent = '수정';
      btn.addEventListener('click', () => {
        const x = (db.personal || []).find((v) => v.id === id);
        if (x) openPersonalEditor(x);
      });
      del.parentNode.insertBefore(btn, del);
    });
    personalBindDrag(tbody, person);
  }
  // 2) 전월 기록 불러오기 버튼
  const box = document.querySelector('#salary-' + person)?.closest('.salary-box');
  if (box) {
    let btn = document.getElementById('personalCopy-' + person);
    if (!btn) {
      const row = document.createElement('div');
      row.className = 'personal-copyrow';
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'personalCopy-' + person;
      btn.className = 'btn personal-copy';
      btn.addEventListener('click', () => personalCopyFromPrev(person));
      row.appendChild(btn);
      box.appendChild(row);
    }
    btn.textContent = '📋 전월(' + personalPrevMonthOf(selectedMonth) + ') 기록 불러오기';
  }
  // 3) 범례 펼치기
  personalDecorateLegend(person);
}

// ---- 메모 (안내 문구 자리) ----
let personalMemoEditing = false;
const personalMemoItem = () => (db.personal || []).find((x) => x.kind === 'memo');

function personalRenderMemo() {
  const view = document.getElementById('personalMemoView');
  if (!view || personalMemoEditing) return;   // 입력 중에는 덮어쓰지 않음
  const m = personalMemoItem();
  const text = m && m.text ? m.text : '';
  view.textContent = text || '메모를 작성하려면 수정을 눌러주세요.';
  view.classList.toggle('empty', !text);
}

function personalSetupMemo() {
  const title = [...document.querySelectorAll('#page-cashflow .card-title')].find((t) => /기록 안내/.test(t.textContent));
  if (!title) return;
  const card = title.closest('.card');
  card.id = 'personalMemoCard';
  card.innerHTML = `
 <div class="memo-head"><div class="card-title" style="margin:0">📝 메모</div><div class="memo-actions"><button type="button" class="btn" id="personalMemoEdit">수정</button></div></div>
 <p class="muted memo-view empty" id="personalMemoView"></p>
 <div id="personalMemoEditor" style="display:none"><textarea id="personalMemoText" rows="4" placeholder="두 분이 함께 볼 메모를 적어두세요."></textarea>
  <div class="memo-actions"><button type="button" class="btn" id="personalMemoCancel">취소</button><button type="button" class="btn primary-btn" id="personalMemoSave">저장</button></div></div>`;
  const $ = (id) => document.getElementById(id);
  const show = (editing) => {
    personalMemoEditing = editing;
    $('personalMemoEditor').style.display = editing ? 'block' : 'none';
    $('personalMemoView').style.display = editing ? 'none' : '';
    $('personalMemoEdit').style.display = editing ? 'none' : '';
    if (!editing) personalRenderMemo();
  };
  $('personalMemoEdit').addEventListener('click', () => {
    const m = personalMemoItem();
    $('personalMemoText').value = m && m.text ? m.text : '';
    show(true);
    $('personalMemoText').focus();
  });
  $('personalMemoCancel').addEventListener('click', () => show(false));
  $('personalMemoSave').addEventListener('click', () => {
    const text = $('personalMemoText').value.replace(/\s+$/, '');
    const m = personalMemoItem();
    if ((m && (m.text || '') === text) || (!m && !text)) { show(false); return; }   // 바뀐 게 없으면 저장 안 함
    if (m) m.text = text;
    else { db.personal = db.personal || []; db.personal.push({ id: crypto.randomUUID(), kind: 'memo', person: '공동', name: '메모', text }); }
    addActivity('메모 수정', '개인 재무 메모를 수정했습니다.');
    show(false);
    save();
  });
}

// ---- 도넛 그래프 말풍선 ----
function personalSetupDonutTip() {
  const tip = document.createElement('div');
  tip.id = 'personalDonutTip';
  tip.style.cssText = 'position:fixed;display:none;z-index:9999;background:#101828;color:white;padding:8px 11px;border-radius:8px;font-size:12px;pointer-events:none;box-shadow:0 5px 20px #0003';
  document.body.appendChild(tip);
  ['경태', '서희'].forEach((person) => {
    const d = document.getElementById('personalDonut-' + person);
    if (!d) return;
    d.addEventListener('mousemove', (e) => {
      const items = personalMonthItems(person).filter((x) => x.kind === 'item');
      const totals = personalCategories.map((c) => items.filter((x) => x.category === c).reduce((s, x) => s + num(x.amount), 0));
      const total = totals.reduce((a, b) => a + b, 0);
      if (!total) { tip.style.display = 'none'; return; }
      const r = d.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy);
      const ring = parseFloat(getComputedStyle(d, '::before').top) || 22;   // 가운데 흰 원 크기
      if (dist < r.width / 2 - ring || dist > r.width / 2) { tip.style.display = 'none'; return; }
      const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 90 + 360) % 360;
      let acc = 0, found = -1;
      for (let i = 0; i < totals.length; i++) {
        const start = acc / total * 360;
        acc += totals[i];
        if (totals[i] > 0 && angle >= start && angle < acc / total * 360) { found = i; break; }
      }
      if (found < 0) found = totals.reduce((last, v, i) => (v > 0 ? i : last), 0);
      tip.textContent = personalCategories[found] + ' · ' + won(totals[found]) + ' · ' + (totals[found] / total * 100).toFixed(1) + '%';
      tip.style.display = 'block';
      tip.style.left = (e.clientX + 12) + 'px';
      tip.style.top = (e.clientY + 12) + 'px';
    });
    d.addEventListener('mouseleave', () => { tip.style.display = 'none'; });
  });
}

// ---- 연결 ----
const _personalOrigRender = renderPersonal;
renderPersonal = function () {
  _personalOrigRender();
  ['경태', '서희'].forEach(personalDecorate);
  personalRenderMemo();
};

personalSetupMemo();
personalSetupDonutTip();
renderPersonal();   // 이미 그려진 화면에도 반영
