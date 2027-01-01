import { pendingProfileChanges, readingVisit, sameProfile, sessionLoad } from './profile.js';
import { isEdition } from '../content/editions.js';
import { productPath } from '../site/product-path.js';
import { isoDate, todayKST } from '../engine/core.js';

// 생일·이름·프로필 ID·비교한 날짜는 넘기지 않는다. 기기 저장을 끈 경우에는 직접 대상 확인.
const key = 'myod:comparison-request';
const route = id => productPath(id, true) + '#report-start';
const sources = ['/today/', '/tomorrow/', '/month/', '/week/'];
function matches(person) {
  const active = sessionLoad('a');
  return active?.profileId && person && sameProfile(person,active) && (!person.profileId || person.profileId === active.profileId)
    && !pendingProfileChanges() && sessionStorage.getItem('ohaeng:save-device') !== 'false';
}

export function requestComparison(link, id, person) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
        link.target === '_blank' || !sources.includes(location.pathname) || !isEdition(id) ||
        link.href !== location.origin + route(id)) return;
    try {
      sessionStorage.removeItem(key);
      if (!matches(person)) return;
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
      matches(person) && !!entry.visit && entry.visit === readingVisit();
  } catch { return false; }
}
