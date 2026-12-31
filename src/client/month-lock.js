import { bookMonthAreas, bookPreview } from '../domain/book-preview.js';
import { todayKST } from '../engine/core.js';
import { esc } from '../site/util.js';
import { fortuneProduct } from '../domain/fortune-products.js';

export const bookLock = (note, label, onBook = false) => `<p class="month-lock"><span>${note}</span>
  <a href="${onBook ? '' : '/shop/bundle/'}#report-start">${label} · ${fortuneProduct('bundle').price}원</a></p>`;
export const lunarMonthLock = month =>
  bookLock(`${month}월 풀이는 운세책 4부에서 이어져요.`, '열두 달 모두 읽기', true);

// 3부에는 열두 달의 점수가 모두 있지만 분야별 해설은 달마다 다르다.
export function solarMonthLocks(months, year) {
  const peaks = months[0].cats.map(cat => bookPreview(months, cat.key)).filter(Boolean);
  return (n, area, onBook = false) => {
    const today = todayKST();
    const past = year < today.y || (year === today.y && n < today.m);
    const fields = bookMonthAreas(months[n-1], peaks, past);
    const selected = area && months[n-1].cats.find(cat => cat.key === area);
    const hasReading = selected && fields.some(cat => cat.key === area);
    const names = fields.map(cat => esc(cat.name)).join(', ');
    const scope = names ? `책에는 ${n}월 ${names} 해설이 실려요.` : `${n}월에는 일곱 분야 점수와 요약이 실려요.`;
    if (hasReading) return bookLock(`운세책 3부에 ${n}월 ${esc(selected.name)} 해설이 실려요.`, `${n}월 ${esc(selected.name)}과 연간 흐름 보기`, onBook);
    const note = selected ? `${n}월 ${esc(selected.name)}은 ${selected.score}점으로, 별도 해설은 없어요. ` : '';
    return bookLock(note + scope, '월별 점수와 주요 풀이 보기', onBook);
  };
}
