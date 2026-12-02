// 부채 관리 탭: 등록 폼을 '＋ 부채 추가' 버튼으로 여는 팝업으로 바꿉니다.
(function () {
  const page = document.getElementById('page-debts');
  const form = document.getElementById('debtForm');
  if (!page || !form) return;
  const card = form.closest('.form-card');
  const head = page.querySelector('.section-head');
  if (!card || !head) return;

  // 1) 제목 줄 오른쪽에 '＋ 부채 추가' 버튼
  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar';
  const openBtn = document.createElement('button');
  openBtn.type = 'button';
  openBtn.id = 'openDebtAdd';
  openBtn.className = 'btn primary-btn';
  openBtn.textContent = '＋ 부채 추가';
  toolbar.appendChild(openBtn);
  head.appendChild(toolbar);

  // 2) 기존 등록 폼을 팝업 안으로 옮기기 (폼 동작은 그대로 유지됩니다)
  const modal = document.createElement('div');
  modal.id = 'debtAddModal';
  modal.className = 'v710-modal-backdrop';
  modal.innerHTML =
    '<div class="v710-modal">' +
    '<div class="v710-modal-head"><div><h3>부채 기록 추가</h3>' +
    '<p>대출 정보를 입력하고 저장하세요.</p></div>' +
    '<button class="v710-x" id="closeDebtAdd" type="button">×</button></div></div>';
  modal.firstChild.appendChild(card);
  page.appendChild(modal);

  const saveBtn = form.querySelector('.form-actions button');
  if (saveBtn) saveBtn.textContent = '저장 완료';

  // 3) 열기 / 닫기
  const hide = () => modal.classList.remove('open');
  openBtn.addEventListener('click', () => {
    modal.classList.add('open');
    const first = form.querySelector('[name="name"]');
    if (first) first.focus();
  });
  modal.querySelector('#closeDebtAdd').addEventListener('click', hide);
  modal.addEventListener('click', (e) => { if (e.target === modal) hide(); });
  form.addEventListener('submit', () => setTimeout(hide, 80));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
})();
