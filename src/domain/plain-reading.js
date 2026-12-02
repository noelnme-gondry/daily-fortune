// 무료 운세 한 분야의 한국어 풀이: 점수대에 맞는 결론 → 그 기간에 들어온 요인으로 이유 → 할 일 한 가지.
// 결론과 할 일은 점수대 안에서만 고르므로 점수와 반대되는 문장이 나오지 않는다.
import { TITLE, CONCLUSION, ACTION, reasonText } from '../content/plain-reading.js';
import { hash } from '../engine/core.js';

export const plainBand = score => score >= 75 ? 'high' : score >= 60 ? 'good' : score >= 45 ? 'mid' : 'low';
const rotate = (list, seed) => list[((seed % list.length) + list.length) % list.length];

// seed: 하루·한 주는 날짜 순번(연속한 날에 다른 문장), 달·해는 기간 열쇠의 해시
// used: 같은 날 다른 분야에서 이미 쓴 이유 문장. 귀인처럼 모든 분야에 걸리는 요인이 일곱 번 반복되지 않게 한다.
export function plainReading(cat, score, { main, counter, unit, seed, elW, used }) {
  const band = plainBand(score);
  const fill = text => text.replaceAll('{U}', unit);
  const reasons = [];
  const fresh = text => text && !used?.has(text) ? (used?.add(text), text) : null;
  const first = main && fresh(reasonText(main[0], main[1], cat, false, elW));
  if (first) reasons.push(first);
  const counterOk = counter && counter[0] !== main?.[0];
  const second = counterOk && (first ? fresh(reasonText(counter[0], counter[1], cat, true, elW)) : null);
  if (second) reasons.push((counter[1] < 0 ? '다만 ' : '그래도 ') + second);
  else if (!first && counterOk) { const alone = fresh(reasonText(counter[0], counter[1], cat, false, elW)); if (alone) reasons.push(alone); }
  return {
    band,
    title: fill(rotate(TITLE[cat][band], hash(`t${seed}`))),
    conclusion: fill(rotate(CONCLUSION[cat][band], seed)),
    reason: reasons.join(' '),
    action: rotate(ACTION[cat][band], seed * 3 + 2),
  };
}
export const plainText = r => [r.conclusion, r.reason, r.action].filter(Boolean).join(' ');
