import { followThrough } from '../content/book-follow-through.js';
import { topics } from './book-bridge.js';
import { priorities, taskFit } from './judgment.js';
import { groupOf, josa } from '../engine/core.js';
import { dayReadingFactors } from '../engine/fortune.js';
import { decisionScene } from './decision-scene.js';
import { combinedDays } from '../content/combined-days.js';
import { combinedSteady } from '../content/combined-days-steady.js';
import { combinedTerms } from '../content/combined-days-terms.js';
import { takeDecision } from './reading-plan.js';

const byKey = (month,key) => month.cats.find(c=>c.key===key).score;
// 재성·관성이 이끄는 날은 금액과 날짜, 맡은 몫을 정하는 조언을, 나머지는 하는 방법을 바꾸는 조언을 쓴다.
const termsLead = main => /재|관/.test(main ?? '') && [2,3].includes(groupOf(main));
function pairAction(field,peer,helps,main,weak=false) {
  const terms=termsLead(main), steady=helps && weak && [combinedSteady[field.key]?.[peer.key]].flat();
  const action=(steady && (steady[terms?groupOf(main)-1:0] ?? steady[0])) || (terms?combinedTerms:combinedDays)[field.key][peer.key][Number(!helps)];
  return {intent:[field.key,peer.key,helps].join('/'),action,parts:action.split(/(?<=\.) /)};
}

// 분야 점수가 분명히 엇갈릴 때만 월 또는 대운의 실천 과제를 선택한다.
// 같은 쌍의 같은 방향은 먼저 읽은 장에서 이미 다루었으면 제외한다.
export function dividedFields(field,peers,used,lead) {
  if (field.score<60) return null;
  const risks=peers.filter(peer=>peer.key!==field.key && peer.score<50);
  const lowest=risks.filter(peer=>peer.score===Math.min(...risks.map(x=>x.score)));
  if (lowest.length!==1) return null;
  const [peer]=lowest;
  return takeDecision([{...pairAction(field,peer,false,lead),evidence:peer,fit:1}],used);
}

const dated = day => day.m+'월 '+day.d+'일';

// 연간은 가장 높은 달 안에서, 월별은 해당 달 안에서 일진의 겹침을 살핀다.
// 호조면 같은 날을 써도 좋은 일, 엇갈리면 따로 챙길 일을 고른다.
// 서로 다른 운의 점수를 합산해 새 운세 점수를 만들지 않는다.
export function dayDecision(book, field, used, month, low = false, chart) {
  const key=field.key;
  const focus = month ?? book.months.reduce((a,b)=>byKey(a,key)>=byKey(b,key)?a:b);
  const days=book.days.filter(d=>d.m===focus.m);
  const candidates=[];
  const ordered=[...days].sort((a,b)=>(low?-1:1)*(b.cats[key]-a.cats[key]) || a.d-b.d);
  if (!ordered.length) return null;
  const limit=ordered[Math.min(low?1:2,ordered.length-1)].cats[key];
  for (const day of ordered) {
    const score=day.cats[key];
    if (low ? score>limit : score<limit) break;
    const signals=chart && dayReadingFactors(chart,{y:book.y,m:day.m,d:day.d});
    const primary=signals?.find(row=>row.key===key);
    const plan=primary && priorities({...primary,natal:chart.groupW,scores:days.map(d=>d.cats[key])});
    for (const peer of book.cats) {
      if (peer.key===key) continue;
      const other=day.cats[peer.key];
      // 중간대에 든 상대 분야에는 뚜렷한 도움이나 부담을 붙이지 않는다.
      if (other>=50 && other<60) continue;
      const helps=other>=60;
      const idea=pairAction(field,peer,helps,primary?.main?.[0],book.weak);
      const signal=signals?.find(row=>row.key===peer.key)?.main;
      // 같은 작용이 다른 분야를 함께 돕거나 서로 어긋나면 그 일을 우선한다.
      // 약한 날에는 두 분야 모두 낮은데 확장을 권하는 조합을 피한다.
      if (chart && score<50 && !helps) continue;
      const coupled=primary?.main && signal && signal[0]===primary.main[0] &&
        (score>=60 || score<50) && (primary.main[1]>0)===(score>=60) && (signal[1]>0)===helps;
      // 3부에서는 다른 날까지 실제로 확보될 때에만 후속 일을 붙인다.
      // 강화판의 최고일 한 번에 쓰는 원고는 여기서 소비하지 않는다.
      if (chart && !low && score>=60 && helps) {
        const next=days.find(row=>row.d-day.d>=3 && row.d-day.d<=10
          && row.cats[key]>=60 && row.cats[peer.key]>=60);
        if (next) {
          const action=followThrough[key][peer.key];
          const fit=2+taskFit(plan,action).rank+Number(!!coupled);
          candidates.push({
            intent:idea.intent,action,fit,tie:score,
            evidence:{day,peer,score,other,next,shared:coupled && signal[0]},
          });
        }
      }
      const fit=plan?1+taskFit(plan,idea.action).rank+Number(!!coupled):1;
      candidates.push({
        ...idea,
        evidence:{day,peer,score,other,shared:coupled && signal[0]},fit,tie:(low?-score:score)*100+Math.abs(other-55),
      });
    }
  }
  const picked=takeDecision(candidates,used);
  if (!picked) return null;
  const {day,peer,score,other,shared,next}=picked.evidence;
  const lead=month ? dated(day) : field.name+' 최고 '+focus.m+'월('+byKey(focus,key)+'점) 중 '+day.d+'일';
  const facts=field.name+' '+score+'점 · '+peer.name+' '+other+'점';
  const effect=shared?' · '+shared+((score>=60)===(other>=60)?'의 도움':'의 작용이 엇갈림'):'';
  const again=next?' · '+next.d+'일에도 두 분야 모두 60점 이상':'';
  return { ...picked, text:lead+' · '+facts+effect+again+' — '+picked.action };

}

// 음력 원문에 나온 주제와 해당 양력 월의 날짜별 조건을 교차한다.
// 음력 경계를 넘는 날에 같은 괘의 의미를 붙이지 않는다.
export function lunarWindow(month,lunar,days,used,weak) {
  const caution=lunar.tone==='low';
  for (const source of lunar.themes ?? []) {
    const field=month.cats.find(f=>f.key===topics[source.replace(/과 /,'·')]);
    if (!field) continue;
    const warn=caution || /손실|다툼/.test(source);
    const candidates=days.filter(d=>warn?d.cats[field.key]<45:d.cats[field.key]>=60);
    if (!candidates.length || (!warn && lunar.tone!=='good')) continue;
    const most=candidates.sort((a,b)=>(warn?-1:1)*(b.cats[field.key]-a.cats[field.key]))[0];
    const peers=month.cats.filter(f=>f!==field && most.cats[f.key]>=60)
      .sort((a,b)=>most.cats[b.key]-most.cats[a.key]);
    if (!peers.length || most.cats[peers[0].key]===most.cats[peers[1]?.key]) continue;
    const other=peers[0];
    const choice=warn ? pairAction(other,field,false,month.tgB):pairAction(field,other,true,month.tgB,weak);
    if (!takeDecision([{...choice,fit:1,evidence:most}],used)) continue;
    return '음력 '+lunar.m+'월의 '+source+' · 양력 '+dated(most)+' '+field.name+' '+most.cats[field.key]+'점, '
      +other.name+' '+most.cats[other.key]+'점. '+choice.action;
  }
  return '';
}

// 둘째 분야의 근거가 없거나 앞에서 이미 권했다면 해당 분야의 실제 월별 폭만 설명한다.
export function annualRange(book,field) {
  const rows=book.months.map(m=>({m:m.m,score:byKey(m,field.key)}));
  const sorted=rows.sort((a,b)=>b.score-a.score);
  const [a]=sorted,b=sorted.at(-1);
  if (sorted.length===1) return field.name+'은 '+a.m+'월 '+a.score+'점입니다.';
  if (a.score===b.score) return field.name+'은 '+(sorted.length===12?'열두 달':'남은 달')+' 모두 '+a.score+'점으로 같습니다. 월별 점수만으로 유리한 때를 가리기 어려우니 아래 일별 점수와 실제 일정을 함께 살펴보세요.';
  return field.name+'은 '+a.m+'월 '+a.score+'점부터 '+b.m+'월 '+b.score+'점까지 '+(a.score-b.score)+'점 차이가 납니다. '+a.m+'월을 놓치면 '+sorted[1].m+'월도 '+sorted[1].score+'점으로 다음 후보에 듭니다.';
}

// 두 시점을 나란히 놓는다. 다른 분야의 득실보다 해당 분야 자체의
// 일별 차이가 더 크면 그날의 실제 일진과 원국으로 장면과 할 일을 함께 고른다.
export function datedScene(book,field,chart,used,month,low) {
  if (!chart) return '';
  const key=field.key;
  const m=month ?? [...book.months].sort((a,b)=>(low?1:-1)*(byKey(a,key)-byKey(b,key)))[0];
  const score=byKey(m,key);
  if (!month && ((low?score>=60:score<60) || book.months.every(x=>Math.abs(byKey(x,key)-score)<10))) return '';
  const days=book.days.filter(d=>d.m===m.m).sort((a,b)=>a.cats[key]-b.cats[key]);
  if (days.length<2 || days.at(-1).cats[key]-days[0].cats[key]<10) return '';
  const focus=low ? days.slice(0,2) : days.reverse().slice(0,3);
  for (const day of focus) {
    const value=day.cats[key];
    if (low ? value>=50 : value<60) continue;
    const details=dayReadingFactors(chart,{y:book.y,m:m.m,d:day.d}).find(r=>r.key===key);
    if (!details.main || (details.main[1]<0)!==low) continue;
    const pick=decisionScene(key,details,used);
    if (!pick) continue;
    for (const k of [pick.intent,pick.action,pick.scene]) used.add(k);
    const effect=details.main[0]+(low?'의 부담':'의 도움');
    const against=details.counter;
    const lead=against ? josa(effect,'과/와')+' '+against[0]+(low?'의 도움':'의 부담') : effect;
    return dated(day)+'('+value+'점) · '+lead+' — '+pick.scene+' '+pick.action;
  }
  return '';
}
