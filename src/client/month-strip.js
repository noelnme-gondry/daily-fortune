import { tr } from '../i18n/runtime.js';

// All clients keep the full 0–100 scale and identify a month by its calendar number.
export function monthStrip(rows, initial, select, title = tr('월별 총운', 'Monthly outlook'), compare) {
  const root = document.createElement('div');
  root.className = 'month-strip';
  root.innerHTML = `<div class="strip-caption"><b></b><small>${tr('양력 · 100점 기준','Solar · out of 100')}</small></div>
    <div class="strip-bars">${rows.map(({m}) => `<button type="button" data-month="${m}"><strong></strong><i></i><span>${m}</span></button>`).join('')}</div>
    <div class="strip-controls"><button type="button" data-step="-1" aria-label="${tr('이전 달','Previous month')}">←</button>
    <output></output><button type="button" data-step="1" aria-label="${tr('다음 달','Next month')}">→</button></div>`;
  let active, series;
  const bars = root.querySelectorAll('[data-month]');
  // 분야가 바뀌어도 월 버튼을 교체하지 않아 키보드 초점을 유지한다.
  const paint = (month, values = rows, caption = title) => {
    active = month;
    if (series !== values) {
      series = values;
      root.querySelector('.strip-caption b').textContent = caption;
      bars.forEach((bar, i) => {
        const { m, score } = series[i];
        bar.setAttribute('aria-label', tr(m+'월 '+score+'점','Month '+m+', '+score+' points'));
        bar.querySelector('strong').textContent = score;
        bar.querySelector('i').style.setProperty('--score',score);
      });
    }
    for (const b of bars) b.setAttribute('aria-pressed', String(+b.dataset.month === active));
    const score = series[active-1].score;
    root.querySelector('output').textContent = tr(active+'월 · '+score+'점','Month '+active+' · '+score);
  };
  paint(initial);
  const compareMonth = compare?.(root, paint);
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-month],button[data-step]');
    if (!button) return;
    const month = +button.dataset.month || (active + Number(button.dataset.step) + 11) % 12 + 1;
    if (compareMonth?.(month)) return;
    paint(month);
    select(active);
  });
  return root;
}
