// 두 사람이 동시에 써도 서로의 기록이 지워지거나 덮어써지지 않도록 클라우드 동기화를 바꿉니다.
// 01-main.js 에 있는 같은 이름의 함수(syncAllToCloudCore, loadCloudData)를 이 파일이 덮어씁니다.
//  - 저장: 내가 새로 만들었거나 바꾼 기록만 올리고, 내가 지운 기록만 삭제합니다.
//  - 불러오기: 기록이 1,000건을 넘어도 전부 가져오고, 입력한 순서(만든 시각 순)로 정렬합니다.

// 마지막으로 클라우드와 맞춘 상태 ('종류|id' -> 내용). 무엇이 바뀌었는지 비교하는 기준입니다.
let cloudSnapshot = new Map();

// 키 순서가 달라도 같은 내용이면 같은 문자열이 되도록 만드는 비교용 변환
const _stable = (o) => JSON.stringify(o, (k, v) =>
  v && typeof v === 'object' && !Array.isArray(v)
    ? Object.keys(v).sort().reduce((a, x) => (a[x] = v[x], a), {})
    : v);

const _chunk = (arr, n) => {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
};

// 클라우드에서 기록을 1,000건씩 끊어서 전부 가져옵니다.
// 정렬: 종류 → 만든 시각(created_at) → id. (만든 시각 칸이 없는 저장소라면 종류 → id 순서로 자동 전환)
let _recordsOrder = ['record_type', 'created_at', 'record_key'];

async function _fetchAllRecords(orderCols) {
  const all = [];
  for (let from = 0; ; from += 1000) {
    let q = cloudClient.from('records')
      .select('record_type,record_key,payload')
      .eq('household_id', HOUSEHOLD_ID);
    orderCols.forEach((c) => { q = q.order(c); });
    const { data, error } = await q.range(from, from + 999);
    if (error) throw error;
    all.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return all;
}

async function loadCloudData() {
  let all;
  try {
    all = await _fetchAllRecords(_recordsOrder);
  } catch (e) {
    // 만든 시각(created_at) 칸이 없어서 생긴 오류일 때만 id 순서로 다시 시도합니다.
    if (_recordsOrder.includes('created_at') && /created_at|column/i.test(String((e && e.message) || e))) {
      _recordsOrder = ['record_type', 'record_key'];
      all = await _fetchAllRecords(_recordsOrder);
    } else {
      throw e;
    }
  }
  if (pendingSyncs > 0) { pendingReload = true; return; }

  const next = { assets: [], cash: [], products: [], debts: [], personal: [], goals: [], activity: [], events: [], budgets: [], assetHistory: [] };
  const typeToKey = Object.fromEntries(Object.entries(recordTypes).map(([k, v]) => [v, k]));
  const snapshot = new Map();
  all.forEach((r) => {
    const k = typeToKey[r.record_type];
    if (k && next[k]) {
      next[k].push(r.payload);
      snapshot.set(r.record_type + '|' + r.record_key, _stable(r.payload));
    }
  });
  cloudSnapshot = snapshot;
  db = next;
  localStorage.setItem(KEY, JSON.stringify(db));
  renderAll();
}

async function syncAllToCloudCore() {
  const snap = JSON.parse(JSON.stringify(db));
  for (const [key, type] of Object.entries(recordTypes)) {
    const items = (snap[key] || []).filter((x) => x && x.id != null);
    const ids = new Set(items.map((x) => String(x.id)));
    const prefix = type + '|';

    // 1) 새로 만들었거나 바꾼 기록만 저장
    const changed = items.filter((x) => cloudSnapshot.get(prefix + x.id) !== _stable(x));
    for (const part of _chunk(changed, 200)) {
      const rows = part.map((item) => ({
        household_id: HOUSEHOLD_ID,
        record_type: type,
        record_key: item.id,
        month: item.month || (item.date ? item.date.slice(0, 7) : null),
        owner: item.owner || null,
        payload: item,
        created_by: cloudUser.id,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await cloudClient.from('records')
        .upsert(rows, { onConflict: 'household_id,record_type,record_key' });
      if (error) throw error;
      part.forEach((x) => cloudSnapshot.set(prefix + x.id, _stable(x)));
    }

    // 2) 내가 화면에서 지운 기록만 삭제 (다른 사람이 새로 만든 기록은 건드리지 않음)
    const removed = [];
    for (const k of cloudSnapshot.keys()) {
      if (k.startsWith(prefix) && !ids.has(k.slice(prefix.length))) removed.push(k.slice(prefix.length));
    }
    for (const part of _chunk(removed, 50)) {
      const { error } = await cloudClient.from('records').delete()
        .eq('household_id', HOUSEHOLD_ID).eq('record_type', type).in('record_key', part);
      if (error) throw error;
      part.forEach((id) => cloudSnapshot.delete(prefix + id));
    }
  }
}
