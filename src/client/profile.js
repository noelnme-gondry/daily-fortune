// 영구 보관은 사용자가 선택한 IndexedDB. 미선택 입력은 현재 탭의 세션에만 유지한다.
import { tr } from '../i18n/runtime.js';
const KEY = { a: 'ohaeng:profile', b: 'ohaeng:partner', tojeong: 'ohaeng:tojeong' };
const DB_NAME = 'ohaeng-profiles';
const STORE = 'profiles';

// 탭 간에는 무작위 버전만 알린다. 개별 삭제와 수정은 이 기기의 목록과 대조한다.
const CLEAR_VERSION = 'ohaeng:profiles-cleared';
const PERSON_VERSION = 'ohaeng:person-revision';
const TOJEONG_CLEAR = 'ohaeng:tojeong-cleared';
// 방문 기록과 현재 탭의 인물이 여전히 같은지 확인한다. 입력값이나 인물 ID는 기록에 복사하지 않는다.
const READING_VISIT = 'ohaeng:reading-visit';
export function readingVisit(create = false) {
  try {
    const existing = sessionStorage.getItem(READING_VISIT);
    if (existing || !create) return existing;
    const value = globalThis.crypto.randomUUID();
    sessionStorage.setItem(READING_VISIT, value);
    return value;
  } catch { return null; }
}
const slots = ['a', 'b'];
function version(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function forgetSession(who) {
  try {
    if (who === 'a') sessionStorage.removeItem(READING_VISIT);
    sessionStorage.removeItem(KEY[who]);
    sessionStorage.removeItem(who === 'tojeong' ? 'ohaeng:tojeong-save' : 'ohaeng:save-device');
    if (sessionStorage.getItem('ohaeng:last-birth-slot') === who) sessionStorage.removeItem('ohaeng:last-birth-slot');
  } catch { /* 저장 제한 */ }
}
function previousVersion(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function acknowledge(key, value) {
  try { sessionStorage.setItem(key, value); } catch { /* 저장 제한 */ }
}
// 같은 탭의 이전 문서가 뒤로 가기로 복원될 때도 화면을 갱신하기 위해 문서별 버전도 둔다.
let clearSeen = previousVersion(CLEAR_VERSION), personSeen = previousVersion(PERSON_VERSION);
let tojeongSeen = previousVersion(TOJEONG_CLEAR);
function applyTojeongClear(token) {
  if (!token || token === tojeongSeen) return;
  tojeongSeen = token;
  if (previousVersion(TOJEONG_CLEAR) !== token) {
    forgetSession('tojeong');
    acknowledge(TOJEONG_CLEAR, token);
  }
  document.dispatchEvent(new globalThis.CustomEvent('tojeong-cleared'));
}
// storage 알림이 늦거나 이전 문서로 복귀한 경우에도 입력을 쓰기 전에 확인한다.
export function tojeongRevision() {
  applyTojeongClear(version(TOJEONG_CLEAR));
  return tojeongSeen;
}
function publish(key) {
  const token = globalThis.crypto.randomUUID();
  try { localStorage.setItem(key, token); } catch { return; }
  acknowledge(key, token);
  if (key === CLEAR_VERSION) clearSeen = token;
  else personSeen = token;
}
function syncClear() {
  const token = version(CLEAR_VERSION);
  if (!token || token === clearSeen) return;
  clearSeen = token;
  if (previousVersion(CLEAR_VERSION) !== token) {
    for (const slot of slots) forgetSession(slot);
    acknowledge(CLEAR_VERSION, token);
  }
  changed({ remote: true, cleared: true });
}
export function pendingProfileChanges() {
  const token = version(PERSON_VERSION);
  const clear = version(CLEAR_VERSION);
  return !!((token && token !== personSeen) || (clear && clear !== clearSeen));
}
export async function syncProfileChanges() {
  syncClear();
  const token = version(PERSON_VERSION);
  if (!token || token === personSeen) return;
  const people = await listPeople().catch(() => null);
  if (!people || token !== version(PERSON_VERSION) || token === personSeen) return;
  const remaining = new Map(people.map(p => [p.id, p.profile]));
  for (const slot of slots) {
    const previous = peekSession(slot);
    if (!previous?.profileId) continue;
    const next = remaining.get(previous.profileId);
    if (!next) forgetSession(slot);
    else if (!sameProfile(previous, next)) sessionSave(slot, { ...next, profileId: previous.profileId });
  }
  personSeen = token;
  acknowledge(PERSON_VERSION, token);
  changed({ remote: true, remaining });
}
export function revisedProfile(change, profile) {
  const next = profile?.profileId && change.remaining?.get(profile.profileId);
  return next && !sameProfile(profile, next) ? { ...next, profileId: profile.profileId } : null;
}
export function removedProfile(change, profile) {
  return change.cleared || !!(profile?.profileId && (change.deleted === profile.profileId ||
    (change.remaining && !change.remaining.has(profile.profileId))));
}

function database() {
  return new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) { reject(new Error(tr("IndexedDB를 사용할 수 없습니다.", "IndexedDB is unavailable."))); return; }
    const req = indexedDB.open(DB_NAME, 1);
    let expired = false;
    const timer = setTimeout(() => { expired = true; reject(new Error(tr("저장소 연결이 지연되고 있습니다. 다른 탭을 닫고 다시 시도해 주세요.", "Storage is taking too long to connect. Close other tabs and try again."))); }, 3000);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => { clearTimeout(timer); if (expired) { req.result.close(); return; } req.result.onversionchange = () => req.result.close(); resolve(req.result); };
    req.onerror = () => { clearTimeout(timer); reject(req.error); };
    req.onblocked = () => { clearTimeout(timer); expired = true; reject(new Error(tr("다른 탭에서 저장소를 사용 중입니다.", "Storage is in use in another tab."))); };
  });
}
async function transact(mode, action) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(request?.result); };
    tx.onabort = tx.onerror = () => { db.close(); reject(tx.error || new Error(tr("저장에 실패했습니다.", "Could not save your details."))); };
  });
}
export function valid(p) {
  return p && (p.gender === 'M' || p.gender === 'F') && Number.isInteger(p.y) && Number.isInteger(p.m) && Number.isInteger(p.d);
}
const validFor = (who, p) => who === 'tojeong'
  ? p && ['solar', 'lunar'].includes(p.calendar) && [p.y, p.m, p.d].every(Number.isInteger)
  : valid(p);

export async function load(who) {
  const p = await transact('readonly', (s) => s.get(who));
  return validFor(who, p) ? p : null;
}
// 이전 버전이 동의 없이 자동 저장한 localStorage 입력은 현재 탭으로만 옮기고 바로 지운다.
// 다시 기기에 남기려면 사용자가 저장을 선택해야 한다.
export function takeLegacy(who) {
  let legacy;
  try { legacy = JSON.parse(localStorage.getItem(KEY[who])); localStorage.removeItem(KEY[who]); } catch { return null; }
  if (!validFor(who, legacy)) return null;
  sessionSave(who, legacy);
  return legacy;
}
export async function save(who, p, expectedTojeong = tojeongSeen) {
  if (!validFor(who, p)) throw new Error(tr("올바른 생년월일을 입력해 주세요.", "Please enter a valid birth date."));
  if (who === 'a' || who === 'b') {
    const revision = clearSeen;
    const saved = await directory((data, store) => {
      if (revision !== version(CLEAR_VERSION)) throw new Error('Saved details were cleared');
      // 계산 화면에서 다른 사람을 입력해도 기존 인물을 덮어쓰지 않는다. 수정은 관리 화면에서 명시적으로 한다.
      let person = data.people.find(person => signature(person.profile) === signature(p));
      if (!person) { person = entry(p); data.people.push(person); }
      const profile = { ...person.profile, profileId: person.id };
      store.put(profile, who);
      if (!data.guided) { data.guided = true; data.guidePending = true; }
      return profile;
    });
    try { localStorage.removeItem(KEY[who]); } catch { /* 이전 저장소 접근 제한 */ }
    if (revision !== version(CLEAR_VERSION)) throw new Error('Saved details were cleared');
    sessionSave(who, saved);
    changed();
    return saved;
  }
  // 삭제와 같은 저장소에서 비교와 쓰기를 한 트랜잭션으로 처리한다.
  const current = await transact('readwrite', s => {
    const check = s.get(TOJEONG_CLEAR);
    check.onsuccess = () => {
      if ((check.result ?? null) === expectedTojeong) s.put(p, who);
    };
    return check;
  });
  if ((current ?? null) !== expectedTojeong) {
    if (expectedTojeong === tojeongSeen) applyTojeongClear(current);
    return false;
  }
  try { localStorage.removeItem(KEY[who]); } catch { /* 이전 저장소 접근 제한 */ }
  return true;
}
export async function removeSaved(who) {
  if (who === 'tojeong') {
    const token = globalThis.crypto.randomUUID();
    await transact('readwrite', s => {
      s.delete(who);
      s.put(token, TOJEONG_CLEAR);
    });
    try { localStorage.setItem(TOJEONG_CLEAR, token); localStorage.removeItem(KEY[who]); } catch { /* 저장 제한 */ }
    applyTojeongClear(token);
    return;
  }
  const people = who ? [who] : ['a', 'b'];
  // 사주의 나·상대 삭제는 별도 토정비결 입력을 건드리지 않는다.
  await directory((data, s) => {
    for (const person of people) s.delete(person);
    if (!who) { data.people = []; delete data.comparisons; data.guidePending = false; }
  });
  for (const key of people.map(person => KEY[person])) {
    try { localStorage.removeItem(key); } catch { /* 접근 제한 */ }
    try { sessionStorage.removeItem(key); } catch { /* 접근 제한 */ }
  }
  if (!who) {
    for (const slot of slots) forgetSession(slot);
    publish(CLEAR_VERSION);
  }
  changed();
}
export function peekSession(who) {
  try { const p = JSON.parse(sessionStorage.getItem(KEY[who])); if (validFor(who, p)) return p; } catch { /* 접근 제한 */ }
  return null;
}
export function sessionLoad(who) {
  if (slots.includes(who)) syncClear();
  if (who === 'tojeong') tojeongRevision();
  return peekSession(who) || takeLegacy(who);
}
export function sessionSave(who, p) {
  try {
    if (who === 'a' && readingVisit()) {
      const previous = peekSession(who);
      if (!sameProfile(p, previous) || (p.profileId && previous?.profileId && p.profileId !== previous.profileId)) {
        sessionStorage.removeItem(READING_VISIT);
      }
    }
    sessionStorage.setItem(KEY[who], JSON.stringify(p));
    if (who === 'a' || who === 'tojeong') sessionStorage.setItem('ohaeng:last-birth-slot', who);
    return true;
  } catch { return false; }
}
// 날짜만 쓰는 상품은 현재 탭에서 마지막으로 사용한 나/토정 슬롯을 먼저 읽는다.
export function dateProfileSlots() {
  try { if (sessionStorage.getItem('ohaeng:last-birth-slot') === 'a') return ['a', 'tojeong']; } catch { /* 저장 제한 */ }
  return ['tojeong', 'a'];
}
export const toEngine = (p) => ({
  name: p.name, gender: p.gender, calendar: p.calendar, leap: p.leap, y: p.y, m: p.m, d: p.d,
  time: p.noTime || p.timeMode === 'branch' ? null : p.time,
  ...(!p.noTime && p.timeMode === 'branch' ? { timeBranch: p.timeBranch } : {}),
});

// 같은 저장소에 이름별 목록을 추가하고 기존 DB 버전과 a/b 읽기 계약을 유지한다.
const DIRECTORY = 'people:v1';
const clean = p => ({
  name: String(p.name || '').trim().slice(0, 12), gender: p.gender, calendar: p.calendar || 'solar',
  leap: !!p.leap, y: p.y, m: p.m, d: p.d, noTime: !!p.noTime,
  timeMode: p.timeMode === 'branch' ? 'branch' : 'exact', time: p.time || null, timeBranch: p.timeBranch ?? null,
});
const signature = p => {
  const value = clean(p);
  if (value.noTime) { value.timeMode = 'exact'; value.time = value.timeBranch = null; }
  else if (value.timeMode === 'branch') value.time = null;
  else value.timeBranch = null;
  return JSON.stringify(value);
};
// 편집한 입력을 원래 저장본으로 오인하지 않고, 같은 사람의 임시 결과만 삭제에 연결한다.
export const sameProfile = (input, selected) => !!selected && signature(input) === signature(selected);
export const withProfileReference = (input, selected) => selected?.profileId && sameProfile(input, selected)
  ? { ...input, profileId: selected.profileId } : input;
const entry = (profile, id = globalThis.crypto.randomUUID()) => ({ id, profile: clean(profile), updatedAt: Date.now() });
export const profileLabel = p => p.name || `${p.y}.${p.m}.${p.d}`;
export function changed(detail = {}) { document.dispatchEvent(new globalThis.CustomEvent('profiles-changed', { detail })); }

async function directory(action) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite'), store = tx.objectStore(STORE);
    const list = store.get(DIRECTORY), a = store.get('a'), b = store.get('b');
    let result, failure;
    b.onsuccess = () => {
      try {
        const data = list.result || { people: [], guided: false, guidePending: false };
        if (!list.result) {
          // 저장 동의를 받은 IndexedDB 정보만 목록으로 옮긴다. localStorage는 옮기지 않는다.
          for (const [slot, req] of [['a', a], ['b', b]]) {
            if (!valid(req.result)) continue;
            let person = data.people.find(person => signature(person.profile) === signature(req.result));
            if (!person) { person = entry(req.result, `legacy-${slot}`); data.people.push(person); }
            store.put({ ...person.profile, profileId: person.id }, slot);
          }
        }
        result = action(data, store);
        store.put(data, DIRECTORY);
      } catch (error) { failure = error; tx.abort(); }
    };
    tx.oncomplete = () => { db.close(); resolve(result); };
    tx.onabort = tx.onerror = () => { db.close(); reject(failure || tx.error || new Error('Profile storage failed')); };
  });
}

export async function listPeople() { return directory(data => data.people); }
export async function savePerson(profile, id) {
  if (!valid(profile)) throw new Error('Invalid birth profile');
  const person = await directory((data, store) => {
    const index = id ? data.people.findIndex(person => person.id === id) : -1;
    if (id && index < 0) throw new Error('Profile no longer exists');
    const next = entry(profile, id);
    if (id && data.comparisons) delete data.comparisons[id];
    if (index < 0) data.people.push(next); else data.people[index] = next;
    for (const slot of ['a', 'b']) {
      const req = store.get(slot);
      req.onsuccess = () => { if (id && req.result?.profileId === id) store.put({ ...next.profile, profileId: next.id }, slot); };
    }
    if (!data.guided) { data.guided = true; data.guidePending = true; }
    return next;
  });
  for (const slot of ['a', 'b']) if (id && sessionLoad(slot)?.profileId === id) sessionSave(slot, { ...person.profile, profileId: id });
  if (id) publish(PERSON_VERSION);
  changed({ edited: id, updated: person.profile });
  return person;
}
export async function selectPerson(id, slot = 'a') {
  if (!['a', 'b'].includes(slot)) throw new Error('Invalid profile slot');
  const profile = await directory((data, store) => {
    const person = data.people.find(person => person.id === id);
    if (!person) throw new Error('Profile no longer exists');
    const p = { ...person.profile, profileId: id };
    store.put(p, slot);
    return p;
  });
  sessionSave(slot, profile);
  return profile;
}
export async function deletePerson(id) {
  await directory((data, store) => {
    data.people = data.people.filter(person => person.id !== id);
    if (data.comparisons) delete data.comparisons[id];
    for (const slot of ['a', 'b']) {
      const req = store.get(slot);
      req.onsuccess = () => { if (req.result?.profileId === id) store.delete(slot); };
    }
  });
  for (const slot of ['a', 'b']) {
    if (sessionLoad(slot)?.profileId !== id) continue;
    forgetSession(slot);
  }
  publish(PERSON_VERSION);
  changed({ deleted: id });
}
export async function consumeProfileGuide() {
  return directory(data => { const pending = data.guidePending; data.guidePending = false; return pending; });
}

if (typeof window !== 'undefined') {
  tojeongRevision();
  syncProfileChanges();
  window.addEventListener('storage', event => {
    if (event.key === TOJEONG_CLEAR) tojeongRevision();
    if (event.key === CLEAR_VERSION || event.key === PERSON_VERSION) syncProfileChanges();
  });
  window.addEventListener('pageshow', syncProfileChanges);
  window.addEventListener('pageshow', tojeongRevision);
  window.addEventListener('focus', tojeongRevision);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tojeongRevision(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncProfileChanges(); });
  document.addEventListener('submit', syncClear, true);
}

// 비교 기록은 저장한 사람과 같은 트랜잭션에서 확인·삭제한다. 입력값을 복사하지 않는다.
export async function comparisonFor(profile, choice) {
  const id = profile?.profileId;
  if (!id || pendingProfileChanges()) return null;
  return directory(data => {
    const saved = data.people.find(person => person.id === id);
    if (!saved || !sameProfile(profile, saved.profile)) return null;
    const now = Date.now();
    data.comparisons ??= {};
    for (const [key, entry] of Object.entries(data.comparisons)) {
      const age = now - entry?.at;
      if (!(age >= 0 && age < 7 * 86400000)) delete data.comparisons[key];
    }
    if (choice === null) delete data.comparisons[id];
    else if (choice) data.comparisons[id] = { choice, at: now };
    return { choice: data.comparisons[id]?.choice || null };
  });
}

// 같은 탭에서 결제를 시작한 사람과 주문이 일치할 때만 해당 비교를 닫는다.
// 다른 사람의 같은 상품이나 보관함에서 다시 연 예전 주문은 건드리지 않는다.
const comparisonOrder = 'myod:comparison-order';
export function linkComparisonOrder(id, person) {
  try {
    sessionStorage.removeItem(comparisonOrder);
    const profile = sessionLoad('a');
    if (!id || !profile?.profileId || !sameProfile(person, profile) || pendingProfileChanges()) return;
    const visit = readingVisit(true);
    if (visit) sessionStorage.setItem(comparisonOrder, JSON.stringify({ id, visit }));
  } catch { /* 결제는 계속한다. */ }
}

export async function clearPaidComparison(order, products) {
  const link = JSON.parse(sessionStorage.getItem(comparisonOrder));
  if (order.status !== 'PAID' || !link || link.id !== order.id) return;
  sessionStorage.removeItem(comparisonOrder);
  const profile = sessionLoad('a');
  if (!profile?.profileId || !link.visit || link.visit !== readingVisit() || pendingProfileChanges()) return;
  const id = profile.profileId;
  await directory(data => {
    const entry = data.comparisons?.[id];
    if (entry && products.includes(entry.choice)) delete data.comparisons[id];
  });
}
