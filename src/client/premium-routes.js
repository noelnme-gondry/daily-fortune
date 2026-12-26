import { isEdition } from '../content/editions.js';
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
  // Consume the click on the next document, even if it went somewhere else.
  if (entered || state.slot || to) save({ entered: entered || !!to });
  if (!to || entered || state.to !== to || state.path !== location.pathname || Date.now() - state.at > 120000) return;
  if (to !== 'shop' && !document.querySelector('[data-fortune-product], [data-sale-product]')) return;
  let ref;
  try { ref = new URL(document.referrer); } catch { return; }
  if (ref.origin !== location.origin || ref.pathname !== state.from || destination(ref.pathname, paid)) return;
  if (!/^\/[a-z0-9/-]*$/.test(state.from) || !/^[a-z_]+$/.test(state.slot)) return;
  track('premium_entry', params(state));
}

function onClick(event) {
  const preview = event.target.closest('[data-dialog="m-book-dialog"]');
  const link = preview ? preview.closest('[data-reading-offer]')?.querySelector('[data-commerce-select]') : event.target.closest('a[href]');
  const entry = route(link);
  if (!entry) return;
  if (preview) {
    if (document.querySelector('#m-book-dialog[open]')) track('premium_preview', params(entry));
    return;
  }
  track('premium_route_click', params(entry));
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === '_blank') return;
  save({ ...entry, path: link.pathname, entered: previous().entered === true });
}

export function watchPremiumLinks() {
  if (typeof document === 'undefined' || !document.body?.dataset?.page || typeof window.gtag !== 'function') return [];
  if (!initialized) {
    initialized = true;
    arrive();
    // Allow the dialog handler to run before checking whether a preview opened.
    window.addEventListener('click', onClick);
  }
  const stops = [];
  const jump = document.querySelector('.m-month-jump');
  if (jump) stops.push(observeView(jump, 'premium_month_jump_view', seen, {}, 'month_jump'));
  for (const a of document.querySelectorAll('a[href]')) {
    const entry = route(a);
    if (!entry) continue;
    const data = params({ ...entry, action: undefined });
    const month = a.closest('[data-reading-end]')?.querySelector('[data-month-reading]');
    if (month && !a.hasAttribute('data-all-chapters')) stops.push(observeView(month, 'premium_month_view', seen, data, 'month:' + data.content_group));
    stops.push(observeView(a, 'premium_route_view', seen, data, data.content_group));
  }
  return stops;
}
