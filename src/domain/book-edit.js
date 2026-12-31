import { dayDecision, datedScene, annualRange } from './book-decisions.js';
// 운세책 3부의 편집: 같은 문장을 두 번 싣지 않고, 달마다 실제 날짜를 붙인다.
import { DOW_K } from '../engine/core.js';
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
export function editYear(yb, used = new Set(), chart, remaining = yb) {
  const seen = new Map(), openings = new Map();
  const peaks = yb.cats.map(cat => bookPreview(yb.months, cat.key)).filter(Boolean);
  const isPeak = (m, key) => peaks.some(p => p.m === m && p.key === key);
  for (const peak of peaks) {
    for (const line of lines(peak.text)) seen.set(bare(line), true);
    openings.set(peak.key + bare(lines(peak.text)[0]), { m: peak.m, score: peak.score });
  }
  for (const line of seen.keys()) used.add(line);
  for (const cat of yb.cats) for (const line of lines(cat.text)) used.add(line);
  const areas = yb.cats.map(cat => {
    // 3부의 연간 비교에서는 한 달의 최고점만 보지 않는다. 가장 높은
    // 달과 낮은 달에서 원국에 실제로 작용하는 일진을 한 번씩 대조한다.
    const peak=datedScene(remaining,cat,chart,used,null,false);
    const opportunity=peak || dayDecision(remaining,cat,used,null,false,chart)?.text || annualRange(remaining,cat);
    const risk=datedScene(remaining,cat,chart,used,null,true);
    const text=joinKept(keepNew([opportunity,risk].filter(Boolean).join(' '),seen));
    return { ...cat, text };
  });
  const months = yb.months.map(month => {
    const [top, low] = featuredAreas(month);
    const edit = cat => {
      if (isPeak(month.m, cat.key)) return cat;
      // 지나온 달에는 이미 지난 일정에 맞춘 할 일을 넣지 않는다.
      if (month.m < remaining.months[0].m) return { ...cat, text: '' };
      const scene = datedScene(remaining,cat,chart,used,month,cat.key===low.key);
      if (scene) return { ...cat,text:joinKept(keepNew(scene,seen)) };
      const decision = dayDecision(remaining,cat,used,month,cat.key===low.key,chart);
      if (decision) {
        const text=joinKept(keepNew(decision.text,seen));
        return { ...cat, text };
      }
      const opening = cat.key + bare(lines(cat.text)[0]);
      const before = openings.get(opening);
      const kept = joinKept(keepNew(cat.text, seen));
      if (!before) { openings.set(opening, { m: month.m, score: cat.score }); return { ...cat, text: kept }; }
      const gap = cat.score - before.score;
      const link = `${before.m}월과 비슷한 흐름이고 점수는 ${gap ? `${Math.abs(gap)}점 ${gap > 0 ? '높습니다' : '낮습니다'}` : '같습니다'}.`;
      return { ...cat, text: [link, kept].filter(Boolean).join(' ') };
    };
    const extras = peaks.filter(p => p.m === month.m && p.key !== top.key && p.key !== low.key);
    return { ...month, top: edit(top), low: edit(low), extras };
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
