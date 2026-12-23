import { track } from './analytics.js';

// 주소에는 분야 이름만 남긴다. 인물 입력은 기존 탭 세션을 통해 이어 쓴다.
export function syncReadingNavigation(root, hash = location.hash, focus = false) {
  const target = /^#(?:reading-(?:summary|[a-z]+)|detail-\d{4}-\d{2}-\d{2}-[a-z]+)$/.test(hash) && root.querySelector(hash);
  if (target && target.id.startsWith('detail-')) {
    if (focus) { target.open = true; target.focus({ preventScroll: true }); target.scrollIntoView({ block: 'start' }); }
    return;
  }
  const nextHash = target ? hash : '#reading-summary';
  root.querySelectorAll('[data-period-link]').forEach(link => {
    const url = new URL(link.href);
    link.setAttribute('href', `${url.pathname}${url.search}${nextHash}`);
  });
  root.querySelectorAll('[data-reading-area]').forEach(link => {
    if (link.getAttribute('href') === nextHash) {
      link.setAttribute('aria-current', 'location');
      const nav = link.closest('.reading-area-nav');
      if (nav) nav.scrollLeft = Math.max(0, link.offsetLeft - (nav.clientWidth - link.offsetWidth) / 2);
    } else link.removeAttribute('aria-current');
  });
  const cards = [...root.querySelectorAll('.seven-readings > .daily-cat')];
  if (cards.length) {
    const current = cards.includes(target) ? target : cards.find(card => card.id === 'reading-' + root.querySelector('[data-reading-end="month"]')?.dataset.readingOffer) || cards.find(card=>card.id === 'reading-'+card.parentElement.dataset.initial) || cards[0];
    for (const card of cards) card.hidden = card !== current;
    for (const link of root.querySelectorAll('.seven-picks a')) {
      if (link.hash === '#' + current.id) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
  }
  if (focus && target) {
    if (target.matches('details')) target.open = true;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'start' });
  }
}
export function wireReadingNavigation(root, onSelect) {
  const navigate = hash => {
    syncReadingNavigation(root, hash, true);
    onSelect?.(hash.replace(/^#reading-/, ''));
  };
  root.addEventListener('click', event => {
    const link = event.target.closest('.area-switch a');
    if (link) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      track('reading_area_select', { area: link.hash.split('-').at(-1), tool: root.closest('[data-tool]')?.dataset.tool });
      if (location.hash !== link.hash) window.history.pushState(null, '', link.hash);
      navigate(link.getAttribute('href'));
    }
  });
  window.addEventListener('hashchange', () => navigate(location.hash));
}
