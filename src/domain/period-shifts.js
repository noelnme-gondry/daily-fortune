import { groupOf } from '../engine/core.js';
import { limits } from '../content/horizon.js';
import { scenes } from './period-scene.js';
import { dividedFields } from './book-decisions.js';
// 변동이 커도 절대 점수까지 강하다고 단정하지 않는다.
// 앞선 기간보다 나아진 대목과 약해진 대목의 확인 과제를 나눈다.
const shifts = {
  career:['맡은 범위가 넓어질 때 누가 마무리까지 책임지는지가 중요합니다','성과를 보일 기회가 생기면 묵혀 둔 개선안을 꺼낼 만합니다'],
  money:['당장 빠져나갈 돈을 빼고도 유지할 수 있는 계획인지가 관건입니다','예상 밖의 수입에 기대기보다 꾸준한 거래를 키울 여지가 있습니다'],
  love:['서로의 마음을 짐작하다 사소한 차이를 크게 받아들이기 쉽습니다','먼저 시간을 내는 마음이 상대에게 전해지기 한결 수월합니다'],
  move:['익숙한 생활권을 벗어날 때 따라오는 수고를 감안할 때입니다','평소 길을 벗어난 곳에서 뜻밖의 쓰임을 발견하기 좋습니다'],
  health:['바쁜 날을 연달아 잡기보다 그 사이에 하루씩 여유를 둘 때입니다','잠시 멈췄던 일상 활동을 무리 없는 선에서 다시 시작할 만합니다'],
  social:['관계를 넓히기보다 이미 한 약속을 지키는 데 힘을 쓸 때입니다','소식이 뜸했던 인연과 자연스레 다시 어울릴 구실이 생기기 쉽습니다'],
  study:['낯선 자료를 늘리면 이미 익힌 내용까지 헷갈리기 쉽습니다','고전하던 문제를 다른 풀이로 다시 들여다보기 좋습니다'],
};

const turning = {
  career:['일이 풀리기 시작한 계기와 당시 맡았던 역할','책임에 비해 부족했던 권한'],
  money:['시간을 쓴 만큼 살림에 도움이 됐던 일','원래 계획에서 지출이 크게 벗어난 대목'],
  love:['가까운 사이에 신뢰가 자랐던 계기','두 사람의 기대가 서로 달랐던 순간'],
  move:['새로운 환경에서 만난 기회','옮겨 다니며 포기해야 했던 편의'],
  health:['마음 편히 쉴 수 있었던 생활 습관','쉴 틈 없이 이어졌던 일정'],
  social:['한 사람의 도움이 관계를 넓힌 순간','혼자 감당하기 벅찼던 부탁'],
  study:['어렵던 내용이 이해되기 시작한 계기','배운 것을 써먹기 어려웠던 이유'],
};
const childhood = {
  career:'스스로 맡는 역할', money:'물건을 아끼는 습관', love:'가족에게 마음을 표현하는 방식',
  move:'낯선 곳에서 적응하는 속도', health:'놀이와 휴식의 균형', social:'친구와 어울리는 모습', study:'새로운 것을 익히는 방법',
};

export function biggestShift(current, prior) {
  const changes = current.map(x=>({...x, delta:x.score-prior.find(a=>a.key===x.key).score}));
  const size = Math.max(...changes.map(x=>Math.abs(x.delta)));
  return changes.filter(x=>size && Math.abs(x.delta)===size);
}

// 현재 대운의 단일 점수와 각 해의 세운 점수는 산식이 다르다.
// 앞뒤 5년끼리만 평균을 대조하고 실제 차이가 뚜렷한 한 분야에 한해서 해석한다.
export function lifeTurn(cycle, seen, decisions) {
  if (cycle.years.length!==10 || !cycle.years.every(r=>r.cats)) return '';
  const mean = years => cycle.cats.map(({key,name})=>({
    key,name,score:years.reduce((sum,y)=>sum+y.cats.find(c=>c.key===key).score,0)/5,
  }));
  const before=mean(cycle.years.slice(0,5)), after=mean(cycle.years.slice(5));
  const changed=biggestShift(after,before);
  if (changed.length!==1 || Math.abs(changed[0].delta)<5) return '';
  const {key,name,delta}=changed[0], rising=delta>0;
  const fact=name+' 연평균은 앞 5년 '+before.find(c=>c.key===key).score+'점, 뒤 5년 '+after.find(c=>c.key===key).score+'점입니다.';
  const idea=cycle.age<20 ? childhood[key]+(cycle.past?'에 변화가 있었는지 되짚어 볼 만합니다':'에 관심을 두고 지켜볼 만합니다')
    : cycle.past ? turning[key][Number(!rising)]+'에 비추어 볼 만한 흐름입니다'
      : shifts[key][Number(rising)];
  if (seen.has(idea)) return '';
  seen.add(idea);
  if (!cycle.past && cycle.age>=20 && rising && decisions instanceof Set) {
    const choice=dividedFields(after.find(x=>x.key===key),after,decisions);
    if (choice) {
      const peer=choice.evidence;
      return fact+' 같은 뒤 5년에 '+peer.name+'은 평균 '+peer.score+'점에 그칩니다. '+choice.action;
    }
  }
  return fact+' '+idea+'.';
}

const changesByMonth = {
  career:['추가 업무를 받기 전에 미뤄 둔 결재부터 챙기는 편이 수월합니다','새 업무를 맡는다면 지난달 고전하던 과정을 줄일 기회입니다'],
  money:['정기적으로 나갈 돈을 남겨 둬야 다음 입금일까지 여유가 생깁니다','제값을 받지 못하던 거래 조건을 다시 살피기 좋습니다'],
  love:['짧아진 연락만으로 마음까지 달라졌다고 짐작하기 쉽습니다','길게 설명하기 어려웠던 속내를 전하기 수월해집니다'],
  move:['먼 길이 부담스럽다면 한 곳에 머무는 시간을 늘리는 편이 낫습니다','오래 미루던 방문에 시간을 내기 한결 수월합니다'],
  health:['하루에 몰린 일은 앞뒤로 흩어 놓는 편이 덜 버겁습니다','잠시 쉬었던 취미에 조금씩 시간을 내기 좋습니다'],
  social:['여럿 사이에 낀 부탁이라면 대신 답하지 않는 편이 좋겠습니다','함께 뜻을 모을 사람을 찾기가 전보다 수월합니다'],
  study:['익숙한 문제에서 반복해 놓친 조건부터 살필 만합니다','한 번 배운 것을 다른 사례에 적용해 볼 때입니다'],
};

export function monthlyTurn(rows,previous,seen,month,assigned) {
  const changes=biggestShift(rows,previous);
  if (changes.length!==1) return '';
  const {name,key,delta,score}=changes[0];
  if (Math.abs(delta)<5 || !shifts[key]) return '';
  // 60선을 넘거나 50점 아래로 내려선 때에만 기회·제약을 바꾼다.
  const up=score>=60 && score-delta<60;
  const down=score<50 && score-delta>=50;
  if (month && (up || down)) {
    const lens=groupOf(month.tgB);
    const text=(up?scenes:limits)[key][lens];
    if (text && !assigned.has(text)) {
      assigned.add(text);
      return name+' '+(month.m-1)+'월 '+(score-delta)+'점 → '+month.m+'월 '+score+'점 · '+month.tgB+' — '+text;
    }
  }
  const shift=changesByMonth[key][Number(delta>0)];
  if (seen.has(shift)) return '';
  seen.add(shift);
  const lead=delta>0 && score<50?'여전히 부담은 있지만 ':delta<0 && score>=60?'좋은 흐름 속에서도 ':'';
  return name+'('+score+'점, 전월 대비 '+(delta>0?'+':'')+delta+'점)에서는 '+lead+shift+'.';
}
