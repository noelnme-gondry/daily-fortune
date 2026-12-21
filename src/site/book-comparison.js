import { comparisons } from '../domain/book-comparison.js';
import { bookPreview, featuredAreas } from '../domain/book-preview.js';
import { readingSentences } from '../domain/premium-reading.js';
import { esc } from './util.js';

export function exampleMonths(months, year, key) {
  const peak = bookPreview(months, key);
  const rows = months.map(month => ({
    ...month.cats.find(cat => cat.key === key), m: month.m,
    printed: month.m === peak?.m || featuredAreas(month).some(cat => cat.key === key),
  }));
  const available = rows.filter(row => row.printed && row.text);
  const selected = available.filter(row => year === 2027 && comparisons[key][0].includes(row.m));
  if (selected.length < 2) {
    available.sort((a, b) => a.score - b.score);
    selected.splice(0, selected.length, ...[...new Set([available[0], available.at(-1)])].filter(Boolean).sort((a, b) => a.m - b.m));
  }
  return { rows, selected };
}

export function comparisonMarkup({ rows, selected }, field) {
  const chart = rows.map(row => {
    const index = selected.indexOf(row);
    return `<li${index < 0 ? '' : ' class="pair-' + index + '"'} aria-label="${row.m}월 ${row.score}점"><b>${row.score}</b><i style="height:${row.score}%"></i><span>${row.m}</span></li>`;
  }).join('');
  const dates = selected.map(row => row.m + '월').join('과 ');
  const cards = selected.map((row, i) => `<section class="pair-${i}"><h4>${row.m}월 · ${row.score}점</h4><p>${esc(readingSentences(row.text)[0])}</p></section>`).join('');
  const full = selected.map(row => `<h4>${row.m}월 ${field}</h4><p>${esc(row.text)}</p>`).join('');
  return `<h3>${dates} ${field}${selected.length === 2 ? ' 비교' : ''}</h3>
    <div class="sample-pair">${cards}</div>
    <details class="book-sample-context sample-original"><summary>${selected.length === 2 ? '두 달의 ' : ''}풀이 전문 읽기</summary>${full}</details>
    <figure class="sample-chart"><figcaption>열두 달의 ${field} 점수 <small>양력 · 100점 기준</small></figcaption>
    <ol class="sample-scores" aria-label="1월부터 12월까지 ${field} 점수">${chart}</ol></figure>
    <p class="sample-scope">매달 일곱 분야의 점수와 그달에 눈여겨볼 분야의 풀이를 실었습니다. 위 본문은 표시된 출생 정보로 계산한 운세책의 일부입니다.</p>`;
}
