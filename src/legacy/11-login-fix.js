// 로그인 창 개선
//  1) 이메일 칸을 직접 입력할 수 있게 합니다. (기존에는 공동 계정 이메일이 고정된 읽기 전용 칸이었습니다.)
//  2) '아이디 저장' (기본 켜짐): 마지막으로 로그인한 이메일을 이 브라우저에 기억해 두었다가
//     다음에 미리 채워 줍니다. 다른 계정으로 로그인하려면 지우고 직접 입력하면 됩니다.
//     공용 PC라면 '아이디 저장' 체크를 끄세요. (끄면 저장된 이메일도 지워집니다.)
(function () {
  const EMAIL_KEY = 'roadToRich_loginEmail';
  const REMEMBER_KEY = 'roadToRich_rememberEmail';   // '0' 이면 아이디를 저장하지 않음
  const email = document.getElementById('cloudEmail');
  const pw = document.getElementById('cloudPassword');
  const loginBtn = document.getElementById('cloudLogin');
  if (!email || !pw || !loginBtn) return;

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* 무시 */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* 무시 */ } },
  };

  // 이메일 칸: 직접 입력 가능
  email.removeAttribute('readonly');
  email.readOnly = false;
  email.placeholder = '이메일';
  email.setAttribute('autocomplete', 'username');
  pw.placeholder = '비밀번호';
  email.addEventListener('blur', () => { email.value = email.value.trim(); });   // 앞뒤 공백 제거
  email.addEventListener('keydown', (e) => { if (e.key === 'Enter') pw.focus(); });

  // '아이디 저장' 체크박스
  const row = document.createElement('label');
  row.style.cssText = 'display:flex;align-items:center;justify-content:center;gap:6px;margin:0 0 12px;font-size:13px;color:#475467;cursor:pointer';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = 'rememberEmail';
  box.checked = store.get(REMEMBER_KEY) !== '0';
  box.style.cssText = 'width:auto;padding:0;margin:0;border:0';
  row.appendChild(box);
  row.appendChild(document.createTextNode('아이디 저장'));
  loginBtn.parentNode.insertBefore(row, loginBtn);
  box.addEventListener('change', () => {
    if (box.checked) store.del(REMEMBER_KEY);
    else { store.set(REMEMBER_KEY, '0'); store.del(EMAIL_KEY); }
  });

  // 저장된 이메일을 미리 채우고, 채워져 있으면 비밀번호 칸으로 바로 이동
  const fillSaved = () => { email.value = (box.checked && store.get(EMAIL_KEY)) || ''; };
  fillSaved();
  if (email.value) pw.focus();

  // 로그인에 성공하면 그 이메일을 기억
  const _loginFixOrigLoad = loadCloudData;
  loadCloudData = async function () {
    await _loginFixOrigLoad();
    if (cloudUser && cloudUser.email) {
      if (box.checked) store.set(EMAIL_KEY, cloudUser.email);
      else store.del(EMAIL_KEY);
    }
  };

  // 로그아웃으로 입력칸이 비워져도 저장된 이메일은 다시 채워 둡니다.
  const _loginFixOrigWipe = wipeLocalData;
  wipeLocalData = function () { _loginFixOrigWipe(); fillSaved(); };
})();
