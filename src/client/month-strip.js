import { tr } from '../i18n/runtime.js';

// 각 월 버튼의 중심과 두 선의 꼭짓점을 맞춘다. 축은 두 분야 모두 0~100점이다.
function comparisonLines(values) {
  const points = key => values.map((row, i) => `${i * 10 + 5},${100-row[key]}`).join(' ');
  return `<svg viewBox="0 0 120 100" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${points('other')}" stroke-dasharray="4 5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <polyline points="${points('score')}" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

// All clients keep the full 0–100 scale and identify a month by its calendar number.
export function monthStrip(rows, initial, select, title = tr('월별 총운', 'Monthly outlook'), compare) {
  const root = document.createElement('div');
  root.className = 'month-strip';
  root.innerHTML = `<div class="strip-caption"><b></b><small>${tr('양력 · 100점 기준','Solar · out of 100')}</small></div>
    <div class="strip-bars">${rows.map(({m}) => `<button type="button" data-month="${m}"><strong></strong><i></i><span>${m}</span></button>`).join('')}</div>
    <div class="strip-controls"><button type="button" data-step="-1" aria-label="${tr('이전 달','Previous month')}">←</button>
    <output></output><button type="button" data-step="1" aria-label="${tr('다음 달','Next month')}">→</button></div>`;
  let active, series;
  const chart = root.querySelector('.strip-bars');
  const bars = chart.querySelectorAll('[data-month]');
  const current = root.querySelector('output');
  if (compare) root.classList.add('month-view');
  // 분야가 바뀌어도 월 버튼을 교체하지 않아 키보드 초점을 유지한다.
  const paint = (month, values = rows, caption = title, fields) => {
    active = month;
    if (series !== values) {
      series = values;
      root.querySelector('.strip-caption b').textContent = caption;
      if (compare) {
        chart.querySelector('svg')?.remove();
        if (fields) chart.insertAdjacentHTML('afterbegin', comparisonLines(values));
      }
      bars.forEach((bar, i) => {
        const { m, score, other } = series[i];
        const label = fields ? `${m}월 ${fields[0].name} ${score}점, ${fields[1].name} ${other}점`
          : tr(m+'월 '+score+'점','Month '+m+', '+score+' points');
        bar.setAttribute('aria-label', label);
        if (compare) {
          bar.title = label;
          bar.style.setProperty('--other', other ?? 0);
        }
        bar.querySelector('strong').textContent = score;
        bar.querySelector('i').style.setProperty('--score',score);
      });
    }
    for (const b of bars) b.setAttribute('aria-pressed', String(+b.dataset.month === active));
    const score = series[active-1].score;
    if (compare) {
      current.setAttribute('aria-label', bars[active-1].getAttribute('aria-label'));
      current.innerHTML = `<b>${active}<span>월</span></b>` + (fields ? '' : `<span>${score}점</span>`);
    } else current.textContent = tr(active+'월 · '+score+'점','Month '+active+' · '+score);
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
