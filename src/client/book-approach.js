import { myodEnabled } from '../domain/design-experiment.js';
import { readingVisit } from './profile.js';

// 같은 탭에서 고른 분야와 월을 한 번만 전달한다. URL·분석 이벤트에 담지 않는다.
const key = 'myod:book-approach';

export function rememberBookArea(link, area, year, selectedMonth) {
  link.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || link.target === '_blank') return;
    const scope = link.closest('.m-month-offer, .edition-months');
    const month = selectedMonth || Number(scope?.querySelector('[data-month][aria-pressed=true]')?.dataset.month) || undefined;
    const visit = readingVisit(true);
    if (!visit) return;
    try {
      sessionStorage.setItem(key, JSON.stringify({
        from: location.pathname, hash: link.hash, area: area(), month, visit,
        compare: link.hasAttribute('data-compare'), year, at: Date.now(),
      }));
    } catch { /* 저장이 차단돼도 원래 목적지로 이동한다. */ }
  });
}

export function takeBookArea(year) {
  const ref = document.referrer && new URL(document.referrer);
  const from = ref.origin === location.origin && ref.pathname;
  const daily = from === '/today/' || (from === '/tomorrow/' && myodEnabled());
  const contents = location.hash === '#book-contents' && (daily || from === `/year/${year}/`);
  const checkout = location.hash === '#report-start' && (daily || from === `/year/${year}/`);
  try {
    const raw = sessionStorage.getItem(key);
    if (raw) sessionStorage.removeItem(key);
    if ((!contents && !checkout) || location.search) return;
    const entry = raw && JSON.parse(raw);
    const age = Date.now() - entry?.at;
    if (entry?.from === from && entry.hash === location.hash && entry.year === year &&
        entry.visit && entry.visit === readingVisit() && age >= 0 && age < 120000) {
      const month = Number.isInteger(entry.month) && entry.month >= 1 && entry.month <= 12 ? entry.month : undefined;
      if (typeof entry.area === 'string' && entry.area && (!checkout || month)) {
        return { area: entry.area, month, compare: contents && entry.compare === true };
      }
    }
  } catch { /* 분야를 알 수 없으면 직접 고르게 한다. */ }
  if (contents && daily) return { choose: true };
}
