import { readingVisit } from './profile.js';

// 풀이에서 떠난 기록 한 건에만 월·펼침·복귀 위치를 연결한다.
export function rememberMonth(event, root, links, extra = {}) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const link = event.target.closest(links);
  if (!link || !root.contains(link)) return;
  const month = Number(root.querySelector('.month-strip [data-month][aria-pressed=true]')?.dataset.month);
  if (!(month >= 1 && month <= 12)) return;
  const state = { month, link: [...root.querySelectorAll(links)].indexOf(link), ...extra };
  try { history.replaceState({ ...history.state, monthVisit: state }, ''); } catch { /* 이동은 계속 허용한다. */ }
}

export function returnMonth(kind) {
  const state = history.state?.monthVisit;
  if (state?.kind !== kind || !Number.isInteger(state.month) || state.month < 1 || state.month > 12) return;
  if ((kind === 'annual' || kind === 'daily') && (!state.visit || state.visit !== readingVisit())) return;
  return state;
}

export function focusMonthLink(root, links, state) {
  const link = root.querySelectorAll(links)[state.link];
  requestAnimationFrame(() => {
    if (!link?.isConnected || (document.activeElement !== document.body && document.activeElement !== link)) return;
    link.focus({ preventScroll: true });
    link.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
}

const annualLinks = '.personal-edition .month-lock a, [data-period-link], .result-next a, [data-period-basis] a, [data-annual-preview]';
export function wireAnnualReturn(out) {
  out.addEventListener('click', event => {
    if (!event.target.closest(annualLinks)) return;
    const root = out.querySelector('.personal-edition');
    if (!root) return;
    rememberMonth(event, out, annualLinks, {
      kind: 'annual', visit: readingVisit(true), expanded: !!root.querySelector('[data-month-scores][open]'),
    });
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted || history.state?.monthVisit?.kind !== 'annual') return;
    const state = returnMonth('annual');
    if (state) focusAnnualReturn(out, state);
    else if (history.state.monthVisit.visit) location.reload();
  });
}

export function focusAnnualReturn(out, state) {
  focusMonthLink(out, annualLinks, state);
}

const dailyLinks = '.month-lock a, [data-commerce-select]';
export function rememberDailyMonth(event, offer, date, year) {
  rememberMonth(event,offer,dailyLinks,{
    kind:'daily',visit:readingVisit(true),area:offer.dataset.readingOffer,date,year,
  });
}
export function dailyMonthReturn(date, year) {
  const state = returnMonth('daily');
  if (state?.date === date && state.year === year) return state;
}
export function focusDailyReturn(out, state) {
  const offer = out.querySelector('#month-offer');
  if (offer && offer.dataset.readingOffer === state.area) focusMonthLink(offer,dailyLinks,state);
}
