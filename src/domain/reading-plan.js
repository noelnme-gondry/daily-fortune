// 근거가 맞는 후보에서만 고른다. 교체할 수 없는 원문은 이 함수에 넣지 않는다.
import { bestEligible } from './reading-decision.js';

export function selectReading(options, { exclude, recent = 0 } = {}) {
  const eligible = exclude ? options.filter(row => !exclude(row)) : options;
  const top = bestEligible(eligible);
  return top.sort((a,b) => Number(a.age <= recent) - Number(b.age <= recent)
    || Number(!!a.seen) - Number(!!b.seen)
    || (b.age ?? Infinity) - (a.age ?? Infinity)
    || (b.tie ?? 0) - (a.tie ?? 0))[0];
}

// 행동과 장면 중 더 최근에 쓴 쪽이 기준이다. 같은 거리는 원고 순서대로.
export function selectPractice(rows, distance) {
  const options = [];
  for (const row of rows) {
    const age = distance(row);
    options.push({ row, fit:1, age });
    if (age === Infinity) break;
  }
  const best = selectReading(options);
  return { selected:best?.row, distance:best?.age ?? -1 };
}

// 한 권 안에서는 같은 판단을 되풀이하지 않는다. 쓸 근거가 없으면 아무것도 보태지 않는다.
export function takeDecision(rows, used) {
  const best = selectReading(rows, {
    exclude:row => !row.intent || !row.evidence || !row.action ||
      used.has(row.intent) || used.has(row.action) || (row.parts ?? []).some(x=>used.has(x)),
  });
  if (!best) return null;
  for (const key of [best.intent,best.action,...(best.parts ?? [])]) used.add(key);
  return best;
}
