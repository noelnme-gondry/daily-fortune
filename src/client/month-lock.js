import { bookMonthAreas, bookPreview, expandedBookAreas } from '../domain/book-preview.js';
import { todayKST } from '../engine/core.js';
import { esc } from '../site/util.js';
import { fortuneProduct } from '../domain/fortune-products.js';

export const bookLock = (note, label, onBook = false) => `<p class="month-lock"><span>${note}</span>
  <a href="${onBook ? '' : '/shop/bundle/'}#report-start">${label} · ${fortuneProduct('bundle').price}원</a></p>`;
export const lunarMonthLock = month =>
  bookLock(`${month}월 풀이는 운세책 4부에서 이어져요.`, '열두 달 모두 읽기', true);

// 3부에는 열두 달의 점수가 모두 있지만 분야별 해설은 달마다 다르다.
export function solarMonthLocks(months, year, expanded = expandedBookAreas(globalThis.document?.body?.dataset?.monthlyAreas)) {
  const peaks = months[0].cats.map(cat => bookPreview(months, cat.key)).filter(Boolean);
  const included = (m, today) => bookMonthAreas(months[m-1], peaks, year < today.y || (year === today.y && m < today.m), expanded);
  return (n, area, onBook = false) => {
    const today = todayKST();
    const fields = included(n, today);
    const selected = area && months[n-1].cats.find(cat => cat.key === area);
    const hasReading = selected && fields.some(cat => cat.key === area);
    const names = fields.map(cat => esc(cat.name)).join(', ');
    const scope = names ? `책에는 ${n}월 ${names} 해설이 실려요.` : `${n}월에는 일곱 분야 점수와 요약이 실려요.`;
    if (hasReading) return bookLock(`운세책 3부에 ${n}월 ${esc(selected.name)} 해설이 실려요.`, `${n}월 ${esc(selected.name)}과 연간 흐름 보기`, onBook);
    const note = selected ? `${n}월 ${esc(selected.name)}은 ${selected.score}점으로, 별도 해설은 없어요. ` : '';
    const nearest = selected && months.filter(row => row.m !== n && included(row.m, today).some(cat => cat.key === area))
      .sort((a,b) => Math.abs(a.m-n) - Math.abs(b.m-n) || b.m-a.m)[0];
    const free = nearest && peaks.some(row => row.m === nearest.m && row.key === area);
    const jump = nearest ? ` <button type="button" data-jump-month="${nearest.m}">${nearest.m}월 ${esc(selected.name)} ${free ? '무료 풀이' : '해설 미리보기'} →</button>` : '';
    return bookLock(note + scope + jump, '월별 점수와 주요 풀이 보기', onBook);
  };
}

export function bindMonthJump(scope, strip) {
  const jump = scope.querySelector('[data-jump-month]');
  jump?.addEventListener('click', () => {
    const target = strip.querySelector(`[data-month="${jump.dataset.jumpMonth}"]`);
    target?.click();
    target?.focus();
  });
}
