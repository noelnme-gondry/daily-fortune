import { track } from './analytics.js';

export function mountReadingCatalog(store) {
  const nav = store.querySelector('.print-index');
  const entries = [...nav.querySelectorAll('a')].map(link => ({ link, article: document.getElementById(link.hash.slice(1)) }));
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
    const bounds = nav.getBoundingClientRect();
    if (rect.right > bounds.right || rect.left < bounds.left) {
      nav.scrollLeft += rect.left - bounds.left - (bounds.width - rect.width) / 2;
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
