// 표시 전용. 점수 계산은 rawOf / scoresOf에서 끝낸다. 합산 전의 출처와 부호를 보존한다.
import { CATS, evalPillar } from '../engine/fortune.js';
import { dayPillar } from '../engine/calendar.js';
import { STEM_K, STEM_EL, BR_K, BR_H, EL_K, josa, pillarKo } from '../engine/core.js';
import { monthParts, QUESTIONS } from './career-score.js';
import { models } from './edition-models.js';
import { editions } from '../content/editions.js';

const axisQuery = key => ({ mix: { [key]: 1 } });
const byMagnitude = (a,b) => Math.abs(b.value) - Math.abs(a.value);

export function contributions(parts, query) {
  return parts.flatMap(([ev, weight], source) => {
    const values = new Map();
    for (const [cat, share] of Object.entries(query.mix)) {
      for (const [key, v] of ev.acc[CATS.indexOf(cat)]) values.set(key, (values.get(key) || 0) + v * share);
    }
    // 같은 신호가 여러 분야에 있더라도 질문별 가산점은 기둥당 한 번이다.
    for (const [key, bonus] of Object.entries(query.sig || {})) {
      if (ev.acc.some(m => m.has(key))) values.set(key, (values.get(key) || 0) + bonus);
    }
    return Array.from(values, ([key, v]) => ({ ev, source, key, value: v * weight }));
  }).filter(f => Math.abs(f.value) > 1e-12).sort(byMagnitude);
}

export function monthEvidence(id, chart, month) {
  const parts = monthParts(chart, month.mid ?? { y:month.y, m:month.m, d:15 });
  const queries = id === 'career' ? [QUESTIONS.career.move, QUESTIONS.career.rise]
    : models[id] ?? editions[id].axes.map(axisQuery);
  return queries.map(q => contributions(parts, q));
}

// 날짜의 이유는 일진 자체에서만 고른다. 월운·전날까지 섞인 최종 순위는 원래 결과를 쓴다.
export function dayEvidence(chart, day, query) {
  return contributions([[evalPillar(chart, dayPillar(day)), 1]], typeof query === 'string' ? axisQuery(query) : query);
}

const positions = { 년지:'year', 월지:'month', 일지:'day', 시지:'hour' };
const stem = s => STEM_K[s]+EL_K[STEM_EL[s]];
export function origin(chart, { ev, key, source }, period) {
  const { s, b } = ev.p;
  const when = period ?? (source ? '세운' : '월운');
  const sign = BR_K[b]+'('+BR_H[b]+')';
  const me = stem(chart.dm);
  const place = key.slice(0,2);
  const pos = positions[place];
  if (pos) return `${josa('내 '+place+' '+BR_K[chart.pillars[pos].b],'과/와')} ${when} ${sign}의 ${key.slice(2)}`;
  if (key === ev.tgS || key === ev.tgB) {
    const parts = [key === ev.tgS && stem(s), key === ev.tgB && '지지 '+BR_K[b]].filter(Boolean);
    return `${me} 일간에서 본 ${when}의 ${key}(${parts.join('·')})`;
  }
  if (key === '간충' || key === '간합') return `${me} 일간과 ${when} ${stem(s)}의 ${key}`;
  if (key === '오행') {
    const elements = ev.elW.flatMap((w,i)=>w ? [EL_K[i]] : []);
    return `${me} 일간에서 본 ${pillarKo(ev.p)} ${when}의 ${elements.join('·')} 기운`;
  }
  if (key === '운성') return `${me} 일간에서 본 ${when} ${sign}의 운성 ‘${ev.stage}’`;
  return `${when}의 ${sign}에 해당하는 ${key}`;
}

export function theme(key) {
  if (/식신|상관|문창/.test(key)) return 'make';
  if (/정인|편인|화개/.test(key)) return 'learn';
  if (/정관|편관/.test(key)) return 'rule';
  if (/정재/.test(key)) return 'steady';
  if (/편재/.test(key)) return 'chance';
  if (/도화|홍란/.test(key)) return 'notice';
  if (/역마|충/.test(key)) return 'change';
  if (/겁재|형|해|파|원진|양인/.test(key)) return 'clash';
  if (/비견|귀인|합/.test(key)) return 'people';
  return 'pace';
}

// 서로의 비중이 같으면 두 근거를 함께 알린다. 동점의 순서는 기존 직장운과 동일하다.
export function natalBasis(chart) {
  const names = ['비겁','식상','재성','관성','인성'];
  const peak = Math.max(...chart.groupW);
  const tied = names.filter((_,i)=>chart.groupW[i] === peak);
  return { index:chart.groupW.indexOf(peak), label:`${stem(chart.dm)} 일간 · 원국에서 ${tied.join('·')} 비중이 ${tied.length>1?'공동 ':''}1위` };
}
