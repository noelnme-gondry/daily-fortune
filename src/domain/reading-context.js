import { priorities, taskFit } from './judgment.js';
import { selectReading } from './reading-plan.js';
// Match the interpretation to a scored cause, never to a person's name,
// a calendar offset or the position of a text in a rotation.
import { bestEligible, decide, sameJudgment } from './reading-decision.js';
import { practiceScope, scopedTag } from '../content/grounded-practice.js';
import { actionTag, clauses } from '../content/decision-tags.js';
import { bandOf } from './score-band.js';
import { hash } from '../engine/core.js';

export function readingContext(cat,score,{main,counter,support},timeline) {
  const scores = timeline.scores;
  const factors = [main,counter,support].map(f=>f && [f[0],Math.sign(f[1])]);
  const shape = [scores.filter(n=>n>=60).length,scores.filter(n=>n<45).length,
    Math.max(...scores)-Math.min(...scores), Math.sign(scores.at(-1)-scores[0])];
  const presence = [main,counter,support].map(f=>f && timeline.rows.filter(([,row])=>
    Math.sign(f[1])*(row.get(f[0])||0)>0.25).length);
  const decision=decide(cat,score,main,counter,scores,support);
  const key=JSON.stringify([cat,score,factors,shape,presence]);
  const strength = main && timeline.rows.map(([,row])=>(row.get(main[0])||0)*Math.sign(main[1]));
  // 이미 지난 날은 결론을 정하는 데는 쓰되, 날짜로 권하지는 않는다.
  const from = timeline.from ?? 0;
  const max = strength && Math.max(...strength.slice(from));
  const peaks = max>0.25 ? timeline.rows.filter((_,i)=>i>=from && strength[i]===max) : [];
  const peak = peaks.length && peaks.length<=2 ? peaks.map(x=>x[0]).join('·') : '';
  return {score,main,counter,support,scores,shape,key,peak,decision,natal:timeline.natal,from};
}
// Rank only the candidates for this role, direction and score band.
const actions=new Set(['practice','conflict','stretch']);
export function rankOptions(context, choices, role, seen, repeat) {
  const {decision,key}=context;
  // Equal counts of favourable days need not mean equally steady
  // progress. Use the band distribution, not dates or participant IDs.
  const distribution=(role==='practice' && context.scores.length>7) || (role==='conclusion' && context.intent) ?
    JSON.stringify([key,context.scores.filter(n=>n>=75).length,
      context.scores.reduce((n,v,i,a)=>n+Number(i>0 && bandOf(v)!==bandOf(a[i-1])),0)]) : key;
  // For weekly introductions distinguish runs of sustained support
  // from isolated high days, without using the date or the reader.
  const tieKey=role==='conclusion' && context.intent && context.scores.length===7 ?
    JSON.stringify([distribution,context.scores.map(bandOf)]) : distribution;
  const isAction=actions.has(role);
  const candidates=choices.map(option=>{
    const specific=role==='practice' && scopedTag(option);
    if (specific) {
      const fit=specific.scope===practiceScope(context)?3:0;
      const tag={...specific,fit,generic:false,via:'driver',requires:{domain:decision.domain,main:context.main[0],direction:context.main[1]>0?'help':'burden'},...clauses(option)};
      return {option,tag,fit};
    }
    const tag=isAction?actionTag(decision,option):null;
    // Non-action pools already correspond to a specific domain, band
    // or signed effect. They are alternatives within that same claim.
    return {option,tag,fit:isAction ? tag?.fit??0 : 1};
  });
  const eligible=bestEligible(candidates);
  // 단독 근거의 전용 원고는 원래의 편집 순서를 존중한다. 다른 작용이
  // 개입하면 같은 과제 중 그 제약을 처리하는 행동을 우선한다.
  const plan=role.startsWith('intent:') && context.natal && context.counter && priorities(context);
  let top=eligible;
  if (plan) {
    for (const item of eligible) {
      const {rank,tag}=taskFit(plan,item.option.text??item.option);
      item.task=tag;
      item.rank=rank;
    }
    const unused=eligible.filter(x=>!seen.has(x.task) && !seen.has(x.option.text??x.option));
    const bank=unused.length?unused:eligible;
    const best=Math.max(...bank.map(x=>x.rank));
    top=bank.filter(x=>x.rank===best);
  }
  const winner=top.find(x=>x.option===repeat) ?? selectReading(top.map(x=>({
    ...x,seen:(x.tag?.verb && seen.has(x.tag.verb)) || (x.option.text??x.option).split(/(?<=[.!?])\s+/).some(line=>seen.has(line)),
    tie:hash((x.option.text??x.option)+'|'+role+'|'+tieKey),
  })));
  return {choice:winner?.option??'',task:winner?.task,tag:winner?.tag,eligible:candidates.filter(x=>x.fit>0).length,top:top.length};
}

// Reconstruct accepted choices in chronological order. The previous
// implementation compared the first candidate of each period, even if
// that candidate had been displaced. No dependence on visit order.
export function selectFor(context, choices, role, poolForEarlier) {
  const window=context.scores.length===7 ? 4 : 3;
  const periods=[...(context.previous??[])].reverse();
  periods.push(context);
  const decisions=[];
  for (const p of periods) {
    const past=decisions.slice(-window);
    const same=role.startsWith('intent:') ? null : past.findLast(t=>t.key===p.key && t.timing===p.decision?.timing);
    let bank=choices;
    if (p!==context) {
      if (poolForEarlier) bank=poolForEarlier(p);
      else if (role.startsWith('effect:')) {
        const factor=x=>[x.main,x.counter,x.support].find(f=>f && role==='effect:'+f[0]);
        if (!(factor(p)?.[1]*factor(context)?.[1]>0)) bank=null;
      } else if (role!=='calendar' && bandOf(context.score)!==bandOf(p.score)) bank=null;
    }
    if (!bank?.length) { decisions.push({key:p.key});continue; }
    const used=new Set(past.flatMap(t=>(t.choice?.text??t.choice)?.split(/(?<=[.!?])\s+/)??[]));
    for (const t of past) {
      if (t.verb) used.add(t.verb);
      if (t.task) used.add(t.task);
    }
    const selected=rankOptions(p,bank,role,used,same?.choice);
    const {choice}=selected;
    if (p===context && actions.has(role)) {
      const slot=role==='stretch'?'interval':'manuscript';
      context[slot]=selected.tag ?? {id:null,omitted:true};
      context.selection??={};
      context.selection[slot]={eligible:selected.eligible,top:selected.top,fit:selected.tag?.fit??0};
      if (slot==='manuscript') context.continues=!!choice && sameJudgment(context) && choice===past.at(-1)?.choice;
    }
    decisions.push({key:p.key,timing:p.decision?.timing,choice,task:selected.task,verb:selected.tag?.verb});
  }
  return decisions.at(-1).choice;
}
