// 금액 입력칸 개선
//  1) '예: 3400000' 같은 금액 예시 문구를 없앱니다.
//  2) 금액을 입력하면 천 단위 콤마(,)가 자동으로 찍힙니다. (3400000 → 3,400,000)
//     저장되는 값은 콤마 없는 숫자 그대로입니다. 금리(%) 같은 칸은 그대로 둡니다.
// 다른 스크립트가 모두 실행된 뒤에 마지막으로 실행됩니다. 나중에 만들어지는 팝업의 입력칸도 자동으로 적용됩니다.
(function () {
  // 금액으로 취급할 입력칸: 이름(name) 또는 아이디(id)
  const MONEY_NAMES = new Set(['amount', 'balance', 'payment', 'principal', 'maturityAmount', 'current', 'target']);
  const isMoney = (el) =>
    el.tagName === 'INPUT' && (el.type === 'number' || el.dataset.money) &&
    (MONEY_NAMES.has(el.name) || /^salary-/.test(el.id) || el.id === 'simMonthly');

  const nativeValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');

  // 어떤 값이 들어와도 숫자만 남깁니다. (소수는 반올림, 최대 15자리)
  const digitsOf = (v) => {
    const s = String(v == null ? '' : v).trim();
    if (/^-?\d+(\.\d+)?$/.test(s)) return String(Math.max(0, Math.round(Number(s)))).slice(0, 15);
    return s.replace(/[^0-9]/g, '').slice(0, 15);
  };
  const fmt = (v) => {
    const d = digitsOf(v);
    return d === '' ? '' : Number(d).toLocaleString('en-US');
  };

  // 최소값(예: 목표 금액은 1 이상) 검사
  const validate = (el) => {
    const min = Number(el.dataset.min || 0);
    const d = digitsOf(nativeValue.get.call(el));
    el.setCustomValidity(min > 0 && d !== '' && Number(d) < min ? min.toLocaleString('en-US') + ' 이상의 금액을 입력해 주세요.' : '');
  };

  function onInput(e) {
    const el = e.target;
    const native = nativeValue.get.call(el);
    const caret = el.selectionStart == null ? native.length : el.selectionStart;
    const digitsBeforeCaret = digitsOf(native.slice(0, caret)).length;   // 커서 앞의 숫자 개수
    const formatted = fmt(native);
    nativeValue.set.call(el, formatted);
    let pos = 0, seen = 0;
    while (pos < formatted.length && seen < digitsBeforeCaret) { if (/\d/.test(formatted[pos])) seen++; pos++; }
    try { el.setSelectionRange(pos, pos); } catch (err) { /* 무시 */ }
    validate(el);
  }

  function enhance(el) {
    if (el.dataset.money) return;
    const raw = nativeValue.get.call(el);
    if (el.getAttribute('min')) el.dataset.min = el.getAttribute('min');
    el.dataset.money = '1';
    el.type = 'text';
    el.inputMode = 'numeric';
    el.autocomplete = 'off';
    el.removeAttribute('min');
    el.removeAttribute('step');
    // 읽을 때는 콤마 없는 숫자, 코드에서 값을 넣을 때는 콤마를 찍어서 보여줍니다.
    Object.defineProperty(el, 'value', {
      configurable: true,
      get() { return digitsOf(nativeValue.get.call(this)); },
      set(v) { nativeValue.set.call(this, fmt(v)); validate(this); },
    });
    nativeValue.set.call(el, fmt(raw));
    el.addEventListener('input', onInput);
    validate(el);
  }

  // 폼에서 값을 읽을 때(new FormData)도 콤마 없는 숫자가 나오도록 합니다.
  document.addEventListener('formdata', (e) => {
    e.target.querySelectorAll('input[data-money]').forEach((el) => { if (el.name) e.formData.set(el.name, el.value); });
  });
  // 폼을 초기화(reset)한 뒤에도 검사 상태를 맞춥니다.
  document.addEventListener('reset', (e) => {
    setTimeout(() => e.target.querySelectorAll('input[data-money]').forEach(validate), 0);
  });

  const scan = (root) => {
    if (root.tagName === 'INPUT' && isMoney(root)) enhance(root);
    if (root.querySelectorAll) root.querySelectorAll('input').forEach((el) => { if (isMoney(el)) enhance(el); });
  };
  new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); })))
    .observe(document.body, { childList: true, subtree: true });
  scan(document.body);

  // 금액 예시 문구('예: 3400000')만 삭제 (금리 예시 '예: 3.50' 은 그대로)
  document.querySelectorAll('input[placeholder]').forEach((el) => {
    if (/예:\s*[\d,]{4,}/.test(el.placeholder)) el.placeholder = '';
  });
})();
