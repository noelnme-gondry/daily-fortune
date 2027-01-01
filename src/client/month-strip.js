import { tr } from '../i18n/runtime.js';

// 각 월 버튼의 중심과 두 선의 꼭짓점을 맞춘다. 축은 두 분야 모두 0~100점이다.
function comparisonLines(values) {
  const points = key => values.map((row, i) => `${i * 10 + 5},${100-row[key]}`).join(' ');
  return `<svg viewBox="0 0 120 100" preserveAspectRatio="none" aria-hidden="true">
    <polyline points="${points('other')}" stroke-dasharray="4 5" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
    <polyline points="${points('score')}" vector-effect="non-scaling-stroke"/>
  </svg>`;
}

// 한 줄 그래프만 좌우 탐색을 지원한다. 세로 스크롤과 확대 동작은 브라우저에 맡긴다.
function bindSlide(chart, bars, choose) {
  let start, sliding = false;
  chart.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    sliding = false;
    start = { id:event.pointerId, x:event.clientX, y:event.clientY };
    // 탭한 버튼이 기본 클릭을 받고, 드래그가 영역을 벗어나도 같은 제스처로 처리한다.
    event.target.closest('button')?.setPointerCapture(event.pointerId);
  });
  chart.addEventListener('pointermove', event => {
    if (event.pointerId !== start?.id) return;
    if (!sliding) {
      const dx = Math.abs(event.clientX - start.x), dy = Math.abs(event.clientY - start.y);
      if (Math.max(dx,dy) < 7) return;
      if (dy > dx) { start = null; return; }
      sliding = true;
    }
    const { left, width } = chart.getBoundingClientRect();
    const index = Math.floor((event.clientX - left) * bars.length / width);
    const target = bars[Math.max(0,Math.min(bars.length-1,index))];
    if (target.getAttribute('aria-pressed') !== 'true') choose(+target.dataset.month);
  });
  function finish(event) {
    if (event.pointerId !== start?.id) return;
    start = null;
    if (sliding && chart.contains(document.activeElement)) {
      chart.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    }
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) chart.addEventListener(type, finish);
  // 포인터를 놓을 때 시작 지점으로 돌아가지 않도록 합성된 클릭만 무시한다.
  chart.addEventListener('click', event => {
    if (sliding && event.detail) event.stopPropagation();
  });
}

// All clients keep the full 0–100 scale and identify a month by its calendar number.
export function monthStrip(rows, initial, select, title = tr('월별 총운', 'Monthly outlook'), compare, singleRow = false) {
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
  chart.setAttribute('role','group');
  if (compare) root.classList.add('month-view');
  // 분야가 바뀌어도 월 버튼을 교체하지 않아 키보드 초점을 유지한다.
  const paint = (month, values = rows, caption = title, match) => {
    const fields = match?.pair;
    active = month;
    if (series !== values) {
      series = values;
      root.querySelector('.strip-caption b').textContent = caption;
      chart.setAttribute('aria-label', caption);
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
    for (const bar of bars) {
      const n = +bar.dataset.month;
      bar.setAttribute('aria-pressed', String(n === active));
      if (compare) {
        bar.tabIndex = n === active ? 0 : -1;
        bar.toggleAttribute('data-recommended', n === match?.month);
        if (n === match?.month) bar.setAttribute('aria-description','추천한 달');
        else bar.removeAttribute('aria-description');
      }
    }
    const score = series[active-1].score;
    if (compare) {
      const state = fields ? (active === match.month ? '추천한 달' : '선택한 달') : '';
      current.setAttribute('aria-label', (state ? state+' ' : '') + bars[active-1].getAttribute('aria-label'));
      current.innerHTML = (state ? `<small>${state}</small>` : '') +
        `<b>${active}<span>월</span></b>` + (fields ? '' : `<span>${score}점</span>`);
    } else current.textContent = tr(active+'월 · '+score+'점','Month '+active+' · '+score);
  };
  paint(initial);
  const compareMonth = compare?.(root, paint);
  function choose(month) {
    if (compareMonth?.(month)) return;
    paint(month);
    select(active);
  }
  if (compare || singleRow) bindSlide(chart,bars,choose);
  chart.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const n = Number(event.target.closest('[data-month]')?.dataset.month);
    if (!n) return;
    const month = { ArrowLeft:n === 1 ? 12 : n-1, ArrowRight:n === 12 ? 1 : n+1, Home:1, End:12 }[event.key];
    if (!month) return;
    event.preventDefault();
    choose(month);
    bars[month-1].focus();
  });
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-month],button[data-step]');
    if (!button) return;
    const month = +button.dataset.month || (active + Number(button.dataset.step) + 11) % 12 + 1;
    choose(month);
  });
  return root;
}
