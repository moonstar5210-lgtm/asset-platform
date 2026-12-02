// 수입·지출 관리의 '개인 재무 현황'을 월별이 아닌 '고정 데이터'로 바꿉니다.
//  - 급여와 항목이 어느 달을 선택하든 똑같이 보입니다.
//  - 급여나 항목이 바뀔 때만 수정하면 됩니다. (항목마다 '수정' 버튼 추가)
//  - 수정한 내용은 자산 관리 탭의 변동 이력에 남습니다.
//
// 저장 형식은 그대로입니다. 기존에 달별로 저장된 내용이 있으면, 사람별로 '가장 최근 달'의 내용을
// 고정 데이터로 사용하고 그보다 오래된 달의 내용은 삭제하지 않고 숨겨 둡니다.

// 사람별 '가장 최근 달' (현재 고정 데이터가 저장된 달)
function personalBaseMonth(person) {
  let base = null;
  (db.personal || []).forEach((x) => {
    if (x.person === person && x.month && (!base || x.month > base)) base = x.month;
  });
  return base;
}

// 새로 만드는 항목에 붙일 달: 기존 고정 데이터와 같은 달 (처음이면 지금 선택된 달)
function personalStampMonth(person) {
  return personalBaseMonth(person) || selectedMonth;
}

// 선택한 달과 상관없이 같은 내용을 돌려줍니다.
personalMonthItems = function (person) {
  const base = personalBaseMonth(person);
  return (db.personal || []).filter((x) => x.person === person && (!x.month || x.month === base));
};

savePersonalSalary = function (person) {
  const el = document.getElementById('salary-' + person);
  const next = num(el.value);
  const existing = personalMonthItems(person).find((x) => x.kind === 'salary');
  if (existing) {
    const prev = num(existing.amount);
    existing.amount = next;
    if (prev !== next) addActivity('급여 수정', person + ' 월 급여(세후) ' + won(prev) + ' → ' + won(next));
  } else {
    db.personal = db.personal || [];
    db.personal.push({ id: crypto.randomUUID(), month: personalStampMonth(person), person, kind: 'salary', category: '급여', name: '월 급여(세후)', amount: next });
    addActivity('급여 등록', person + ' 월 급여(세후) ' + won(next));
  }
  save();
};

addPersonalEntry = function (e, person) {
  e.preventDefault();
  const f = new FormData(e.target);
  const item = { id: crypto.randomUUID(), month: personalStampMonth(person), person, kind: 'item', category: f.get('category'), name: String(f.get('name') || '').trim(), amount: num(f.get('amount')) };
  db.personal = db.personal || [];
  db.personal.push(item);
  addActivity('개인 항목 추가', person + ' · ' + item.category + ' ' + item.name + ' ' + won(item.amount));
  e.target.reset();
  save();
};

deletePersonalEntry = function (id) {
  const x = (db.personal || []).find((v) => v.id === id);
  if (!confirm('이 내역을 삭제할까요?')) return;
  db.personal = (db.personal || []).filter((v) => v.id !== id);
  if (x) addActivity('개인 항목 삭제', x.person + ' · ' + x.category + ' ' + x.name + ' ' + won(x.amount));
  save();
};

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
      addActivity('개인 항목 수정', target.person + ' · ' + before + ' → ' + target.category + ' ' + name + ' ' + won(amount));
      close();
      save();
    });
  }
  const form = modal.querySelector('#personalEditForm');
  ['category', 'amount', 'name'].forEach((k) => { form.elements[k].value = x[k] ?? ''; });
  modal.classList.add('open');
}

// 상세 내역 표의 각 줄에 '수정' 버튼 추가 (표를 그린 뒤에 붙입니다)
const _fixedPersonalOrigRender = renderPersonal;
renderPersonal = function () {
  _fixedPersonalOrigRender();
  ['경태', '서희'].forEach((person) => {
    document.querySelectorAll('#personalRows-' + person + ' button.personal-delete').forEach((del) => {
      const m = /deletePersonalEntry\('([^']+)'\)/.exec(del.getAttribute('onclick') || '');
      if (!m) return;
      const id = m[1];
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
  });
};

// ---- 화면 문구: '월별'이 아니라 '고정'임을 안내 ----
(function () {
  const style = document.createElement('style');
  style.id = 'fixed-personal-style';
  style.textContent = '.personal-edit{padding:4px 9px;font-size:11px;margin-right:6px}';
  document.head.appendChild(style);

  const head = document.querySelector('#page-cashflow .combined-personal-head h3');
  if (head) head.textContent = '개인 재무 현황';
  document.querySelectorAll('#page-cashflow .card-title').forEach((t) => {
    if (!t.textContent.includes('월별 기록 안내')) return;
    t.textContent = '✍️ 고정 기록 안내';
    const p = t.nextElementSibling;
    if (p) p.textContent = '여기에 입력한 급여와 항목은 어느 달을 선택하든 똑같이 적용됩니다. 급여나 지출·저축·투자 배분이 바뀔 때만 수정하세요. 항목마다 수정·삭제 버튼이 있고, 수정한 내용은 자산 관리 탭의 변동 이력에 남습니다.';
  });
  renderPersonal();   // 이미 그려진 화면에도 수정 버튼 반영
})();
