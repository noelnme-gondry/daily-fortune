import { myodEnabled } from '../domain/design-experiment.js';

// 오늘·내일 운세에서 같은 탭으로 넘어온 분야만 한 번 전달한다. URL·분석 이벤트와 분리한다.
const key = 'myod:book-approach';

export function rememberBookArea(link, area, year) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target === '_blank') return;
    try {
      sessionStorage.setItem(key, JSON.stringify({ from: location.pathname, area: area(), compare: link.hasAttribute('data-compare'), year, at: Date.now() }));
    } catch { /* 저장이 차단돼도 목차로 이동한다. */ }
  });
}

export function takeBookArea(year) {
  const ref = document.referrer && new URL(document.referrer);
  // 내일 운세의 일반 목차 링크에는 전달할 견본이 없다. 개인화 화면에서만 분야를 이어받는다.
  const daily = location.hash === '#book-contents' && ref.origin === location.origin &&
    (ref.pathname === '/today/' || (ref.pathname === '/tomorrow/' && myodEnabled()));
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) sessionStorage.removeItem(key);
    if (!daily) return;
    if (!raw) return { choose: true };
    const entry = JSON.parse(raw);
    const age = Date.now() - entry.at;
    if (entry.from === ref.pathname && typeof entry.area === 'string' && entry.area && entry.year === year && age >= 0 && age < 120000) return { area: entry.area, compare: entry.compare === true };
  } catch { /* 분야를 알 수 없으면 직접 고르게 한다. */ }
  if (daily) return { choose: true };
}
