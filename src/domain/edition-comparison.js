import { studentEdition } from '../content/student-editions.js';
import { lifeStage } from './life-stage.js';
import { editions } from '../content/editions.js';
import { editionAdvice } from '../content/edition-advice.js';
import { josa } from '../engine/core.js';
import { careerMonths } from './career-score.js';
import { editionGod, editionMonths } from './editions.js';
import { closeGap, editionJudgment } from './edition-judgment.js';

// 미리보기에서만 쓰는 읽기 기준이다. 월별 점수와 유료판의 등급은 변경하지 않는다.
function compare([a, b]) {
  if (![a,b].every(n => Number.isInteger(n) && n >= 0 && n <= 100)) throw new Error('비교 점수 확인 필요');
  return Math.abs(a-b) < closeGap ? 'close' : a > b ? 'left' : 'right';
}

export function compareEditionScores(id, now, next, { pair } = editions[id]) {
  const advice = editionAdvice[id];
  const first = compare(now), second = compare(next);
  const change = next.map((score,i) => score - now[i]);
  // ① 둘 다 크게 움직였는지 ② 앞서는 쪽이 바뀌었는지 ③ 차이가 달라졌는지 순으로 말한다.
  const together = change.every(n => n >= closeGap) ? 'up' : change.every(n => n <= -closeGap) ? 'down' : null;
  const gap = Math.abs(next[0]-next[1]);
  const prev = Math.abs(now[0]-now[1]);
  const leader = josa(pair[next[0] > next[1] ? 0 : 1], '이/가');
  const crossed = (now[0]-now[1])*(next[0]-next[1])<0;
  let outlook;
  if (together) {
    const [verb,join] = together==='up' ? ['올라요','올라'] : ['내려가요','내려가'];
    outlook = !gap ? '두 점수가 모두 '+join+' '+next[0]+'점으로 같아요.'
      : crossed ? '두 점수가 모두 '+(together==='up'?'오르고 ':'내려가고 ')+leader+' '+gap+'점 앞서요.'
        : '두 점수가 모두 '+verb+'.';
  }
  else if (!gap) outlook = !change[0] && !change[1] ? '두 점수 모두 '+next[0]+'점 그대로예요.' : '두 점수가 '+next[0]+'점으로 같아요.';
  else if (crossed) outlook = leader+' '+gap+'점 앞서요.';
  else if (gap < prev) outlook = '두 점수 차가 '+prev+'점에서 '+gap+'점으로 줄어요.';
  else if (gap > prev && prev) outlook = '두 점수 차가 '+prev+'점에서 '+gap+'점으로 벌어져요.';
  else if (!change[0] && !change[1]) outlook = '두 점수 모두 그대로예요.';
  else outlook = leader+' '+gap+'점 앞서요.';
  return {outlook, together, advice: together ? advice[together][second] : advice[first][second]};
}

export function editionComparison(id, chart, today) {
  const career = id === 'career';
  const months = career ? careerMonths(chart,today,2) : editionMonths(id,chart,today,2);
  const periods = career
    ? months.map(m=>({start:m.start, end:m.end, scores:[m.move,m.rise]}))
    : months.map(m=>({start:{y:m.y,m:m.m,d:1}, scores:m.scores}));
  const [a,b] = periods;
  const label = ({m,d}) => m+'월'+(career?' '+d+'일':'');
  const dates = periods.map(p => label(p.start)+(career?'부터':''));
  const period = (career ? label(b.start)+'부터' : label(b.start)+'에는');
  const years = a.start.y===b.start.y ? a.start.y+'년' : a.start.y+'년 → '+b.start.y+'년';
  const spec = lifeStage(chart.birth, today) === 'student' ? studentEdition(id) : editions[id];
  const {outlook,advice}=compareEditionScores(id,a.scores,b.scores,spec);
  // 유료판 첫 장도 같은 판단으로 같은 쪽을 먼저 읽는다.
  const judgment = editionJudgment(id,chart,months[0],spec);
  const cause = judgment && (career ? '지금 절기에 ' : '이번 달 ')+judgment.text;
  const axis = judgment?.axis ?? 0;
  const action = spec.student ? spec.advice[axis][Number(judgment?.burden || a.scores[axis] < 60)] : advice;
  return {periods,dates,years,summary:period+' '+outlook,cause,advice:action,
    tg:editionGod(chart,months[0]), up:a.scores[judgment?.axis ?? 0]>=60};
}
