import { isEdition } from '../content/editions.js';
import { popupPreview } from '../domain/book-popup.js';
import { track } from './analytics.js';
import { observeView } from './view-tracking.js';

const storageKey = 'myod:premium-route:1';
const seen = new Set();
let initialized = false;

// Keep the source path, placement and destination together on the three events.
// No text, form values, query strings or hashes enter this dimension.
export function destination(path, paid) {
  const base = path.replace(/^\/en(?=\/)/, '');
  const edition = base.match(/^\/shop\/([a-z]+)\/$/)?.[1];
  if (isEdition(edition)) return edition;
  if (base === '/shop/') return 'shop';
  if (base === '/shop/compatibility/' || (paid && base === '/compatibility/')) return 'match';
  if (/^\/(shop\/(bundle|lifetime|tojeong)|year\/\d{4}\/premium)\/$/.test(base)) return 'book';
  return null;
}

function placement(link) {
  if (link.hasAttribute('data-annual-preview')) return 'annual_preview';
  if (link.closest('[data-resume-comparison]')) return 'saved_comparison';
  if (link.closest('[data-commerce-list="home_guides"]')) return 'home_guides';
  if (link.closest('.month-pair-result')) return link.hasAttribute('data-compare') ? 'month_pair' : 'month_pair_order';
  const question = link.closest('[data-question-area]');
  if (question) return 'question_' + question.dataset.questionArea;
  const end = link.closest('[data-reading-end]');
  if (end) return end.dataset.readingEnd === 'month' ? 'reading_end_month' : 'reading_end_fallback';
  const area = link.closest('[data-reading-offer]')?.dataset.readingOffer;
  if (area && /^[a-z]+$/.test(area)) return 'after_' + area;
  for (const [selector, slot] of [
    ['.month-lock', 'month_lock'], ['.year-book', 'year_card'], ['.book-popup', 'popup'], ['.book-mini', 'popup_mini'],
    ['.m-top', 'top'], ['.m-bottom', 'bottom'], ['.site-menu', 'menu'],
    ['.site-foot', 'footer'], ['.gnav', 'nav'], ['.m-banner', 'banner'], ['.quick-shop', 'home_shop'],
    ['.m-link', 'all'], ['.crumbs', 'crumb'], ['.life-locked', 'life_locked'],
    ['.tojeong-locked', 'month_locked'], ['[data-tojeong-offer]', 'months'],
    ['.premium-entry', 'reading_end'], ['.cta', 'cta'],
  ]) if (link.closest(selector)) return slot;
  return link.hash === '#public-example' ? 'example' : 'body';
}

function route(link) {
  const from = document.body.dataset.page;
  const paid = document.body.hasAttribute('data-paid-readings');
  if (!link || link.origin !== location.origin || from !== location.pathname ||
      destination(from, paid) || /^\/(en\/)?shop\//.test(from)) return;
  const to = destination(link.pathname, paid);
  if (to) {
    const action = link.hasAttribute('data-compare') ? 'compare' : link.hasAttribute('data-all-chapters') ? 'contents' : undefined;
    return { from, to, slot: placement(link), action };
  }
}

// 공통 탐색과 전체 목록에는 개별 상품 제안을 본 것으로 해석할 수 있는 노출을 보내지 않는다.
const navigationSlots = new Set(['top', 'bottom', 'menu', 'footer', 'nav', 'crumb']);
const routeKind = ({ slot, to }) => to === 'shop' || navigationSlots.has(slot) ? 'nav' : 'route';
const params = ({ from, slot, to, action }) => ({
  content_group: [from, slot, to].join('|'),
  ...(['compare', 'contents'].includes(action) ? { book_action: action } : {}),
});

function save(state) {
  try { sessionStorage.setItem(storageKey, JSON.stringify({ ...state, at: Date.now() })); }
  catch { /* Never block navigation. */ }
}

function previous() {
  try {
    const state = JSON.parse(sessionStorage.getItem(storageKey));
    if (!state) return {};
    const elapsed = Date.now() - state.at;
    if (elapsed >= 0 && elapsed < 1800000) return state;
  } catch { /* Missing or blocked storage. */ }
  return {};
}

function arrive() {
  const state = previous();
  const paid = document.body.hasAttribute('data-paid-readings');
  const to = destination(location.pathname, paid);
  const entered = state.entered === true;
  let ref;
  try { ref = new URL(document.referrer); } catch { /* Direct or undisclosed referrer. */ }
  const internal = ref?.origin === location.origin;
  // 검수 주소의 클릭이 최초 도착을 선점하거나 일반 캠페인으로 잡히지 않게 한다.
  if (internal && popupPreview(ref.search)) {
    save({ entered });
    return;
  }
  // Consume the click on the next document, even if it went somewhere else.
  if (entered || state.slot || to) save({ entered: entered || !!to });
  if (!to || (to !== 'shop' && !document.querySelector('[data-fortune-product], [data-sale-product]'))) return;
  if (internal && (destination(ref.pathname, paid) || /^\/(en\/)?shop\//.test(ref.pathname))) return;
  if (['reload', 'back_forward'].includes(window.performance?.getEntriesByType?.('navigation')[0]?.type)) return;
  const matched = internal && ref.pathname === state.from && state.to === to &&
    state.path === location.pathname && Date.now() - state.at <= 120000 &&
    /^\/[a-z0-9/-]*$/.test(state.from) && /^[a-z_]+$/.test(state.slot);
  // 새 탭, 저장 제한 등으로 출발 버튼이 불확실하면 위치를 추정하지 않는다.
  const arrival = matched ? (entered ? 'repeat' : 'first') : (ref || state.slot ? 'unattributed' : 'direct');
  if (arrival === 'first') track('premium_entry', params(state));
  track('premium_arrival', { arrival_type: arrival, destination: to, ...(matched && params(state)) });
}

function onClick(event) {
  if (popupPreview(location.search)) return;
  const preview = event.target.closest('[data-dialog="m-book-dialog"]');
  const link = preview ? preview.closest('[data-reading-offer]')?.querySelector('[data-commerce-select]') : event.target.closest('a[href]');
  const entry = route(link);
  if (!entry) return;
  if (preview) {
    if (document.querySelector('#m-book-dialog[open]')) track('premium_preview', params(entry));
    return;
  }
  const separate = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === '_blank' || event.button === 1;
  track(`premium_${routeKind(entry)}_click`, { ...params(entry), link_open: separate ? 'separate' : 'same_tab' });
  if (event.defaultPrevented || separate) return;
  save({ ...entry, path: link.pathname, entered: previous().entered === true });
}

export function watchPremiumLinks() {
  if (typeof document === 'undefined' || !document.body?.dataset?.page || typeof window.gtag !== 'function') return [];
  if (!initialized) {
    initialized = true;
    arrive();
    // Allow the dialog handler to run before checking whether a preview opened.
    window.addEventListener('click', onClick);
    window.addEventListener('auxclick', event => { if (event.button === 1) onClick(event); });
  }
  const stops = [];
  const pair = document.querySelector('.month-duo > summary');
  if (pair) stops.push(observeView(pair, 'month_pair_view', seen, { tool: pair.closest('[data-tool]')?.dataset.tool }, 'month_pair'));
  const jump = document.querySelector('.m-month-jump');
  if (jump) stops.push(observeView(jump, 'premium_month_jump_view', seen, {}, 'month_jump'));
  for (const a of document.querySelectorAll('a[href]')) {
    const entry = route(a);
    if (!entry) continue;
    const data = params(entry);
    const month = !a.closest('.month-pair-result') && a.closest('[data-reading-end]')?.querySelector('[data-month-reading]');
    if (month && !a.hasAttribute('data-all-chapters')) stops.push(observeView(month, 'premium_month_view', seen, data, 'month:' + data.content_group));
    const key = entry.action ? data.content_group + ':' + entry.action : data.content_group;
    stops.push(observeView(a, `premium_${routeKind(entry)}_view`, seen, data, key));
  }
  return stops;
}
