import { groupOf, hash } from '../engine/core.js';
import { tagOf } from '../content/advice-tags.js';

// 실제 점수는 수정하지 않는다. 이 수치는 후보 원고를 비교할 때만 사용한다.
const tasks = [
  /같이|함께|여럿|분담|상대|동료|누가|역할|인계|부탁|가족|친구|사람|각자|서로|모임|나누|나눠/,
  /설명|전하|전해|말|글|발표|시범|만들|제안|초안|결과물|표현|손|실습|작업|보여|제작|직접/,
  /비용|돈|수입|가격|계산|경비|지출|예산|단가|대금|보수|대가|비교|정산|대신|투입|얼마|몫|값|금액/,
  /약속|순서|시간|일정|기한|마감|조건|한도|책임|기준|담당|정해|시각|마치|미리|먼저|범위/,
  /자료|기록|사례|방법|찾|다시|확인|경험|물어|묻|살펴|익히|배우|배운|공부|복습|점검|고치|오류/,
];
// '다음·먼저·미리·따로'는 순서를 말할 뿐 넓히거나 줄이라는 뜻이 아니므로 방향을 가르는 데 쓰지 않는다.
const protect = /거절|줄이|줄여|줄일|미루|늦추|늦춰|낮추|낮춰|미뤄|넘기|덜어|빼고|제외|멈|그만|보류|쉬|쉴|쉰|거리를 두|한계|한도|상한|않도록|무리|피하|남겨|남기/;
const build = /넓|시도|제안|요청|계속|늘리|늘려|이어 (가|갈|나가)|이어가|시작|더해|새로|추가|신청|꾸준|부탁|권해|건네|보여/;
// 줄이는 말과 넓히는 말이 함께 있으면 마지막에 권하는 행동이 방향을 정한다.
const lastClause = line => line.replace(/[.!?]$/, '').split(/(?:면|고|서|도|데|지만|기 전에|때|뒤에|다음에),?\s+/).at(-1);
export function classify(line) {
  const tag = tagOf(line);
  if (tag) return { stance: tag.stance, topics: tag.topics, sure: true };
  const topics = tasks.flatMap((rule, i) => rule.test(line) ? [i] : []);
  const turn = text => [protect.test(text), build.test(text)];
  let [limit, grow] = turn(line);
  if (limit && grow) [limit, grow] = turn(lastClause(line));
  return { stance: limit === grow ? 'check' : limit ? 'limit' : 'build', topics, sure: topics.length > 0 && !(limit && grow) };
}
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
  const {stance,topics}=classify(line);
  const fit=topics.reduce((sum,i)=>sum+(weights[i]??0),0);
  return {tag:stance+'/'+topics.join(''),rank:(stance===mode?2:0)+fit/Math.max(1,topics.length)};
}

// 주된 근거가 같아도 반대쪽 근거가 다르면 다른 일을 앞에 둔다. 반대 근거의 십신이 뜻하는 일을 다루는 문장이 먼저이고,
// 그래도 우열이 없으면 반대 근거마다 정해진 순서로 늘어놓는다.
export function orderPractice(context,bank,recent) {
  const plan=priorities(context), {counter,support}=context;
  const seen=new Set(recent.map(line=>taskFit(plan,line).tag));
  const other=counter ?? support, group=other ? groupOf(other[0]) : -1;
  const side=other ? (counter?'반대':'보조')+other[0]+(other[1]>0?'+':'-') : '';
  return bank.map(row=>{
    const fit=taskFit(plan,row.action);
    const answers=group>=0 && classify(row.action).topics.includes(group);
    return {row,...fit,answers:Number(answers),place:side && hash(side+row.action)};
  })
    .sort((a,b)=>Number(seen.has(a.tag))-Number(seen.has(b.tag)) || (side ? (Math.floor(b.rank/2)-Math.floor(a.rank/2)) || b.answers-a.answers || a.place-b.place : 0) || b.rank-a.rank)
    .map(x=>x.row);
}
