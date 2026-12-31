import { studentWorkbooks } from '../content/student-workbooks.js';
import { causes } from '../content/edition-causes.js';
import { studentScenes, studentTasks } from '../content/student-life.js';
import { editionGod } from '../domain/editions.js';
import { josa, groupOf } from '../engine/core.js';
import { dayEvidence, monthEvidence, origin, theme } from '../domain/edition-evidence.js';

const signed = (chart, signal, period) => origin(chart, signal, period) + (signal.value > 0 ? ' 도움' : ' 부담');

// 같은 채점 근거의 출처·부호를 보존한다. 어른용 조언을 쓴 뒤 어휘를 치환하지 않는다.
export function studentTip(id, spec, chart, month, axis, cause) {
  const signal = cause ?? monthEvidence(id, chart, month)[axis][0];
  const score = (month.scores ?? [month.move, month.rise])[axis];
  const care = score < 60 || signal?.value < 0;
  const item = spec.pair[axis];
  // 표지와 무료 비교는 같은 행동을 쓴다. 다른 달은 그달의 지지와 실제로 작용한 십신을 우선한다.
  const group = groupOf(signal?.key);
  const branch = groupOf(editionGod(chart, month));
  const focus = group >= 0 ? group : branch;
  const row = studentScenes[id]?.[focus];
  const task = row ? row[2 + (branch + axis + Number(care)) % 3] : studentTasks[id][(focus + axis) % 5];
  return {
    label: item + ' · ' + (signal ? signed(chart, signal) : score + '점'),
    reason: signal ? causes[theme(signal.key)][Number(signal.value < 0)] + '.' : item + ' ' + score + '점이에요.',
    action: cause ? spec.advice[axis][Number(care)] : task,
  };
}

export function studentDay(chart, date, key, action) {
  const [signal] = dayEvidence(chart, date, key);
  return { label: signal ? signed(chart, signal, '일진') : '', action };
}

export function studentNotes(id, spec) {
  const data = studentWorkbooks[id];
  const [left, right] = spec.pair;
  const first = (a, b) => `${josa(a,'이/가')} 앞서는 달에 먼저 해 볼 일을 정하고, ${josa(b,'이/가')} 앞서는 달에 계획을 다시 살펴보세요.`;
  return {
    ...data, student: true, map: left + ' · ' + right, example: data.sample,
    prompts: spec.units || spec.offsets ? null : ['내가 하고 싶은 말', '친구에게 물어볼 말', '함께 정한 일'],
    choice: [left + ' 쪽이 앞서는 달', right + ' 쪽이 앞서는 달', '두 점수가 비슷한 달'],
    split: [first(left, right), first(right, left)],
    together: '그달의 학교 일정과 쉬는 시간을 먼저 확인해 보세요.',
    equal: '두 항목이 모두 동점이에요. 함께할 사람이 편한 달을 물어보세요.',
    peak: [first(left, right), first(right, left), '두 항목이 가장 높은 달에 함께 해 볼 작은 계획을 세워 보세요.'],
    lift: '그때까지 해 보고 싶은 일을 한 가지 정해 두세요.',
    limit: '두 점수가 모두 오를 때까지 기다리기보다 지금 더 필요한 쪽을 먼저 살펴보세요.',
  };
}
