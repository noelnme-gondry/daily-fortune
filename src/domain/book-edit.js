// 운세책 3부의 편집: 같은 문장을 두 번 싣지 않고, 달마다 실제 날짜를 붙인다.
import { DOW_K } from '../engine/core.js';
import { MONTH_ACTIONS } from '../content/book-actions.js';
import { bookPreview, featuredAreas } from './book-preview.js';

const lines = text => text.split(/(?<=[.!?])\s+/);
const bare = line => line.replace(/^\d+월은 /, '').replace(/^(또|다만|그래도) /, '');
// 바로 앞 문장을 덜어 냈으면 이어 주는 말도 함께 뺀다.
const joinKept = kept => kept.map(({ line, linked }) => linked ? line : line.replace(/^(또|다만|그래도) /, '')).join(' ');

function keepNew(text, seen) {
  const kept = [];
  let previous = true;
  for (const line of lines(text)) {
    const key = bare(line), fresh = !seen.has(key);
    if (fresh) kept.push({ line, linked: previous });
    seen.set(key, true);
    previous = fresh;
  }
  return kept;
}

// 분야마다 가장 높은 달의 풀이는 미리보기에서 약속한 그대로 싣는다. 나머지는 앞에 나온 문장을 뺀다.
export function editYear(yb) {
  const seen = new Map(), openings = new Map();
  const peaks = yb.cats.map(cat => bookPreview(yb.months, cat.key)).filter(Boolean);
  const isPeak = (m, key) => peaks.some(p => p.m === m && p.key === key);
  for (const peak of peaks) {
    for (const line of lines(peak.text)) seen.set(bare(line), true);
    openings.set(peak.key + bare(lines(peak.text)[0]), { m: peak.m, score: peak.score });
  }
  const areas = yb.cats.map(cat => ({ ...cat, text: joinKept(keepNew(lines(cat.text).filter(line => !/다른 여섯 분야 중/.test(line)).join(' '), seen)) }));
  // 풀이가 짧아진 달은 그 분야의 할 일로 채운다. 한 권 안에서 같은 할 일을 되풀이하지 않는다.
  const complete = (text, key, good) => {
    const pool = MONTH_ACTIONS[key][good ? 'good' : 'low'].filter(line => !seen.has(line));
    const parts = text ? lines(text) : [];
    for (const line of pool.slice(0, parts.length < 2 && pool.length > 4 ? 2 : parts.length < 5 ? 1 : 0)) { seen.set(line, true); parts.push(line); }
    return parts.join(' ');
  };
  const months = yb.months.map(month => {
    const [top, low] = featuredAreas(month);
    const edit = (cat, good) => {
      if (isPeak(month.m, cat.key)) return cat;
      const opening = cat.key + bare(lines(cat.text)[0]);
      const before = openings.get(opening);
      const kept = joinKept(keepNew(cat.text, seen));
      if (!before) { openings.set(opening, { m: month.m, score: cat.score }); return { ...cat, text: complete(kept, cat.key, good) }; }
      const gap = cat.score - before.score;
      const link = `${before.m}월과 비슷한 흐름이고 점수는 ${gap ? `${Math.abs(gap)}점 ${gap > 0 ? '높습니다' : '낮습니다'}` : '같습니다'}.`;
      return { ...cat, text: complete([link, kept].filter(Boolean).join(' '), cat.key, good) };
    };
    const extras = peaks.filter(p => p.m === month.m && p.key !== top.key && p.key !== low.key);
    return { ...month, top: edit(top, true), low: edit(low, low.score >= 60), extras };
  });
  return { areas, months };
}

export const dayLabel = ({ d, dow }) => `${d}일(${DOW_K[dow]})`;
const pick = (days, value, count, sign) => [...days].sort((a, b) => sign * (value(b) - value(a)) || a.m - b.m || a.d - b.d)
  .slice(0, count).sort((a, b) => a.m - b.m || a.d - b.d);
export const bestDays = (days, key, count = 3) => pick(days, x => x.cats[key], count, 1);
export const lowDays = (days, key, count = 2) => pick(days, x => x.cats[key], count, -1);
// 달력의 색: 그해 하루 점수를 줄 세워 위아래만 칠한다. 사람마다 좋은 날과 쉬어 갈 날이 비슷한 수로 나온다.
export function dayTones(days) {
  const scores = days.map(x => x.score).sort((a, b) => a - b);
  const high = scores[Math.floor(scores.length * .85)], low = scores[Math.floor(scores.length * .15)];
  return days.map(x => ({ ...x, tone: x.score >= high && high > low ? 'good' : x.score <= low && high > low ? 'low' : '' }));
}
