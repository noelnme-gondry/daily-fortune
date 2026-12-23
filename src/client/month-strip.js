import { tr } from '../i18n/runtime.js';
import { esc } from '../site/util.js';

// All clients keep the full 0–100 scale and identify a month by its calendar number.
export function monthStrip(rows, initial, select, title = tr('월별 총운', 'Monthly outlook')) {
  const root = document.createElement('div');
  root.className = 'month-strip';
  root.innerHTML = `<div class="strip-caption"><b>${esc(title)}</b><small>${tr('양력 · 100점 기준','Solar · out of 100')}</small></div>
    <div class="strip-bars">${rows.map(({m,score}) => `<button type="button" data-month="${m}" aria-label="${tr(m+'월 '+score+'점','Month '+m+', '+score+' points')}"><strong>${score}</strong><i style="--score:${score}"></i><span>${m}</span></button>`).join('')}</div>
    <div class="strip-controls"><button type="button" data-step="-1" aria-label="${tr('이전 달','Previous month')}">←</button>
    <output></output><button type="button" data-step="1" aria-label="${tr('다음 달','Next month')}">→</button></div>`;
  let active;
  const paint = month => {
    active = month;
    for (const b of root.querySelectorAll('[data-month]')) b.setAttribute('aria-pressed', String(+b.dataset.month === active));
    root.querySelector('output').textContent = tr(active+'월 · '+rows[active-1].score+'점','Month '+active+' · '+rows[active-1].score);
  };
  paint(initial);
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    paint(+button.dataset.month || (active + Number(button.dataset.step) + 11) % 12 + 1);
    select(active);
  });
  return root;
}
