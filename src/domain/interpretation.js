import { editorial } from '../content/action-editorial.js';
import { goals,supportingGoals,timingSubjects } from '../content/interpretation-goals.js';
import { intentActions,sharedActions,steps } from '../content/intent-actions.js';
import { authoredRows } from './daily-purpose.js';
import { dailyStories } from '../content/myod-daily.js';
import { hash } from '../engine/core.js';

const pace={장생:'start',관대:'capacity',건록:'endurance',제왕:'breaks',병:'breaks',사:'slowdown',묘:'slowdown',절:'breaks',양:'start'};
const storyGroups={
  career:{conflict:'합의',delegation:'분담 인계',review:'검토',opportunity:'소개 기회',improve:'반복',teach:'전수',workload:'범위 마감',orderShift:'변경',prototype:'발표'},
  money:{split:'분배 정산',sharedCosts:'한도 모임',cash:'잔액 기록',offer:'거래 협상',outflow:'내역',fee:'기술 재능',buffer:'비상'},
  health:{voice:'목소리 말쉼',wrist:'손목',meal:'식사 간식',start:'활동',fatigueBody:'소모 피곤',support:'나눔 교환',endurance:'체력',breaks:'여백',rigid:'몸풀기',mentalRest:'쉼',stiffness:'자세 경직'},
  social:{rumor:'인용 비밀',courtesy:'약속',spokesperson:'대리',pressure:'보류',listen:'경청',advice:'상담',network:'인연',gather:'초대 기획'},
  study:{longStudy:'몰입 진도',mentor:'질문 조언',memorize:'암기',apply:'응용 연습',ideas:'예시 연결고리',teach:'설명',rule:'규정',depth:'탐구 근거',solution:'실수'},
  love:{keepInTouch:'안부',honest:'표현 진심',listen:'경청',difference:'차이 고집',gratitude:'고마움',meaning:'오해',timeTogether:'시간'},
  move:{route:'경로 새길 길',departure:'외출 준비',companion:'분승 교대 공용짐',distanceTrip:'귀가 여행',fixed:'변경 혼선',newPlaces:'둘러보기 발견',hesitation:'망설임',fatigue:'피로 휴식',directions:'동행',detour:'산책',visit:'영업'},
};
const cache=new Map();
function rowsFor(field,id) {
  const key=field+'/'+id;
  if (cache.has(key)) return cache.get(key);
  const make=([headline,scene,action,subject])=>{
    const tag='대응-'+hash(action);
    return {headline,scene,action,subject,id:tag,topic:tag,advice:tag};
  };
  const edit=editorial[field]?.[id];
  if (edit?.rows) {
    const rows=edit.rows.map(make);
    cache.set(key,rows);
    return rows;
  }
  const rows=[...(intentActions[id]??[]).map(make),...authoredRows(field,id)];
  if (!rows.length && sharedActions[id]) rows.push(make(sharedActions[id]));
  const extensions={
    'social/courtesy':'shared','social/distance':'love/hurt','social/crowd':'strain',
    'career/reviewHelp':'guidance',
    'career/expansion':'opportunity','move/fixed':'priority','love/myWords':'meaning',
    'health/start':'energy','move/freshView':'inspiration',
    'love/meeting':'intro','health/breaks':'rest',
  };
  const extra=extensions[key];
  if (extra && extra!==key) {
    const [domain,name]=extra.includes('/')?extra.split('/'):[field,extra];
    rows.push(...authoredRows(domain,name));
  }
  const ids=storyGroups[field]?.[id]?.split(' ')??[];
  for (const [, ,name,...row] of dailyStories[field]) if (ids.includes(name)) rows.push(make(row));
  for (const [scene,action] of (id==='check' && field!=='love' ? [] : steps[id]??[])) {
    // A supplemental action belongs to its goal, never to its first sibling.
    const subject=editorial[field]?.[id]?.title??timingSubjects[id];
    rows.push(make([subject+'해 봐.',scene,action,subject]));
  }
  const unique=[...new Map(rows.map(x=>[x.action,x])).values()];
  if (!unique.length) throw Error('Missing action bank '+key);
  const reviewed=unique.map(row=>{
    const replacement=edit?.replace?.[row.action];
    return replacement ? make(replacement) : row;
  });
  if (edit?.replace && Object.keys(edit.replace).some(action=>!unique.some(row=>row.action===action))) {
    throw Error('Stale action reference '+key);
  }
  reviewed.push(...(edit?.add??[]).map(make));
  cache.set(key,reviewed);
  return reviewed;
}

function planFor(field,id) {
  const title=editorial[field]?.[id]?.title??timingSubjects[id];
  if (!title) throw Error('Missing subject '+field+'/'+id);
  return {id,title,rows:rowsFor(field,id)};
}

// Source identity and its purpose travel together through selection and rendering.
export function interpretation(field,driver,value,source='base',index=0,stage,secondary=false) {
  const prefix=value<0?'-':'';
  const relation=source==='base' && ['년지','월지','시지'].includes(driver.slice(0,2));
  const key=prefix+(relation?'일지'+driver.slice(2):driver);
  const entry=goals[field][source]?.[key];
  const id=(secondary && source==='impact' && supportingGoals[field]?.[key]) ||
    (field==='health' && driver==='운성' && pace[stage]) ||
    (Array.isArray(entry)?entry[index]:entry);
  if (!id) throw Error('Missing interpretation '+[field,key,source,index]);
  return {...planFor(field,id),source,driver:prefix+driver,index};
}

// A constraint from a second factor is part of the same plan. It cannot
// introduce an unrelated action merely because that copy is still available.
export function constrain(field,plan,other) {
  if (field==='move' && plan.id==='departure' && other?.[0]==='정관' && other[1]<0) {
    return {...plan,...planFor(field,'scheduleGap'),constraint:'-정관'};
  }
  if (field==='move' && ['newPlaces','visit','stopover','radius','bundle'].includes(plan.id) &&
      other?.[0]==='정재' && other[1]<0) {
    return {...plan,...planFor(field,'outingBudget'),constraint:'-정재'};
  }
  return plan;
}

// No dominant driver: plan the time and size of a task using only the
// observed distribution. Never infer a symptom, expense or dispute.
export function rhythmPlan(context) {
  const {domain,timing}=context.decision;
  const [open,low]=context.shape;
  const work={career:'업무',money:'지출 내역 확인',love:'마음을 나눌 대화',move:'외출',
    health:'활동',social:'만남',study:'공부'}[domain];
  const mode=low?'buffer':open?'schedule':'pace';
  const options=domain==='money' ? (low ? [
    '부담이 큰 날에는 꼭 확인할 결제만 짚고 나머지 내역을 볼 시간을 따로 정해 둬.',
    '여유가 적은 날에는 가장 가까운 납부일만 확인하고 전체 내역은 한가한 날에 살펴봐.',
    '지출을 확인할 시간을 짧게 나누고 바쁜 날에는 최근 결제 한 건만 확인해 봐.',
  ] : open ? [
    '점수가 높은 날 중 하루를 골라 최근 지출을 살펴볼 시간을 달력에 표시해 둬.',
    '여유 있는 날에 따로 시간을 내서 결제 내역과 영수증을 대조해 봐.',
    '가장 한가한 날에 최근 지출을 항목별로 정리할 시간을 잡아 봐.',
  ] : [
    '평소 일정의 빈 시간에 결제 내역을 한 번씩 확인해 봐.',
    '지출 내역을 살펴볼 시간을 정하고 최근 결제부터 차례로 확인해 봐.',
    '정기적으로 지출을 확인할 시간을 골라 달력에 표시해 둬.',
  ]) : low ? [
    '점수가 낮은 날에는 '+work+'에 쓸 시간을 평소보다 짧게 잡고 마칠 시각을 정해 둬.',
    work+' 계획에서 꼭 필요한 부분만 남기고 부담스러운 날에 쓸 시간을 줄여 봐.',
    '시간을 조정할 수 있는 '+work+' 일정은 점수가 낮은 날을 피해 잡아 봐.',
  ] : open ? [
    '여유 있는 날의 빈 시간을 확인하고 '+work+' 시작과 종료 시각을 달력에 적어 둬.',
    work+'에 시간을 길게 쓸 수 있는 날을 높은 점수의 날 중에서 골라 봐.',
    '점수가 높은 날을 골라 '+work+'에 필요한 시간을 달력에 표시해 둬.',
  ] : [
    work+'에 무리 없이 쓸 수 있는 시간을 정하고 그 안에서 마쳐 봐.',
    '평소처럼 '+work+' 시간을 정하고 다른 일정과 겹치는 부분만 조정해 봐.',
    work+' 계획을 세울 때 앞뒤 일정과 겹치지 않는 시간을 찾아봐.',
  ];
  const id='rhythm/'+domain+'/'+timing+'/'+mode;
  const title=work+' 시간을 '+(low?'조절':open?'확보':'계획');
  return {id,title,driver:null,source:'rhythm',index:0,rows:options.map(action=>({id:'리듬-'+hash(action),action}))};
}
