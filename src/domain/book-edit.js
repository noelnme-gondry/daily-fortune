import { dayDecision, datedScene, annualRange } from './book-decisions.js';
// 운세책 3부의 편집: 같은 문장을 두 번 싣지 않고, 달마다 실제 날짜를 붙인다.
import { lifeStage } from './life-stage.js';
import { studentText } from './student-voice.js';
import { DOW_K } from '../engine/core.js';
import { bookPreview, bookMonthAreas } from './book-preview.js';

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
export function editYear(yb, used = new Set(), chart, remaining = yb, expanded = []) {
  const seen = new Map(), openings = new Map();
  const student = chart && lifeStage(chart.birth, { y: yb.y, m: 12, d: 31 }) === 'student';
  const activities = new Set();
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
    const choices = [opportunity, risk].filter(Boolean).map((line, i) => {
      if (!student) return line;
      // 날짜와 점수, 실제 십신의 도움·부담은 그대로 싣는다. 구분선 뒤의 활동만 학생 생활로 읽는다.
      const [facts, advice] = line.split(' — ');
      if (!advice) return line;
      const tg = facts.match(/(비견|겁재|식신|상관|정재|편재|정관|편관|정인|편인)의 (?:도움|부담)/)?.[1] ?? yb.tgB;
      return facts + ' — ' + studentText(advice, { key: cat.key, tg, up: !i, seed: facts, used: activities, own: true });
    });
    const text=joinKept(keepNew(choices.join(' '),seen));
    return { ...cat, text };
  });
  const months = yb.months.map(month => {
    const [top, low, ...extras] = bookMonthAreas(month, peaks, false, month.m < remaining.months[0].m ? [] : expanded);
    const edit = cat => {
      if (isPeak(month.m, cat.key)) return cat;
      // 지나온 달에는 이미 지난 일정에 맞춘 할 일을 넣지 않는다.
      if (month.m < remaining.months[0].m) return { ...cat, text: '' };
      if (student) return { ...cat, text: joinKept(keepNew(cat.text, seen)) };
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
    return { ...month, top: edit(top), low: edit(low), extras };
  });
  // 추가 해설을 활성화해도 기본판의 선별 해설과 날짜에는 영향을 주지 않는다.
  if (expanded.length) for (const month of months) {
    month.extras = month.extras.map(cat => {
      if (isPeak(month.m, cat.key)) return cat;
      // 추가 해설은 원래 분야의 풀이에서 다른 달과 겹치지 않는 문장을 우선한다.
      const kept = joinKept(keepNew(cat.text, seen));
      if (kept) return { ...cat, supplement: true, text: kept };
      const ref = yb.months[month.m === 1 ? 1 : month.m - 2];
      const gap = cat.score - ref.cats.find(row => row.key === cat.key).score;
      const comparison = `${month.m}월 ${cat.name}은 ${ref.m}월과 비교해 ${gap ? Math.abs(gap)+'점 '+(gap > 0 ? '높습니다' : '낮습니다') : '같습니다'}.`;
      // 이미 등장한 문장만 남았다면 새 과제를 반복하지 않고 한 해에서의 위치를 설명한다.
      const peak = peaks.find(row => row.key === cat.key);
      const distance = peak.score === cat.score ? '같은 점수입니다' : (peak.score - cat.score) + '점 차이입니다';
      return { ...cat, supplement: true, text: comparison + ' ' + '첫 최고점인 ' + peak.m + '월과는 ' + distance + '.' };
    });
  }
  return { areas, months };
}

export const dayLabel = ({ d, dow }) => `${d}일(${DOW_K[dow]})`;
const pick = (days, value, count, sign) => [...days].sort((a, b) => sign * (value(b) - value(a)) || a.m - b.m || a.d - b.d)
  .slice(0, count).sort((a, b) => a.m - b.m || a.d - b.d);
export const bestDays = (days, key, count = 3) => pick(days, x => x.cats[key], count, 1);
export const lowDays = (days, key, count = 2) => pick(days, x => x.cats[key], count, -1);
// 이번 달의 일정은 월별 순위가 아니라 해당 날짜의 분야 점수로 권한다.
// 남은 날이 하나뿐이면 다른 날과 견줄 수 없으므로 점수만 보여 준다.
export function monthDays(days, key, low = false) {
  if (days.length === 1) return { label: '남은 하루', text: dayLabel(days[0]) + ' · ' + days[0].cats[key] + '점' };
  const picked = low ? lowDays(days.filter(d => d.cats[key] < 45), key)
    : bestDays(days.filter(d => d.cats[key] >= 60), key);
  if (!picked.length) return null;
  return { label: low ? '쉬어 갈 날' : '잘 맞는 날', text: picked.map(dayLabel).join(' · ') };
}
// 달력의 색: 그해 하루 점수를 줄 세워 위아래만 칠한다. 사람마다 좋은 날과 쉬어 갈 날이 비슷한 수로 나온다.
export function dayTones(days) {
  const scores = days.map(x => x.score).sort((a, b) => a - b);
  const high = scores[Math.floor(scores.length * .85)], low = scores[Math.floor(scores.length * .15)];
  return days.map(x => ({ ...x, tone: x.score >= high && high > low ? 'good' : x.score <= low && high > low ? 'low' : '' }));
}
