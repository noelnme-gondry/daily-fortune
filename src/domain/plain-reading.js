import { interpretation, constrain, rhythmPlan } from './interpretation.js';
import { repeatedOpening } from './reading-openings.js';
// 결론의 표현은 날짜에 따라 바뀌어도 조언은 해당 분야의 근거에서만 얻는다.
import { periodTrace } from './reading-decision.js';
import { practiceScope, scopedChoices, scopedTitles } from '../content/grounded-practice.js';
import { registerActions, registerExtra } from '../content/decision-tags.js';
import { decisionsFor, describeDecision } from '../content/driver-decisions.js';
import { readingContext, selectFor } from './reading-context.js';
import { driverImpact } from '../content/driver-impact.js';
import { TITLE, CONCLUSION, ACTION, pairedReason, reasonText, sharedRelationReason } from '../content/plain-reading.js';
import { periodChoices } from './period-practice.js';
import { hash } from '../engine/core.js';

import { bandOf as plainBand } from './score-band.js';
export { plainBand };
const rotate = (list, seed) => list[((seed % list.length) + list.length) % list.length];

// seed: 하루·한 주는 날짜 순번(연속한 날에 다른 문장), 달·해는 기간 열쇠의 해시
// used: 같은 날 다른 분야에서 이미 쓴 이유 문장. 귀인처럼 모든 분야에 걸리는 요인이 일곱 번 반복되지 않게 한다.
export function plainReading(cat, score, { main, counter, unit, seed, elW, used }) {
  const band = plainBand(score);
  const fill = text => text.replaceAll('{U}', unit);
  const reasons = [];
  const fresh = text => text && !used?.has(text) ? (used?.add(text), text) : null;
  const first = main && fresh(reasonText(main[0], main[1], cat, false, elW));
  if (first) reasons.push(first);
  const counterOk = counter && counter[0] !== main?.[0];
  const second = counterOk && (first ? fresh(reasonText(counter[0], counter[1], cat, true, elW)) : null);
  if (second) reasons.push((counter[1] < 0 ? '다만 ' : '그래도 ') + second);
  else if (!first && counterOk) { const alone = fresh(reasonText(counter[0], counter[1], cat, false, elW)); if (alone) reasons.push(alone); }
  return {
    band,
    title: fill(rotate(TITLE[cat][band], hash(`t${seed}`))),
    conclusion: fill(rotate(CONCLUSION[cat][band], seed)),
    reason: reasons.join(' '),
    action: unit === '날' ? '' : rotate(ACTION[cat][band], seed * 3 + 2),
  };
}
// Compare the field's daily scores, not the overall calendar. Tied
// windows stay tied. A small difference is not a reason to move a plan.
// For a flat month compare shorter stretches, so one hectic week isn't
// mistaken for the whole month. Round only after averaging each interval.
function windowMeans(days, i, size) {
  const means = [];
  for (let start = 0; start < days.length; start += size) {
    const rows = days.slice(start, start + size);
    means.push(Math.round(rows.reduce((sum, row) => sum + row[i], 0) / rows.length));
  }
  return means;
}
// Each decision is useful at a different point of a plan. Pick inside
// the field, preserve the measured low and high windows, including ties.
const calendarPlans = {
  career:['초안을 공유','역할을 의논','밀린 일을 마무리','새 일을 제안','결과를 보고','인수인계를 시작'],
  money:['고정 지출을 정리','정산을 요청','비용을 비교','쓸 금액을 확정','지급 조건을 의논','필요한 물건을 구입'],
  love:['만날 날을 의논','서운한 마음을 표현','둘만의 시간을 마련','다음 계획을 제안','고마운 마음을 표현','오래 미룬 얘기를 시작'],
  move:['먼 곳을 방문','여러 곳에 들를 일정을 소화','약속 장소를 답사','바깥 볼일을 해결','새로운 길을 탐색','여행을 시작'],
  health:['가벼운 운동을 시작','오래 걸리는 일정을 소화','생활 습관을 조정','활동량을 조절','운동을 재개','야외 활동을 계획'],
  social:['도움을 요청','친구를 초대','오해를 해소','새 모임에 참여','공동 작업을 시작','역할을 조율'],
  study:['새 단원을 시작','자료를 정리','어려운 문제에 도전','배운 내용을 복습','발표를 연습','문서를 검토'],
};
function comparePeriods(means, labels, cat, slot) {
  const high = Math.max(...means), low = Math.min(...means);
  if (high - low < 4) return '';
  const at = value => labels.filter((_, j) => means[j] === value).join('·');
  const a = at(low), b = at(high);
  if (slot?.intent) {
    const topic=slot.intent.title;
    const change=high<60?'부담이 덜합니다.':low>=60?'조금 더 여유롭습니다.':'여유가 있습니다.';
    if (topic) return topic+'하기에는 '+a+'보다 '+b+' 쪽이 '+change;
    return '평균 점수를 비교하면 '+a+'보다 '+b+'에 '+change;
  }
  if (slot!==undefined) {
    const scope=slot?.decision && practiceScope(slot);
    if (scope) {
      const subject={sale:'거래 조건을 확인',reschedule:'일정을 조정',earnings:'수입 조건을 확인',explore:'한 주제를 탐구',apply:'배운 내용을 활용',
        route:'경로를 점검',errands:'볼일을 처리',peer:'동료와 의논',rival:'서로의 방법을 공유',pace:'활동 시간을 조절'}[scope];
      return subject+'하기에는 '+a+'보다 '+b+' 쪽이 '+(high<60?'부담이 덜합니다.':'여유롭습니다.');
    }
    const plan=typeof slot==='object' ? selectFor(slot,calendarPlans[cat],'calendar') : rotate(calendarPlans[cat],slot);
    if (slot.scores && high<60) return plan+'해야 한다면 '+a+'보다 '+b+' 쪽이 부담이 적습니다.';
    if (slot.scores && low>=60) return plan+'하기에는 '+a+'도 괜찮지만 '+b+' 쪽이 더 좋습니다.';
    return plan+'할 시기를 고른다면 '+a+'보다 '+b+' 쪽이 상대적으로 여유롭습니다.';
  }
  return {
    career: `일을 제안할 시기를 고른다면 ${a}보다 ${b} 쪽이 한결 수월합니다.`,
    money: `지출에 더 신경 쓸 때는 ${a} 무렵이고, 상대적으로 여유가 있는 때는 ${b}입니다.`,
    love: `마음을 꺼내기에는 ${a}보다 ${b} 쪽이 조금 더 편하겠습니다.`,
    move: `바깥 일정은 ${a}에 몰아 잡기보다 ${b}에도 나누는 편이 좋겠습니다.`,
    health: `활동량을 늘릴 계획이라면 ${a}보다 ${b}에 여유를 두고 시작해 보세요.`,
    social: `여럿이 만나는 자리는 ${a}보다 ${b}에 더 편하게 어울릴 수 있겠습니다.`,
    study: `집중이 필요한 일은 ${a}보다 ${b}에 시간을 넉넉히 잡아 보세요.`,
  }[cat];
}
export function monthRhythm(days, i, cat, slot) {
  const from = slot?.from ?? 0;
  // 남은 날만 견준다. 이미 지난 구간은 후보에서 뺀다.
  const compare = spans => {
    const left = spans.map(([label,a,b]) => [label,days.slice(Math.max(a,from),b)]).filter(([,rows]) => rows.length);
    const means = left.map(([,rows]) => Math.round(rows.reduce((sum, row) => sum + row[i], 0) / rows.length));
    return means.length>1 ? comparePeriods(means, left.map(([label])=>label), cat, slot) : '';
  };
  if (from) return compare([['초순',0,10],['중순',10,20],['하순',20]]) || compare([['1~7일',0,7],['8~14일',7,14],['15~21일',14,21],['22일 이후',21]]);
  const sections = [days.slice(0, 10), days.slice(10, 20), days.slice(20)];
  const means = sections.map(rows => Math.round(rows.reduce((sum, row) => sum + row[i], 0) / rows.length));
  const broad = comparePeriods(means, ['초순', '중순', '하순'], cat, slot);
  if (broad) return broad;
  const weeks = windowMeans(days.slice(0, 21), i, 7);
  weeks.push(windowMeans(days.slice(21), i, 10)[0]);
  return comparePeriods(weeks, ['1~7일', '8~14일', '15~21일', '22일 이후'], cat, slot);
}
export function yearRhythm(months, i, cat, from = 0) {
  const quarters = ['1분기', '2분기', '3분기', '4분기'].map((label,q) => [label,months.slice(Math.max(q*3,from),q*3+3)]).filter(([,rows]) => rows.length);
  const means = quarters.map(([,rows]) => Math.round(rows.reduce((sum,row)=>sum+row[i],0)/rows.length));
  return comparePeriods(means, quarters.map(([label])=>label), cat);
}
// Each band keeps its original actions and adds practical choices aimed at
// the same outcome. Never advise expansion from a low-scoring pool.
const periodTopics = {
  career: ['scope priority', 'priority handoff', 'draft record', 'brief draft'],
  money: ['budget recurring', 'recurring receipt', 'comparison shared', 'value comparison'],
  love: ['space listening', 'listening promise', 'thanks plans', 'invitation thanks'],
  move: ['buffer route', 'route packing', 'meeting booking', 'visit meeting'],
  health: ['rest sleep', 'unwind desk', 'pace meal', 'meal pace'],
  social: ['boundary agreement', 'reply roles', 'credit request', 'request credit'],
  study: ['routine review', 'review source', 'practice question', 'explain practice'],
};
const actions = new Map();
const studyActions = {
  mid: [
    '공부한 범위에서 자주 헷갈리는 개념 두 개를 골라 차이만 적어 보세요.',
    '읽고 바로 이해된 내용도 며칠 뒤에 다시 설명해 보면 놓친 부분이 보입니다.',
    '지금 쓰는 자료에서 두 번 이상 찾아본 부분에 표시해 두면 다음 복습이 한결 수월합니다.',
    '문서를 다시 볼 때는 한 번에 한 항목씩, 날짜를 먼저 보고 그다음에 금액을 확인해 보세요.',
  ],
};
const moneyActions = {
  low: ['들어올 돈을 미리 쓸 계획이라면 입금이 늦어져도 괜찮을지 먼저 살펴보세요.', '예상치 못한 지출에 쓸 몫을 남기고 나머지로 계획을 다시 짜 보세요.', '누군가와 함께 돈을 쓴다면 정산하기 전까지 혼자 부담할 금액부터 따져 보세요.'],
  mid: ['비슷한 금액이 반복해서 나가는 곳부터 살펴보세요.', '지금 꼭 사야 하는 것과 다음에 사도 되는 것을 나눠 보세요.'],
  good: ['처음 해 보는 일로 수입이 생긴다면 준비에 들인 시간과 비용을 빼고 얼마가 남는지 따져 보세요.', '평소보다 여유가 생기면 그동안 미뤄 둔 지출부터 가늠해 보세요.', '들어온 돈에서 다음에 꼭 쓸 몫을 먼저 떼어 두세요.'],
  high: ['조건이 좋은 제안이 여럿이라면 실제로 정산되는 시기까지 비교해 보세요.', '여유가 생긴 김에 미뤄 둔 장기 계획의 첫 비용을 계산해 보세요.'],
};
// Period totals can mask very different days. Locate the strongest actual
// contribution of the SAME driver and sign. Do not infer it from a total.
const secondaryEffects={
  money:{양인:'양인(칼날)의 기운으로 비용을 나눌 때 각자 부담할 금액을 두고 다투기 쉽습니다.'},
  health:{간충:'정면으로 부딪히는 기운인 간충으로 갈등이 생기면 긴장이 이어져 쉬는 동안에도 마음이 불편할 수 있습니다.'},
};
// 자리만 다른 두 근거가 같은 결론을 내면 뒤에서는 결론을 되풀이하지 않고 힘이 겹친다고만 말한다.
export function withoutEcho(reason) {
  const lines = reason.split(/(?<=[.!?])\s+/), tail = (words, n) => words.slice(-n).join(' ');
  return lines.map((line, i) => {
    const words = line.split(' ');
    for (const past of lines.slice(0, i)) {
      const before = past.split(' ');
      let n = 0;
      while (n < Math.min(words.length, before.length) - 1 && tail(words, n + 1) === tail(before, n + 1)) n++;
      const head = words.slice(0, words.length - n).join(' ');
      if (n >= 4 && /(?:들어와|있어|부딪혀\(충\)|이뤄)$/.test(head)) return head + ' 그 힘이 한 번 더 실립니다.';
    }
    return line;
  }).join(' ');
}
export function locateEffects(reason, factors, timeline) {
  if (!timeline || !reason) return reason;
  const active = factors.filter(Boolean);
  // 도움과 부담이 같은 때에 가장 크면 시점을 한 번만 말한다.
  let told = '';
  const from = timeline.from ?? 0;
  return reason.split(/(?<=[.!?])\s+/).map((line,i)=>{
    if (!active[i]) return line;
    const [key,value] = active[i];
    line=line.replace('사소한 말로 부딪히기','사소한 말로 다투기').replace('의견 차이로 부딪히기','의견 차이로 다투기');
    const rows = timeline.rows.map(([label,map])=>[label,(map.get(key)||0)*Math.sign(value)]);
    const max = Math.max(...rows.slice(from).map(x=>x[1]));
    const peak = rows.filter((x,j)=>j>=from && x[1]===max);
    const recurring = rows.filter(([,v])=>v>0.25).length;
    // Distinguish a background pattern from a brief spike. The outcome
    // depends on whether the driver is the lead or offsets another one.
    const cases = decisionsFor(timeline.field,key,value);
    const primary=!i && timeline.context;
    if (primary) primary.intent=interpretation(timeline.field,key,value);
    // Secondary evidence qualifies the chosen task. It must not introduce
    // another field's default prediction (e.g. physical injury in a budget).
    const detail=i>0 && value<0 && secondaryEffects[timeline.field]?.[key];
    if (detail) {
      line=(line.match(/^(다만 |또 |그래도 )/)?.[0]||'')+detail;
    } else if (timeline.context && cases.length) {
      const impact = driverImpact(timeline.field,key,value,i>0);
      const lead = line.match(/^(다만 |그래도 |또 )/)?.[0] || '';
      const matches=cases;
      const options=[
        {text:line.slice(lead.length),source:'base'},
        {text:impact,source:'impact'},
        ...matches.map(row=>({text:describeDecision(key,value,row[1]),source:'case',index:cases.indexOf(row)})),
      ].filter(option=>option.text);
      const chosen=selectFor(timeline.context,options,'effect:'+key);
      if (primary) primary.intent=interpretation(timeline.field,key,value,chosen.source,chosen.index);
      line=lead+chosen.text;
    } else if (timeline.field && (i>0 || (peak.length>1 && recurring>=Math.ceil(rows.length/2)))) {
      const impact=driverImpact(timeline.field,key,value,i>0);
      if (impact && primary) primary.intent=interpretation(timeline.field,key,value,'impact');
      if (impact) line=(line.match(/^(다만 |또 |그래도 )/)?.[0]||'')+impact;
    }
    if (primary) primary.intent=constrain(timeline.field,primary.intent,active[1]);
    // A repeated driver is information. Compare signed contributions, not dates.
    const previous=timeline.context?.previous?.[0];
    const before=previous && [previous.main,previous.counter,previous.support].find(f=>f?.[0]===key && f[1]*value>0);
    if (before) line=repeatedOpening(line,()=>true);
    if (before && max>0.25 && peak.length<=3 && peak.length<rows.length) {
      const gap=Math.abs(value)-Math.abs(before[1]);
      const focus=peak.map(x=>x[0]).join('·');
      const prior=timeline.month?'지난달':'지난주';
      const extreme=value>0?Math.max(...timeline.scores):Math.min(...timeline.scores);
      const aligned=peak.every(p=>timeline.scores[rows.indexOf(p)]===extreme) &&
        Math.min(...timeline.scores)!==Math.max(...timeline.scores);
      const opposite=value>0?Math.min(...timeline.scores):Math.max(...timeline.scores);
      if (opposite!==extreme && peak.every(p=>timeline.scores[rows.indexOf(p)]===opposite)) {
        const contrast=value>0?'이 분야의 점수가 가장 낮지만 ':'이 분야의 점수가 가장 높지만 ';
        return line.replace(/^(다만 |그래도 |또 )?/,prefix=>prefix+focus+'은 '+contrast);
      }
      const timing=aligned ? (value>0?'최고점인 ':'최저점인 ') : '';
      const level=Math.abs(gap)<0.001 ? prior+(timeline.month?'과':'와')+' 비슷하고' : prior+(gap>0?'보다 커졌고':'보다 줄었고');
      const impact=value>0?'도움':'부담';
      const scope=timeline.month?'한 달':'한 주';
      if (peak.length>1 && !aligned && Math.abs(gap)>=0.001) {
        const direction=gap>0?'커졌고':'줄었고';
        return line.replace(/^(다만 |그래도 |또 )?/,prefix=>prefix+key+'의 '+impact+'은 '+prior+'보다 '+direction+
          ' '+focus+'에 특히 ');
      }
      return line.replace(/^(다만 |그래도 |또 )?/,prefix=>prefix+timing+focus+'에 두드러지는 '+key+'의 '+impact+
        '은 '+scope+' 전체로 보면 '+level+', ');
    }
    if (timeline.month) {
      const sign=Math.sign(value);
      const base=sign*(timeline.month.get(key)||0);
      const source=base>0 ? '월운과 같은 방향으로' : base<0 ? '월운과는 반대로' : '일별 흐름에서';
      if (max<=0.25 || peak.length>3 || peak.length===rows.length) {
        const hits=rows.filter(([,v])=>v>0.25);
        if (from || !hits.length || hits.length===rows.length) return line;
        const a=hits.filter(([d])=>parseInt(d,10)<=10).length;
        const b=hits.filter(([d])=>parseInt(d,10)>20).length;
        if (a===b) return line;
        const when=a>b ? '하순보다 초순에' : '초순보다 하순에';
        // 며칠인지까지 말해야 달이 바뀌어도 같은 문장이 되지 않는다.
        const [more,less]=a>b ? [a,b] : [b,a];
        return line.replace(/^(다만 |그래도 |또 )?/,lead=>lead+when+' '+key+'의 '+(value>0?'도움':'부담')+'이 '+(less ? more+'일로 '+(more-less)+'일 더 많고, ' : more+'일 몰려 있고, '));
      }
      const dates=peak.map(x=>x[0]).join('·');
      const best = Math.max(...timeline.scores), low=Math.min(...timeline.scores);
      const aligned=timeline.scores.some((score,j)=>peak.includes(rows[j]) && score===(sign>0?best:low));
      const context=aligned && best>low && peak.length===1 ? (sign>0?'이 분야의 점수가 가장 높은 ':'이 분야의 점수가 가장 낮은 ') : source+' ';
      return line.replace(/^(다만 |그래도 |또 )?/,lead=>lead+context+dates+'에 특히 ');
    }
    if (max<=0.25 || peak.length>3 || peak.length===rows.length) return line;
    if (timeline.context && peak.length===1) {
      const scores=timeline.scores, j=rows.indexOf(peak[0]);
      const high=Math.max(...scores),low=Math.min(...scores);
      const sameDay = scores[j]===(value>0 ? high : low);
      // Report a divergence only if that day is also at the opposite extreme.
      const opposite = scores[j]===(value>0 ? low : high);
      if (high-low>=8 && (sameDay || opposite)) {
        const where = peak[0][0];
        const tag = scores[j]===high ? '점수가 가장 높은 ' : '점수가 가장 낮은 ';
        const prefix = opposite ? where+'은 '+(value>0?'이 분야에서 점수가 가장 낮지만 ':'이 분야에서 점수가 가장 높지만 ') : tag+where+'에 특히 ';
        return line.replace(/^(다만 |그래도 |또 )?/,lead=>lead+prefix);
      }
    }
    const when = peak.map(x=>x[0]).join('·');
    if (when===told) return line.replace(/^(다만 |그래도 |또 )?/, lead=>lead+(/월$/.test(when)?'같은 달에 ':'같은 날에 '));
    told = when;
    return line.replace(/^(다만 |그래도 |또 )?/, lead=>lead+when+'에 특히 ');
  }).join(' ');
}

// Optional actions are eligible only within the stated window. A
// short opportunity never warrants spreading the task over several days.
const focused={
  'health-single':['말을 많이 해야 한다면 긴 설명은 한 번에 몰지 말고 중간에 쉬어 가세요.',
    '몸을 쓸 일정은 하나만 남기고 전후에 쉴 시간을 비워 두세요.',
    '밀린 운동을 몰아서 하기보다 평소 하던 만큼만 움직이세요.'],
  'love-shared':['함께 쓰는 시간 중 각자 편하게 쓸 시간도 정해 보세요.',
    '둘이 준비할 일이 있다면 각자 맡을 부분을 먼저 정하세요.'],
  'money-single':['당장 비교할 조건을 한 가지 정하고 그 항목부터 확인하세요.',
    '기술을 써서 돈을 벌 기회가 있다면 한 건에 얼마를 받을지 먼저 정하세요.'],
};
for (const [topic,lines] of Object.entries(focused)) {
  lines.forEach((text,i)=>registerExtra(topic.split('-')[0],topic,i,text));
}
function practiceBank(cat,context,weekly) {
  const scope=practiceScope(context);
  if (scope) return scopedChoices(scope);
  const band=plainBand(context.score);
  const pool=weekly?ACTION[cat][band]:actionBank(cat,band);
  if (weekly && cat==='health' && !context.main && band==='low') {
    // A low score alone cannot identify a fall or a specific hazard.
    return pool.filter(t=>/쉬세요|약속|충분히 자는/.test(t));
  }
  const d=context.decision;
  const topic=d.timing==='spike'?cat+'-single':
    d.mechanism==='분배' && d.timing==='sustained'?cat+'-shared':null;
  return focused[topic] ? [...pool,...focused[topic]] : pool;
}
function choosePractice(cat,context,weekly) {
  const bank=p=>practiceBank(cat,p,weekly);
  return selectFor(context,bank(context),'practice',bank);
}
export function periodFocus(reading,cat,unit,context) {
  if (!context.main) context.intent=rhythmPlan(context);
  // Bind once before the opening, the calendar recommendation and the
  // final action. Rendering must never run a second candidate selection.
  if (context.intent) {
    const weekly=unit==='한 주';
    reading.action=periodAdvice(context,weekly);
    const {subject}=context.selection.intent;
    reading.title=subject+'하기';
  }
  const titles=p=>{
    if (p.intent?.source==='rhythm') {
      const [open,low]=p.shape;
      const topic=p.intent.title;
      if (unit==='한 주' && p.scores?.length===7 && (low||open)) {
        const from=p.from ?? 0, extreme=(low?Math.min:Math.max)(...p.scores.slice(from));
        const days=p.scores.flatMap((n,i)=>i>=from && n===extreme?['월화수목금토일'[i]+'요일']:[]);
        if (days.length<=2) return [days.join('·')+(low?'의 부담을 고려해 ':'의 여유를 활용해 ')+topic+'할 {U}입니다.'];
      }
      const when=low?'부담이 큰 날을 피해 ':open?'여유 있는 날에 ':'평소 일정에 맞춰 ';
      return [when+topic+'할 {U}입니다.'];
    }
    const topic=p.intent?.title;
    if (topic) {
      const mode=topic.endsWith('확보') ? ['할 필요가 있는','하는 게 중요한','해 두면 좋은'] :
        p.main[1]<0 ? ['할 필요가 있는','할 때 신중해야 하는','하는 데 주의를 기울일'] :
        ['할 기회가 있는','하기에 한결 수월한','하기 좋은'];
      if (unit==='한 주') {
        // Only the selected factor can date this action. Overall score
        // peaks and troughs are described separately by the weekly outlook.
        const days=p.peak ? p.peak.split('·') : [];
        const levels=days.map(day=>p.scores['월화수목금토일'.indexOf(day[0])]);
        const high=levels.length && levels.every(n=>n>=60);
        const low=levels.length && levels.every(n=>n<45);
        const when=!days.length ? '' : high && p.main[1]<0 ? '흐름이 좋은 '+p.peak+'에도 ' :
          low && p.main[1]>0 ? '여유가 적은 '+p.peak+'에도 ' : p.peak+'에 ';
        const extra=p.main[1]<0?'할 때 여유를 둬야 하는':'하기에 알맞은';
        return [...mode,extra].map((end,i)=>(i===1?'':when)+topic+end+' {U}입니다.');
      }
      const options=p.main[1]<0 ? ['할 때 한 번 더 살피면 좋은','할 때 여유를 둬야 하는'] : ['하기에 알맞은','할 여건이 갖춰지는'];
      return [...mode,...options].map(end=>topic+end+' {U}입니다.');
    }
    const scope=practiceScope(p);
    const band=plainBand(p.score);
    if (unit==='한 주' && cat==='health' && !p.main && band==='low') {
      return CONCLUSION.health.low.filter(t=>/체력|과로|피로/.test(t));
    }
    const choices=scope?scopedTitles(scope,unit,p):CONCLUSION[cat][band];
    return cat==='health'?choices.filter(t=>!/면역력|다치거나 아프|작은 증상/.test(t)):choices;
  };
  reading.conclusion = selectFor(context,titles(context),'conclusion',unit==='한 주'?titles:null).replaceAll('{U}',unit);
  return reading;
}
function actionBank(cat,band) {
  const topic = cat + '-' + band;
  if (!actions.has(topic)) {
    const terms = periodTopics[cat][['low','mid','good','high'].indexOf(band)].split(' ');
    const extra = terms.flatMap(term=>periodChoices(cat+'-'+term).map(([ko],i)=>{
      registerExtra(cat,term,i,ko);
      return ko;
    })).filter(t => !/이번 주|주말|모레|어젯|아침에 일어나|방금/.test(t));
    const specific = {
      money: moneyActions, study: studyActions,
      move: {mid:['날짜가 정해진 일정부터 지도에 표시하고 가까운 볼일을 묶으세요.','이동이 잦다면 자주 가는 곳에 필요한 물건을 갖춰 두세요.','일정이 바뀔 때를 대비해 취소할 수 있는 표를 고르세요.']},
      health: {mid:['외출이 길어지면 다음 약속은 통화로 대신해 보세요.','평소 운동을 하기 어려운 날에 할 가벼운 동작을 골라 두세요.']},
      social: {high:['함께 배우고 싶은 주제를 골라 관심 있는 사람들을 초대하세요.','모임에서 나온 아이디어를 나눠 맡아 작은 결과물을 만들어 보세요.']},
    }[cat]?.[band] ?? [];
    specific.forEach((text,i)=>registerExtra(cat,topic,i,text));
    actions.set(topic, [...new Set([...ACTION[cat][band], ...extra, ...specific])]);
  }
  return actions.get(topic);
}
function periodAction(cat, band, actionSeed, context) {
  const pool = actionBank(cat,band);
  if (context) return choosePractice(cat,context,false);
  // FNV's low bits follow short cycles. Use the full unsigned range so
  // the first sentence and advice don't share a modulo pattern.
  return pool[Math.floor((actionSeed / 4294967296) * pool.length)];
}
// A reason shared by two areas still belongs to both. Period reports never
// consume reasons from a shared set. Keep the two contributions independently.
// The same monthly average may describe one usable stretch or scattered
// days. Only recommend a multi-day plan when the consecutive scores bear it out.
const stretches = {
  career:[
    ['초안을 돌리고 받은 의견까지 반영','일을 나눠 맡고 중간에 한 번 점검','밀린 일부터 끝내고 새 일에 착수','첫 제안을 보낸 뒤 후속 질문에 답','마감 기준을 읽고 결과물과 대조','함께 일할 사람에게 방향을 묻고 초안을 수정','새 요청을 살핀 뒤 기존 일정과 비교'],
    ['마감 전에 검토할 여유를 남겨 두세요','회의 사이에 빈 시간을 잡아 두세요','새로 맡을 일의 범위부터 좁혀 보세요','급한 요청에 답할 시간을 따로 비워 두세요','제출할 파일이 최종본인지 확인하세요','둘이 맡은 일은 각자 끝낼 곳을 정해 두세요','일정이 바뀔 때 미룰 수 있는 일부터 표시하세요'],
  ],
  money:[
    ['여러 곳의 조건을 비교하고 최종 금액을 확인','들어온 돈을 확인하고 먼저 나갈 비용부터 정리','정산 내역을 주고받고 빠뜨린 항목을 확인','필요한 물건을 골라 두고 며칠간 가격을 비교','견적을 받고 빠진 비용을 확인','같이 쓰는 비용을 모아 각자 낸 금액을 정리','새 수입원을 알아보고 필요한 비용을 계산'],
    ['입금이 늦어져도 감당할 만큼만 쓰세요','큰 지출을 약속하기 전에 여유분을 남겨 두세요','예정에 없던 결제는 한 번 더 생각해 보세요','이미 내기로 한 비용부터 따로 빼 두세요','자동으로 결제될 항목과 금액을 확인하세요','여럿이 쓰는 돈은 각자 낼 몫부터 정하세요','갑자기 쓸 일이 생겨도 꼭 필요한 지출부터 챙기세요'],
  ],
  love:[
    ['먼저 안부를 묻고 만날 시간을 의논','가볍게 말을 건넨 뒤 다음 만남을 제안','서로의 바람을 듣고 함께할 일을 계획','만난 뒤 좋았던 순간을 다시 이야기','상대가 좋아했던 것을 떠올려 다음 만남을 준비','하고 싶은 일을 하나씩 고른 뒤 함께할 것을 결정','새로운 장소를 찾아 이동 시간까지 확인'],
    ['답을 재촉하기 전에 상대의 일정도 물어보세요','서운한 마음이 가라앉을 시간을 두세요','한꺼번에 여러 문제를 꺼내지 마세요','어색해진 대화는 잠깐 쉬어 가세요','서운했던 말을 내가 제대로 들었는지 먼저 확인하세요','한쪽만 약속을 바꾸느라 애쓰지 않도록 시간을 맞추세요','바쁠 때 긴 대화를 무리해서 이어 가지 마세요'],
  ],
  move:[
    ['멀리 가는 김에 주변 일정까지 소화','첫날에 길을 익히고 다음 날 본격적으로 이동','한 방향에 있는 볼일들을 나눠서 해결','숙소 주변을 먼저 보고 갈 곳을 결정','예약 조건을 알아보고 필요한 서류를 준비','동행과 가고 싶은 곳을 추린 뒤 경로를 조정','낯선 길을 미리 살핀 뒤 돌아오는 교통편을 확인'],
    ['오가는 길에 여유를 두세요','먼 곳의 약속을 연달아 잡지 마세요','다른 경로도 미리 알아 두세요','문을 여는 시간과 도착할 시간을 맞춰 보세요','예약한 곳의 변경 조건부터 읽어 두세요','함께 가는 사람과 만날 위치를 지도에서 확인하세요','늦을 때 건너뛸 수 있는 방문지를 정해 두세요'],
  ],
  health:[
    ['가벼운 운동을 시작하고 몸의 반응을 확인','바깥 활동을 조금씩 늘려 내게 맞는 속도를 파악','일어나는 시간을 맞춰 생활 리듬을 조정','활동과 휴식을 번갈아 배치','평소 잠드는 시간을 기록하고 기상 시간을 조정','함께 걸을 사람을 구하고 서로 편한 속도를 확인','짧은 산책길을 찾아 생활 속 걷기를 시작'],
    ['잠들기 전 일거리를 줄이세요','약속 중간에 앉아 쉴 시간을 잡아 두세요','평소보다 일찍 일정을 마무리하세요','바쁜 날 다음에는 일정 하나를 비워 두세요','늦게까지 깨어 있게 하는 일부터 줄여 보세요','함께 움직일 때는 쉬는 간격을 미리 맞추세요','바쁜 외출 뒤에는 무리해서 운동을 더하지 마세요'],
  ],
  social:[
    ['소개받은 사람과 연락을 이어 가며 만남을 계획','먼저 도움을 청하고 받은 제안을 검토','각자의 생각을 들은 뒤 역할을 조정','관심사가 통하는 사람과 다음 모임을 준비','받은 제안을 검토하고 답변을 준비','함께할 일을 정하고 필요한 역할을 배분','새로 만난 사람과 공통점을 찾아 대화를 시작'],
    ['한 사람의 말만 듣고 판단하기 전에 시간을 두세요','여럿이 만나는 자리를 줄이세요','다른 사람의 부탁까지 떠안지 마세요','의견이 갈리면 결론을 서두르지 마세요','확인하지 않은 얘기는 다른 사람에게 옮기지 마세요','모임에서 맡을 몫은 가능한 만큼만 정하세요','약속이 바뀌면 기다릴 사람에게 먼저 알려 주세요'],
  ],
  study:[
    ['새 내용을 익히고 복습까지 마무리','초고를 쓰고 다시 읽으며 문장을 정리','한 번 풀어 본 문제에 다른 풀이를 적용','발표를 연습한 뒤 부족한 부분을 보충','지난 답안을 살핀 뒤 틀린 이유를 정리','서로 문제를 내고 풀이 과정을 설명','새 자료를 훑고 꾸준히 볼 범위를 결정'],
    ['진도를 줄이고 막힌 곳을 다시 읽으세요','긴 과제는 짧게 나눠서 하세요','중요한 문서를 내기 전에 한 번 더 살펴보세요','낯선 내용보다 익숙한 부분부터 짚어 보세요','답을 내기 전에 문제에서 묻는 조건을 다시 읽으세요','같이 하는 과제는 각자 맡은 분량을 확인하세요','집중이 끊길 때는 다시 시작할 곳을 표시하세요'],
  ],
};
registerActions(ACTION,stretches);
export function monthWindow(cat, scores, band, context) {
  const caution = band==='low' || (band==='mid' && scores.some(x=>x<45));
  const from = context.from ?? 0;
  const active = scores.map((x,i)=>i>=from && (caution ? x<45 : x>=60));
  if (active.every(Boolean) || !active.some(Boolean)) return '';
  let span=0, run=0;
  const starts=[];
  active.forEach((ok,i)=>{
    run=ok ? run+1 : 0;
    if (run>span) { span=run; starts.length=0; }
    if (span && run===span) starts.push(i+1-run);
  });
  // A single favourable day cannot support a multi-step recommendation.
  if ((!caution && span<2) || starts.length>3) return '';
  const dates = starts.map(s=>span>1 ? (s+1)+'~'+(s+span)+'일' : (s+1)+'일');
  const where = dates.join('·');
  if (context.intent || practiceScope(context)) {
    // The interval qualifies the chosen action instead of recommending
    // a second task. Do not turn a low interval into a suggested date.
    return caution?'':where;
  }
  const plans=stretches[cat][Number(caution)];
  const plan = selectFor(context,plans,'stretch',p=>{
    const danger=p.score<45 || (p.score<60 && p.scores.some(x=>x<45));
    return stretches[cat][Number(danger)];
  });
  const prior=context.previous?.[0];
  const previousSpan=prior && prior.scores.reduce(([best,run],s)=>{
    const length=(caution?s<45:s>=60) ? run+1 : 0;
    return [Math.max(best,length),length];
  },[0,0])[0];
  const extended=!from && prior && span>=previousSpan+3;
  const compressed=!from && prior && span<=previousSpan-3;
  if (caution) {
    if (cat==='health' && context.main?.[1]<0 && /형$|충$/.test(context.main[0])) {
      const warm=context.main[0].endsWith('형');
      context.interval={fit:2,generic:false,via:'driver',id:warm?'health-warmup':'health-familiar'};
      return where+'에는 '+(warm?'운동 강도를 높이기 전에 몸을 천천히 풀어 주세요.':'새 운동을 잡기보다 익숙한 강도로 움직이세요.');
    }
    if (!plan) return '';
    const advice=extended?'지난달보다 부담이 오래 이어지니 ':
      starts.length>1?'부담이 여러 번 찾아오니 ':span>1?'조심할 날이 이어지니 ':'';
    if (!extended && starts.length>1) {
      const lead='부담이 여러 차례 나타나는 '+where+'에는 ';
      return lead+plan+'.';
    }
    return where+'에는 '+advice+plan+'.';
  }
  if (cat==='career' && context.main?.[1]>0 && ['평가','협업','도움'].includes(context.decision?.mechanism)) {
    const mechanism=context.decision.mechanism;
    const steps={평가:'마감 기준을 확인한 뒤 성과를 정리해 보고해 보세요.',협업:'공동 작업의 역할을 나누고 중간에 진행 상황을 맞춰 보세요.',도움:'혼자 막힌 부분을 물어보고 받은 조언을 적용해 보세요.'};
    context.interval={fit:2,generic:false,via:'driver',id:'career-'+mechanism};
    return where+'에는 '+steps[mechanism];
  }
  if (!plan) return '';
  if (extended) return plan+'할 시간은 지난달보다 넉넉하니 '+where+'에 일정을 잡아 보세요.';
  if (compressed) return plan+'할 수 있는 기간이 지난달보다 짧으니 '+where+'을 놓치지 마세요.';
  if (span<=3) return where+'은 '+plan+'하기 좋은 구간입니다.';
  const inside = scores.flatMap((v,i)=>starts.some(s=>i>=s && i<s+span) ? [v] : []);
  const peak = Math.max(...inside);
  const hits = scores.flatMap((v,i)=>v===peak && starts.some(s=>i>=s && i<s+span) ? [i+1] : []);
  if (hits.length===1 && peak-Math.min(...inside)>=8) {
    const point=hits[0], offset=point-1-starts[0];
    const timing=offset===0?'시작일인 ':offset===span-1?'마지막 날인 ':'';
    return where+'은 '+plan+'하기 좋은 구간으로, 그 안에서 점수가 가장 높은 날은 '+timing+point+'일입니다.';
  }
  return where+'은 '+plan+'하기 좋은 구간입니다.';
}

// When no single driver stands out, report the observed distribution.
// Keep monthly counts separate from the shares within each segment.
function monthBasis(context) {
  const base='한 달의 점수에는 월운과 연운이 함께 반영됩니다.';
  const prior=context?.previous?.[0];
  if (!prior) return base;
  const [open,low]=context.shape;
  const [prevOpen,prevLow]=prior.shape;
  const change=(label,current,previous)=>{
    if (!current) return label+'인 날이 지난달에는 '+previous+'일 있었지만 이번 달에는 없';
    if (!previous) return '지난달에 없던 '+label+'인 날이 이번 달에는 '+current+'일 생겼';
    return label+'인 날의 수는 지난달 '+previous+'일에서 이번 달 '+current+'일로 '+(current>previous?'늘었':'줄었');
  };
  const changes=[];
  if (open!==prevOpen) changes.push(change('60점 이상',open,prevOpen));
  if (low!==prevLow) changes.push(change('45점 미만',low,prevLow));
  const detail=changes.length ? changes.join('고, ')+'습니다.' :
    '지난달과 마찬가지로 60점 이상인 날은 '+open+'일, 45점 미만인 날은 '+low+'일입니다.';
  // Compare each ten-day segment by share, including the shorter or
  // longer last segment. A tie must not imply a single peak.
  const days=context.scores;
  const spans=[days.slice(0,10),days.slice(10,20),days.slice(20)];
  const level=open?'60점 이상':'45점 미만';
  const count=spans.map(part=>part.filter(n=>open ? n>=60 : n<45).length);
  const compare=(a,b)=>Math.sign(count[a]*spans[b].length-count[b]*spans[a].length);
  const first=compare(1,0), last=compare(2,1);
  const pattern=first===0 && last===0 ? '초·중·하순에 같고' :
    first===0 ? '초순과 중순에는 같다가 하순에 '+(last>0?'높아졌고':'낮아졌고') :
    last===0 ? '중순에 '+(first>0?'높아진':'낮아진')+' 뒤 하순까지 이어졌고' :
    first===last ? '초순부터 하순까지 갈수록 '+(last>0?'높아졌고':'낮아졌고') :
    first>0 ? '중순에 가장 높았고' : '중순에 가장 낮았고';
  return '월운과 연운을 반영한 월 점수와 별도로 '+level+'인 날의 비율은 '+pattern.slice(0,-1)+'습니다. '+detail;
}

export function periodReading(cat, score, { main, counter, support, unit, seed, elW, rhythm, timeline, actionSeed = hash('action|' + seed) }) {
  const context = timeline?.month && readingContext(cat,score,{main,counter,support},timeline);
  if (context) {
    context.previous=timeline.previous??[];
    timeline={...timeline,context};
  }
  const reading = plainReading(cat, score, {
    main, counter, unit, seed, elW,
  });
  // 시점별 설명은 locateEffects가 근거마다 따로 붙인다. 연간 책의 월별 원문은 시점 보정이 없다.
  const shared = !timeline && !counter && sharedRelationReason(cat, main, support);
  const reasons = shared ? [shared] : [main, counter, support].filter(Boolean).map(([id, value], i) => {
    const line = (context && i>0 && pairedReason(cat,main,[id,value],elW)) ||
      reasonText(id, value, cat, i > 0 && !support, elW) ||
      id + (value > 0 ? ' 기운이 힘을 보탭니다.' : ' 기운이 부담으로 작용합니다.');
    return (i ? (support ? '또 ' : value < 0 ? '다만 ' : '그래도 ') : '') + line;
  });
  reading.reason = withoutEcho(locateEffects(reasons.join(' '),[main,counter,support],timeline) || '') || (unit === '해'
    ? '한 해의 흐름을 한 가지 기운만으로 설명하기는 어렵습니다.'
    : monthBasis(context));
  if (context) {
    periodFocus(reading,cat,unit,context);
    seed = hash(context.key);
    const prior=context.previous[0];
    if (prior && main && prior.main) {
      const delta=score-prior.score;
      if (main[0]===prior.main[0] && main[1]*prior.main[1]<0) {
        reading.conclusion=main[0]+' 기운이 지난달과 달리 '+(main[1]>0?'힘을 보태고, ':'부담으로 작용하고, ')+reading.conclusion;
      } else if (Math.abs(delta)>=8) {
        const priorFocus = prior.main[0];
        const current = main[0];
        const changed = priorFocus!==current;
        const trend = current+' 기운이 두드러지는 가운데 점수는 지난달보다 '+(delta>0?'올랐고':'내렸고');
        const sign = main[1]>0 ? '도움' : '부담';
        // Only describe a change of focus, not a causal attribution
        // of the score difference to the single strongest factor.
        if (changed) {
          const [open,dips]=context.shape;
          const [wasOpen,wasLow]=prior.shape;
          if (delta>0 && dips<wasLow) reading.conclusion='지난달의 '+priorFocus+' 대신 '+current+' 기운이 두드러지는 가운데 조심할 날은 줄었고, '+reading.conclusion;
          else if (delta<0 && open<wasOpen) reading.conclusion='지난달의 '+priorFocus+' 대신 '+current+' 기운이 두드러지는 가운데 여유 있는 날은 줄었고, '+reading.conclusion;
          else reading.conclusion=trend+', '+reading.conclusion;
        } else if (Math.abs(main[1]-prior.main[1])>0.25) {
          const strength=Math.abs(main[1])>Math.abs(prior.main[1])?'커졌고, ':'줄었고, ';
          reading.conclusion=current+'의 '+sign+'이 지난달보다 '+strength+reading.conclusion;
        } else reading.conclusion=trend+', '+reading.conclusion;
      }
    }


  }
  const period = unit === '해' ? '한 해가 가기' : '이달이 가기';
  if (context) rhythm=monthRhythm(context.scores.map(x=>[x]),0,cat,context);
  const interval=context && monthWindow(cat,context.scores,reading.band,context);
  const practiceWindow=interval && (context?.intent || practiceScope(context)) ? interval : '';
  if (rhythm && !practiceWindow) reading.reason += ' '+rhythm;
  if (interval && !practiceWindow) reading.reason += ' '+interval;
  // A supportive element cannot justify an opening that predicts poor concentration.
  if (!context?.intent && cat === 'study' && reading.band === 'mid' && main?.[0] === '오행') {
    const leads = main[1] > 0
      ? ['차분히 읽으면 이해가 빨라지는', '전에 막혔던 부분이 눈에 들어오는', '익숙한 자료에서 새 단서를 찾는', '복잡한 내용을 정리하기 좋은', '공부한 내용을 내 말로 설명하기 좋은', '조용히 파고들수록 진도가 나는']
      : ['공부할 환경부터 정비하면 좋은', '짧게 여러 번 보는 편이 나은', '한 번에 한 과목씩 보는 게 편한', '새 내용보다 복습에 무게를 둘', '읽은 내용을 다시 짚어 볼 필요가 있는', '공부와 휴식의 간격을 조절할'];
    reading.conclusion = (context ? selectFor(context,leads,'study') : rotate(leads, seed)) + ' ' + unit + '입니다.';
  }
  if (context?.intent) {
    if (practiceWindow && main) reading.action=practiceWindow+'에는 '+reading.action;
    timeline.trace?.(periodTrace(context,timeline,reading.action,plainText(reading)));
    return reading;
  }
  // In the middle band, a clash with another person calls for a different
  // study strategy than a concentration problem. Preserve the selected reason.
  if (cat === 'study' && reading.band === 'mid' && main?.[1] < 0 && /충|형|원진|파|해/.test(main[0])) {
    const conflicts = [
      '함께 공부하다 의견이 갈리면 각자 참고한 자료부터 비교해 보세요.',
      '헷갈리는 설명은 들은 대로 적고, 질문할 부분을 한 가지씩 짚어 보세요.',
      '피드백을 받았다면 바로 답하기보다 고쳐야 할 부분을 먼저 확인해 보세요.',
      '여러 사람이 함께 쓰는 문서라면 마지막으로 검토할 사람을 정해 두세요.',
    ];
    conflicts.forEach((text,i)=>registerExtra(cat,'conflict',i,text));
    reading.action = context ? selectFor(context,conflicts,'conflict') : conflicts[Math.floor((actionSeed / 4294967296) * conflicts.length)];
    if (context) timeline.trace?.(periodTrace(context,timeline,reading.action,plainText(reading)));
    return reading;
  }
  reading.action = periodAction(cat, reading.band, actionSeed, context).replace('오늘 끝낼', '먼저 끝낼').replace('오늘 갈', '하루에 들를')
    .replace('오늘 배운', '새로 배운').replace('오늘의 할 일입니다', '우선입니다')
    .replace('오늘은 ', '').replace('오늘 ', period + ' 전에 ');
  if (practiceWindow && reading.action) reading.action=practiceWindow+'에는 '+reading.action;
  if (context?.continues) reading.action=main[0]+(main[1]>0?'의 도움이':'의 부담이')+' 지난달에 이어지니 '+reading.action;
  if (context) timeline.trace?.(periodTrace(context,timeline,reading.action,plainText(reading)));
  return reading;
}
export const plainText = r => [r.conclusion, r.reason, r.action].filter(Boolean).join(' ');

// Only a scope explicitly compatible with this interpretation can provide
// period-specific language. A band or another factor cannot redirect it.
const compatible={
  posture:['stiffness'],workload:['mentalRest','breaks'],disagree:['difference'],
  heaviness:['slowdown'],fatigue:['slowdown'],space:['tired'],honest:['honest'],
  misread:['meaning'],jealousy:['jealousy'],meal:['meal'],safety:['injury'],
  sale:['sell'],rival:['challenge'],pace:['capacity','endurance'],
};
function formalAction(line) {
  return line.replace(/(^|\s)너도 /g,'$1본인도 ').replace(/(^|\s)네가 /g,'$1본인이 ').replace(/(^|\s)네 /g,'$1본인의 ')
    .replace(/(^|\s)너를 /g,'$1본인을 ').replace(/(^|\s)네게 /g,'$1본인에게 ')
    .replaceAll('이번 주','이번 달').replaceAll('오늘','이번 달').replaceAll('내일 ','다음 날 ')
    .replace(/봐\.$/,'보세요.').replace(/둬\.$/,'두세요.').replace(/줘\.$/,'주세요.');
}
export function periodAdvice(context,weekly) {
  const {intent,decision,main}=context;
  const {id,driver,source,index}=intent;
  context.selection??={};
  context.selection.purpose=id;
  context.selection.intent={id,driver,source,index,subject:intent.title};
  const scope=practiceScope(context);
  if (compatible[scope]?.includes(id)) {
    const choice=choosePractice(decision.domain,context,weekly);
    if (!choice || context.manuscript?.scope!==scope) throw Error('Invalid practice for '+id);
    // A scoped manuscript has its own object (work breaks, not solitude).
    const subject=scope==='workload'?'일하는 중에 휴식 시간을 확보':intent.title;
    context.intent={...intent,title:subject};
    context.selection.intent.subject=subject;
    context.selection.intent.row=context.manuscript.id;
    return choice;
  }
  // 설명형 풀이도 그대로 사용한다. 반말 제안만 허용하면 지시문이 다시 선택된다.
  const options=intent.rows.filter(row=>/(?:[봐줘둬]|니다|세요)\.$/.test(row.action) && !row.action.slice(0,-1).includes('.')
    && (row.action.match(/(?:다면|라면|으면|하면|되면|이면)(?=[, ])/g)?.length??0)<=1);
  if (!options.length) throw Error('No period action for '+id);
  const bank=options;
  const choice=selectFor(context,bank.map(x=>x.action),'intent:'+id,p=>{
    if (!main) return !p.main && rhythmPlan(p).id===id ? bank.map(x=>x.action) : [];
    if (!p.main || (interpretation(decision.domain,...p.main).id!==id && p.main[0]!==main[0])) return [];
    return bank.map(x=>x.action);
  });
  const row=bank.find(x=>x.action===choice);
  const subject=row.subject??intent.title;
  context.intent={...intent,title:subject};
  context.selection.intent.subject=subject;
  context.selection.intent.row=row.id;
  context.manuscript={id:row.id,via:'purpose',purpose:id,fit:3,generic:false,
    requires:{domain:decision.domain,main:main?.[0],direction:!main?'neutral':main[1]>0?'help':'burden'}};
  context.selection.manuscript={fit:3,eligible:bank.length,top:bank.length};
  if (!weekly) return formalAction(choice);
  return choice.replaceAll('오늘','이번 주').replaceAll('내일 ','다음 날 ');
}
