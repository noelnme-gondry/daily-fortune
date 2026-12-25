// 강화판 계산: 한 분야를 세 질문으로 나눠 24개의 사주 달과 날짜를 다시 채점한다. 재료는 책과 같은 evalPillar다.
import { evalPillar, combine, CATS } from '../../src/engine/fortune.js';
import { dayPillar, monthPillar, yearPillarOfDate, yearPillar, solarTerms, lunarOf } from '../../src/engine/calendar.js';
import { addDays, dow } from '../../src/engine/core.js';
import { daeunAt } from '../../src/engine/chart.js';
// mix: 일곱 분야 원점수 비중, sig: 그 질문에서만 더 보는 신호
export const QUESTIONS = {
  career: {
    move: { name: '옮기기', mix: { career: .4, move: .45, study: .15 }, sig: { '역마': 1, '월지충': 1.2, '편재': .5, '상관': .6, '정인': -.4 } },
    rise: { name: '인정받기', mix: { career: .6, social: .25, money: .15 }, sig: { '정관': 1.4, '정인': .8, '월지합': .8, '귀인': .5, '상관': -1.2, '월지충': -1 } },
    hold: { name: '버티기', risk: true, mix: { career: -.5, social: -.25, health: -.25 }, sig: { '편관': 1.2, '상관': 1, '월지형': 1, '월지충': .8, '간충': .8, '정인': -.8 } },
  },
  money: {
    earn: { name: '들어오기', mix: { money: .75, career: .25 }, sig: { '정재': 1.2, '식신': 1, '편재': .4 } },
    start: { name: '벌이기', mix: { money: .5, move: .25, social: .25 }, sig: { '편재': 1.6, '상관': .8, '역마': .6, '정재': -.6 } },
    leak: { name: '새기', risk: true, mix: { money: -.8, social: -.2 }, sig: { '겁재': 1.6, '비견': .8, '편관': .5, '년지충': .6, '일지파': .6 } },
  },
  love: {
    meet: { name: '만나기', mix: { love: .5, social: .35, move: .15 }, sig: { '도화': 1.6, '홍란': 1.6, '편재': .5, '편관': .3 } },
    bond: { name: '깊어지기', mix: { love: .7, health: .15, social: .15 }, sig: { '일지합': 1.6, '일지삼합': 1, '간합': 1.2, '정재': .5, '정관': .5, '도화': -.8 } },
    clash: { name: '부딪히기', risk: true, mix: { love: -.7, social: -.3 }, sig: { '일지충': 1.5, '일지원진': 1.4, '일지형': 1.2, '상관': .8, '겁재': .8, '간충': .8 } },
  },
  study: {
    learn: { name: '쌓기', mix: { study: .8, health: .2 }, sig: { '정인': 1.4, '편인': 1, '화개': .8 } },
    show: { name: '시험·발표', mix: { study: .5, career: .5 }, sig: { '정관': 1.2, '문창': 1.4, '귀인': .8, '식신': .8 } },
    slip: { name: '흔들리기', risk: true, mix: { study: -.7, health: -.3 }, sig: { '편재': 1, '겁재': .8, '일지충': .8, '월지형': .8 } },
  },
};
const sum = m => { let s = 0; for (const v of m.values()) s += v; return s; };
const keys = ev => new Set(ev.acc.flatMap(m => [...m.keys()]));
export function rawOf(parts, q) {
  const comb = combine(parts), raws = Object.fromEntries(CATS.map((k, i) => [k, sum(comb.acc[i])]));
  let r = Object.entries(q.mix).reduce((s, [k, w]) => s + w * raws[k], 0);
  for (const [ev, w] of parts) for (const k of keys(ev)) r += (q.sig[k] || 0) * w;
  return r;
}
export const dayParts = (c, o) => [[evalPillar(c, dayPillar(o)), .5], [evalPillar(c, dayPillar(addDays(o, -1))), .2], [evalPillar(c, monthPillar(o)), .2], [evalPillar(c, yearPillarOfDate(o)), .1]];
export const monthParts = (c, o) => [[evalPillar(c, monthPillar(o)), .65], [evalPillar(c, yearPillarOfDate(o)), .35]];
export const yearParts = (c, y) => { const d = daeunAt(c, y); const e = evalPillar(c, yearPillar(y)); return d ? [[e, .68], [evalPillar(c, d), .32]] : [[e, 1]]; };
export const JEOL = ['소한', '입춘', '경칩', '청명', '입하', '망종', '소서', '입추', '백로', '한로', '입동', '대설'];
export function sajuMonths(from, n = 24) {
  const all = [from.y - 1, from.y, from.y + 1, from.y + 2, from.y + 3].flatMap(y => solarTerms(y).filter(t => JEOL.includes(t.name)));
  const v = o => o.y * 1e4 + o.m * 100 + o.d;
  const i = all.findLastIndex(t => v(t.date) <= v(from));
  return all.slice(i, i + n).map((t, k) => ({ term: t.name, start: t.date, end: addDays(all[i + k + 1].date, -1), mid: addDays(t.date, 14) }));
}
export const scale = (raw, [mean, sd]) => Math.max(8, Math.min(99, Math.round(60 + 40 * Math.tanh((raw - mean) / (sd * 2.9)))));
export { CATS, lunarOf, dow, addDays };
