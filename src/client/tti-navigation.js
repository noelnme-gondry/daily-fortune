import { initPageShare } from './share.js';
import { refreshReader } from './profile-navigation.js';
import { initMyod } from './myod.js';
import { initAdSlotTracking } from './partner-ad.js';
import { updateLanguageLinks } from './language.js';
import { initCommerceLists } from './purchase-analytics.js';
import { observeView } from './view-tracking.js';
import { watchHomeScreenReading } from './home-screen.js';
import { watchBookPopup } from './book-popup.js';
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
  if (!nav) return;
  const choices = [...document.querySelectorAll('[data-zodiac-area]')];
  const chosen = choices.find(link => link.hash === location.hash)
    || choices.find(link => link.dataset.zodiacArea === nav.dataset.defaultArea);
  if (!chosen) return;
  const key = chosen.dataset.zodiacArea;
  for (const link of nav.querySelectorAll('[data-zodiac-handoff]')) {
    const url = new URL(link.href);
    url.searchParams.set('zodiac_area', key);
    if (link.dataset.readingTarget === 'area') {
      link.textContent = chosen.dataset.personalLabel;
      url.hash = 'reading-' + key;
    }
    link.href = url.href;
    link.dataset.zodiacHandoff = key;
  }
}

let pending;
export function initTtiNavigation() {
  // Older shared links opened the zodiac list inside the personal reading.
  if (location.hash === '#zodiac-preview' && /^\/(en\/)?tomorrow\/$/.test(location.pathname)) {
    location.replace(location.pathname.replace('tomorrow/', 'tti/tomorrow/') + location.search);
    return;
  }
  if (!document.querySelector('.tti-nav')) return;
  let renderedPage = location.pathname + location.search;
  syncPersonalArea();
  observePersonalLinks();
  watchHomeScreenReading('zodiac_daily', document.querySelector('[data-zodiac-read-end]'));
  async function navigate(url, push) {
    pending?.abort();
    const controller = new AbortController(); pending = controller;
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error('페이지를 불러올 수 없습니다.');
      const next = new DOMParser().parseFromString(await response.text(), 'text/html');
      const content = next.querySelector('[data-tti-content]');
      if (!content) throw new Error('띠별 운세 페이지가 아닙니다.');
      if (controller.signal.aborted) return;
      document.querySelector('[data-tti-content]').replaceWith(content);
      document.querySelector('.search-supplement')?.remove();
      const supplement = next.querySelector('.search-supplement');
      if (supplement) document.querySelector('[data-tti-content]').after(supplement);
      document.querySelector('.crumbs')?.replaceWith(next.querySelector('.crumbs'));
      const share = next.querySelector('[data-share-page]');
      if (share) { document.querySelector('[data-share-page]')?.replaceWith(share); initPageShare(); }
      document.title = next.title;
      for (const selector of ['link[rel="canonical"]', 'link[rel="alternate"][hreflang]', 'meta[name="description"]', 'meta[property^="og:"]', 'meta[name^="twitter:"]', 'script[type="application/ld+json"]']) {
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
      const h1 = content.querySelector('h1');
      if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
    } catch (error) {
      if (error.name !== 'AbortError') location.assign(url);
    }
  }
  document.addEventListener('click', (event) => {
    const a = event.target.closest('.tti-nav a');
    if (!a || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); navigate(a.href, true);
  });
  window.addEventListener('popstate', () => {
    if (location.pathname + location.search !== renderedPage) navigate(location.href, false);
  });
  window.addEventListener('hashchange', () => {
    if (location.pathname + location.search !== renderedPage) return;
    syncPersonalArea();
    observePersonalLinks();
  });
}
