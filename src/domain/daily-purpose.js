import { rolePurposes } from '../content/daily-roles.js';
import { checks } from '../content/purpose-checks.js';
import { lovePractice } from '../content/purpose-love.js';
import { practice } from '../content/purpose-practice.js';
import { focusPurposes } from '../content/daily-purpose-focus.js';
import { otherPurposes } from '../content/daily-purpose.js';
import { dailyTasks, reserveChecks } from '../content/daily-response.js';
import { hash } from '../engine/core.js';

const example = ([headline,scene,action]) => {
  const id='대응-'+hash(action);
  return {id,headline,scene,action,topic:id,advice:id};
};
const titles={
  interest:'서로에게 관심을 보일 기회를 찾아봐.',
  exam:'시험에 대비해 한 가지를 점검해 봐.',
  clarity:'집중이 잘될 때 공부한 내용을 정리해 봐.',
  depth:'궁금한 부분을 한 단계 더 파고들어 봐.',
  jealousy:'비교하는 마음이 들 때는 한발 물러서 봐.',
  trust:'작은 행동으로 신뢰를 쌓아 봐.',
  disagreement:'말이 엇갈릴 때는 차근차근 확인해 봐.',
  support:'도움을 주고받을 때 필요한 걸 짚어 봐.',
  offer:'돈이 오가는 제안을 꼼꼼히 살펴봐.',
  steady:'정기적으로 들어오는 돈을 기준으로 계획해 봐.',
};
const purposes=new Map();
for (const [field,rules] of Object.entries(dailyTasks)) {
  const legacy=rules.map(row=>typeof row[0]==='string'?row:['task-'+hash(row[0].source),...row]);
  const all=[...(rolePurposes[field]??[]),...(focusPurposes[field]??otherPurposes[field]),...legacy];
  purposes.set(field,all.map(([id,subject,accept,...rows])=>({id,subject,accept,precise:rolePurposes[field]?.some(r=>r[0]===id),rows:[
    ...rows.map(example),...(checks[id]??[]).map(example),
    ...(field==='love' ? lovePractice[id]??[] : []).map(example),
    ...(field==='health' ? [] : practice[id]??[]).map(([scene,action])=>example([titles[id],scene,action])),
  ]})));
}

// No exposure data here. Lock the task to the leading interpretation,
// not a secondary cause or an incidental word in a later sentence.
export function dailyPurpose(field,reason) {
  const lead=reason.split(/(?:지만|고|는데|도|서), |[.!?] /,1)[0];
  let best;
  for (const rule of purposes.get(field)) {
    const match=rule.subject.exec(lead);
    if (match && (!best || (rule.precise===best.precise && match.index<best.index))) {
      best={...rule,index:match.index,term:match[0]};
    }
  }
  if (!best) return null;
  if (best.precise) return best;
  const rows=[...best.rows];
  for (const rule of purposes.get(field)) {
    if (rule.id===best.id || !rule.subject.test(lead)) continue;
    rows.push(...rule.rows.filter(r=>best.accept.test(r.action)));
  }
  for (const [subject,...row] of reserveChecks[field]) {
    if (subject.test(lead) && best.accept.test(row[2])) rows.push(example(row));
  }
  return {...best,rows};
}

// Catalog access by explicit editorial ID. No text matcher participates.
export function authoredRows(field,id) {
  return purposes.get(field).filter(entry=>entry.id===id).flatMap(entry=>entry.rows);
}
