import { editions } from '../content/editions.js';
import { editionAdvice } from '../content/edition-advice.js';
import { josa } from '../engine/core.js';
import { careerMonths } from './career-score.js';
import { editionMonths } from './editions.js';

// 미리보기에서만 쓰는 읽기 기준이다. 월별 점수와 유료판의 등급은 변경하지 않는다.
const closeGap = 5;
function compare([a, b]) {
  if (![a,b].every(n => Number.isInteger(n) && n >= 0 && n <= 100)) throw new Error('비교 점수 확인 필요');
  return Math.abs(a-b) < closeGap ? 'close' : a > b ? 'left' : 'right';
}

export function compareEditionScores(id, now, next) {
  const pair = editions[id].pair;
  const advice = editionAdvice[id];
  const first = compare(now), second = compare(next);
  const change = next.map((score,i) => score - now[i]);
  // 두 흐름이 함께 움직이면 단순히 우위가 유지됐다고만 말하지 않는다.
  const together = first === second && (change.every(n => n >= closeGap) ? 'up'
    : change.every(n => n <= -closeGap) ? 'down' : null);
  const gap = Math.abs(next[0]-next[1]);
  const prev = Math.abs(now[0]-now[1]);
  const leader = josa(pair[next[0] > next[1] ? 0 : 1], '이/가');
  let outlook;
  if (!gap) outlook = '두 점수가 '+next[0]+'점으로 같아요.';
  else if (together) outlook = '두 점수가 모두 '+(together==='up' ? '올라요.' : '내려가요.');
  else if ((now[0]-now[1])*(next[0]-next[1])<0) outlook = leader+' '+gap+'점 앞서요.';
  else if (gap < prev) outlook = '두 점수 차가 '+prev+'점에서 '+gap+'점으로 줄어요.';
  else if (gap > prev && prev) outlook = '두 점수 차가 '+prev+'점에서 '+gap+'점으로 벌어져요.';
  else if (!change[0] && !change[1]) outlook = '두 점수 모두 그대로예요.';
  else outlook = leader+' '+gap+'점 앞서요.';
  return {outlook, advice: together ? advice[together] : advice[first][second]};
}

export function editionComparison(id, chart, today) {
  const career = id === 'career';
  const periods = career
    ? careerMonths(chart,today,2).map(m=>({start:m.start, end:m.end, scores:[m.move,m.rise]}))
    : editionMonths(id,chart,today,2).map(m=>({start:{y:m.y,m:m.m,d:1}, scores:m.scores}));
  const [a,b] = periods;
  const label = ({m,d}) => m+'월'+(career?' '+d+'일':'');
  const dates = periods.map(p => label(p.start)+(career?'부터':''));
  const period = (career ? label(b.start)+'부터' : label(b.start)+'에는');
  const years = a.start.y===b.start.y ? a.start.y+'년' : a.start.y+'년 → '+b.start.y+'년';
  const {outlook,advice}=compareEditionScores(id,a.scores,b.scores);
  return {periods,dates,years,summary:period+' '+outlook,advice};
}
