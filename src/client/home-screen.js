import { tr } from '../i18n/runtime.js';
import { track } from './analytics.js';
import { observeVisible } from './view-tracking.js';

const cooldownKey = 'myod:home-screen-offer-at';
const cooldown = 14 * 24 * 60 * 60 * 1000;
const protectedContent = '[data-zodiac-handoff], [data-save-result], [data-edit-profile], [data-commerce-select], .seven-readings, [data-partner-ad-config], ins.adsbygoogle';
const allowedToOffer = () => {
  try {
    const previous = Number(localStorage.getItem(cooldownKey));
    return !previous || Date.now() - previous >= cooldown;
  } catch { return false; }
};

let watchReading;
export function watchHomeScreenReading(surface, target) {
  watchReading?.(surface, target);
}

export function initHomeScreen() {
  const card = document.querySelector('[data-home-screen-offer]');
  if (!card) return;
  const primary = card.querySelector('[data-home-screen-primary]');
  const dismiss = card.querySelector('[data-home-screen-dismiss]');
  const menu = document.querySelector('[data-home-screen-menu]');
  const standalone = window.matchMedia('(display-mode: standalone)');
  const inApp = /FBAN|FBAV|Instagram|KAKAOTALK|NAVER|Line\/|GSA\/|TikTok|; wv\)|WebView/i.test(navigator.userAgent);
  const ios = !inApp && (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  const iosGuide = ios && (/CriOS\//.test(navigator.userAgent) || (/Version\//.test(navigator.userAgent) && /Safari\//.test(navigator.userAgent) && !/EdgiOS|FxiOS|OPiOS/.test(navigator.userAgent)));
  const chromeGuide = !ios && !inApp && /Chrome\//.test(navigator.userAgent) && !/Edg|OPR|SamsungBrowser/.test(navigator.userAgent);
  const mobile = /Android/i.test(navigator.userAgent);
  const isStandalone = () => standalone.matches || navigator.standalone === true;
  const emit = (name, values) => track(name, { ...values, page_location: location.origin + location.pathname, page_path: location.pathname });
  const params = (surface, method) => ({ install_surface: surface, install_method: method });

  let nativePrompt, installOrigin, installed = false, launchTracked = false;
  let stopReading, stopExposure, reading, offer, offered = false, frame = 0;
  let canWrite = false;

  // 저장이 막힌 환경에서도 공용 메뉴의 수동 안내는 사용할 수 있다.
  if (!inApp && allowedToOffer()) {
    const probe = cooldownKey + ':probe';
    try { localStorage.setItem(probe, '1'); localStorage.removeItem(probe); canWrite = true; } catch { /* 저장 제한 */ }
  }

  const method = () => nativePrompt ? 'native_prompt' : iosGuide ? 'manual_ios' : chromeGuide ? 'browser_menu' : null;
  const syncButtons = () => {
    const choice = method();
    menu.hidden = !choice || isStandalone() || installed;
    primary.textContent = choice === 'manual_ios'
      ? tr('추가 방법 보기', 'See how to add')
      : mobile ? tr('홈 화면에 추가', 'Add to home screen') : tr('앱으로 추가', 'Install app');
    for (const button of [menu, primary]) {
      button.setAttribute('aria-haspopup', 'dialog');
      if (choice === 'manual_ios' || choice === 'browser_menu') {
        button.dataset.dialog = 'home-screen-help';
        button.setAttribute('aria-controls', 'home-screen-help');
      } else {
        delete button.dataset.dialog;
        button.removeAttribute('aria-controls');
      }
    }
  };

  function closeOffer() {
    stopExposure?.();
    stopExposure = undefined;
    offer = undefined;
    card.hidden = true;
    document.documentElement.style.removeProperty('--home-screen-inset');
  }

  function overlapsControls(box) {
    if (card.contains(document.activeElement)) return false;
    return Array.from(document.querySelectorAll(protectedContent)).some(node => {
      const control = node.getBoundingClientRect();
      return control.width > 0 && control.height > 0 && control.bottom > box.top &&
        control.top < box.bottom && control.right > box.left && control.left < box.right;
    });
  }

  function updateOffer() {
    frame = 0;
    if (!reading?.target.isConnected || isStandalone() || installed) {
      if (offer) closeOffer();
      return;
    }
    const choice = method();
    if (!offer) {
      if (offered || !canWrite || !allowedToOffer() || !['native_prompt', 'manual_ios'].includes(choice)) return;
      offer = { ...params(reading.surface, choice), exposed: false };
      card.dataset.suspended = '';
      card.hidden = false;
    }
    const box = card.getBoundingClientRect();
    const inForm = document.activeElement?.matches('input, textarea, select, [contenteditable="true"]');
    const overlay = document.querySelector('dialog[open], .profile-coach:not([hidden]), .book-mini:not([hidden])');
    if (!overlay) card.toggleAttribute('data-suspended', inForm || box.height > window.innerHeight * 0.5 || overlapsControls(box));
    if (overlay || card.hasAttribute('data-suspended')) {
      stopExposure?.();
      stopExposure = undefined;
      return;
    }
    document.documentElement.style.setProperty('--home-screen-inset', Math.ceil(window.innerHeight - box.top + 12) + 'px');
    if (!offer.exposed && !stopExposure) stopExposure = observeVisible(card, () => {
      if (!allowedToOffer()) { closeOffer(); return true; }
      try { localStorage.setItem(cooldownKey, String(Date.now())); } catch {
        closeOffer();
        return true;
      }
      offer.exposed = offered = true;
      emit('web_app_offer_view', params(offer.install_surface, offer.install_method));
      return true;
    });
  }

  function scheduleOffer() {
    if (!frame && (reading || offer)) frame = window.requestAnimationFrame(updateOffer);
  }

  watchReading = (surface, target) => {
    stopReading?.();
    reading = undefined;
    if (offer) closeOffer();
    if (target && canWrite && !offered && !isStandalone()) stopReading = observeVisible(target, () => {
      reading = { surface, target };
      scheduleOffer();
      return true;
    });
  };

  async function activate(event, surface) {
    const choice = method();
    if (!choice) return;
    const context = params(surface, choice);
    if (choice !== 'native_prompt') {
      document.querySelector('[data-home-screen-ios]').hidden = choice !== 'manual_ios';
      document.querySelector('[data-home-screen-chrome]').hidden = choice !== 'browser_menu';
      document.querySelector('[data-home-screen-android]').hidden = !mobile;
      document.querySelector('[data-home-screen-desktop]').hidden = mobile;
      emit('web_app_offer_action', { ...context, install_action: 'instructions_click' });
      return;
    }
    // 설치 응답 직후 메뉴가 수동 안내로 전환돼도 이번 클릭은 설치에만 사용한다.
    event.stopPropagation();
    const prompt = nativePrompt;
    nativePrompt = undefined;
    installOrigin = context;
    primary.disabled = menu.disabled = true;
    emit('web_app_offer_action', { ...context, install_action: 'install_click' });
    try {
      const { outcome } = await prompt.prompt();
      if (outcome === 'accepted' || outcome === 'dismissed') {
        emit('web_app_prompt_response', { ...context, install_outcome: outcome });
      }
      if (outcome !== 'accepted' && installOrigin === context) installOrigin = undefined;
    } catch {
      if (installOrigin === context) installOrigin = undefined;
    } finally {
      closeOffer();
      primary.disabled = menu.disabled = false;
      syncButtons();
    }
  }

  function reportLaunch() {
    if (!launchTracked && isStandalone() && document.visibilityState === 'visible') {
      launchTracked = emit('web_app_open', { web_app_display_mode: 'standalone' });
    }
  }

  primary.addEventListener('click', event => { if (offer) activate(event, offer.install_surface); });
  menu.addEventListener('click', event => activate(event, 'menu'));
  dismiss.addEventListener('click', () => {
    if (!offer) return;
    emit('web_app_offer_action', { ...params(offer.install_surface, offer.install_method), install_action: 'dismiss' });
    offered = true;
    closeOffer();
  });
  window.addEventListener('beforeinstallprompt', event => {
    if (inApp || isStandalone() || installed) return;
    event.preventDefault();
    nativePrompt = event;
    syncButtons();
    scheduleOffer();
  });
  window.addEventListener('appinstalled', () => {
    if (installed) return;
    installed = true;
    nativePrompt = undefined;
    closeOffer();
    syncButtons();
    emit('web_app_install_confirmed', installOrigin || params('unknown', 'browser_menu'));
  });
  standalone.addEventListener('change', () => {
    syncButtons();
    scheduleOffer();
  });
  document.addEventListener('visibilitychange', reportLaunch);
  document.addEventListener('focusin', scheduleOffer);
  document.addEventListener('focusout', scheduleOffer);
  window.addEventListener('scroll', scheduleOffer, { passive: true });
  window.addEventListener('resize', scheduleOffer);
  new window.MutationObserver(scheduleOffer).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  syncButtons();
  reportLaunch();
}
