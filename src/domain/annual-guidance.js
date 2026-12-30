import { annualRecovery } from '../content/annual-recovery.js';
import { priorities, taskFit } from './judgment.js';
import { selectReading } from './reading-plan.js';
// 연간과 책의 월별 풀이는 같은 목적별 원고를 읽는다. 일진이 없는 월에
// 일진 근거나 날짜를 만들지 않는다. 연간 안에서는 같은 행동을 한 번만 쓴다.
import { hash } from '../engine/core.js';
import { interpretation, constrain } from './interpretation.js';
import { readingVoice } from './reading-voice.js';
import { practiceScope, scopedChoices } from '../content/grounded-practice.js';

function fitsPeriod(line) {
  return !/오늘|내일|어제|이번 주|지난주|다음 주|“|”|메뉴|끼니|골라 (?:봐|보세요)|[?]/.test(line)
    && /(?:봐|줘|둬|니다|세요|어요|아요)\.$/.test(line);
}

export function recoveryPlan(key,turn,natal,scores) {
  if (!turn || !(turn.main?.[1]<0)) return null;
  const {weights}=priorities({...turn,natal,scores});
  const group=weights.indexOf(Math.max(...weights));
  if (group<0 || weights.lastIndexOf(weights[group])!==group) return null;
  // 12월 다음 해를 이 해 1월로 되감지 않는다.
  const months=turn.months ?? [turn.month], last=months.at(-1);
  const next=scores[last];
  const rebounds=next>=60;
  const low=(months.length>1 ? months.map(m=>m+'월').join('과 ')+'의 점수가 가장 낮습니다. ' : '')+turn.month+'월에는 '+turn.main[0]+'의 부담이 작용합니다.';
  const reason=rebounds ? low+' '+(last+1)+'월에는 '+next+'점으로 회복합니다.' : low;
  const action=annualRecovery[key][group][Number(rebounds)];
  return {group,rebounds,reason,action};
}

export function annualGuidance(key,score,{main,counter,support,natal,scores},used) {
  if (!main) return '';
  const context = {main,counter,support,score,decision:{domain:key}};
  const scope = practiceScope(context);
  const intent = constrain(key,interpretation(key,...main.slice(0,2)),counter);
  const specific = scope && !intent.constraint ? scopedChoices(scope) : [];
  const candidates = [specific,intent.rows.map(r=>r.action)];
  // 짧은 단서 하나로 항상 같은 원고가 이기지 않게 한다. 기간의 제약과
  // 충돌하는 과제를 먼저 거르고, 같은 조건을 충족하는 후보끼리만 견준다.
  const facts = [key,main,counter,support].map(v=>Array.isArray(v)?v.slice(0,2):v);
  const plan=natal && priorities({score,main,counter,support,natal,scores});
  const rank = hash(JSON.stringify(plan ? [facts,plan.mode,plan.weights] : facts));
  const rows = candidates.flatMap((pool,index) => {
    const available = pool.filter(fitsPeriod).map(readingVoice).filter(line=>!used?.has(line));
    const compatible=plan ? available.filter(line=>{
      const {tag}=taskFit(plan,line);
      return !(plan.mode==='limit' && tag.startsWith('build/'));
    }) : available;
    // 조건을 만족하는 구체적인 과제가 없으면 같은 방향의 일반 원고를 쓴다.
    const poolForPeriod=compatible.length || !index ? compatible : available;
    return poolForPeriod.map((line,i)=>({line,fit:candidates.length-index,tie:Number(i===rank % poolForPeriod.length)}));
  });
  const result=selectReading(rows);
  if (result) used?.add(result.line);
  return result?.line ?? '';
}
