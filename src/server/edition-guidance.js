import { singleChance, severalChances } from '../content/career-candidates.js';
import { alternatives } from '../content/edition-alternates.js';
import { caseTurns, socialTensions } from '../content/edition-handoff.js';
import { editionChoice } from '../domain/edition-choice.js';
import { priorities as taskPriorities, taskFit } from '../domain/judgment.js';
import { transitions, relationshipLimits } from '../content/edition-transition.js';
import { dayPlans, habitPlans } from '../content/edition-day-plans.js';
import { takeDecision, selectReading } from '../domain/reading-plan.js';
import { combinedQuestion } from '../domain/edition-balance.js';
import { stakes, tradeActions, secondQuestion, specificTasks } from '../content/edition-stakes.js';
import { seasons } from '../content/edition-findings.js';
import { crosschecks, personalChecks } from '../content/edition-crosschecks.js';
import { interpret } from '../domain/edition-interpretation.js';
import { monthlyActions, windows, budgets, boundaries, experiments, tradeoffs } from '../content/edition-choices.js';
import { situations } from '../content/edition-situations.js';
import { circumstances } from '../content/edition-circumstances.js';
import { practiceScope, scopedChoices } from '../content/grounded-practice.js';
import { rankOptions, readingContext } from '../domain/reading-context.js';
import { monthParts } from '../domain/career-score.js';
import { jointRoute, dayRoutes, secondaryBasis, issue, sceneRoute } from '../domain/edition-actions.js';
import { pairCriteria, leadingCriteria } from '../content/edition-pairs.js';
import { priorities } from '../content/edition-priorities.js';
import { lens, practice, routes } from '../content/edition-guidance.js';
import { contributions, dayEvidence, monthEvidence, natalBasis, origin, theme } from '../domain/edition-evidence.js';
import { josa, dow, TG } from '../engine/core.js';
import { editions } from '../content/editions.js';

const meaning = {
  make:'표현과 결과물', learn:'자료와 이해', rule:'역할과 기준', steady:'일상과 고정 조건',
  chance:'새 기회', notice:'관심과 첫인상', change:'이동과 변화', clash:'경쟁과 마찰',
  people:'협력과 연결', pace:'활동과 여유',
};

const groupFocus = ['사람 사이의 균형','표현과 결과물','시간과 비용','역할과 책임','배움과 준비'];

export function chartQuestion(id, chart) {
  const basis = natalBasis(chart);
  const second = secondaryBasis(chart);
  const first = lens[id][basis.index];
  const tied = chart.groupW.flatMap((w,i)=>w===chart.groupW[basis.index]?[i]:[]);
  if (tied.length > 1) {
    return {label:basis.label,action:tied.map(i=>priorities[id][i]).join(' ')};
  }
  const label = basis.label+' · '+groupFocus[basis.index];
  if (!second) return {label,action:first};
  const pair = [basis.index, second.index].join('');
  return {label:label+' · 다음은 '+second.label,action:(basis.index>second.index ? leadingCriteria : pairCriteria)[id][pair]};
}

// 큰 주제만으로 과제까지 같아지는 경우, 분명한 두 번째 성향이 있을 때만 좁혀 읽는다.
// 이미 고른 행동과 겹치면 다음 근거를 본다. 주된 성향이나 달력 순서로 동률을 깨지 않는다.
function withPersonalCheck(id, chart, f, axis, tip) {
  const choices = personalChecks[id];
  if (!choices || f.value <= 0 || (id==='career' && tip.contextual)) return tip;
  const row = choices[f.key]?.[axis] ?? choices[theme(f.key)];
  const second = row && secondaryBasis(chart);
  if (!second) return tip;
  return { ...tip, action:row[second.index], label:tip.label+' · 원국 두 번째 성향 '+second.label };
}

// 질문별로 같은 신호가 다른 결론을 내는지 먼저 확인한다. 약한 기여는
// 엇갈림으로 읽지 않고, 장면을 재사용해야 할 때 원국에서 확인할 대상을 좁힌다.
function axisReading(id, chart, f, axis, evidence, used, reading) {
  // 별개 근거가 함께 크면 그 둘을 해석한 문장을 지키고,
  // 두 번째 근거의 부호에 맞춰 확인할 항목을 좁힌다.
  if (reading?.second && (id!=='career' || (!reading.contrary && f.value<0))) return null;
  const primary = natalBasis(chart);
  if (chart.groupW.filter(w=>w===chart.groupW[primary.index]).length!==1) return null;
  const other = evidence[1-axis];
  const opposing = other.find(t=>t.source===f.source && t.key===f.key &&
    f.value*t.value<0 && Math.abs(t.value)*3>=Math.abs(other[0].value));
  const second = secondaryBasis(chart);
  const conflict = opposing || reading?.contrary;
  const order = conflict || !reading?.second ? [primary,second] : [second,primary];
  for (const trait of order.filter(Boolean)) {
    const target = stakes[id][axis][trait.index];
    if (used.has(target)) continue;
    const ix = Number(f.value<0 || Boolean(conflict));
    const lens = (axis===1 ? secondQuestion : priorities)[id][trait.index];
    if (!reading && used.has(lens)) continue;
    const sign = f.value<0 ? '부담' : '도움';
    const pair = editions[id].pair;
    const condition = opposing ? ' · '+pair[1-axis]+(f.value>0?' 부담':' 도움') : '';
    const cause = reading?.basis ?? origin(chart,f)+' '+sign;
    const label = pair[axis]+' · '+cause+condition+' · '+groupFocus[trait.index];
    const reason = reading?.reason ?? lens;
    const action = specificTasks[id]?.[axis][trait.index][ix]
      ?? josa(target,'을/를')+' '+tradeActions[id][axis][ix];
    if (used.has(action)) continue;
    return { label, reason, action, contextual:true, keys:[target,...(reading?.keys??[])] };
  }
  return null;
}

function cue(id, chart, f, axis, evidence, used) {
  const other = evidence[1-axis];
  const topic = theme(f.key);
  const pair = id === 'career' ? ['옮기기','인정받기'] : editions[id].pair;
  const counter = other.find(t=>t.source===f.source && t.key===f.key);
  const second = pair[1-axis];
  const forFactor = fact => monthlyActions[id][(fact.value > 0 ? '+' : '-') + fact.key]?.[axis];
  const specific = forFactor(f);
  const impact = f.value > 0 ? '도움' : '부담';
  const context = origin(chart,f);
  // 괄호 속 한자나 풀어쓴 글자 대신, 괄호 앞의 명사에 맞춰 조사를 정한다.
  const particle = josa(context.replace(/\([^)]*\)$/, ''), '은/는').slice(-1);
  const scope = !counter ? pair[axis]+'에만' : counter.value*f.value > 0
    ? josa(pair[0],'과/와')+' '+pair[1]+' 양쪽에' : pair[axis]+'에는';
  const effect = counter && counter.value*f.value < 0
    ? `${impact}이 되고 ${second}에는 ${f.value>0?'부담':'도움'}이 돼요`
    : f.value>0 ? '힘을 보태요' : '부담을 줘요';
  const reading = interpret(id,chart,f,evidence[axis],used);
  const base = {
    label:meaning[topic],
    reason:`${context}${particle} ${scope} ${effect}.`,
    action:specific && !used.has(specific) ? specific : routes[id][topic][Number(f.value < 0)],
  };
  const decision = (!specific || used.has(specific) || !reading || (id==='career' && reading?.second))
    && axisReading(id,chart,f,axis,evidence,used,reading);
  if (decision && !used.has(decision.reason)) return decision;
  if (!reading) return base;
  // 세부 근거에 대응하는 과제가 없을 때만 함께 드러난 부담이나 이달의 조건으로 좁힌다.
  const otherFactor = reading.second;
  const constraint = reading.contrary && f.value > 0 && routes[id][theme(reading.contrary.key)][1];
  const monthly = !reading.contrary && f.source === 1 && otherFactor?.source === 0
    && otherFactor.key !== '오행' && forFactor(otherFactor);
  const follow = constraint || monthly;
  const action = !specific && follow && !used.has(follow) ? follow : base.action;
  const axes = pair[axis];
  return { label:axes+' · '+reading.basis, reason:reading.reason, keys:reading.keys, action };
}

function record(used, tip) {
  for (const key of tip.keys ?? []) used.add(key);
  used.add(tip.reason);
  used.add(tip.action);
  return tip;
}

// 절댓값은 같은 질문 안에서만 비교한다. 이달과 절정이 같아도 같은 조언을 두 번 싣지 않는다.
export function monthGuide(id, chart, month, requested, used = new Set(), peak, judgment) {
  const evidence = monthEvidence(id,chart,month);
  // 이번 달의 결론은 공통 판단이 정한 쪽을 끝까지 따른다.
  const axis = judgment ? judgment.axis : requested;
  const signals = evidence[axis];
  const scores=month.scores ?? [month.move,month.rise];
  const special=signals[0]?.value>0 && (personalChecks[id]?.[signals[0].key]?.[axis] ||
    (id==='study' && theme(signals[0].key)==='learn') || (id==='career' && signals[0].key==='역마'));
  const guarded=!special && editionChoice(id,chart,evidence,scores,requested,used);
  if (guarded && !(peak?.trade && guarded.axis===axis)) {
    return record(used,peak?{...guarded,window:peak.window}:guarded);
  }
  if (peak && peak.trade && evidence.every(axis=>theme(axis[0]?.key ?? '')!=='pace')) {
    const joint = combinedQuestion(id,chart,evidence,used);
    if (joint) return { ...joint, window:peak.window };
  }
  const best = signals[0];
  // 최고점에서는 두 달에 그대로 남는 배경보다 실제로 커진 기여를 우선한다.
  const material = signals.filter(f=>Math.abs(f.value)*3>=Math.abs(best.value));
  const prior = peak && monthEvidence(id,chart,peak.next)[axis];
  const gain = f => f.value-(prior.find(p=>p.source===f.source && p.key===f.key)?.value ?? 0);
  const stronger = prior ? material.filter(f=>f.value>0 && gain(f)>0).sort((a,b)=>gain(b)-gain(a)) : [];
  for (const f of new Set([...stronger,...material])) {
    const choice = cue(id,chart,f,axis,evidence,used);
    if (used.has(choice.reason)) continue;
    // 1회성 최고점이라는 이유만으로 월운의 구체적인 과제를 지우지 않는다.
    const tip = peak ? { ...choice, window:peak.window } : withPersonalCheck(id,chart,f,axis,choice);
    if (peak) {
      const contrast = stronger.includes(f);
      if (contrast) tip.window += ' · '+peak.next.label+'보다 '+f.key+' 기여가 큼';
      const secondary = secondaryBasis(chart);
      const trait = secondary ?? natalBasis(chart);
      const check = crosschecks[id][trait.index][axis];
      const keepWork = tip.contextual || Boolean(tip.keys?.length>1);
      if (!keepWork && contrast && f.value>0 && !used.has(check)) {
        tip.action = check;
        tip.window += ' · '+(secondary ? '원국 두 번째 성향 '+trait.label : trait.label);
      } else if (!keepWork && !used.has(peak.action)) tip.action = peak.action;
    }
    if (!used.has(tip.action)) return record(used,tip);
  }
  return null;
}

// 최고점에서 5점 안에 드는 이웃 달이 있으면 나누어 할 일, 없으면 한 번에 할 일을 고른다.
export function peakPlan(id, months, peak, axis, next) {
  const index = months.indexOf(peak);
  const nearby = [months[index-1],months[index+1]].find(m=>m && peak.scores[axis]-m.scores[axis]<5);
  const trade = next.scores[1-axis]-peak.scores[1-axis] >= 5;
  const reason = trade ? '다른 후보에서 반대쪽이 5점 이상 높아요'
    : nearby ? nearby.label+'도 최고점과 5점 미만 차이' : '표 안에서 이웃한 달과 5점 이상 차이';
  return { next, trade, action:windows[id][trade ? 2 : Number(Boolean(nearby))][axis], window:reason };
}

// 후보 순위는 고정한다. 첫날과 다른 날의 실제 일진을 함께 본 뒤 실행 조건을 고른다.
// 주제에서 멀리 떨어진 신호 둘로 기존의 구체적인 과제를 덮지 않는다.
const daySubjects = {
  career:['rule','change'], money:['steady','chance'], study:['learn','make'],
  love:['notice','people'], move:['change','steady'], social:['people','clash'], health:['pace','rule'],
};

// 일진의 십신이 원국에서 두드러진 성향을 돕는 경우와, 원국에서 가장
// 드문 성향에 부담이 걸리는 경우를 구분한다. 동률은 임의로 가르지 않는다.
const kinGroup = factor => Math.floor(TG.indexOf(factor?.key)/2);
export function habitChoice(chart,{first,counter,support}) {
  const weights=chart.groupW;
  const unique=value=>weights.indexOf(value)===weights.lastIndexOf(value) ? weights.indexOf(value) : -1;
  const top=unique(Math.max(...weights)), low=unique(Math.min(...weights));
  const pressure=first.value<0 ? first : counter;
  if (pressure && low>=0 && kinGroup(pressure)===low) {
    return {route:'simplify',reason:groupFocus[low]+'에 부담을 더하는 '+pressure.key};
  }
  if (counter || first.value<0 || top<0) return null;
  const key=kinGroup(first);
  if (support && kinGroup(support)>=0 && key>=0 && key!==kinGroup(support) &&
      [key,kinGroup(support)].includes(top)) {
    return {route:'combine',reason:groupFocus[top]+'에 '+first.key+'·'+support.key+'의 도움이 겹침'};
  }
  if (key===top) return {route:'repeatable',reason:'원국과 일진에서 두드러진 '+groupFocus[top]};
  return null;
}

// 두 번째 날은 첫 번째 날에 없던 기여로 실제로 할 수 있는 일을 고른다.
function alternativeTask(firstDay,primary,chart) {
  if (!firstDay) return null;
  const pluses=p=>[p.first,p.support].filter(f=>f?.value>0);
  const covered=pluses(firstDay).map(f=>theme(f.key));
  for (const f of pluses(primary)) {
    const key=theme(f.key);
    if (covered.includes(key)) continue;
    const route={people:'person',notice:'person',make:'produce',rule:'terms',steady:'terms'}[key];
    if (!route) continue;
    if (primary.counter && Math.abs(primary.counter.value)>=f.value) continue;
    const group=kinGroup(f);
    if (group>=0 && !chart.groupW[group]) continue;
    return {route,reason:'다른 후보에서 두드러진 '+f.key+'의 도움을 활용'};
  }
  return null;
}

// 지원부터 인계까지 각각의 실제 평일 세 후보만 비교한다.
export function careerSchedule(chart,days,index) {
  if (days.length!==3) return null;
  const [a,b,c]=days.map(d=>d.score);
  if (a<60 || b>a || c>b) return null;
  const group=natalBasis(chart).index;
  if (chart.groupW.lastIndexOf(chart.groupW[group])!==group) return null;
  const wide=c>=60 && a-c<=3;
  const distinct=a-b>=8;
  if (!wide && !distinct) return null;
  const reason=(wide?'세 후보가 3점 이내':'둘째 후보보다 '+(a-b)+'점 높음')+' · '+groupFocus[group];
  return {reason,action:(wide?severalChances:singleChance)[group][index]};
}

export function dayGuide(id, chart, query, index, candidates, used, notes, preferredDay) {
  const [{d:day}, otherDay] = candidates;
  const read = ({d,score}) => issue(id,dayEvidence(chart,d,query),score);
  const primary = read(candidates[0]);
  if (!primary) return null;
  const alternate = otherDay && read(otherDay);
  const {first, counter, support} = primary;
  const label = `${origin(chart,first,'일진')} · ${meaning[theme(first.key)]} ${first.value < 0 ? '주의' : '활용'}`;
  const options = dayRoutes(primary, alternate);
  // 같은 공부·이동 신호에도 개인이 먼저 챙길 부분은 다르다.
  const secondary = secondaryBasis(chart);
  const next = secondary && support && !counter && theme(first.key) !== theme(support.key) ? secondary : null;
  const group = next?.index ?? natalBasis(chart).index;
  const emphasis = ['people','work','reserve','terms','check'][group];
  if (['check','timing','terms'].includes(options[0]) && !counter) options.unshift(emphasis);
  const drivers = [first,counter,support].filter(Boolean);
  const people = drivers.find(f=>['people','notice'].includes(theme(f.key)));
  const risk = drivers.find(f=>f.value<0);
  const detail = drivers.find(f=>['learn','rule','steady'].includes(theme(f.key)));
  if (people && (group===0 || (people!==first && !counter))) options.unshift('team');
  // 다른 후보일이 없다는 이유로 원국별 과제를 덮지 않는다. 점검을 보조 선택지로 남긴다.
  if (detail && group === 4) options.unshift('audit');
  else if (detail && !counter && detail === first) options.push('audit');
  if (risk && (group===3 || (!alternate && counter && Math.abs(risk.value)>=Math.abs(first.value)*.75))) options.unshift('guard');
  if (notes) {
    if (options[0] === 'check' && otherDay && otherDay.score === candidates[0].score) options.unshift('outcomes');
    if ([0,6].includes(dow(day)) && ['people','timing'].includes(options[0])) options.unshift('weekend');
    options.push('outcomes');
  }
  const joint = jointRoute(primary);
  if (joint && daySubjects[id].includes(theme(first.key)) &&
      !['weekend','guard','audit','team','repeat'].includes(options[0])) options.unshift(joint);
  // 같은 일을 다른 날로 미루면 실제로 조건이 달라지는지 본다.
  // 반대 방향으로 바뀌거나, 같은 근거가 지속되거나, 첫날의 제약이 해소될 때만 비교한다.
  const second=alternate?.first;
  const repeats=second && first.key===second.key;
  const constraint=first.value<0 ? first : counter && -counter.value*2>=first.value ? counter : null;
  const relieved=constraint && second && second.value>0 && !alternate.counter;
  const change = repeats && first.value*second.value<0 ? 'switch'
    : relieved && group===3 ? 'snag'
      : repeats && !counter && !alternate.counter && first.value>0 && (group===4 || group===0) ? 'steady'
        : second && group===2 && theme(first.key)==='change' && theme(second.key)!=='change' ? 'switch' : null;
  if (change) options.unshift(change);
  const nextLimit=alternate && (second.value<0 ? second :
    alternate.counter && Math.abs(alternate.counter.value)*2>=second.value ? alternate.counter : null);
  // 후보 순위는 달력 순서가 아니다. 선후를 말할 때에만 실제 날짜를 비교한다.
  const later=otherDay && (otherDay.d.y*10000+otherDay.d.m*100+otherDay.d.d > day.y*10000+day.m*100+day.d);
  const continuing=nextLimit && constraint && theme(nextLimit.key)===theme(constraint.key);
  // 한쪽의 기회가 유독 짧다는 판단은 첫 후보일보다 점수가 실제로 낮고
  // 그 도움도 다른 후보에서 두드러지지 않을 때만 가능하다.
  const fleeting=second && candidates[0].score-otherDay.score>=5 && !constraint && !nextLimit && first.value>0 &&
    ![second,alternate.support].some(x=>x && x.value>0 && theme(x.key)===theme(first.key));
  const pivot=continuing?'persistent':later && !constraint && nextLimit?'laterRisk':
    fleeting && (group!==1 || support) ? 'opening':null;
  if (pivot && !['weekend','switch'].includes(options[0])) options.unshift(pivot);
  const alternative=alternativeTask(preferredDay && read(preferredDay),primary,chart);
  const schedule=id==='career' && !constraint && careerSchedule(chart,candidates,index);
  const habit=habitChoice(chart,primary);
  if (habit && options[0]!=='weekend') options.unshift(habit.route);
  if (alternative && !habit && !['weekend','switch','guard'].includes(options[0])) options.unshift('otherSignal');
  if (schedule && !habit && !['switch','weekend'].includes(options[0])) options.unshift('schedule');
  // 방문 순서나 순번 대신 실제 두 후보일의 폭과 반대 기여를 반영한다.
  const factors=[first,counter,support].map(f=>f && [f.key,f.value]);
  const plan=taskPriorities({natal:chart.groupW,score:candidates[0].score,scores:candidates.map(x=>x.score),
    main:factors[0],counter:factors[1],support:factors[2]});
  const possible = options.map((route,i)=>{
    const action = route==='schedule' ? schedule.action : route==='otherSignal' ? alternatives[id][alternative.route][index] : (habitPlans[id][route] ?? dayPlans[id][route] ?? experiments[id][route] ?? practice[id][route] ?? notes?.[route])?.[index];
    const priority=(i===0 && route===emphasis) || ['schedule','otherSignal','weekend','guard','audit','switch','steady','snag',pivot,habit?.route].includes(route);
    const rank=action ? taskFit(plan,action).rank : 0;
    const fit=!otherDay ? options.length-i : priority ? 20+options.length-i : action ? 1+rank+1/(i+1) : 0;
    return {route,action,fit,evidence:first,intent:'일진/'+id+'/'+index+'/'+route};
  });
  const selected = takeDecision(possible,used);
  if (!selected) return null;
  const { route, action } = selected;
  const reason = route==='schedule' ? schedule.reason
    : route==='otherSignal' ? alternative.reason
    : route==='persistent' ? '두 후보일 모두 '+meaning[theme(constraint.key)]+'에 부담'
    : route==='laterRisk' ? '뒤의 후보일에는 '+nextLimit.key+'의 부담'
      : route==='opening' ? '다른 후보일은 '+second.key+' 쪽에 무게'
        : route === habit?.route ? habit.reason
    : route === 'snag' ? constraint.key+' 부담이 덜한 다른 날도 고려'
    : route === 'steady' ? '두 후보일 모두 '+first.key+'의 도움'
      : route === 'switch' ? '다른 날에는 '+second.key+(second.value>0?'의 도움':'의 부담')
        : route === 'mixed' ? counter.key+(counter.value<0?'의 부담도 큰 날':'의 도움도 큰 날')
      : route === 'joint' ? support.key+'의 도움까지 겹치는 날'
      : route === 'guard' ? risk.key+'의 부담을 줄일 조건'
      : route === 'team' ? people.key+' · 함께할 사람 확인'
        : route === 'audit' ? detail.key+' · 조건 재확인'
          : route === emphasis && options[0] === emphasis ? (next ? next.label+'도 고려해 ' : '')+groupFocus[group]+'부터'
      : route === 'weekend' ? '주말에 할 수 있는 일'
      : route === 'limit' && counter ? `${(first.value < 0 ? first : counter).key}의 부담도 고려`
        : route === 'bridge' ? `다른 날은 ${alternate.first.key}에 무게`
          : route === 'repeat' ? `두 날 모두 ${first.key}에 무게`
            : route === 'reserve' ? '쓸 수 있는 여유부터 확인'
              : support ? `함께 작용한 ${support.key}${support.value > 0 ? '의 도움' : '의 부담'}` : '';
  return { label, action, route, reason };
}

// 해의 기세와 그 달의 흐름이 맞서는 사례는 두 신호가 팽팽할 때만 쓴다.
// 같은 방향의 경우에는 주된 근거의 절반 이상인 별개 주제의 도움을 요구한다.
export function pairedEvidence(primary) {
  if (!primary) return null;
  const {first,counter,support} = primary;
  if (counter) return first.source !== counter.source &&
    Math.abs(counter.value)*3 >= Math.abs(first.value)*2 ? counter : null;
  return first.value>0 && support && support.value*2>=first.value ? support : null;
}

// 현재 두 점수의 순서와 다음 달 변화 방향은 서로 다른 판단이다.
export function monthTransition(id,month,next,index) {
  if (!next || !transitions[id]) return null;
  const changes=next.scores.map((s,i)=>s-month.scores[i]);
  if (changes.some(delta=>Math.abs(delta)<5)) return null;
  const [a,b]=changes;
  const route=a>0 ? (b>0?'both':'first') : b>0?'second':'neither';
  const tag=changes.map((n,i)=>editions[id].pair[i]+' '+Math.abs(n)+'점 '+(n>0?'상승':'하락'));
  return {route,row:transitions[id][route][index],label:next.label+'에 '+tag.join(' · ')};
}

// 이번 달의 약점이 풀리거나 강점이 사라지는 경우에만 순서를 바꾼다.
// 두 지표가 모두 큰 폭으로 움직이면 monthTransition이 담당한다.
export function turningCase(id,month,next,index) {
  if (!next || !caseTurns[id]) return null;
  const deltas=next.scores.map((v,i)=>v-month.scores[i]);
  const changes=deltas.flatMap((v,i)=>Math.abs(v)>=5?[i]:[]);
  if (changes.length!==1) return null;
  const [axis]=changes, v=month.scores[axis], peer=month.scores[1-axis];
  const stronger=deltas[axis]>0;
  if (stronger ? v>peer : v<peer) return null;
  const label=next.label+' · '+editions[id].pair[axis]+' '+v+'점 → '+next.scores[axis]+'점';
  return {row:caseTurns[id][Number(!stronger)][index],label};
}

export function caseGuide(id, chart, month, index, variant, notes, used, next) {
  const spec = editions[id];
  const axis = Number(month.scores[1] > month.scores[0]);
  const evidence = monthEvidence(id,chart,month);
  // 실제로 앞선 쪽과 반대쪽의 제약을 같이 본다. 사례가 세 달 모두 한 성향에 고정되지 않는다.
  const focus = evidence[1-axis][0]?.value < 0 ? 1-axis : axis;
  const primary = issue(id,evidence[focus],month.scores[focus]);
  const route = sceneRoute(chart,primary,variant,index);
  const [,copy,line] = spec.cases[index];
  const ordinary = notes.scenarios[variant]?.[index] ?? [copy,line,notes.followUp[index]];
  const scene = {
    people:situations[id].people[index], work:situations[id].work[index],
    limit:boundaries[id][index], reserve:index ? budgets[id][index-1] : tradeoffs[id],
  }[route];
  // 이미 첫 장에서 유료 시범 작업을 제안했다면 같은 제안을 말만 바꿔 반복하지 않는다.
  const secondary = secondaryBasis(chart);
  const fallback = secondary && [situations[id].people[index],situations[id].work[index],
    index ? budgets[id][index-1] : tradeoffs[id],boundaries[id][index],ordinary][secondary.index];
  // 월운과 세운을 구분하고, 서로 다른 근거가 드러날 때만 복합 사례를 쓴다.
  const paired = pairedEvidence(primary);
  const base=natalBasis(chart).index;
  const lens=chart.groupW.lastIndexOf(chart.groupW[base])===base && [null,'voice','cost','duty','review'][base];
  const tension=id==='social' && paired && primary.counter && lens && socialTensions[lens][index];
  const alternative = tension || paired && circumstances[id][primary.counter ? 'competing' : 'support'][index];
  // 근거 없이 다른 주제의 사례를 빌려오지 않는다. 사용한 작업을 바꿔야 하면
  // 해당 월 두 점수의 관계와 원국의 두 번째 성향까지 확인된 후보 안에서만 고른다.
  const trend=monthTransition(id,month,next,index);
  // 두 지표가 나란히 움직여도 어느 쪽의 판단이 바뀌는지 보지 않고
  // 일률적으로 관계가 좋아지거나 나빠진다고 해석하지 않는다.
  const parallel=trend && ['both','neither'].includes(trend.route);
  const crosses=parallel && month.scores.some((v,i)=>(v>=60)!==(next.scores[i]>=60));
  const shift=parallel && (!crosses || (id==='love' && paired)) ? null : trend ?? turningCase(id,month,next,index);
  const burden=primary && (primary.first.value<0 ? primary.first : primary.counter);
  // 오행은 일곱 분야 모두에 똑같이 더해지는 배경이다. 오행이나 운성만 보고
  // 연인의 시간이 어긋난다고 정하지 않는다. 따로 확인되는 제약을 요구한다.
  const obstacle=id==='love' && burden && {
    change:'distance',steady:'means',chance:'means',rule:'timing',
    people:'circle',notice:'circle',clash:'circle',learn:'words',make:'words',
  }[theme(burden.key)];
  const personal=obstacle && relationshipLimits[obstacle][index];
  const candidates = [shift?.row,personal,alternative,scene,ordinary,fallback,[copy,line,notes.followUp[index]]]
    .map((row,i)=>({row,fit:7-i})).filter(x=>x.row);
  const selected = selectReading(candidates,{exclude:x=>x.row.some(text=>used.has(text))})
    ?? selectReading(candidates,{exclude:x=>used.has(x.row[1])});
  const chosen = selected?.row ?? ordinary;
  chosen.forEach(text=>used.add(text));
  if (shift && chosen===shift.row) return {chosen,label:shift.label};
  const cause = chosen===personal ? burden : primary && (scene === chosen && route === 'limit' && primary.first.value > 0 ? primary.counter : primary.first);
  const side = focus === axis && variant !== 2 ? '' : spec.pair[focus]+' · ';
  const sign = f => (f.source ? '세운 ' : '월운 ')+f.key+(f.value<0?' 부담':' 도움');
  const basis=chosen===tension?' · 원국 '+groupFocus[base]:'';
  const label = cause ? side+sign(cause)+(chosen===alternative?' · '+sign(paired)+basis:'') : '';
  return { chosen, label };
}

// 같은 달의 다른 점수가 아니라 같은 질문을 두 시기에 대조한다.
// 전월과 기여가 같았던 신호는 변화의 이유로 쓰지 않는다.
export function changeGuide(id, chart, before, after, axis, used) {
  const prior = monthEvidence(id,chart,before)[axis];
  const evidence = monthEvidence(id,chart,after);
  const next = evidence[axis];
  const diff = next.map(f => {
    const last = prior.find(t => t.key === f.key && t.source === f.source);
    return { f, gain:f.value - (last?.value ?? 0) };
  }).filter(t => t.gain > 0 && t.f.value > 0).sort((a,b)=>b.gain-a.gain);
  for (const { f } of diff) {
    const tip = withPersonalCheck(id,chart,f,axis,cue(id,chart,f,axis,evidence,used));
    if (used.has(tip.reason) || used.has(tip.action) || f.value < diff[0].gain/3) continue;
    return record(used,tip);
  }
  return null;
}

// 두 달 비교의 해설은 해당 분야 자체의 월운이다. 구매 항목의 혼합 점수를 넣지 않는다.
// 기존 연간 원고의 도입을 살리고, 조언은 월주와 연주를 나눠 본 뒤 같은 판단을 지지할 때만 고른다.
const seasonTopics = [['people','clash'],['make','notice'],['chance','steady'],['rule','pace'],['learn','change']];
const seasonOf = topic => seasonTopics.findIndex(topics=>topics.includes(topic));
export function fieldPassage(id, chart, month, field, used, review) {
  const parts = monthParts(chart,{y:month.y,m:month.m,d:15});
  const factors = contributions(parts,{mix:{[id]:1}});
  const signal = issue(id,factors,field.score);
  if (!signal) return field.text;
  const {first,counter,support} = signal;
  const signed = f => f && [f.key,f.value];
  const row = new Map();
  for (const f of factors) row.set(f.key,(row.get(f.key) ?? 0)+f.value);
  const context = readingContext(id,field.score,{
    main:signed(first),counter:signed(counter),support:signed(support),
  },{scores:[field.score],rows:[[month.label,row]]});
  const scope = practiceScope(context);
  const eligible = scope && scopedChoices(scope).filter(text=>!used.has(text));
  const task = eligible?.length && rankOptions(context,eligible,'practice',used).choice;
  const describe = f => {
    const key = origin(chart,f);
    const name = key.replace(/\([^)]*\)$/, '');
    const particle = josa(name,'은/는').slice(-1);
    return key+particle+' '+field.name+(f.value>0?'에 힘을 보태요.':'에 부담을 줘요.');
  };
  const [intro,basis] = field.text.split(/(?<=[.!?])\s+/);
  const result = [];
  const include = f => f && !review?.label.includes(origin(chart,f)) && !review?.reason.includes(origin(chart,f)) && !used.has(describe(f));
  const relevant = [first,counter,support].find(include);
  const reading = interpret(id,chart,relevant,factors,used);
  if (reading) {
    reading.keys.forEach(key=>used.add(key));
    result.push(reading.basis+' · '+reading.reason);
  } else if (relevant) {
    // 같은 생활 장면이 이미 나왔다면 한 문장을 재사용하지 않고 월운과 세운의 엇갈림을 보여 준다.
    const other = factors.find(f=>f.source!==relevant.source && Math.abs(f.value)*3>=Math.abs(first.value));
    if (other) {
      const year = other.source ? other : relevant;
      const local = other.source ? relevant : other;
      // 이달의 원인에 맞는 장면을 먼저 쓰고, 이미 썼으면 같은 방향의 다음 장면을 쓴다.
      const bank = seasons[id][Number(year.value<0)*2 + Number(local.value<0)];
      const at = seasonOf(theme(local.key));
      const detail = [...bank.slice(at),...bank.slice(0,at)].find(text=>!used.has(text)) ?? bank[at];
      used.add(detail);
      const label = f => origin(chart,f)+(f.value>0?' 도움':' 부담');
      result.push(`${label(year)} · ${label(local)} — ${detail}`);
    } else result.push(describe(relevant));
  }
  if (!relevant && basis && !used.has(basis)) result.push(basis);
  // 이미 두 달의 점수와 순위를 보여 준다. 판정만 반복하는 도입은 별도 근거가 없을 때 남긴다.
  if (!result.length) result.unshift(intro);
  if (task) result.push(task);
  for (const line of result) used.add(line);
  return result.join(' ');
}
