// 모든 페이지 공통 진입점: 툴팁·공유·분석·광고. 계산기 페이지에서만 엔진(만세력 라이브러리 포함)을 지연 로딩한다.
import { tr } from '../i18n/runtime.js';
import { initTips } from './tips.js';
import { initPageShare } from './share.js';
import { initAutoEvents } from './analytics.js';
import { initInteractions, initRelatedReturn } from './interactions.js';
import { initTtiNavigation } from './tti-navigation.js';
import { initPartnerAd, initAdSlotTracking } from './partner-ad.js';
import { initAdExperiment } from './ad-experiment.js';
import { initMobileHeader } from './mobile-header.js';
import { initLanguage, isCheckingPayment } from './language.js';
import { initCampaign } from './campaign.js';
import { initTheme } from './theme.js';
import { initProfileNavigation } from './profile-navigation.js';
import { initCommerceLists, trackShopPage } from './purchase-analytics.js';
import { initHomeScreen } from './home-screen.js';
import { initMyod } from './myod.js';
import { initBookPopup } from './book-popup.js';

initTheme();
if (document.body.hasAttribute('data-paid-readings')) initCampaign();
initLanguage();
// 결제사에서 복귀했다는 안내는 목록 조회의 성공·실패와 관계없이 먼저 표시한다.
const paymentCheck = document.querySelector('[data-payment-check]');
if (paymentCheck && new URLSearchParams(location.search).get('payment') === 'refresh' && /^\/(en\/)?shop\/orders\/$/.test(location.pathname)) {
  paymentCheck.hidden = false;
  paymentCheck.textContent = tr(
    '주문 후 풀이 조건이 바뀌었어요. 아래에서 결제 상태를 확인하고, 미결제라면 상품 페이지에서 대상과 주문 내용을 다시 입력해 주세요.',
    'The reading has changed since you ordered. Check the payment status first. If the order is unpaid, re-enter the details on the product page.');
  const link = document.createElement('a');
  link.href = tr('/shop/', '/en/shop/');
  link.textContent = tr('운세 상품 보기', 'Browse reports');
  paymentCheck.append(' ', link);
}
if (paymentCheck && isCheckingPayment()) {
  paymentCheck.hidden = false;
  const nav = document.querySelector('.fortune-shop .shop-nav');
  if (nav) paymentCheck.closest('header').after(nav);
  // 이 방문 기록에서는 주문 목록의 이전 스크롤보다 중복 결제 경고를 우선한다.
  history.scrollRestoration = 'manual';
  let interacted = false;
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown']) {
    window.addEventListener(type, () => { interacted = true; }, { capture: true, passive: true });
  }
  const showCheck = () => {
    if (interacted) return;
    paymentCheck.focus({ preventScroll: true });
    paymentCheck.scrollIntoView({ block: 'center', behavior: 'instant' });
  };
  showCheck();
  window.addEventListener('pagehide', () => { interacted = false; });
  window.addEventListener('pageshow', () => requestAnimationFrame(showCheck));
}
const orderLanguage = document.querySelector('[data-order-language]');
if (orderLanguage && !new URLSearchParams(location.search).get('orderId')?.trim()) {
  orderLanguage.parentElement.hidden = true;
  const missing = document.querySelector('[data-order-missing]');
  if (missing) missing.hidden = false;
}
initMyod();
initProfileNavigation();
if (document.querySelector('.fortune-shop')) import('./purchase.js').then(m => m.mountPurchase()).catch(() => {
  const error = document.querySelector('[data-purchase-error]');
  if (error) { error.hidden = false; error.textContent = '구매 화면을 불러오지 못했습니다. 새로고침해 주세요.'; }
});

initAdExperiment();
initMobileHeader();
initTips();
initPageShare();
initAutoEvents();
initBookPopup();
initCommerceLists();
trackShopPage();
initInteractions();
initHomeScreen();
initTtiNavigation();
initPartnerAd();
initAdSlotTracking();
if (document.querySelector('[data-cohort]')) import('./tti-client.js').then((m) => m.mountTti()).catch(() => {});
const tojeong = document.getElementById('tojeong-tool');
if (tojeong) import('./tojeong-client.js').then((m) => m.mountTojeong(tojeong)).catch(() => {
  const error = document.getElementById('tj-error');
  error.hidden = false;
  error.textContent = tr("토정비결 계산기를 불러오지 못했습니다. 새로고침해 주세요.", "Could not load the Tojeong calculator. Please refresh the page.");
});

// 수동 광고 단위(ADSENSE_SLOT_*)가 있으면 채운다
document.querySelectorAll('ins.adsbygoogle:not([data-adsbygoogle-status])').forEach(() => {
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) { /* 광고 차단 등 */ }
});

const tool = document.getElementById('tool');
if (tool) {
  const restoreRelated = initRelatedReturn();
  import('./tool.js').then((m) => m.mount(tool)).then(restoreRelated).catch((e) => {
    console.error(e);
    const status = tool.querySelector('[data-tool-loading]') || document.getElementById('result');
    if (status) status.textContent = tr('계산기를 불러오지 못했습니다. 새로고침해 주세요.', 'Could not load the calculator. Please refresh the page.');
  });
}

if (document.documentElement.lang === 'ko' && document.body.hasAttribute('data-paid-readings') &&
    document.querySelector('.rd-sample, [data-after-purchase], #tool[data-tool="month"]')) {
  import('./buyer-tools.js').then(m => m.initBuyerTools()).catch(() => {});
}

if (document.querySelector('[data-handoff="receive"]')) {
  import('./handoff.js').then(m => m.handoffPanel()).catch(() => {});
}
