import { track } from './analytics.js';

export function wireProductSamples(product) {
  const box = product.querySelector('[data-product-samples]');
  if (!box) return;
  const select = box.querySelector('[data-sample-choice]');
  const pages = [...box.querySelectorAll('[data-sample-passage]')];
  const choose = () => {
    for (const page of pages) page.hidden = page.dataset.samplePassage !== select.value;
  };
  const log = () => track('product_sample_view', { product_id: product.dataset.fortuneProduct, sample_reading: select.value });
  const followLink = () => {
    const key = location.hash.replace(/^#sample-/, '');
    if (!location.hash.startsWith('#sample-') || !pages.some(p => p.dataset.samplePassage === key)) return;
    select.value = key;
    choose();
    box.open = true;
    box.closest('.shop-samples').scrollIntoView({ block: 'start' });
  };
  select.addEventListener('change', () => { choose(); log(); });
  box.addEventListener('toggle', () => { if (box.open) log(); });
  box.querySelector('[data-close-sample]').addEventListener('click', () => {
    box.open = false;
    box.querySelector('summary').focus();
  });
  product.querySelector('[data-start-purchase]').addEventListener('click', () => {
    box.open = false;
    product.querySelector('#report-start').focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', followLink);
  followLink();
}
