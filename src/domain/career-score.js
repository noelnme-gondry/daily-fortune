// 강화판 계산: 한 분야를 두 질문으로 나눠 24개의 사주 달과 날짜를 다시 채점한다. 재료는 책과 같은 evalPillar다.
import { evalPillar, combine, CATS } from '../engine/fortune.js';
import { dayPillar, monthPillar, yearPillarOfDate, yearPillar, solarTerms, lunarOf } from '../engine/calendar.js';
import { addDays, dow } from '../engine/core.js';
import { daeunAt } from '../engine/chart.js';
// mix: 일곱 분야 원점수 비중, sig: 그 질문에서만 더 보는 신호
export const QUESTIONS = {
  career: {
    move: {
      name: '옮기기',
      mix: { career: 0.4, move: 0.45, study: 0.15 },
      sig: { 역마: 1, 월지충: 1.2, 편재: 0.5, 상관: 0.6, 정인: -0.4 },
    },
    rise: {
      name: '인정받기',
      mix: { career: 0.6, social: 0.25, money: 0.15 },
      sig: { 정관: 1.4, 정인: 0.8, 월지합: 0.8, 귀인: 0.5, 상관: -1.2, 월지충: -1 },
    },
  },
};
const sum = (m) => {
  let s = 0;
  for (const v of m.values()) s += v;
  return s;
};
const keys = (ev) => new Set(ev.acc.flatMap((m) => [...m.keys()]));
export function rawOf(parts, q) {
  const comb = combine(parts),
    raws = Object.fromEntries(CATS.map((k, i) => [k, sum(comb.acc[i])]));
  let r = Object.entries(q.mix).reduce((s, [k, w]) => s + w * raws[k], 0);
  for (const [ev, w] of parts) for (const k of keys(ev)) r += (q.sig[k] || 0) * w;
  return r;
}
export const dayParts = (c, o) => [
  [evalPillar(c, dayPillar(o)), 0.5],
  [evalPillar(c, dayPillar(addDays(o, -1))), 0.2],
  [evalPillar(c, monthPillar(o)), 0.2],
  [evalPillar(c, yearPillarOfDate(o)), 0.1],
];
export const monthParts = (c, o) => [
  [evalPillar(c, monthPillar(o)), 0.65],
  [evalPillar(c, yearPillarOfDate(o)), 0.35],
];
export const yearParts = (c, y) => {
  const d = daeunAt(c, y);
  const e = evalPillar(c, yearPillar(y));
  return d
    ? [
        [e, 0.68],
        [evalPillar(c, d), 0.32],
      ]
    : [[e, 1]];
};
export const JEOL = ['소한', '입춘', '경칩', '청명', '입하', '망종', '소서', '입추', '백로', '한로', '입동', '대설'];
export function sajuMonths(from, n = 24) {
  const all = [from.y - 1, from.y, from.y + 1, from.y + 2, from.y + 3].flatMap((y) =>
    solarTerms(y).filter((t) => JEOL.includes(t.name)),
  );
  const v = (o) => o.y * 1e4 + o.m * 100 + o.d;
  const i = all.findLastIndex((t) => v(t.date) <= v(from));
  return all
    .slice(i, i + n)
    .map((t, k) => ({ term: t.name, start: t.date, end: addDays(all[i + k + 1].date, -1), mid: addDays(t.date, 14) }));
}
export const scale = (raw, [mean, sd]) =>
  Math.max(8, Math.min(99, Math.round(60 + 40 * Math.tanh((raw - mean) / (sd * 2.9)))));
export { CATS, lunarOf, dow, addDays };

// 견본의 기준 분포(평균, 표준편차). 새 지표에만 적용하며 무료 점수는 그대로 둔다.
export const CAL = {
  career: {
    move: { m: [1.662762778976553, 1.4693707383582975], y: [1.6940776807928843, 1.440642528503336] },
    rise: { m: [1.166088386521529, 1.8726503517343667], y: [1.031278013725634, 1.9740999879415648] },
  },
  steps: {
    apply: [1.4885708933547779, 1.2273667381652889],
    meet: [1.3673690369152054, 1.4087400096897447],
    deal: [0.962018343168615, 1.5041356013448488],
    leave: [0.5744097397651076, 1.4060905731217912],
  },
};

// 등급은 75·60·45로 나누고, 그달을 골라 추천할 때만 조금 더 높은 기준을 쓴다.
export const RECOMMENDED = 62;
export const label = (mv, ri) =>
  mv >= RECOMMENDED && ri >= 60 ? 'both' : mv >= RECOMMENDED ? 'move' : ri >= RECOMMENDED ? 'rise' : mv < 50 && ri < 50 ? 'hold' : 'steady';
export function careerMonths(c, today, count = 24) {
  const Q = QUESTIONS.career;
  return sajuMonths(today, count).map((m, i) => {
    const parts = monthParts(c, m.mid),
      move = scale(rawOf(parts, Q.move), CAL.career.move.m),
      rise = scale(rawOf(parts, Q.rise), CAL.career.rise.m);
    return { ...m, i, move, rise, dec: move * 0.65 + rise * 0.35, label: label(move, rise) };
  });
}
