// 수입·지출 관리: 분류(고정비·변동비 ...)를 직접 추가
//  - 내역 추가 폼과 항목 수정 팝업의 분류 목록 맨 아래 '＋ 분류 추가…'로 새 분류를 만듭니다.
//  - 분류를 만들 때 성격(지출 / 저축 / 투자)을 고릅니다. 이 성격이 '부부 합산 요약'에서 어느 칸에 합산될지를 정합니다.
//  - 직접 추가한 분류는 팝업에서 삭제할 수 있습니다. (쓰고 있는 항목이 없을 때만)
//  - 기본 5개 분류(고정비·변동비·저축·투자·기타)는 그대로 두고, 삭제나 이름 변경은 되지 않습니다.
//  - 분류 목록은 월과 무관하게 공통이고, 클라우드에 저장되어 두 분이 같이 씁니다.
// 13-personal.js 다음에 실행되어야 합니다.

const PERSONAL_CAT_BASE = ['고정비', '변동비', '저축', '투자', '기타'];
const PERSONAL_CAT_BASE_GROUP = { 고정비: '지출', 변동비: '지출', 기타: '지출', 저축: '저축', 투자: '투자' };
const PERSONAL_CAT_PALETTE = ['#f04438', '#06aed4', '#ee46bc', '#fb6514', '#84cc16', '#0e9384', '#c4320a', '#5925dc'];

// 직접 추가한 분류 기록 (같은 이름이 겹치면 하나만 사용)
function personalCatRecords() {
  const seen = new Set(PERSONAL_CAT_BASE);
  return (db.personal || [])
    .filter((x) => x.kind === 'category' && x.name)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
    .filter((x) => { if (seen.has(x.name)) return false; seen.add(x.name); return true; });
}

// 기존 코드가 쓰는 분류 목록(personalCategories)과 색(personalColors)에 추가한 분류를 끼워 넣습니다.
function personalCatSyncLists() {
  personalCategories.length = 5;
  personalColors.length = 5;
  personalCatRecords().forEach((c, i) => {
    personalCategories.push(c.name);
    personalColors.push(c.color || PERSONAL_CAT_PALETTE[i % PERSONAL_CAT_PALETTE.length]);
  });
}

const personalCatGroup = (name) =>
  PERSONAL_CAT_BASE_GROUP[name] || ((personalCatRecords().find((c) => c.name === name) || {}).group) || '지출';

// ---- 분류 선택 상자 ----
const personalCatIsSelect = (el) =>
  el && el.matches && el.matches('select[name="category"]') &&
  !!(el.closest('form[onsubmit*="addPersonalEntry"]') || el.closest('#personalEditForm'));

function personalCatSyncSelects() {
  document.querySelectorAll('form[onsubmit*="addPersonalEntry"] select[name="category"], #personalEditForm select[name="category"]').forEach((sel) => {
    const wanted = [...personalCategories, '__new__'];
    if ([...sel.options].map((o) => o.value).join('|') === wanted.join('|')) return;   // 이미 같으면 그대로
    const keep = sel.value && sel.value !== '__new__' ? sel.value : '';
    sel.textContent = '';
    personalCategories.forEach((n) => { const o = document.createElement('option'); o.value = n; o.textContent = n; sel.appendChild(o); });
    const add = document.createElement('option');
    add.value = '__new__';
    add.textContent = '＋ 분류 추가…';
    sel.appendChild(add);
    if (keep && personalCategories.includes(keep)) sel.value = keep;
  });
}

// ---- 부부 합산 요약: 성격(지출/저축/투자)에 따라 합산 ----
function personalCatRenderSummary() {
  const el = document.getElementById('personalCoupleSummary');
  if (!el) return;
  let salary = 0, spend = 0, saving = 0, allocated = 0;
  ['경태', '서희'].forEach((person) => {
    const items = personalMonthItems(person);
    salary += num((items.find((x) => x.kind === 'salary') || {}).amount || 0);
    items.filter((x) => x.kind === 'item' && personalCategories.includes(x.category)).forEach((x) => {
      const a = num(x.amount);
      allocated += a;
      if (personalCatGroup(x.category) === '지출') spend += a; else saving += a;
    });
  });
  const extraSpend = personalCatRecords().some((c) => c.group === '지출');
  el.innerHTML = [
    ['부부 합산 세후 급여', salary],
    [extraSpend ? '고정비·변동비·기타 등' : '고정비·변동비·기타', spend],
    ['저축·투자 합계', saving],
    ['부부 합산 월 잔액', salary - allocated],
  ].map(([l, v]) => '<div class="personal-chip"><small>' + l + '</small><b>' + won(v) + '</b></div>').join('');
}

// ---- 분류 추가/삭제 팝업 ----
let personalCatTarget = null;   // 팝업을 연 분류 선택 상자

function personalCatRenderList() {
  const box = document.getElementById('personalCatList');
  if (!box) return;
  const recs = personalCatRecords();
  box.textContent = '';
  const title = document.createElement('div');
  title.style.cssText = 'font-size:12px;font-weight:800;margin:0 0 8px;color:#475467';
  title.textContent = '직접 추가한 분류';
  box.appendChild(title);
  if (!recs.length) {
    const empty = document.createElement('div');
    empty.style.cssText = 'font-size:12px;color:#98a2b3';
    empty.textContent = '아직 추가한 분류가 없습니다.';
    box.appendChild(empty);
    return;
  }
  recs.forEach((c, i) => {
    const used = (db.personal || []).filter((x) => x.kind === 'item' && x.category === c.name).length;
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid #edf0f5;font-size:13px';
    const dot = document.createElement('i');
    dot.style.cssText = 'width:10px;height:10px;border-radius:50%;flex-shrink:0;background:' + (c.color || PERSONAL_CAT_PALETTE[i % PERSONAL_CAT_PALETTE.length]);
    const name = document.createElement('span');
    name.style.flex = '1';
    name.textContent = c.name + '  ·  ' + (c.group || '지출') + (used ? '  ·  사용 중 ' + used + '건' : '');
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'btn';
    del.style.cssText = 'padding:3px 9px;font-size:12px';
    del.textContent = '삭제';
    del.addEventListener('click', () => personalCatDelete(c.id));
    row.append(dot, name, del);
    box.appendChild(row);
  });
}

function personalCatDelete(id) {
  const c = (db.personal || []).find((x) => x.id === id && x.kind === 'category');
  if (!c) return;
  const used = (db.personal || []).filter((x) => x.kind === 'item' && x.category === c.name).length;
  if (used) { alert("'" + c.name + "' 분류를 쓰는 항목이 " + used + '건 있어 삭제할 수 없습니다.\n해당 항목을 먼저 수정하거나 삭제해 주세요.'); return; }
  if (!confirm("'" + c.name + "' 분류를 삭제할까요?")) return;
  db.personal = db.personal.filter((x) => x.id !== id);
  addActivity('분류 삭제', c.name);
  save();
  personalCatRenderList();
}

function personalCatOpenModal(targetSelect) {
  personalCatTarget = targetSelect;
  let modal = document.getElementById('personalCatModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'personalCatModal';
    modal.className = 'v78-modal-backdrop';
    modal.innerHTML = `
 <div class="v78-modal" role="dialog" aria-modal="true" aria-labelledby="personalCatTitle">
  <div class="v78-modal-head"><div><h2 id="personalCatTitle">분류 추가</h2><p>두 분이 함께 쓰는 분류입니다. '성격'은 부부 합산 요약에서 어느 칸에 합산할지를 정합니다.</p></div><button type="button" class="v78-close" id="personalCatClose">×</button></div>
  <form id="personalCatForm"><div class="v78-form-grid">
   <label>분류 이름<input name="name" maxlength="12" required placeholder="예: 경조사"></label>
   <label>성격<select name="group"><option>지출</option><option>저축</option><option>투자</option></select></label>
  </div><div class="v78-modal-actions"><button type="button" class="btn" id="personalCatCancel">닫기</button><button type="submit" class="btn primary-btn">추가</button></div></form>
  <div id="personalCatList" style="margin-top:16px"></div>
 </div>`;
    document.body.appendChild(modal);
    const close = () => modal.classList.remove('open');
    modal.querySelector('#personalCatClose').addEventListener('click', close);
    modal.querySelector('#personalCatCancel').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    modal.querySelector('#personalCatForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const form = e.target;
      const name = String(form.elements.name.value || '').trim().replace(/\s+/g, ' ');
      const group = form.elements.group.value;
      if (!name) return;
      if (name.length > 12) { alert('분류 이름은 12자 이내로 입력해 주세요.'); return; }
      if (/[<>&]/.test(name)) { alert('분류 이름에는 < > & 문자를 쓸 수 없습니다.'); return; }
      if ([...personalCategories, '＋ 분류 추가…'].some((n) => n.toLowerCase() === name.toLowerCase())) { alert('이미 있는 분류입니다.'); return; }
      db.personal = db.personal || [];
      db.personal.push({
        id: crypto.randomUUID(), kind: 'category', person: '공동', name, group,
        color: PERSONAL_CAT_PALETTE[personalCatRecords().length % PERSONAL_CAT_PALETTE.length],
        sortOrder: Date.now(),
      });
      addActivity('분류 추가', name + ' (' + group + ')');
      form.reset();
      close();
      save();                                            // 화면이 다시 그려지며 선택 상자에 새 분류가 생깁니다.
      if (personalCatTarget) personalCatTarget.value = name;   // 방금 만든 분류를 바로 선택
    });
  }
  personalCatRenderList();
  document.body.appendChild(modal);   // 다른 팝업(예: 항목 수정) 위에 보이도록 맨 앞으로
  modal.classList.add('open');
  modal.querySelector('input[name="name"]').focus();
}

// 선택 상자에서 '＋ 분류 추가…'를 고르면 팝업을 열고, 팝업을 닫으면 직전에 고른 값으로 돌려 둡니다.
const personalCatLast = new WeakMap();   // 선택 상자마다 마지막으로 고른 분류
document.addEventListener('focusin', (e) => {
  if (personalCatIsSelect(e.target) && e.target.value !== '__new__') personalCatLast.set(e.target, e.target.value);
});
document.addEventListener('change', (e) => {
  const sel = e.target;
  if (!personalCatIsSelect(sel)) return;
  if (sel.value !== '__new__') { personalCatLast.set(sel, sel.value); return; }
  const prev = personalCatLast.get(sel);
  sel.value = prev && personalCategories.includes(prev) ? prev : personalCategories[0];
  personalCatOpenModal(sel);
});

// 항목 수정 팝업: 새 분류도 고를 수 있게, 현재 값이 유지되게
const _personalCatOrigOpenEditor = openPersonalEditor;
openPersonalEditor = function (x) {
  _personalCatOrigOpenEditor(x);
  personalCatSyncSelects();
  const sel = document.querySelector('#personalEditForm select[name="category"]');
  if (sel && personalCategories.includes(x.category)) sel.value = x.category;
};

// 개인 재무 현황을 그릴 때마다: 분류 목록 갱신 → 기존 그리기 → 선택 상자/합산 요약 보정
const _personalCatOrigRender = renderPersonal;
renderPersonal = function () {
  personalCatSyncLists();
  _personalCatOrigRender();
  personalCatSyncSelects();
  personalCatRenderSummary();
};
renderPersonal();
