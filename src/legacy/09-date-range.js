// 과거 날짜 선택 허용: 2020-01 이후의 모든 날짜·월을 선택하고 볼 수 있게 합니다.
// (기존에는 2026년 12월 이전을 선택할 수 없었습니다.)

// 1) 입력칸의 최소값(min) 완화: 자산 기준월, 수입·지출 날짜, 금융상품·부채의 시작일/만기일
document.querySelectorAll('input[type="month"][min]').forEach((el) => { el.min = '2020-01'; });
document.querySelectorAll('input[type="date"][min]').forEach((el) => { el.min = '2020-01-01'; });

// 2) 오른쪽 위 '기준월' 선택 목록: 2020년 1월 ~ 2040년 12월
monthOptions = function () {
  const picker = document.getElementById('monthPicker');
  let opts = '';
  for (let y = 2020; y <= 2040; y++) {
    for (let m = 1; m <= 12; m++) {
      const v = y + '-' + String(m).padStart(2, '0');
      opts += '<option value="' + v + '">' + y + '년 ' + m + '월</option>';
    }
  }
  picker.innerHTML = opts;
  picker.value = selectedMonth;
};
monthOptions();

// 3) 총자산 추이의 '전체' 탭: 기록이 있는 가장 이른 달부터 보여줍니다.
//    (기존에는 시작점이 '2026-12'로 고정되어 있었고, 이 값으로 호출되는 곳은 이 차트뿐입니다.)
const _dateRangeOrigMonthDiff = monthDiff;
monthDiff = function (a, b) {
  if (a === '2026-12') {
    const months = (db.assets || []).map((x) => x.month).filter(Boolean).sort();
    if (months.length && months[0] < a) a = months[0];
  }
  return _dateRangeOrigMonthDiff(a, b);
};
