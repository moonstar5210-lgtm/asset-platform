// 로그인 세션 관련 기능
//  - 로그아웃 버튼 (이 기기에서만 로그아웃)
//  - 로그아웃되면 브라우저에 남은 가계 데이터도 함께 삭제
//  - 현재 로그인한 사람 이름 표시, 변경 기록에 '누가' 남기기
// 05-safe-sync.js 다음에 실행되어야 합니다. (loadCloudData 를 감싸서 사용)

let sessionWho = '';          // 현재 로그인한 사람의 표시 이름 (예: 경태, 서희)
let sessionWhoUserId = null;

function sessionEmptyDb() {
  return { assets: [], cash: [], products: [], debts: [], personal: [], goals: [], activity: [], events: [], budgets: [], assetHistory: [] };
}

// 브라우저에 남은 데이터와 화면을 비웁니다. (클라우드 데이터는 건드리지 않습니다)
function wipeLocalData() {
  try { localStorage.removeItem(KEY); } catch (e) { /* 무시 */ }
  db = sessionEmptyDb();
  cloudSnapshot = new Map();
  sessionWho = '';
  sessionWhoUserId = null;
  try { cloudClient.removeAllChannels(); } catch (e) { /* 무시 */ }
  const status = document.getElementById('cloudStatus');
  if (status) status.replaceChildren(document.createTextNode('● 로그아웃됨'));
  const btn = document.getElementById('logoutBtn');
  if (btn) btn.textContent = '로그아웃';
  ['cloudEmail', 'cloudPassword'].forEach((id) => { const el = document.getElementById(id); if (el) el.value = ''; });
  const err = document.getElementById('cloudGateError');
  if (err) err.textContent = '';
  renderAll();
}

// 로그아웃되었거나, 로그인 정보 없이 열렸을 때 남은 데이터를 지웁니다.
cloudClient.auth.onAuthStateChange((event, session) => {
  if (event === 'SIGNED_OUT' || (event === 'INITIAL_SESSION' && !session)) setTimeout(wipeLocalData, 0);
});

// 내 표시 이름 가져오기: 구성원 이름표(member_label) → 없으면 이메일 앞부분
async function sessionEnsureWho() {
  if (!cloudUser || sessionWhoUserId === cloudUser.id) return;
  let label = '';
  try {
    const { data } = await cloudClient.from('household_members')
      .select('user_id,member_label').eq('household_id', HOUSEHOLD_ID);
    const me = (data || []).find((r) => r.user_id === cloudUser.id);
    label = String((me && me.member_label) || '').trim();
  } catch (e) { /* 이름을 못 가져와도 앱은 그대로 동작합니다 */ }
  if (!label && cloudUser.email) label = cloudUser.email.split('@')[0];
  sessionWho = label;
  sessionWhoUserId = cloudUser.id;
  const btn = document.getElementById('logoutBtn');
  if (btn) btn.textContent = sessionWho ? '로그아웃 · ' + sessionWho : '로그아웃';
}

// 데이터를 불러온 뒤 이름을 확인하고 연결 상태 문구를 맞춥니다.
const _sessionLoadCloudData = loadCloudData;
loadCloudData = async function () {
  await _sessionLoadCloudData();
  await sessionEnsureWho();
  const status = document.getElementById('cloudStatus');
  if (status && cloudUser) status.replaceChildren(document.createTextNode('● 클라우드 동기화 연결됨'));
};

// 변경 기록에 '누가' 남기기
const _sessionAddActivity = addActivity;
addActivity = function (action, detail) {
  _sessionAddActivity(action, detail);
  const a = db.activity && db.activity[0];
  if (a && sessionWho && !a.by) {
    a.by = sessionWho;
    a.detail = (a.detail || '') + ' (' + sessionWho + ')';
  }
};

// 로그아웃 버튼 (화면 오른쪽 위)
(function () {
  const bar = document.querySelector('.top-actions');
  if (!bar || document.getElementById('logoutBtn')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'logoutBtn';
  btn.className = 'btn';
  btn.textContent = '로그아웃';
  btn.addEventListener('click', async () => {
    if (!confirm('로그아웃할까요?\n이 기기에 저장된 가계 데이터도 함께 지워집니다. (클라우드 데이터는 그대로입니다)')) return;
    try { await syncChain; } catch (e) { /* 진행 중인 저장이 끝나기를 기다립니다 */ }
    const { error } = await cloudClient.auth.signOut({ scope: 'local' }); // 이 기기에서만 로그아웃
    if (error) alert('로그아웃 중 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.');
  });
  bar.appendChild(btn);
})();
