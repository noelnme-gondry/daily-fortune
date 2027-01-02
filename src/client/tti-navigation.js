import { initPageShare } from './share.js';
import { refreshReader } from './profile-navigation.js';
import { initMyod } from './myod.js';
import { initAdSlotTracking } from './partner-ad.js';
import { updateLanguageLinks } from './language.js';
import { initCommerceLists } from './purchase-analytics.js';
import { observeView } from './view-tracking.js';
import { watchHomeScreenReading } from './home-screen.js';
import { watchBookPopup } from './book-popup.js';
import { addDays, isoDate, todayKST } from '../engine/core.js';
import { tr } from '../i18n/runtime.js';
const viewed = new Set();
let stopViews = [];
function observePersonalLinks() {
  stopViews.forEach(stop => stop?.());
  stopViews = Array.from(document.querySelectorAll('[data-zodiac-handoff]'), link => {
    const area = link.dataset.zodiacHandoff, date = link.dataset.readingDateIso;
    const target = link.dataset.readingTarget;
    return observeView(link, 'zodiac_personal_offer_view', viewed, { area, reading_date: date, reading_target: target, tool: link.dataset.readingPeriod }, [location.pathname, area, date, target].join(':'));
  });
}
function syncPersonalArea() {
  const nav = document.querySelector('.tti-personal-next');
  if (!nav || nav.hasAttribute('inert')) return;
  const choices = [...document.querySelectorAll('[data-zodiac-area]')];
  const explicit = choices.find(link => link.hash === location.hash);
  const chosen = explicit || choices.find(link => link.dataset.zodiacArea === nav.dataset.defaultArea);
  if (!chosen) return;
  // 분야를 고른 뒤에는 같은 버튼 묶음을 해당 해설 다음에 둔다.
  const anchor = explicit ? document.getElementById(explicit.hash.slice(1))?.closest('.tti-daily-field')
    : document.querySelector('.tti-story');
  if (anchor && anchor.nextElementSibling !== nav) anchor.after(nav);
  const key = chosen.dataset.zodiacArea;
  const area = nav.querySelector('[data-reading-target="area"]');
  const overview = nav.querySelector('[data-reading-target="overview"]');
  if (area && overview) {
    const primary = explicit ? area : overview;
    const secondary = explicit ? overview : area;
    if (nav.firstElementChild !== primary) nav.insertBefore(primary, secondary);
    primary.classList.replace('sbtn', 'btn');
    secondary.classList.replace('btn', 'sbtn');
  }
  for (const link of nav.querySelectorAll('[data-zodiac-handoff]')) {
    const url = new URL(link.href);
    url.searchParams.set('zodiac_area', key);
    if (link.dataset.readingTarget === 'area') {
      link.textContent = chosen.dataset.personalLabel + (explicit ? tr(' · 무료', ' · Free') : '');
      url.hash = 'reading-' + key;
    }
    link.href = url.href;
    link.dataset.zodiacHandoff = key;
  }
}

function relativeDate(path) {
  const today = todayKST();
  return isoDate(path.includes('/tomorrow/') ? addDays(today, 1) : today);
}

function focusAfterRefresh(content) {
  const active = document.activeElement;
  if (!content.contains(active)) return null;
  if (active.dataset.zodiacArea) return `[data-zodiac-area="${active.dataset.zodiacArea}"]`;
  if (active.dataset.readingTarget) return `[data-reading-target="${active.dataset.readingTarget}"]`;
  if (active.closest('.sign-grid, .tti-row')) {
    const group = active.closest('.sign-grid') ? '.sign-grid' : '.tti-row';
    return `${group} a[href="${active.getAttribute('href')}"]`;
  }
  return active.id ? '#' + window.CSS.escape(active.id) : 'h1';
}

export function initTtiNavigation() {
  // Older shared links opened the zodiac list inside the personal reading.
  if (location.hash === '#zodiac-preview' && /^\/(en\/)?tomorrow\/$/.test(location.pathname)) {
    location.replace(location.pathname.replace('tomorrow/', 'tti/tomorrow/') + location.search);
    return;
  }
  const menu = document.querySelector('.tti-nav');
  if (!menu) return;
  // 띠별 메뉴는 부분 이동 때도 같은 요소다. 글꼴이나 화면 폭이 바뀌면 선택만 다시 확인한다.
  function revealCurrent() {
    if (document.documentElement.dataset.design !== 'B') return;
    const link = menu.querySelector('[aria-current]');
    if (!link) { menu.scrollLeft = 0; return; }
    const { offsetLeft, offsetWidth } = link;
    if (offsetLeft < menu.scrollLeft || offsetLeft + offsetWidth > menu.scrollLeft + menu.clientWidth) {
      menu.scrollLeft = offsetLeft + (offsetWidth - menu.clientWidth) / 2;
    }
  }
  if (globalThis.ResizeObserver) new globalThis.ResizeObserver(revealCurrent).observe(menu);
  document.fonts?.ready.then(revealCurrent);
  revealCurrent();
  let renderedPage = location.pathname + location.search;
  let pending, restore;
  syncPersonalArea();
  observePersonalLinks();
  watchHomeScreenReading('zodiac_daily', document.querySelector('[data-zodiac-read-end]'));
  async function navigate(url, push, refresh = false) {
    pending?.abort();
    const controller = new AbortController(); pending = controller;
    try {
      const signal = refresh ? AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) : controller.signal;
      const response = await fetch(url, { signal, cache: 'no-store' });
      if (!response.ok) throw new Error('페이지를 불러올 수 없습니다.');
      const next = new DOMParser().parseFromString(await response.text(), 'text/html');
      const content = next.querySelector('[data-tti-content]');
      const path = new URL(url, location.origin).pathname;
      if (!content || !next.querySelector('.tti-nav') || next.body.dataset.page !== path) throw new Error('띠별 운세 페이지가 아닙니다.');
      if (refresh && content.dataset.ttiDate !== relativeDate(path)) throw new Error('기준 날짜가 다릅니다.');
      if (controller.signal.aborted) return;
      const oldContent = document.querySelector('[data-tti-content]');
      if (refresh && !document.activeElement.closest('[data-tti-warning]') && document.activeElement !== document.body) {
        restore = focusAfterRefresh(oldContent);
      }
      oldContent.replaceWith(content);
      document.querySelector('.search-supplement')?.remove();
      const supplement = next.querySelector('.search-supplement');
      if (supplement) document.querySelector('[data-tti-content]').after(supplement);
      document.querySelector('.crumbs')?.replaceWith(next.querySelector('.crumbs'));
      const share = next.querySelector('[data-share-page]');
      if (share) { document.querySelector('[data-share-page]')?.replaceWith(share); initPageShare(); }
      document.title = next.title;
      for (const selector of ['link[rel="canonical"]', 'link[rel="alternate"][hreflang]', 'meta[name="description"]', 'meta[property^="og:"]', 'meta[property^="article:"]', 'meta[name^="twitter:"]', 'script[type="application/ld+json"]']) {
        const old = [...document.head.querySelectorAll(selector)];
        const replacement = [...next.head.querySelectorAll(selector)];
        old.forEach((n) => n.remove()); replacement.forEach((n) => document.head.append(n));
      }
      const nav = document.querySelector('.tti-nav'), newNav = next.querySelector('.tti-nav');
      const active = newNav.querySelector('[aria-current]');
      const activeHref = active?.getAttribute('href');
      if ([...nav.querySelectorAll('a')].map((a) => a.getAttribute('href')).join() !== [...newNav.querySelectorAll('a')].map((a) => a.getAttribute('href')).join()) nav.replaceChildren(...newNav.childNodes);
      document.querySelectorAll('.tti-nav a').forEach((a) => {
        const chosen = a.getAttribute('href') === activeHref;
        if (chosen) a.setAttribute('aria-current', active.getAttribute('aria-current')); else a.removeAttribute('aria-current');
      });
      revealCurrent();
      // 띠별 부분 이동도 전체 페이지를 열었을 때와 같은 빠른 메뉴 위치를 표시한다.
      for (const selector of ['.m-bottom', '.m-top']) {
        const current = next.querySelector(selector + ' [aria-current]');
        for (const link of document.querySelectorAll(selector + ' a')) {
          if (current && link.getAttribute('href') === current.getAttribute('href')) {
            link.setAttribute('aria-current', current.getAttribute('aria-current'));
          } else link.removeAttribute('aria-current');
        }
      }
      document.body.dataset.page = new URL(url, location.origin).pathname;
      if (push) history.pushState(null, '', url);
      renderedPage = location.pathname + location.search;
      updateLanguageLinks();
      initMyod();
      refreshReader();
      syncPersonalArea();
      observePersonalLinks();
      watchHomeScreenReading('zodiac_daily', content.querySelector('[data-zodiac-read-end]'));
      watchBookPopup();
      initAdSlotTracking();
      initCommerceLists();
      if (content.querySelector('[data-cohort]')) import('./tti-client.js').then((m) => m.mountTti()).catch(() => {});
      if (!refresh || restore) {
        const target = (refresh && content.querySelector(restore)) || content.querySelector('h1');
        if (target) {
          if (target.tabIndex < 0) target.tabIndex = -1;
          target.focus({ preventScroll: true });
          if (refresh) target.scrollIntoView({ block: target.dataset.readingTarget ? 'center' : 'nearest', behavior: 'instant' });
        }
      }
      restore = null;
    } catch (error) {
      if (controller.signal.aborted) return;
      if (!refresh) { location.assign(url); return; }
      const warning = document.querySelector('[data-tti-warning]');
      if (!warning) return;
      const date = document.querySelector('[data-tti-content]').dataset.ttiDate;
      const message = document.createElement('p');
      message.id = 'tti-update-error';
      const stamp = document.createElement('time');
      stamp.dateTime = stamp.textContent = date;
      message.append(tr('새 운세를 불러오지 못했어요. 지금 보이는 풀이는 ', 'Could not refresh. The reading on screen is for '),
        stamp, tr(' 기준입니다.', '.'));
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'sbtn';
      retry.setAttribute('aria-describedby', message.id);
      retry.textContent = tr('다시 시도', 'Try again');
      retry.addEventListener('click', () => refreshDate(true));
      warning.replaceChildren(message, retry);
      if (document.activeElement === warning) {
        retry.focus({ preventScroll: true });
        warning.scrollIntoView({ block: 'center', behavior: 'instant' });
      }
    } finally {
      if (pending === controller) pending = null;
    }
  }
  function refreshDate(retry = false) {
    const content = document.querySelector('[data-tti-content]');
    const date = content.dataset.ttiDate;
    if (pending || !date || document.visibilityState !== 'visible' || renderedPage !== location.pathname + location.search ||
        date === relativeDate(location.pathname)) return;
    let warning = content.querySelector('[data-tti-warning]');
    if (warning && !retry) return;
    const nav = content.querySelector('.tti-personal-next');
    const moveFocus = retry || nav?.contains(document.activeElement);
    if (!warning) {
      restore = focusAfterRefresh(content);
      stopViews.forEach(stop => stop?.());
      if (nav) {
        nav.inert = true;
        nav.querySelectorAll('a').forEach(link => link.removeAttribute('href'));
      }
      warning = document.createElement('div');
      warning.className = 'card box';
      warning.dataset.ttiWarning = '';
      warning.tabIndex = -1;
      warning.setAttribute('role', 'alert');
      if (nav) nav.before(warning);
      else content.prepend(warning);
    }
    warning.textContent = tr('새 날짜의 운세를 불러오고 있어요.', 'Refreshing the reading for the new date…');
    // 비활성화할 연결 버튼에서만 초점을 옮긴다. 기다리는 동안 다른 곳으로 이동하면 그대로 둔다.
    if (moveFocus) {
      warning.focus({ preventScroll: true });
      warning.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    navigate(location.href, false, true);
  }
  document.addEventListener('visibilitychange', () => refreshDate(), true);
  // 뒤로 가기에서 브라우저가 select 값을 복원한 뒤 그림과 풀이도 다시 맞춘다.
  const restorePair = () => requestAnimationFrame(() => {
    document.querySelector('[data-sign-match]')?.dispatchEvent(new window.Event('restore-zodiac-pair'));
  });
  window.addEventListener('pageshow', event => {
    refreshDate();
    restorePair();
    if (event.persisted) document.querySelector('[data-cohort]')?.dispatchEvent(new window.Event('restore-zodiac-month'));
  });
  window.addEventListener('focus', () => refreshDate());
  refreshDate();
  document.addEventListener('click', (event) => {
    const a = event.target.closest('.tti-nav a');
    if (!a || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); navigate(a.href, true);
  });
  window.addEventListener('popstate', () => {
    if (location.pathname + location.search !== renderedPage) navigate(location.href, false);
    else restorePair();
  });
  const syncHandoff = () => {
    if (location.pathname + location.search !== renderedPage || document.querySelector('[data-tti-warning]')) return;
    syncPersonalArea();
    observePersonalLinks();
  };
  window.addEventListener('hashchange', syncHandoff);
  document.addEventListener('restore-zodiac-day', syncHandoff);
}
