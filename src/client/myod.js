import { LAST_SIGN_KEY, myodEnabled } from '../domain/design-experiment.js';
import { compactHome } from './myod-home.js';
import { ANIMAL_SLUG } from '../engine/core.js';
import { tr } from '../i18n/runtime.js';
import { animalName } from '../i18n/terms.js';
import { esc } from '../site/util.js';

const hat = slug => `<img alt="" src="/myod/zodiac/${slug}.webp" width="64" height="64">`;
const signName = i => tr(animalName(i) + '띠', animalName(i));

// The explanation and score come from the already localized, server-rendered pair table.
function initMatch(root) {
  const choices = ANIMAL_SLUG.map((slug,i) => `<option value="${slug}">${signName(i)}</option>`).join('');
  root.innerHTML = `<div class="m-pair">${[tr('내 띠','My sign'),tr('상대 띠','Other sign')].map(name =>
    `<label><span></span>${name}<select class="input">${choices}</select></label>`).join('')}</div><div class="m-match" aria-live="polite"></div>`;
  const [a,b] = root.querySelectorAll('select');
  let previous;
  try { previous = sessionStorage.getItem(LAST_SIGN_KEY); } catch { /* optional */ }
  a.value = ANIMAL_SLUG.includes(previous) ? previous : ANIMAL_SLUG[0];
  b.selectedIndex = (a.selectedIndex + 1) % ANIMAL_SLUG.length;
  function show() {
    for (const select of [a,b]) select.parentElement.querySelector('span').innerHTML = hat(select.value);
    const row = document.getElementById('tti-' + a.value)?.querySelectorAll('tbody tr')[b.selectedIndex];
    if (!row) return;
    const [,rel,score,reading] = row.cells;
    const relation = rel.textContent === tr('없음','None') ? '' : esc(rel.textContent) + ' · ';
    root.querySelector('.m-match').innerHTML = `<b>${signName(a.selectedIndex)} × ${signName(b.selectedIndex)} · ${esc(score.textContent)}${tr('점',' pts')}</b>
      <p>${relation}${esc(reading.textContent)}</p>`;
  }
  root.addEventListener('change', show);
  show();
}

export function initMyod() {
  if (!myodEnabled()) {
    document.querySelectorAll('.myod-only').forEach(node => node.remove());
    return;
  }
  document.querySelectorAll('a[href$="#today-birth-time-comparison"]').forEach(link => link.closest('p')?.remove());
  document.querySelector('[aria-labelledby="today-birth-time-comparison"]')?.remove();
  const profile = document.querySelector('.profiles-tab');
  if (profile) profile.textContent = tr('마이페이지', 'My page');
  const coach = document.querySelector('[data-profile-coach] p');
  if (coach) coach.textContent = tr('마이페이지에서 저장한 사람을 고르거나 수정하고 구매한 운세도 볼 수 있어요.', 'Open My page to edit people and find your purchased reports.');
  document.querySelectorAll('.site-menu a[href$="/shop/orders/"], .site-foot a[href$="/shop/orders/"]').forEach(link => (link.closest('li') || link).remove());
  if (document.querySelector('[data-fortune-product], .fortune-shop .shop-hero')) {
    document.querySelector('.fortune-shop .shop-nav')?.remove();
    document.querySelector('[data-fortune-product="bundle"] .shop-order-summary')?.remove();
  }
  const sample = document.querySelector('.home-reading:not(.m-sample)');
  if (sample) compactHome(sample);
  // Use the existing product link so the catalog and artwork share a single destination.
  for (const card of document.querySelectorAll('.fortune-shop .fortune-product')) {
    const link = card.querySelector('[data-commerce-select]');
    if (!link || card.parentElement.querySelector('.m-product[data-commerce-item="'+card.dataset.commerceItem+'"]')) continue;
    const photo = document.createElement('a');
    photo.className = 'm-tile';
    photo.href = link.href;
    photo.dataset.commerceSelect = '';
    photo.textContent = card.querySelector('h3').textContent + ' ↗';
    const parent = card.closest('.fortune-products');
    const wrapper = document.createElement('div');
    wrapper.dataset.commerceItem = card.dataset.commerceItem;
    wrapper.dataset.commerceList = card.dataset.commerceList;
    wrapper.className = 'm-product';
    parent.insertBefore(wrapper, parent.querySelector('.fortune-product'));
    wrapper.append(photo);
  }
  const sign = document.querySelector('.m-daily')?.dataset.sign;
  if (sign) {
    try { sessionStorage.setItem(LAST_SIGN_KEY, sign); } catch { /* optional */ }
  }
  const pair = document.querySelector('[data-sign-match]');
  if (pair) initMatch(pair);
  const board = document.querySelector('[data-pillar-board]');
  if (board) import('./myod-pillars.js').then(m => m.mountBoard(board)).catch(() => {
    // The full ranking stays readable when a chunk cannot load.
    board.replaceChildren();
  });
}
