import { groupOf, josa } from '../engine/core.js';
import { annualFactors } from '../engine/fortune.js';
import { decisionScene } from './decision-scene.js';
import { taskBank } from './period-task.js';
import { continuity } from './judgment.js';

const concerns = [
  ['social','love','career'], ['study','career','money','health'], ['money','move','career'],
  ['career','social','study'], ['study','health','move'],
];
const memories = {
  career:['스스로 끝까지 해낸 일','다른 사람을 돕느라 늦어진 내 일','역할을 바꾸면서 한결 수월해진 일'],
  money:['아껴 두었다가 유용하게 쓴 물건','갑자기 필요해진 준비물','돈이나 물건을 나눠 쓰던 방식'],
  love:['가까운 사람과 마음이 통했던 일','사소한 오해가 오래 남은 까닭','사이가 멀어졌다가 가까워진 계기'],
  move:['낯선 장소에서 찾은 즐거움','오가는 길에 불편을 느낀 대목','새로운 환경에 익숙해진 과정'],
  health:['편히 쉴 수 있었던 시간','평소 일과를 지키기 어려웠던 이유','하루의 리듬이 달라진 때'],
  social:['함께한 덕에 힘이 덜 든 일','여럿의 의견을 모으기 어려웠던 순간','새로운 인연을 맺은 계기'],
  study:['스스로 터득한 요령','여러 번 해도 손에 익지 않았던 일','배우는 방법을 바꿔 본 경험'],
};
const transitions={
  career:['맡은 일을 넘길 상대를 일찍 정해 둘수록 뒤에 새 역할을 맡기가 편합니다.','직책을 맡기 전에는 바로 결정할 수 있는 일부터 늘려 가는 편이 낫습니다.'],
  money:['처음 정한 금액이 뒤에도 남는 부담이 되기 쉬우니 오래 나눠 낼 비용을 살피세요.','초기에 지출을 작게 잡아 두면 뒤에 생기는 여유로 미뤄 둔 물건을 바꾸기 좋습니다.'],
  love:['앞에 함께 들인 시간이 뒤에 서로 바쁠 때 힘이 됩니다.','관계가 더디게 깊어져도 이른 시기에 큰 약속부터 정할 필요는 없습니다.'],
  move:['처음 자리를 정할 때 오래 다닐 길까지 둘러볼 만합니다.','한곳을 먼저 정하지 않아도 옮겨 다니며 자신에게 맞는 생활권을 찾을 수 있습니다.'],
  health:['일이 많아질 때도 남길 수 있는 짧은 휴식부터 생활에 들이세요.','처음에 무리해서 쉬었다가 다시 시작하는 것보다 조금씩 움직일 시간을 늘릴 만합니다.'],
  social:['새 인연이 생기는 동안 오랜 지인과 연락이 끊기지 않게 살피세요.','혼자 해결하기 어렵던 일도 나중에 알게 된 사람의 경험에서 실마리를 얻기 쉽습니다.'],
  study:['긴 과정은 기초를 다질 시간이 넉넉할 때 시작하는 편이 좋습니다.','어렵게 느껴진 내용도 실전에 써 본 뒤 다시 공부하면 이해하기 쉬워집니다.'],
};
// 겁재·상관·편재·편관·편인처럼 힘이 한쪽으로 쏠리는 대운에 쓰는 순서.
const sharpTransitions={
  career:['앞에 크게 벌인 일은 뒤에 혼자 지키기 어렵습니다. 맡길 몫을 초반에 떼어 두세요.','초반에 부딪히며 배운 것이 뒤에 자리를 얻는 밑천이 됩니다.'],
  money:['먼저 번 돈의 일부를 묶어 두면 뒤에 급히 빌릴 일이 줄어듭니다.','초반의 손해를 만회하려고 서두르지 않으면 뒤에 되찾을 기회가 옵니다.'],
  love:['뜨겁게 시작한 만큼 뒤에는 쉬는 간격이 필요합니다.','처음에 다툼이 잦아도 규칙을 하나씩 맞추면 뒤가 편해집니다.'],
  move:['일찍 옮겨 자리를 잡고 뒤에는 움직임을 줄이는 순서가 맞습니다.','급한 이동은 뒤로 미루고 먼저 비용부터 모으는 순서가 맞습니다.'],
  health:['힘이 남을 때 몸을 다져 두면 뒤에 덜 지칩니다.','초반에는 줄이고 쉬는 데 힘을 쓰세요. 뒤로 갈수록 할 수 있는 일이 늘어납니다.'],
  social:['넓게 만난 사람 가운데 뒤에도 볼 몇 사람을 일찍 정해 두세요.','초반의 서먹한 사이는 시간이 지나면 풀릴 여지가 있습니다.'],
  study:['집중이 잘되는 앞쪽에 어려운 과정을 두고 뒤에는 쓰는 연습을 하세요.','처음에는 넓게 맛보고 뒤에 한 가지를 깊이 파는 순서가 맞습니다.'],
};
// 쉰다섯부터의 대운은 승진이나 직책을 전제하지 않는다.
const laterCareer=['하던 일을 앞쪽에서 천천히 넘기고 뒤에는 자문이나 모임 일처럼 가벼운 몫만 남기세요.','처음에는 쉬면서 하고 싶은 일을 찾고, 뒤에 몸에 맞는 역할을 하나 맡아 보세요.'];
const recollect={
  비견:'누구와 함께했을 때',겁재:'남의 속도와 견줄 때',식신:'좋아하는 일에 몰두할 때',상관:'내 의견을 드러낼 때',
  편재:'새로운 일을 접할 때',정재:'익숙한 순서를 지킬 때',편관:'버거운 일을 맡을 때',정관:'약속을 지킬 때',
  편인:'혼자 답을 찾을 때',정인:'조언을 따를 때',
};
const young = {
  career:'작은 심부름 하나를 맡아 끝까지 해 보는 경험',money:'필요한 준비물을 직접 챙기는 습관',
  love:'가까운 친구와 좋아하는 놀이를 번갈아 하는 시간',move:'낯선 장소를 가족과 함께 둘러보는 경험',
  health:'바깥 놀이를 마치고 편히 쉬는 시간',social:'친구들과 돌아가며 놀이를 이끄는 경험',
  study:'배운 것을 그림으로 그려 보는 시간',
};
const point=(r,k)=>r.cats.find(x=>x.key===k).score;

// 한 해만 높은 경우와 몇 해가 이어지는 경우를 구분한다. 중간대 또는
// 오르내림이 큰 분야는 유리한 시점만 쓰며 약한 시기에 확장을 권하지 않는다.
export function lifeJudgment(rows,tg,helps,natal,used,decade,stage='adult') {
  const group=groupOf(tg);
  const list=rows[0].cats.map(({key,name})=>{
    const values=rows.map(r=>point(r,key));
    const hi=Math.max(...values),lo=Math.min(...values);
    const run=continuity(values);
    const sustained=run.full && lo>=45;
    const base=decade.find(f=>f.key===key).score;
    const protect=hi<60 || (lo<50 && (!helps || base<50 || !sustained));
    const anchor=protect?lo:hi;
    const dates=rows.filter((_,i)=>values[i]===anchor);
    const aligned=concerns[group].includes(key);
    const weight=concerns.reduce((n,keys,i)=>n+(keys.includes(key)?natal[i]:0),0);
    // 먼저 대운과 연운이 함께 가리키는 분야를 본다. 반짝 높은 한 해로
    // 전체 대운을 설명하지 않는다. 아래 값은 소재 선정에만 쓴다.
    const agreement=protect ? Math.max(0,50-base) : Math.max(0,base-60);
    const fit=(aligned?8:0)+weight+(helps!==protect?5:0)+agreement
      + (protect ? Math.max(0,50-lo) : hi-60+run.span);
    const natalGroup=natal.indexOf(Math.max(...natal));
    const alternate=natalGroup!==group && natal.lastIndexOf(natal[natalGroup])===natalGroup;
    // 쉰 살부터는 승진·첫 거래를 전제하지 않는 과제를 쓴다.
    const bank=taskBank(key,!protect,tg,rows[0].age);
    const action=alternate && (used.has(bank[group]) || (!aligned && !used.has(bank[natalGroup])))
      ? bank[natalGroup] : bank[group];
    const memory=memories[key][protect?1:hi-lo>=20?2:0];
    const topic=stage==='past'?recollect[tg]+'/'+memory:stage==='young'?young[key]:action;
    return {key,name,base,lo,hi,dates,run,protect,action,group,fit,sustained,topic,memory};
  }).sort((a,b)=>b.fit-a.fit);
  // 같은 회고나 과제를 두 번 줄 때는 해당 구간에서 근거가 뚜렷한
  // 다음 분야를 살핀다. 차선의 근거까지 약하면 비교 수치만 남긴다.
  const available=list.filter(x=>!used.has(x.topic));
  return available.find(x=>x.fit>=list[0].fit-6 || (x.protect?x.lo<50:x.hi>=60))
    ?? (stage!=='adult'?available[0]:null) ?? list[0];
}

export function longReading(c,d,tg,helps,from,to,year,used) {
  const past=to<year;
  const rows=d.years.filter(x=>x.y>=Math.max(from,past?from:year) && x.y<=to);
  const early=rows[0].age<20;
  const {key,name,base,protect,dates,lo,hi,run,sustained,action,topic,memory}=
    lifeJudgment(rows,tg,helps,c.groupW,used,d.cats,past?'past':early?'young':'adult');
  const when=dates.map(x=>x.y+'년').join('·');
  const marker=lo===hi && rows.length>1 ? rows[0].y+'~'+rows.at(-1).y+'년 매년' : when;
  const evidence=name+' 대운 '+base+'점 · '+marker+' '+(protect?lo:hi)+'점';
  if (past) {
    used.add(topic);
    const lens=memory;
    const subject=recollect[tg];
    const range=lo===hi?'매년 '+lo+'점':'최고 '+rows.filter(x=>point(x,key)===hi).map(x=>x.y+'년').join('·')+' '+hi+'점';
    const recall=when+' 무렵 '+subject+' '+josa(lens,'이/가')+' 있었는지 돌아보세요.';
    return {text:recall,
      detail:name+' '+range+(lo===hi?'':' · 최저 '+lo+'점')};
  }
  if (early) {
    used.add(topic);
    const focus=young[key];
    return {text:evidence+' · '+josa(focus,'을/를')+(protect?' 짧게 나누고 익숙한 사람과 함께하세요.':' 충분히 마련해 주세요.')};
  }
  const span=sustained && !protect ? rows[run.from].y+'~'+rows[run.end].y+'년 60점 이상' : '';
  // 지속적인 흐름과, 한 해에만 적용할 사례를 구별한다. 시작한 구간에서는
  // 남은 해만 후보로 삼는다. 같은 해의 주된 작용과 방향이 맞아야 한다.
  if (dates.length===1) {
    const focus=dates[0].y;
    const facts=annualFactors(c,focus,key);
    if (facts.main && facts.score===(protect?lo:hi) && (facts.main[1]<0)===protect) {
      const choice=decisionScene(key,facts,used);
      if (choice) {
        for(const item of [choice.action,choice.scene,choice.intent]) used.add(item);
        const signal=facts.main[0]+(protect?' 부담':' 도움');
        return {text:evidence+' · '+signal+' — '+choice.scene+' '+choice.action,detail:span||undefined};
      }
    }
  }
  if (used.has(action)) {
    const compare=rows.map(r=>point(r,key));
    const over=compare.filter(score=>score>base).length;
    return {text:evidence+' · 대운 점수보다 높은 해는 '+rows.length+'년 중 '+over+'년입니다.'};
  }
  used.add(action);
  return {text:evidence+' — '+action,detail:span||undefined};
}

export function decadeChange(d,used) {
  const mean=(rows,key)=>rows.reduce((sum,r)=>sum+point(r,key),0)/rows.length;
  const fields=d.cats.map(({key,name})=>{
    const a=mean(d.years.slice(0,5),key), b=mean(d.years.slice(5),key);
    return {name,key,a,b,delta:b-a};
  });
  const max=Math.max(...fields.map(x=>Math.abs(x.delta)));
  const changed=fields.filter(f=>Math.abs(f.delta)>=max-1e-8);
  if (changed.length!==1 || max<5) return '';
  const {key,name,a,b,delta}=changed[0];
  const earlier=Number(a.toFixed(1)),later=Number(b.toFixed(1));
  const evidence=name+' 전반 평균 '+earlier+'점 → 후반 평균 '+later+'점';
  // 지난 일이나 아동기에는 성인의 장기 과제를 지시하지 않는다.
  if (d.age<20 && !d.past) return evidence+' — '+(delta>0?'후반':'전반')+'에는 '+josa(young[key],'을/를')+' 소중히 여겨 주세요.';
  if (d.past) {
    // 앞 구간에서 이미 돌아본 일이면 같은 분야의 다른 기억을 묻는다.
    const lenses=[memories[key][delta>0?0:1],memories[key][2],memories[key][delta>0?1:0]];
    const lens=lenses.find(x=>!used.has('회고/'+x)) ?? lenses[0];
    used.add('회고/'+lens);
    return evidence+' — '+(delta>0?'후반':'전반')+'에 '+josa(lens,'이/가')+' 있었는지 살펴보세요.';
  }
  const retired=d.age>=55 && key==='career' && laterCareer;
  const advice=(retired || (/겁재|상관|편재|편관|편인/.test(d.tgS)?sharpTransitions:transitions)[key])[Number(delta>0)];
  if (used.has(advice)) return '';
  used.add(advice);
  return evidence+' — '+advice;

}
