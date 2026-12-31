import { studentWorkbooks } from '../content/student-workbooks.js';
import { causes } from '../content/edition-causes.js';
import { studentActions } from './student-actions.js';
import { editionGod } from '../domain/editions.js';
import { josa, groupOf } from '../engine/core.js';
import { dayEvidence, monthEvidence, natalBasis, origin, theme } from '../domain/edition-evidence.js';

const signed = (chart, signal, period) => origin(chart, signal, period) + (signal.value > 0 ? ' 도움' : ' 부담');

// 같은 비교 항목 안에서만 대안을 고른다. 공개 견본을 먼저 배정한 뒤 해당 책에서 아직 안 쓴 일을 우선한다.
export function studentAction(id, axis, group, used) {
  const options = studentActions[id].steps[axis];
  const activity = [...options.slice(group), ...options.slice(0, group)].find(line => !used?.has(line)) ?? options[group];
  used?.add(activity);
  return activity;
}

export function studentNatal(id, chart, axis, used) {
  const basis = natalBasis(chart);
  return { ...basis, action: studentAction(id, axis, basis.index, used) };
}

// 같은 채점 근거의 출처·부호를 보존한다. 어른용 조언을 쓴 뒤 어휘를 치환하지 않는다.
export function studentTip(id, spec, chart, month, axis, cause, used) {
  const signal = cause ?? monthEvidence(id, chart, month)[axis][0];
  const score = (month.scores ?? [month.move, month.rise])[axis];
  const care = score < 60 || signal?.value < 0;
  const item = spec.pair[axis];
  // 표지와 무료 비교는 같은 행동을 쓴다. 다른 달은 그달의 지지와 실제로 작용한 십신을 우선한다.
  const group = groupOf(signal?.key);
  const branch = groupOf(editionGod(chart, month));
  const focus = group >= 0 ? group : branch;
  const action = cause ? spec.advice[axis][Number(care)] : studentAction(id, axis, focus, used);
  const situation = studentActions[id].context[axis];
  const period = month.mid ? month.start.y + '년 ' + month.term + '부터' : month.label + '에';
  return {
    label: item + ' · ' + (signal ? signed(chart, signal) : score + '점'),
    reason: signal ? period + ' ' + situation + '는 ' + causes[theme(signal.key)][Number(signal.value < 0)] + '.' : item + ' ' + score + '점이에요.',
    action,
  };
}

export function studentDay(chart, date, key, action) {
  const [signal] = dayEvidence(chart, date, key);
  return { label: signal ? signed(chart, signal, '일진') : '', action };
}

export function studentNotes(id, spec) {
  const data = studentWorkbooks[id], actions = studentActions[id];
  const [left, right] = spec.pair;
  const first = (a, b) => `${josa(a,'이/가')} 앞서는 달에 먼저 해 볼 일을 정하고, ${josa(b,'이/가')} 앞서는 달에 계획을 다시 살펴보세요.`;
  return {
    ...data, student: true, map: left + ' · ' + right, example: data.sample,
    prompts: spec.units || spec.offsets ? null : ['내가 하고 싶은 말', '친구에게 물어볼 말', '함께 정한 일'],
    choice: [left + ' 쪽이 앞서는 달', right + ' 쪽이 앞서는 달', '두 점수가 비슷한 달'],
    split: [first(left, right), first(right, left)],
    together: actions.together, date: actions.date, basis: actions.basis ?? spec.basis,
    equal: '두 달의 점수가 같아요. ' + actions.together,
    peak: [first(left, right), first(right, left), `${josa(left,'과/와')} ${josa(right,'이/가')} 모두 최고점인 달에 어느 쪽을 먼저 살펴볼지 정하세요.`],
    lift: actions.lift, limit: actions.limit,
  };
}
