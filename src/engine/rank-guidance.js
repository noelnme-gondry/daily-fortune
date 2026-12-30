import { tr } from '../i18n/runtime.js';
import { term } from '../i18n/terms.js';
import T from '../content/text.js';
import { ELEMENT_PRACTICE, REPAIR_ACTION } from '../content/rank-advice.js';
import { rankScore, rankReasons, RANK_CATS } from './rank.js';

// 랭킹의 보정 제안을 띠나 전체 등수만으로 고르지 않는다.
function application(chart,key,action) {
  const count = chart.counts;
  if (key==='balance' && count) {
    const high = Math.max(...count), low = Math.min(...count);
    const names = value => count.flatMap((n,i)=>n===value?[T.element[i].name]:[]).join(tr('·',', '));
    if (high!==low) return tr('원국의 글자 수로 보면 '+names(high)+' 쪽이 많고 '+names(low)+' 쪽이 적습니다. 빈자리를 꼭 채워야 한다는 뜻은 아닙니다.',
      'In the visible pillars, '+names(high)+' occurs most often and '+names(low)+' least often. A gap does not mean that anything must be added.');
  }
  if (key==='yong') {
    const e=chart.roles.yong;
    const name = T.element[e].name;
    return tr('도움이 되는 오행은 '+name+'입니다. 색이나 방향은 이 성질을 떠올리는 상징으로만 봅니다.',
      'The supporting element is '+name+'. The associated colors and directions are symbolic.');
  }
  if (key==='center') return chart.strong
    ? tr('혼자 결정할 수 있는 일도 함께 맡은 사람이 있다면 의견을 들을 여지를 두세요.', 'When you share a task, leave room for the other person to weigh in.')
    : tr('혼자 감당하기 버거운 일은 도와줄 사람이 있는 시간에 맞추면 수월합니다.', 'A demanding task can be easier when someone is available to help.');
  return action;
}

export function rankGuidance(chart, rank) {
  const supports = [['용신', chart.roles.yong], ['희신', chart.roles.hee]].map(([role, element]) => ({
    role: term(role), element, name: T.element[element].name, colors: T.element[element].color,
    direction: T.element[element].dir, ...ELEMENT_PRACTICE[element],
  }));
  const repairs = rank.reasons.filter((r) => r.pts < 0).sort((a, b) => a.pts - b.pts).map((r) => {
    const [title, action, caution] = REPAIR_ACTION[r.key];
    return { ...r, title, action:application(chart,r.key,action), caution };
  });
  const gi = chart.roles.gi;
  return { supports, repairs, caution: { name: T.element[gi].name, text: ELEMENT_PRACTICE[gi].caution } };
}

export function rankHighlights(chart, average) {
  const score = rankScore(chart);
  const reasons = rankReasons(score, average);
  return {
    strengths: reasons.filter((r) => r.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, 2),
    weaknesses: reasons.filter((r) => r.pts < 0).sort((a, b) => a.pts - b.pts).slice(0, 2),
    weakest: RANK_CATS.map(([key, name]) => ({ key, name, score: score.cats[key] })).sort((a, b) => a.score - b.score)[0],
  };
}
