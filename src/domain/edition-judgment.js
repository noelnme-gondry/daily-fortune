// 무료 미리보기와 유료판이 같은 달을 같은 결론으로 읽게 하는 공통 판단.
// 문구를 고르기 전에 어느 쪽을 먼저 볼지와 그 원인만 정한다. 유료 원고는 여기서 불러오지 않는다.
import { causes } from '../content/edition-causes.js';
import { editions } from '../content/editions.js';
import { issue } from './edition-actions.js';
import { monthEvidence, theme } from './edition-evidence.js';

export const closeGap = 5;

// 가장 큰 근거가 부담이거나, 도움이어도 반대 작용이 절반을 넘으면 그 부담이 결정을 제약한다.
export function constraint(facts) {
  if (!facts) return null;
  const {first,counter}=facts;
  if (first.value<0) return first;
  return counter && Math.abs(counter.value)*2>=first.value ? counter : null;
}

// ① 물어본 쪽에 걸린 부담 ② 반대쪽에 걸린 부담이나 뒤처진 쪽 ③ 물어본 쪽 순서로 본다.
export function chooseAxis(facts, scores, requested) {
  const peer=1-requested, gap=scores[requested]-scores[peer];
  if (!facts[requested]) return facts[peer] ? peer : null;
  if (constraint(facts[requested])) return requested;
  return facts[peer] && (constraint(facts[peer]) || gap>=closeGap) ? peer : requested;
}

export const leadingAxis = ([a,b]) => b>a ? 1 : 0;

export function editionJudgment(id, chart, month) {
  const scores=month.scores ?? [month.move,month.rise];
  const facts=monthEvidence(id,chart,month).map((signals,i)=>issue(id,signals,scores[i]));
  const lead=leadingAxis(scores);
  const axis=chooseAxis(facts,scores,lead);
  if (axis===null) return null;
  const burden=constraint(facts[axis]);
  const cause=burden || facts[axis].first;
  const {pair}=editions[id];
  const trailing=axis!==lead && Math.abs(scores[0]-scores[1])>=closeGap;
  const reason=pair[axis]+'에는 '+causes[theme(cause.key)][Number(cause.value<0)]+'.';
  return { axis, lead, cause, burden:Boolean(burden), trailing,
    text:(trailing ? '점수가 낮은 '+pair[axis]+'부터 살펴봐요. ' : '')+reason };
}
