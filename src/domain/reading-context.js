// Match the interpretation to a scored cause, never to a person's name,
// a calendar offset or the position of a text in a rotation.
import { bandOf } from './score-band.js';
import { hash } from '../engine/core.js';

const focus = [
  [/비견|합|삼합|귀인/, /동료|같이|함께|협력|공유|상대|도움|나누|부탁|약속|동행|협업/],
  [/겁재|충|형|원진|간충/, /비교|경쟁|정산|갚|입금|돌려|지출|갈등|말|충돌|변경|여유|조심|다툼|늦|거리/],
  [/식신|상관|문창/, /기술|표현|아이디어|제안|설명|초안|발표|생각|대화|먹|알리|전달|연습/],
  [/편인|정인|화개/, /자료|검토|집중|혼자|복습|배우|배운|확인|충전|쉬|휴식|잠|조용|기록/],
  [/정관|편관/, /평가|보고|맡|책임|약속|기한|마감|부담|조정|정리|우선|실수|압박|무리/],
  [/정재/, /꾸준|고정|수입|일정|지키|예산|습관|계획|반복|평소/],
  [/편재|역마/, /기회|넓|새로|이동|멀리|낯선|길|방문|여행|바깥|제안|거래/],
  [/도화|홍란/, /관심|눈길|마음|인연|첫인상|소개|연락/],
];
export function topicFit(text,id) {
  return Number(focus.some(([key,words])=>key.test(id) && words.test(text)));
}
export function readingContext(cat,score,{main,counter,support},timeline) {
  const scores = timeline.scores;
  const factors = [main,counter,support].map(f=>f && [f[0],Math.sign(f[1])]);
  const shape = [scores.filter(n=>n>=60).length,scores.filter(n=>n<45).length,
    Math.max(...scores)-Math.min(...scores), Math.sign(scores.at(-1)-scores[0])];
  const presence = [main,counter,support].map(f=>f && timeline.rows.filter(([,row])=>
    Math.sign(f[1])*(row.get(f[0])||0)>0.25).length);
  const key=JSON.stringify([cat,score,factors,shape,presence]);
  const strength = main && timeline.rows.map(([,row])=>(row.get(main[0])||0)*Math.sign(main[1]));
  const max = strength && Math.max(...strength);
  const peaks = max>0.25 ? timeline.rows.filter((_,i)=>strength[i]===max) : [];
  const peak = peaks.length && peaks.length<=2 ? peaks.map(x=>x[0]).join('·') : '';
  return {score,main,counter,support,scores,shape,key,peak};
}
// Rank only the candidates for this role, direction and score band.
function rankOptions(context, choices, role, seen) {
  const {main,counter,support,scores,shape,key} = context;
  const [good,low,spread] = shape;
  const sustained = scores.some((x,i)=>x>=60 && scores[i+1]>=60);
  const aim = low && spread>=15 ? /여유|미리|확인|한 번|쉬|줄이|피하|살펴/ :
    sustained ? /같이|다음|계획|이어|나눠|꾸준|진행/ :
    good ? /하나|먼저|짧|바로|잠깐|한 가지/ : /하던|평소|정리/;
  // Penalise a repeated decision, including one clause of a multi-sentence
  // action. Never delete any clause from the selected action.
  let best=-Infinity, chosen;
  for (const option of choices) {
    const fit = topicFit(option,main?.[0])*2 + topicFit(option,(counter||support)?.[0])
      + Number(aim.test(option));
    const reused = option.split(/(?<=[.!?])\s+/).some(line=>seen.has(line));
    const value = fit*0.26 + hash(option+'|'+role+'|'+key)/4294967296 - (reused ? 2.1 : 0);
    if (value>best) { chosen=option; best=value; }
  }
  return chosen;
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
    const same=past.findLast(t=>t.key===p.key);
    let bank=choices;
    if (p!==context) {
      if (poolForEarlier) bank=poolForEarlier(p);
      else if (role.startsWith('effect:')) {
        const factor=x=>[x.main,x.counter,x.support].find(f=>f && role==='effect:'+f[0]);
        if (!(factor(p)?.[1]*factor(context)?.[1]>0)) bank=null;
      } else if (role!=='calendar' && bandOf(context.score)!==bandOf(p.score)) bank=null;
    }
    if (!bank?.length) { decisions.push({key:p.key});continue; }
    const used=new Set(past.flatMap(t=>t.choice?.split(/(?<=[.!?])\s+/)??[]));
    const choice=same && bank.includes(same.choice) ? same.choice : rankOptions(p,bank,role,used);
    decisions.push({key:p.key,choice});
  }
  return decisions.at(-1).choice;
}
