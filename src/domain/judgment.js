import { groupOf } from '../engine/core.js';

// 실제 점수는 수정하지 않는다. 이 수치는 후보 원고를 비교할 때만 사용한다.
const tasks = [
  /같이|함께|여럿|분담|상대|동료|누가|역할|인계|부탁|가족|친구|사람|각자|서로|모임|나누|나눠/,
  /설명|전하|전해|말|글|발표|시범|만들|제안|초안|결과물|표현|손|실습|작업|보여|제작|직접/,
  /비용|돈|수입|가격|계산|경비|지출|예산|단가|대금|보수|대가|비교|정산|대신|투입|얼마|몫|값|금액/,
  /약속|순서|시간|일정|기한|마감|조건|한도|책임|기준|담당|정해|시각|마치|미리|먼저|범위/,
  /자료|기록|사례|방법|찾|다시|확인|경험|물어|묻|살펴|익히|배우|배운|공부|복습|점검|고치|오류/,
];
const protect = /거절|줄이|줄여|줄일|미루|늦추|미뤄|넘기|덜어|빼고|쉬|따로|남겨|그만|거리|보류|멈|미리|한계|제외|한도|나중/;
const build = /넓|시도|제안|요청|계속|다음|늘리|이어|시작|더해|새로|추가|신청|다른|먼저|꾸준/;
export function continuity(scores) {
  let run=0, span=0, end=-1;
  for (const [i,n] of scores.entries()) {
    run=n>=60 ? run+1 : 0;
    if (run>span) { span=run; end=i; }
  }
  return {span,from:end-span+1,end,dip:scores.some(n=>n<45),
    full:span>=Math.max(2,Math.ceil(scores.length/3))};
}

// 같은 주된 해석 안에서도 역작용과 타고난 성향, 연속해서 쓸 수 있는 기간에 따라
// 범위를 줄일지 반복할지를 먼저 가르고, 이어서 어느 일을 다룰지 정한다.
export function priorities({natal=[],main,counter,support,scores=[],score}) {
  const {full,dip}=continuity(scores);
  const burden=score<50 || main?.[1]<0 || (counter?.[1]<0 && (dip || !full));
  const weights=natal.map(n=>n/Math.max(1,...natal));
  for (const [fact,weight] of [[main,1],[burden ? counter : support,1.3]]) {
    const i=fact && groupOf(fact[0]);
    if (fact && i>=0 && i<weights.length) weights[i]+=weight;
  }
  return {weights,mode:burden?'limit':full || score>=60?'build':'check'};
}
export function taskFit({weights,mode},line) {
  const labels=[];
  let fit=0;
  for (const [i,rule] of tasks.entries()) if (rule.test(line)) {
    labels.push(i);
    fit+=weights[i]??0;
  }
  const limit=protect.test(line), grow=build.test(line);
  const stance=limit?'limit':grow?'build':'check';
  return {tag:stance+'/'+labels.join(''),rank:(stance===mode?2:0)+fit/Math.max(1,labels.length)};
}

export function orderPractice(context,bank,recent) {
  const plan=priorities(context);
  const seen=new Set(recent.map(line=>taskFit(plan,line).tag));
  return bank.map(row=>({row,...taskFit(plan,row.action)}))
    .sort((a,b)=>Number(seen.has(a.tag))-Number(seen.has(b.tag)) || b.rank-a.rank)
    .map(x=>x.row);
}
