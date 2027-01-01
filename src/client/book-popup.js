import { track } from './analytics.js';
import { observeVisible } from './view-tracking.js';
import { myodEnabled } from '../domain/design-experiment.js';
import { isEnglish, tr } from '../i18n/runtime.js';
import { knownOrderYear } from '../domain/book-edition.js';
import { fortuneProduct, hasBook } from '../domain/fortune-products.js';
import { POPUP_KEYS, HIDE_MS, hiddenForDay, popupGroup, popupPreview } from '../domain/book-popup.js';

// 광고와 다른 구매·개인 운세 버튼을 가리지 않는다.
const protectedContent = '[data-zodiac-handoff], [data-commerce-select], [data-partner-ad-config], ins.adsbygoogle';
// 운영자 확인용 주소(?popup=show). 비교군·숨김 기록과 관계없이 띄우고 통계에는 넣지 않는다.
const preview = () => popupPreview(location.search);
const send = (name, params) => preview() || track(name, params);

// 이 기기의 홍보 안내에만 쓰는 운세책 연도 목록. 주문번호·이름은 저장하지 않는다.
// 결제 완료와 보관함 조회는 서버에서 별도로 검증한다.
function bookYears() {
  const raw = localStorage.getItem(POPUP_KEYS.bought);
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    return Array.isArray(saved) && saved.every(knownOrderYear) ? saved : null;
  } catch { return null; }
}
export function rememberPurchase(order) {
  try {
    // 전체 보관함을 읽으면 취소한 주문도 반영한다. 한 건만 읽었다면 이전 연도를 보존한다.
    const list = Array.isArray(order);
    const years = new Set(list ? [] : bookYears());
    for (const item of list ? order : [order]) {
      if (item?.status !== 'PAID' && item?.status !== 'REVIEW') continue;
      if (hasBook(item.productId) && knownOrderYear(item.targetYear)) years.add(item.targetYear);
    }
    localStorage.setItem(POPUP_KEYS.bought, JSON.stringify([...years]));
  } catch { /* 저장 제한 */ }
}

export function inLibrary(edition) {
  try { return bookYears()?.includes(Number(edition)); } catch { return false; }
}

function linkLibrary() {
  const banner = document.querySelector('[data-commerce-item="bundle"] .m-banner[data-commerce-select]');
  const cover = banner?.querySelector('.m-cover[data-edition]');
  if (!cover?.nextElementSibling || !inLibrary(cover.dataset.edition)) return;
  // 이미 관찰 중이던 판매 링크는 제거해 보관함 열람을 구매 유도 노출로 세지 않는다.
  const library = banner.cloneNode(true);
  library.removeAttribute('data-commerce-select');
  library.href = isEnglish() ? '/en/shop/orders/' : '/shop/orders/';
  const title = document.createElement('b'), hint = document.createElement('span');
  title.textContent = tr('구매 보관함', 'Purchased reports');
  hint.textContent = tr('운세책 주문 확인하기', 'Check your book order');
  library.querySelector('.m-cover').nextElementSibling.replaceChildren(title, hint);
  banner.replaceWith(library);
}

function promotion(node) {
  const slot = node.dataset.bookPopup, product = fortuneProduct('bundle');
  return {
    promotion_id: `book_${node.dataset.edition}_${slot}`, promotion_name: `${node.dataset.edition} 운세책 팝업`,
    creative_name: slot === 'home' ? 'sparrow_poster' : 'sparrow_mini', creative_slot: slot,
    items: [{ item_id: product.id, item_name: product.name, price: product.price, quantity: 1 }],
  };
}

// 저장이 막히면 '하루 동안 보지 않기'를 지킬 수 없으므로 띄우지 않는다.
function audience(slot, edition) {
  try {
    const years = bookYears();
    // 구버전 구매 표시에 상품·연도가 없으면 보관함 확인 전까지는 팝업을 띄우지 않는다.
    if (years?.includes(Number(edition))) return null;
    if (!years && (localStorage.getItem(POPUP_KEYS.bought) ||
      Object.keys(localStorage).some(key => key.startsWith('myod:purchase:')))) return null;
    if (hiddenForDay(localStorage.getItem(POPUP_KEYS.until))) return null;
    if (sessionStorage.getItem(POPUP_KEYS.seen + slot)) return null;
    const group = popupGroup(localStorage.getItem(POPUP_KEYS.group));
    localStorage.setItem(POPUP_KEYS.group, group);
    sessionStorage.setItem(POPUP_KEYS.seen + slot, '1');
    return group;
  } catch { return null; }
}

const setGroup = group => { try { window.gtag?.('set', 'user_properties', { popup_group: group }); } catch { /* 분석 실패 */ } };
// 상품·결제 화면의 이벤트에도 같은 비교군을 붙인다.
function restoreGroup() {
  try {
    const group = localStorage.getItem(POPUP_KEYS.group);
    if (group === 'popup' || group === 'control') setGroup(group);
  } catch { /* 저장 제한 */ }
}

// 노출 조건을 채운 사람을 두 비교군 모두 센 뒤, 팝업군에만 보여 준다.
function admit(node) {
  if (preview()) return true;
  const slot = node.dataset.bookPopup;
  const group = audience(slot, node.dataset.edition);
  if (!group) return false;
  setGroup(group);
  track('popup_eligible', { popup_id: slot, popup_group: group });
  return group === 'popup';
}

function wire(node, close) {
  const slot = node.dataset.bookPopup;
  node.addEventListener('click', event => {
    if (event.target.closest('[data-popup-buy]')) send('select_promotion', promotion(node));
    else if (event.target.closest('[data-popup-day]')) {
      try { if (!preview()) localStorage.setItem(POPUP_KEYS.until, String(Date.now() + HIDE_MS)); } catch { /* 저장 제한 */ }
      close('hide_day');
    } else if (event.target.closest('[data-popup-close]')) close('close');
  });
  return action => send('popup_close', { popup_id: slot, popup_action: action });
}

function mountHome(dialog) {
  let action = 'outside', leaving = false;
  const closed = wire(dialog, reason => { action = reason; dialog.close(); });
  // 바깥 누르기, Esc, 안드로이드 뒤로 가기도 이 이벤트로 끝난다.
  dialog.addEventListener('close', () => { if (!leaving) closed(action); });
  // 주문서에서 뒤로 돌아왔을 때 다시 가리지 않는다.
  window.addEventListener('pagehide', () => { if (dialog.open) { leaving = true; dialog.close(); } });
  if (location.hash || !admit(dialog)) return;
  const image = dialog.querySelector('img');
  image.loading = 'eager';
  // 그림이 늦어도 1.2초 안에는 연다.
  Promise.race([image.decode().catch(() => {}), new Promise(done => setTimeout(done, 1200))]).then(() => {
    if (leaving || (!preview() && inLibrary(dialog.dataset.edition)) || document.querySelector('dialog[open]') || document.activeElement?.matches('input, select, textarea')) return;
    dialog.showModal();
    send('view_promotion', promotion(dialog));
  });
}

let watchZodiac;
// 띠별 화면은 새로고침 없이 바뀌므로 이동할 때마다 끝 지점을 다시 찾는다.
export function watchBookPopup() { watchZodiac?.(); }

function mountZodiac(card) {
  let shown = false, viewed = false, frame = 0, stop;
  const hide = () => {
    card.hidden = true;
    document.documentElement.style.removeProperty('--book-mini-inset');
  };
  const closed = wire(card, reason => { shown = false; hide(); closed(reason); });
  function place() {
    frame = 0;
    // 같은 탭의 노출 이력은 남더라도, 새 본문을 읽기 전에는 예약된 배치도 건너뛴다.
    if (!shown || card.hidden) return;
    const box = card.getBoundingClientRect();
    const covered = [...document.querySelectorAll(protectedContent)].some(node => {
      const rect = node.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.bottom > box.top && rect.top < box.bottom && rect.right > box.left && rect.left < box.right;
    });
    const typing = document.activeElement?.matches('input, textarea, select');
    card.toggleAttribute('data-suspended', !card.contains(document.activeElement) && (covered || typing));
    document.documentElement.style.setProperty('--book-mini-inset', Math.ceil(window.innerHeight - box.top + 12) + 'px');
  }
  const schedule = () => { if (shown && !card.hidden && !frame) frame = window.requestAnimationFrame(place); };
  function show() {
    if (!shown && !admit(card)) return;
    if (shown && !preview() && inLibrary(card.dataset.edition)) return;
    shown = true;
    card.hidden = false;
    place();
    if (!viewed) observeVisible(card, () => {
      if (viewed) return true;
      viewed = send('view_promotion', promotion(card));
      return viewed;
    });
  }
  watchZodiac = () => {
    stop?.();
    hide();
    const end = document.querySelector('[data-zodiac-read-end], [data-book-read-end]');
    if (end) stop = observeVisible(end, () => { show(); return true; });
  };
  for (const event of ['scroll', 'resize']) window.addEventListener(event, schedule, { passive: true });
  for (const event of ['focusin', 'focusout']) document.addEventListener(event, schedule);
  watchZodiac();
}

export function initBookPopup() {
  const node = document.querySelector('[data-book-popup]');
  if (!preview()) restoreGroup();
  if (!myodEnabled()) return;
  if (node || document.querySelector('.m-banner')) {
    const refresh = () => {
      if (preview()) return;
      linkLibrary();
      if (!node || !inLibrary(node.dataset.edition)) return;
      if (node.open) node.close();
      watchBookPopup();
    };
    refresh();
    window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
    window.addEventListener('storage', event => { if (event.key === POPUP_KEYS.bought) refresh(); });
  }
  if (!node) return;
  // 강화판 홈은 상단 참새와 아래 운세책 배너를 그대로 보여 준다. 포스터 검수 주소는 유지한다.
  if (node.dataset.bookPopup === 'home' && document.body.hasAttribute('data-questions') && !preview()) return;
  if (node.dataset.bookPopup === 'home') mountHome(node);
  else mountZodiac(node);
}
