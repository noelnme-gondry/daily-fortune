import { pendingProfileChanges, readingVisit, sameProfile, sessionLoad, sessionSave } from './profile.js';
import { isEdition } from '../content/editions.js';
import { productPath } from '../site/product-path.js';
import { isoDate, todayKST } from '../engine/core.js';

// 생일·이름·프로필 ID·비교한 날짜는 넘기지 않는다. 기기 저장을 끈 경우에는 직접 대상 확인.
const key = 'myod:comparison-request';
const route = id => productPath(id, true) + '#report-start';
const sources = ['/today/', '/tomorrow/', '/month/', '/week/'];
function matches(person, from) {
  const active = sessionLoad('a');
  // 일간 풀이의 첫 방문자도 이 탭에 이미 입력한 사람과 일치하면 비교할 수 있다.
  // 기기 저장을 명시적으로 해제했거나 방문·대상이 바뀐 경우는 직접 확인한다.
  return active && (active.profileId || from === '/today/' || from === '/tomorrow/') &&
    person && sameProfile(person,active) && (!person.profileId || person.profileId === active.profileId)
    && !pendingProfileChanges() && sessionStorage.getItem('ohaeng:save-device') !== 'false';
}

export function requestComparison(link, id, person) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        link.target === '_blank' || !sources.includes(location.pathname) || !isEdition(id) ||
        link.href !== location.origin + route(id)) return;
    try {
      sessionStorage.removeItem(key);
      // 브라우저 재시작 후 기기에서 복원한 인물도 직접 클릭한 탭에서만 이어 본다.
      // 이미 다른 입력이 남은 탭이나 저장을 끈 경우에는 기존 입력을 덮어쓰지 않는다.
      if (!sessionLoad('a') && person?.profileId && !pendingProfileChanges() &&
          sessionStorage.getItem('ohaeng:save-device') !== 'false') sessionSave('a', person);
      if (!matches(person, location.pathname)) return;
      const visit = readingVisit(true);
      if (visit) sessionStorage.setItem(key, JSON.stringify({ visit, id, from: location.pathname, at: Date.now() }));
    } catch { /* 저장소가 없으면 기존 대상 확인 화면으로 간다. */ }
  });
}

export function takeComparison(id, person) {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return false;
    sessionStorage.removeItem(key);
    const entry = JSON.parse(raw);
    const ref = new URL(document.referrer);
    const elapsed = Date.now() - entry.at;
    const navigation = window.performance.getEntriesByType?.('navigation')[0]?.type;
    return !window.opener && (!navigation || navigation === 'navigate') &&
      isEdition(id) && entry.id === id && location.href === location.origin + route(id) &&
      sources.includes(entry.from) && ref.origin === location.origin && ref.pathname === entry.from &&
      elapsed >= 0 && elapsed < 120000 && isoDate(todayKST(entry.at)) === isoDate(todayKST()) &&
      matches(person, entry.from) && !!entry.visit && entry.visit === readingVisit();
  } catch { return false; }
}
