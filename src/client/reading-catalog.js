import { track } from './analytics.js';

export function mountReadingCatalog(store) {
  const nav = store.querySelector('.print-index');
  const topics = nav.querySelector('#print-topics');
  const [previous, next] = nav.querySelectorAll('button');
  const entries = [...nav.querySelectorAll('a')].map(link => ({ link, article: document.getElementById(link.hash.slice(1)) }));
  function syncArrows() {
    previous.disabled = topics.scrollLeft <= 1;
    next.disabled = topics.scrollLeft + topics.clientWidth >= topics.scrollWidth - 1;
  }
  function fit() {
    const gap = parseFloat(window.getComputedStyle(topics).columnGap);
    const width = entries.reduce((sum, { link }) => sum + link.getBoundingClientRect().width, 0) + (entries.length - 1) * gap;
    previous.hidden = next.hidden = width <= nav.clientWidth + 1;
    syncArrows();
  }
  previous.addEventListener('click', () => { topics.scrollLeft -= topics.clientWidth * .8; });
  next.addEventListener('click', () => { topics.scrollLeft += topics.clientWidth * .8; });
  topics.addEventListener('scroll', syncArrows, { passive: true });
  new window.ResizeObserver(fit).observe(nav);
  document.fonts.ready.then(fit);
  fit();
  let active, scheduled = false;
  function update() {
    scheduled = false;
    const top = nav.getBoundingClientRect().bottom + window.innerHeight * 0.23;
    const current = entries.findLast(({ article }) => article.getBoundingClientRect().top <= top) || entries[0];
    if (active === current.link) return;
    active?.removeAttribute('aria-current');
    active = current.link;
    active.setAttribute('aria-current', 'location');
    // 가로 목록만 움직인다. 읽고 있는 본문의 스크롤과 초점은 건드리지 않는다.
    const rect = active.getBoundingClientRect();
    const bounds = topics.getBoundingClientRect();
    if (rect.right > bounds.right || rect.left < bounds.left) {
      topics.scrollLeft += rect.left - bounds.left - (bounds.width - rect.width) / 2;
    }
  }
  function schedule() {
    if (!scheduled) requestAnimationFrame(update);
    scheduled = true;
  }
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  window.addEventListener('pageshow', schedule);
  store.addEventListener('click', event => {
    const trigger = event.target.closest('.print-cta [data-dialog]');
    if (trigger) track('product_sample_read', {
      product_id: trigger.closest('[data-commerce-item]').dataset.commerceItem, sample_reading: 'catalog',
    });
  });
  update();
}
