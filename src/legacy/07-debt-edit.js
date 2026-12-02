// 부채 관리: 표의 '수정' 버튼을 누르면 모든 항목을 고칠 수 있는 팝업이 열립니다.
// (기존에는 금액만 수정할 수 있었습니다.)

let debtEditId = null;

function openDebtEditor(x) {
  debtEditId = x.id;
  let modal = document.getElementById('debtEditModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'debtEditModal';
    modal.className = 'v78-modal-backdrop';
    modal.innerHTML = `
 <div class="v78-modal" role="dialog" aria-modal="true" aria-labelledby="debtEditTitle">
  <div class="v78-modal-head"><div><h2 id="debtEditTitle">부채 정보 수정</h2><p>변경할 항목을 수정한 뒤 완료를 눌러주세요.</p></div><button type="button" class="v78-close" id="debtEditClose">×</button></div>
  <form id="debtEditForm"><div class="v78-form-grid">
   <label>부채 유형<select name="type"><option>주택담보대출</option><option>전세자금대출</option><option>학자금대출</option><option>신용대출</option><option>자동차 할부</option><option>기타</option></select></label>
   <label>대출명<input name="name" required></label>
   <label>금융기관<input name="institution"></label>
   <label>현재 잔액 (원)<input name="balance" type="number" min="0" step="1" required></label>
   <label>대출금리 (%)<input name="rate" type="number" min="0" step="0.01"></label>
   <label>대출 실행일<input name="start" type="date"></label>
   <label>만기일<input name="maturity" type="date"></label>
   <label>상환 방식<select name="method"><option>원리금균등</option><option>원금균등</option><option>만기일시</option><option>거치 후 분할상환</option><option>기타</option></select></label>
   <label>월 상환액 (원)<input name="payment" type="number" min="0" step="1"></label>
   <label class="v78-full">메모<textarea name="memo" rows="3"></textarea></label>
  </div><div class="v78-modal-actions"><button type="button" class="btn" id="debtEditCancel">취소</button><button type="submit" class="btn primary-btn">완료 · 수정사항 저장</button></div></form>
 </div>`;
    document.body.appendChild(modal);

    const close = () => modal.classList.remove('open');
    modal.querySelector('#debtEditClose').addEventListener('click', close);
    modal.querySelector('#debtEditCancel').addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });

    modal.querySelector('#debtEditForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      // 팝업을 열어 둔 사이 다른 사람이 바꾸거나 지웠을 수 있으니, 저장 시점의 최신 기록을 다시 찾습니다.
      const target = (db.debts || []).find((v) => v.id === debtEditId);
      if (!target) { alert('이 부채 기록이 다른 곳에서 삭제되어 수정할 수 없습니다.'); close(); return; }
      const name = String(f.get('name') || '').trim();
      const balance = Number(f.get('balance'));
      if (!name || !Number.isFinite(balance) || balance < 0) { alert('대출명과 0 이상의 잔액을 확인해 주세요.'); return; }
      target.type = f.get('type');
      target.name = name;
      target.institution = String(f.get('institution') || '').trim();
      target.balance = balance;
      target.rate = Number(f.get('rate') || 0);
      target.start = f.get('start');
      target.maturity = f.get('maturity');
      target.method = f.get('method');
      target.payment = Number(f.get('payment') || 0);
      target.memo = String(f.get('memo') || '').trim();
      addActivity('부채 수정', name + ' 정보 수정');
      close();
      save();
    });
  }
  const form = modal.querySelector('#debtEditForm');
  ['type', 'name', 'institution', 'balance', 'rate', 'start', 'maturity', 'method', 'payment', 'memo']
    .forEach((k) => { if (form.elements[k]) form.elements[k].value = x[k] ?? ''; });
  modal.classList.add('open');
}

// 표의 '수정' 버튼: 부채는 새 팝업, 나머지는 기존 방식 그대로
const _debtEditOrigEditRecord = editRecord;
editRecord = function (key, id) {
  if (key === 'debts') {
    const x = (db.debts || []).find((v) => v.id === id);
    if (x) openDebtEditor(x);
    return;
  }
  return _debtEditOrigEditRecord(key, id);
};
