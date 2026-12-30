import { pairCriteria, leadingCriteria } from '../content/edition-pairs.js';
import { checks } from '../content/decision-conditions.js';
import { editions } from '../content/editions.js';
import { issue } from './edition-actions.js';
import { origin, theme } from './edition-evidence.js';

// 한 지표가 앞설 때, 그 결정을 실제로 제약하는 지표를 읽는다.
// ① 반대 작용이 큰 쪽 ② 두 지표가 갈리면 뒤처진 쪽 ③ 요청한 지표 순.
// 양쪽이 비슷하고 뚜렷한 제약이 없으면 기존의 긍정 해석을 유지한다.
const lenses=['비겁','식상','재성','관성','인성'];
const topics=[['people','clash'],['make','notice'],['chance','steady'],['rule','pace'],['learn','change']];
function constraint(facts) {
  if (!facts) return null;
  const {first,counter}=facts;
  if (first.value<0) return first;
  return counter && Math.abs(counter.value)*2>=first.value ? counter : null;
}
export function editionChoice(id,chart,axes,scores,requested,used) {
  const facts=axes.map((signals,i)=>issue(id,signals,scores[i]));
  const focus=facts[requested];
  if (!focus) return null;
  const peer=1-requested;
  const gap=scores[requested]-scores[peer];
  const limit=constraint(focus);
  const axis=limit ? requested : (constraint(facts[peer]) || gap>=5 ? peer : requested);
  const selected=facts[axis];
  if (!selected) return null;
  const burden=constraint(selected);
  if (!burden && scores[axis]>=60 && Math.abs(gap)<5) return null;
  const cause=burden || selected.first;
  const topic=theme(cause.key);
  const candidates=chart.groupW.map((weight,index)=>({
    index,fit:weight+(topics[index].includes(topic)?1:0),
  })).filter(x=>chart.groupW[x.index]>0).sort((a,b)=>b.fit-a.fit);
  // 공동 우세에서 표 순서로 결론을 내리지 않는다.
  if (!candidates.length || (candidates.length>1 && Math.abs(candidates[0].fit-candidates[1].fit)<1e-8)) return null;
  const {index}=candidates[0];
  // 원국에서 특히 강한 성향과 다른 작용이 월운·세운에 겹칠 때에는
  // 두 조건을 동시에 처리할 수 있는 사례를 우선한다.
  const lead=chart.groupW.indexOf(Math.max(...chart.groupW));
  const second=topics.findIndex(t=>t.includes(topic));
  const unique=chart.groupW.lastIndexOf(chart.groupW[lead])===lead;
  // 1장 원국에서 이미 선택되는 주·부성향의 조합은 양보한다.
  const runnerUp=[...chart.groupW].sort((a,b)=>b-a)[1];
  const reserved=chart.groupW[second]===runnerUp && chart.groupW.indexOf(runnerUp)===chart.groupW.lastIndexOf(runnerUp);
  const pairText=!reserved && unique && second>=0 && second!==lead && chart.groupW[second]>0
    && (lead<second?pairCriteria:leadingCriteria)[id][''+lead+second];
  const pairParts=pairText && pairText.split(/(?<=\.) /);
  const specific=pairParts && pairParts.length===2 && !used.has(pairText)
    && !pairParts.some(line=>used.has(line)) && selected.counter;
  const [reason,action]=specific ? pairParts : checks[id][index][axis].split(/(?<=\.) /);
  const key=specific ? pairText : [id,'조건',index,axis].join('/');
  if (!action || [key,reason,action].some(x=>used.has(x))) return null;
  const pair=editions[id].pair;
  const sign=cause.value<0?' 부담':' 도움';
  const label=pair[axis]+' · '+origin(chart,cause)+sign+' · 원국 '+lenses[specific?lead:index];
  return {label,reason,action,keys:[key],axis,cause,contextual:true};
}
