// 기준월 선택: 연도와 월을 따로 고를 수 있게 합니다. (기존에는 252개 목록을 스크롤해서 골라야 했습니다.)
//  - 오른쪽 위 '기준월' 자리에 [연도] [월] 선택 상자 두 개가 나옵니다. (2020년 ~ 2040년)
//  - 연도만 바꾸면 같은 월로, 월만 바꾸면 같은 연도로 이동합니다.
//  - 기존 선택 상자(#monthPicker)는 화면에서만 숨기고 안쪽에서 그대로 사용합니다.
//    접속 시 이번 달 자동 선택도 그대로 반영됩니다.
(function () {
  const picker = document.getElementById('monthPicker');
  if (!picker) return;

  const wrap = document.createElement('span');
  wrap.style.cssText = 'display:inline-flex;gap:6px;align-items:center';
  const make = (id, label) => {
    const sel = document.createElement('select');
    sel.id = id;
    sel.className = picker.className;          // 기존 기준월 선택 상자와 같은 모양
    sel.setAttribute('aria-label', label);
    return sel;
  };
  const yearSel = make('monthYear', '기준 연도');
  const monthSel = make('monthMonth', '기준 월');
  for (let y = 2020; y <= 2040; y++) {
    const o = document.createElement('option');
    o.value = String(y);
    o.textContent = y + '년';
    yearSel.appendChild(o);
  }
  for (let m = 1; m <= 12; m++) {
    const o = document.createElement('option');
    o.value = String(m);
    o.textContent = m + '월';
    monthSel.appendChild(o);
  }
  wrap.append(yearSel, monthSel);
  picker.style.display = 'none';
  picker.after(wrap);

  // 현재 선택된 달을 두 선택 상자에 표시
  const sync = () => {
    const [y, m] = String(selectedMonth).split('-');
    yearSel.value = y;
    monthSel.value = String(Number(m));
  };
  // 두 선택 상자의 값으로 이동
  const go = () => {
    const v = yearSel.value + '-' + String(monthSel.value).padStart(2, '0');
    if (v !== selectedMonth) setMonth(v);
  };
  yearSel.addEventListener('change', go);
  monthSel.addEventListener('change', go);

  // 다른 곳(예: 접속 시 이번 달 자동 선택)에서 달이 바뀌어도 표시를 맞춥니다.
  const _monthPickerOrigSetMonth = setMonth;
  setMonth = function (v) { _monthPickerOrigSetMonth(v); sync(); };
  sync();
})();
