// 작은 개선 두 가지

// 1) 접속하면 이번 달로 자동 선택 (선택 가능한 범위: 2020-01 ~ 2040-12)
(function () {
  const d = new Date();
  const ym = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const v = ym < '2020-01' ? '2020-01' : ym > '2040-12' ? '2040-12' : ym;
  if (v !== selectedMonth) setMonth(v);
})();

// 2) 전체 데이터 초기화 보호: 백업 파일을 먼저 자동 저장하고, 확인 문구를 직접 입력해야 삭제됩니다.
(function () {
  const old = document.getElementById('clearData');
  if (!old) return;
  const btn = old.cloneNode(true);   // 기존 클릭 동작을 떼어내기 위해 복사본으로 교체
  old.replaceWith(btn);
  btn.addEventListener('click', () => {
    if (!confirm('모든 자산·가계부·상품·부채 기록을 삭제합니다.\n두 분이 함께 쓰는 클라우드 데이터도 함께 지워집니다.\n\n삭제 전에 백업 파일을 자동으로 내려받습니다. 계속할까요?')) return;
    v77Backup();
    const typed = prompt('백업 파일이 저장되었는지 확인한 뒤, 계속하려면 "전체삭제"를 입력하세요.');
    if (typed !== '전체삭제') { alert('취소했습니다. 데이터는 그대로입니다.'); return; }
    db = { assets: [], cash: [], products: [], debts: [], personal: [], goals: [], activity: [], events: [], budgets: [], assetHistory: [] };
    addActivity('전체 데이터 초기화', '모든 기록 삭제');
    save();
  });
})();
