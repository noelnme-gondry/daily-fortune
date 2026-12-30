// A tag names the decision a manuscript supports, not a date or a score.
const drivers = [
  [/귀인/, '도움'], [/삼합|합/, '협업'], [/비견|겁재/, '분배'],
  [/형|편관/, '압박'], [/충|원진|파|해/, '변동'], [/정관/, '평가'],
  [/식신|상관|문창/, '표현'], [/정재/, '유지'], [/편재|역마/, '확장'],
  [/정인|편인|화개/, '검토'], [/도화|홍란/, '관심'],
];
export const mechanism = id => drivers.find(([re])=>re.test(id))?.[1] ?? '기본';
// Retain signs and roles separately. Magnitudes belong to evidence, not
// the semantic key (two strengths can imply the same decision).
const signed = f => f ? {mechanism:mechanism(f[0]),direction:f[1]>0?'help':f[1]<0?'burden':'neutral'} : null;
export function decisionKey(d) {
  const {domain,mechanism,direction,counter,support,timing,stance,target,balance}=d;
  return JSON.stringify([domain,mechanism,direction,counter,support,timing,stance,target,balance]);
}
export function sameJudgment(context) {
  const prior=context.previous?.[0];
  return !!context.main && !!prior?.main && context.main[0]===prior.main[0] &&
    decisionKey(context.decision)===decisionKey(prior.decision);
}
// Compare eligibility and fit before consulting ANY exposure history.
// The last tie breaker may use the evidence key, never the visitor or date.
export function bestEligible(items) {
  let best=-Infinity;
  const group=[];
  for (const item of items) {
    if (!(item.fit>0) || item.fit<best) continue;
    if (item.fit>best) { best=item.fit;group.length=0; }
    group.push(item);
  }
  return group;
}
const targets = {career:'업무',money:'돈',social:'사람',love:'사람',health:'몸',move:'일정',study:'자료'};
export function decide(domain,score,main,counter,scores=[score],support) {
  const primary=signed(main) ?? {mechanism:'기본',direction:'neutral'};
  const high=scores.filter(n=>n>=60).length;
  const timing=scores.length===1?'day':
    scores[0]<45 && high?'earlyLow':
    high===1?'spike':scores.some((n,i)=>n>=60 && scores[i+1]>=60)?'sustained':
    high>1?'scattered':scores.at(-1)>scores[0]?'rising':scores.at(-1)<scores[0]?'falling':'background';
  const caution=score<45 || primary.direction==='burden';
  // 같은 작용이라도 치우친 십신(편·겁·상)은 힘이 고르지 않다. 도움이면 폭을 맞추고, 정한 만큼만 쓴다.
  const uneven=/편인|겁재|상관|편관/.test(main?.[0] ?? '');
  const stance=caution ? (domain==='health' && primary.mechanism!=='변동'?'회복':uneven || score<45?'보류':'조율') :
    score>=60 && !counter && !uneven?'추진':'조율';
  const target=domain==='health' && primary.mechanism==='변동'?'일정':targets[domain];
  const opposing=[counter,support].filter(f=>f && main && f[1]*main[1]<0);
  const net=main && [main,counter,support].reduce((sum,f)=>sum+(f?.[1]??0),0);
  const balance=!main?'none':!opposing.length?'aligned':Math.abs(net)<1e-8?'even':net*main[1]>0?'main':'offset';
  return {domain,...primary,counter:signed(counter),support:signed(support),timing,stance,target,balance};
}

// Read the complete contributions only when a diagnostic consumer asks.
export function periodTrace(context,timeline,action,text) {
  const {main,counter,support,score,shape,decision}=context;
  const used=new Set([main,counter,support].filter(Boolean).map(f=>f[0]));
  const remaining=timeline.rows.map(([label,row])=>[label,[...row].filter(([id])=>!used.has(id))]);
  return {cat:decision.domain,score,main,counter,support,shape,scores:[...context.scores],decision,remaining,
    decisionKey:decisionKey(decision),selection:context.selection,manuscript:context.manuscript,interval:context.interval,action,text};
}
