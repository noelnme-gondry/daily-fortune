import { balance } from '../content/edition-balance.js';
import { editions } from '../content/editions.js';
import { origin, theme } from './edition-evidence.js';
import { takeDecision } from './reading-plan.js';

// 앞뒤 두 질문에서 각자 가장 크게 작용한 별개의 근거가 있어야 한다.
// 한 방향 안에서조차 도움과 부담이 팽팽하면 그쪽을 먼저 풀어야 하므로 여기서는 보류한다.
export function combinedQuestion(id,chart,axes,used) {
  const [left,right]=axes.map(signals=>signals[0]);
  if (!left || !right || theme(left.key)===theme(right.key)) return null;
  if (axes.some(([main,...rest])=>rest.some(f=>f.value*main.value<0 && Math.abs(f.value)*3>=Math.abs(main.value)*2))) return null;
  const index=left.value>0 ? (right.value>0 ? 3 : 0) : right.value>0 ? 1 : 2;
  const [reason,action]=balance[id][index];
  const label=[left,right].map((f,i)=>editions[id].pair[i]+' · '+origin(chart,f)+(f.value>0?' 도움':' 부담')).join(' / ');
  return takeDecision([{fit:1,intent:id+'/동시조건/'+index,evidence:[left,right],label,reason,action,parts:[reason]}],used);
}
