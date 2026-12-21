import { josa } from '../engine/core.js';

// When a ten-god theme returns, connect it to another decision instead of
// reprinting the same general description. Both variants follow its polarity.
const revisit = {
  비견: ['혼자 정할 수 있는 범위를 넓혀 보세요. 뜻이 맞는 동료와도 각자 결정할 일을 나눠 두면 자립에 도움이 됩니다.', '서로 원하는 몫이 겹치기 쉽습니다. 함께 맡을 일은 비용과 책임을 먼저 나누세요.'],
  겁재: ['경쟁할 기회가 왔다면 자신 있는 분야에서 한 단계 높은 목표에 도전해 보세요.', '사람들과 함께 움직일수록 예상보다 큰돈이 들 수 있어요. 참여하기 전에 내 부담의 한도를 정해 두세요.'],
  식신: ['즐겨 하던 일에 익숙해지면서 실력이 드러납니다. 다른 사람이 배우고 싶어 하는 부분을 직접 보여 주세요.', '생활이 편해지면서 계획을 자꾸 뒤로 미루기 쉬워요. 쉬는 시간과 다시 시작할 시간을 같이 정해 두세요.'],
  상관: ['남다른 생각을 말로만 남겨 두기 아까운 때예요. 초안이라도 만들어 먼저 보여 주세요.', '좋은 생각도 말이 앞서면 반감을 사기 쉬워요. 바꾸고 싶은 이유부터 상대에게 설명해 보세요.'],
  편재: ['활동 범위를 넓히면서 수입을 늘릴 기회가 보입니다. 새 제안은 실제로 남는 몫까지 살펴보세요.', '큰돈이 오가는 제안이 매력적으로 보일수록 예상 밖의 지출까지 감당할 수 있는지 따져 보세요.'],
  정재: ['꾸준히 쌓은 만큼 남는 흐름이에요. 고정 지출을 먼저 떼고 정기적으로 모을 몫을 정해 보세요.', '작은 지출도 쌓이면 계획에 차질이 생기기 쉬워요. 반복해서 나가는 비용부터 점검하세요.'],
  편관: ['부담스러웠던 역할이 실력을 보여 줄 기회가 됩니다. 맡은 일을 어디까지 해낼지 먼저 합의해 보세요.', '맡은 책임이 커지면 쉴 시간부터 줄기 쉬워요. 혼자 감당하기 어려운 부분을 구체적으로 알려 주세요.'],
  정관: ['정해진 절차를 성실하게 지켜 온 점이 인정받기 쉬워요. 맡아 온 일과 그 결과를 함께 정리해 보세요.', '여러 약속을 동시에 지키느라 내 시간이 줄어들 수 있어요. 일정을 조정할 수 있는 일부터 나눠 보세요.'],
  편인: ['남들이 지나치는 부분을 오래 들여다보는 힘이 있어요. 익숙한 주제에 새로운 방법을 적용해 보세요.', '혼자서 생각을 거듭할수록 결정이 어려워질 수 있어요. 다른 사람이라면 어떻게 볼지 물어보세요.'],
  정인: ['배운 내용을 정리하거나 문서로 남기기에 좋은 때예요. 먼저 경험한 사람에게 한 번 더 검토를 부탁해 보세요.', '조언을 더 듣고 싶은 마음에 결정이 늦어질 수 있어요. 이미 확인한 것부터 스스로 판단해 보세요.'],
};

const young = {
  비견: ['스스로 방법을 찾아 해내는 기쁨이 큰 시기예요. 친구와 역할을 나눠 무언가를 완성해 보세요.', '친구와 같은 역할을 원할 때는 차례를 정해 보세요. 서로 잘하는 걸 발견하기도 쉬워요.'],
  겁재: ['친구들과 겨루면서 실력이 느는 때예요. 지난번보다 나아진 점도 짚어 보세요.', '남과 비교하다 보면 자기 페이스를 잃기 쉬워요. 무리해서 따라가기보다 내 목표를 정해 보세요.'],
  식신: ['즐겨 하던 놀이가 재능으로 이어지기 쉬워요. 만든 걸 누군가에게 보여 주는 기회도 반갑겠어요.', '재미있는 일에 푹 빠져 다른 약속을 놓치기 쉬워요. 끝낼 시간을 미리 정해 보세요.'],
  상관: ['새로운 방식으로 생각을 드러내기 좋아요. 그림이나 이야기로 표현해 보세요.', '마음이 앞서면 말이 날카로워지기 쉬워요. 원하는 것을 짧고 분명하게 전해 보세요.'],
  편재: ['다양한 활동을 해 보면서 좋아하는 것을 발견하기 쉬워요. 친구들과 새 놀이를 만들어 보세요.', '하고 싶은 게 한꺼번에 많아질 수 있어요. 먼저 해 볼 것과 다음에 해 볼 것을 나눠 보세요.'],
  정재: ['조금씩 모으고 정리하는 습관이 자라기 좋은 시기예요. 아끼는 물건을 둘 자리를 정해 보세요.', '갖고 싶은 것이 늘어날 때예요. 이미 가진 것부터 살펴보고 꼭 필요한지 생각해 보세요.'],
  편관: ['어려운 일에 도전하며 자신감을 키우기 좋아요. 큰 과제는 작은 단계로 나눠 보세요.', '기대에 맞추려다 지치기 쉬워요. 벅찬 일은 믿을 만한 어른에게 이야기해 보세요.'],
  정관: ['작은 약속을 지키면서 신뢰를 얻기 좋은 시기예요. 모임에서 할 일을 하나 맡아 보세요.', '정해진 규칙이 답답하게 느껴질 수 있어요. 이유를 물어보고 바꿀 수 있는 부분을 찾아보세요.'],
  편인: ['궁금한 걸 깊이 파고들기 좋아요. 관심 있는 주제를 그림이나 글로 모아 보세요.', '혼자 생각하다 걱정이 커질 수 있어요. 궁금한 것을 친구나 가족에게 물어보세요.'],
  정인: ['주변의 도움을 받아 배우는 즐거움이 커져요. 새로 배운 걸 다른 사람에게 설명해 보세요.', '누군가 먼저 해 주기를 기다리기 쉬운 시기예요. 익숙한 일부터 스스로 시도해 보세요.'],
};

// Keep a separate record per book part, never per process or per visitor.
export function themeReading(memory, tg, helps, original, context, age = null) {
  const early = age !== null && age < 20;
  const key = tg + (helps ? '+' : '-') + (early ? 'youth' : '');
  const uses = memory.get(key) || 0;
  memory.set(key, uses + 1);
  const copy = early ? young[tg][helps ? 0 : 1] : !uses ? original : revisit[tg][helps ? 0 : 1];
  if (age!==null && (uses>1 || (early && uses))) {
    const subject = (early ? young : revisit)[tg][helps?0:1].split(/(?<=[.!?])\s+/).find(t=>!/세요|마세요/.test(t));
    const returnOf = tg + (helps ? '의 도움을 다시 받는 구간이에요.' : '에서 오는 부담이 다시 커지는 구간이에요.');
    return [returnOf,subject,context].filter(Boolean).join(' ');
  }
  return copy + ' ' + context;
}

// Actions belong to the actual ten-god theme. Keep identity independent of
// dates, punctuation and scores. One selection ledger per book.
const decisions = {
  비견:['각자 맡을 범위를 정할','혼자 결정할 일과 같이 정할 일을 구분할','동료에게 도움을 청할','내 힘으로 작은 목표에 도전할'],
  겁재:['경쟁에 들일 시간의 한도를 정할','서로의 몫을 나눌','함께 쓰는 비용을 의논할','지난 기록을 뛰어넘을 목표를 세울'],
  식신:['좋아하는 일을 꾸준히 해 볼','갈고닦은 솜씨를 보여 줄','쉬는 시간을 다시 배치할','누군가에게 요령을 알려 줄'],
  상관:['새로운 방식을 제안할','내 생각을 글로 다듬을','결과물을 처음 공개할','불편했던 점을 이야기할'],
  편재:['새로운 활동에 참여할','시간을 들인 만큼 남는 게 있는지 따져 볼','사람을 만나는 범위를 넓힐','진행 중인 일의 규모를 조절할'],
  정재:['꾸준히 모을 몫을 정할','반복해서 드는 비용을 점검할','생활에 필요한 물건을 교체할','기록을 보고 계획을 고칠'],
  편관:['어려운 역할을 맡을','도움이 필요한 일을 나눌','무리한 일정을 조정할','미뤄 온 문제를 마주할'],
  정관:['오래 지켜 온 약속을 돌아볼','새 책임을 받아들일','필요한 절차를 마칠','결과를 평가받을'],
  편인:['낯선 분야를 탐색할','익숙한 문제를 다른 각도에서 풀','혼자 집중할 자리를 마련할','의문이 남은 부분을 시험해 볼'],
  정인:['배운 것을 복습할','경험이 많은 사람에게 조언을 구할','자료를 모아 정리할','설명을 듣고 직접 시도해 볼'],
};
// A completed period describes a past comparison. Its score cannot
// establish what happened, or tell the reader to act in a past year.
const reflection={
  비견:['친구와 역할을 나눴던 경험','함께 일하며 내 몫을 정했던 경험'],
  겁재:['또래와 겨루며 배운 점','경쟁 속에서 내 기준을 세웠던 일'],
  식신:['좋아하는 놀이에 몰두했던 기억','좋아하던 일을 꾸준히 이어 간 경험'],
  상관:['새로운 방법으로 생각을 표현했던 일','내 방식대로 의견을 전했던 경험'],
  편재:['새로운 환경을 접했던 기억','평소와 다른 기회를 검토했던 일'],
  정재:['준비물을 챙기며 익힌 습관','생활비나 일정을 꾸준히 관리한 경험'],
  편관:['어려운 과제를 마주했던 일','갑자기 책임이 늘었던 순간'],
  정관:['함께 정한 규칙을 배웠던 일','약속한 역할을 감당했던 경험'],
  편인:['궁금한 것을 혼자 파고들었던 기억','익숙한 문제를 다르게 풀어 본 일'],
  정인:['누군가의 설명으로 이해했던 순간','조언을 받아 배운 것을 활용했던 경험'],
};
export function pastWindow(d,from,to,tg,helps,memory) {
  const young=d.age+from-d.startYear<20;
  const topic=reflection[tg][young?0:1];
  const years=d.years.filter(x=>x.y>=from && x.y<=to);
  const high=Math.max(...years.map(x=>x.score)),low=Math.min(...years.map(x=>x.score));
  const dates=n=>years.filter(x=>x.score===n).map(x=>x.y+'년').join('·');
  const key='past/'+topic;
  const times=memory.get(key)??0;
  memory.set(key,times+1);
  const lens=helps?'힘이 된 조건':'부담을 느낀 이유';
  const prompt=times===0 ? topic+'이 있다면 그때 '+lens+(helps?'을':'를')+' 떠올려 보세요.' :
    topic+'이 앞선 시기와 어떻게 달랐는지 당시의 '+lens+(helps?'과':'와')+' 함께 돌아보세요.';
  const comparison=high===low?'매년 '+high+'점':
    '최고 '+dates(high)+'('+high+'점) · 최저 '+dates(low)+'('+low+'점)';
  return {prompt,comparison};
}

export function cycleWindow(years, from, to, previous, tg) {
  const span = years.filter(x => x.y >= from && x.y <= to);
  const scores = span.map(x => x.score);
  const high = Math.max(...scores), low = Math.min(...scores);
  const when = score => span.filter(x => x.score === score).map(x => x.y + '년').join('·');
  const rise = scores.indexOf(low) < scores.indexOf(high);
  const choices = decisions[tg];
  const plan = [...(rise ? choices : [...choices].reverse()), ...fallbackPlans].find(x=>!previous.has(x));
  if (!plan) throw Error('No unused life decision');
  previous.set(plan,true);
  if (high===low) return plan + ' 때는 해마다 ' + high + '점으로 같으니 내 준비가 끝난 시점을 기준으로 삼으세요.';
  const peak = when(high)+'('+high+'점)', dip = when(low)+'('+low+'점)';
  return plan + ' 시기를 고른다면 ' + (rise
    ? dip + '에는 여유를 두고 가장 높은 ' + peak + '에 여건이 맞는지 살펴보세요.'
    : '가장 높은 ' + peak + '에 먼저 시간을 내고 ' + dip + '에는 부담을 덜어 두세요.');
}
const fallbackPlans = ['처음 해 볼 일을 고를','방법을 바꿀지 결정할','다른 사람과 약속을 잡을','중간 결과를 확인할','도구를 바꿔 볼','일의 순서를 조정할','그만둘 일을 결정할','밀린 일을 정리할','내 의견을 밝힐','모임에 합류할','잠시 멈출','앞으로 필요한 것을 알아볼','한 가지 일에 집중할','연습을 시작할','목표를 조정할','도움을 줄','조용히 쉴','피드백을 받을'];

// Overall rating and the two five-year windows answer different questions.
// Keep the original rating and all tied areas, even when the low is favourable.
export function cycleSummary({score,cats,years,past,age}) {
  const high=Math.max(...cats.map(x=>x.score)),low=Math.min(...cats.map(x=>x.score));
  const names=n=>cats.filter(c=>c.score===n).map(c=>c.name).join('·');
  const sum=rows=>rows.reduce((n,r)=>n+r.score,0);
  const change=(sum(years.slice(5))-sum(years.slice(0,5)))/5;
  const rhythm=Math.abs(change)<4 ? '앞뒤 5년의 연도별 평균 점수 차이는 작습니다.' :
    (change>0?'뒤':'앞')+' 5년의 연도별 평균이 '+Number(Math.abs(change).toFixed(1))+'점 더 높습니다.';
  const outlook=score>=55 ? '전반적으로 힘이 실리는 시기' : '전반적으로 속도를 조절할 시기';
  if (high===low) return outlook+'입니다. '+rhythm+' 일곱 분야가 모두 '+high+'점이라 한 분야에 무게를 둘 필요는 없습니다.';
  const focus=names(high)+'('+high+'점)';
  const rest=names(low)+'('+low+'점)';
  if (past || age<20) return rhythm+' 이 시기의 최고 분야는 '+focus+', 최저 분야는 '+rest+'입니다.';
  const opening=score>=55 ? focus+'부터 계획을 잡아 보세요.' : focus+' 쪽이 상대적으로 수월합니다.';
  const caution=low>=60 ? rest+'도 좋은 흐름이라 선택의 폭이 넓습니다.' :
    low>=45 ? rest+' 쪽에는 조금 더 여유를 두세요.' : rest+' 쪽은 무리해서 밀어붙이지 마세요.';
  return outlook+'로, '+rhythm+' '+opening+' '+caution;
}

// Compute every transition before writing the first paragraph. Keep all
// ties and the two five-year windows. The table carries repeated facts.
export function planCycles(cycles,roles,positions) {
  const seen=new Set();
  const relation=d=>[...d.palace.map(r=>positions[r.pos]+' 자리 '+r.rel),
    ...(['합','충'].includes(d.stemRel)?['일간 '+d.stemRel]:[])];
  const trend=d=>{
    const sum=list=>list.reduce((n,r)=>n+r.score,0);
    const delta=(sum(d.years.slice(5))-sum(d.years.slice(0,5)))/5;
    return Math.abs(delta)<4?0:Math.sign(delta);
  };
  return cycles.map((now,i)=>{
    const prior=cycles[i-1];
    const facts=[];
    if (prior) {
      for (const [key,name] of [['roleS','천간'],['roleB','지지']]) {
        if (prior[key]!==now[key]) facts.push([name+' 역할',roles[prior[key]]+' → '+roles[now[key]]]);
      }
      const direction=['후반 하락','평균 차이 4점 미만','후반 상승'];
      if (trend(prior)!==trend(now)) facts.push(['앞뒤 5년 평균',direction[trend(prior)+1]+' → '+direction[trend(now)+1]]);
      const old=relation(prior),next=relation(now);
      const added=next.filter(k=>!old.includes(k)),gone=old.filter(k=>!next.includes(k));
      if (added.length) facts.push(['새로 생긴 관계',added.join(' · ')]);
      if (gone.length) facts.push(['사라진 관계',gone.join(' · ')]);
    }
    const summary=cycleChange(now,prior).split(/(?<=[.!?])\s+/).filter(line=>{
      const shape=line.replace(/[+-]?\d+(?:\.\d+)?/g,'#');
      if (seen.has(shape)) return false;
      seen.add(shape);
      return true;
    }).join(' ');
    return {facts,summary};
  });
}
export function cycleChange(now,previous) {
  if (!previous) return cycleSummary(now);
  const edge=(d,fn)=>d.cats.filter(c=>c.score===fn(...d.cats.map(x=>x.score))).map(c=>c.name).join('·');
  const top=edge(now,Math.max),low=edge(now,Math.min);
  const oldTop=edge(previous,Math.max),oldLow=edge(previous,Math.min);
  const change=now.cats.map(c=>({...c,delta:c.score-previous.cats.find(x=>x.key===c.key).score}));
  const largest=Math.max(...change.map(c=>Math.abs(c.delta)));
  const shifts=change.filter(c=>Math.abs(c.delta)===largest).map(c=>c.name+' '+(c.delta>0?'+':'')+c.delta+'점');
  if (top===low) return cycleSummary(now);
  const lead=top===oldTop ? top+' 쪽이 지난 대운에 이어 가장 높습니다.' :
    '가장 높은 분야가 '+oldTop+'에서 '+top+' 쪽으로 바뀝니다.';
  const bottom=Math.min(...now.cats.map(c=>c.score));
  if (now.past || now.age<20) return [lead,largest?'직전 대운 대비 변동 폭이 가장 큰 분야는 '+shifts.join(', ')+'입니다.':'일곱 분야의 점수가 그대로입니다.', '이 시기 최저 분야는 '+low+'('+bottom+'점)입니다.'].join(' ');
  const caution=bottom>=60 ? '가장 낮은 '+low+'도 좋은 흐름입니다.' :
    low!==oldLow ? '여유를 둘 분야는 '+oldLow+'에서 '+low+' 쪽으로 옮겨갑니다.' :
    low+' 쪽은 여전히 다른 분야보다 여유를 두는 편이 좋습니다.';
  return [lead,largest?'지난 대운과 차이가 가장 큰 분야는 '+shifts.join(', ')+'입니다.':'일곱 분야의 점수가 그대로입니다.',caution].join(' ');
}

export function monthContext(month, months) {
  const previous = months[month.m - 2];
  if (!previous) {
    const same = months.filter(x => x.best.name === month.best.name);
    return same.length === 1 ? `열두 달 중 ${josa(month.best.name, '이/가')} 가장 앞서는 건 이번 한 번이에요.`
      : `${josa(month.best.name, '이/가')} 다시 앞서는 시기는 ${same[1].m}월이에요.`;
  }
  const delta = month.cats.map((x,i) => ({ name:x.name, change:x.score - previous.cats[i].score }));
  const largest = Math.max(...delta.map(x => Math.abs(x.change)));
  if (!largest) return '일곱 분야 모두 지난달과 같은 점수예요.';
  const moves = delta.filter(x => Math.abs(x.change) === largest);
  return `지난달과 차이가 가장 큰 분야는 ${moves.map(x => x.name + ' ' + largest + '점 ' + (x.change > 0 ? '상승' : '하락')).join('·')}이에요.`;
}

// Interpret changes in the actual solar-month scores. The lunar reading
// determines which area to discuss, never the direction of its change.
const trends = {
  career: ['일이 더디게 풀려도 그간 쌓은 평판까지 흔들리는 것은 아닙니다.', '이미 맡아 온 일에서 실력을 보일 때입니다.', '그동안 들인 수고가 주위의 눈에 띄기 시작합니다.'],
  money: ['이미 약속한 지출이 새로 들어올 수입보다 먼저 마음에 걸릴 수 있습니다.', '정기적인 수입과 지출이 지난달과 비슷한 흐름을 보입니다.', '미뤄졌던 정산이나 보수에 관해 이야기를 나눌 여지가 생깁니다.'],
  love: ['서로에게 기대한 만큼 마음이 전해지지 않아 아쉬움이 남기 쉽습니다.', '한결같은 태도에서 서로의 진심을 읽을 수 있습니다.', '한동안 꺼내지 못했던 속마음을 전하기가 한결 수월해집니다.'],
  move: ['여러 곳을 오갈수록 예상보다 시간이 더 들기 쉽습니다.', '자리를 옮길 때의 득실은 지난달과 비슷합니다.', '낯선 곳에 적응하는 부담이 조금씩 덜어집니다.'],
  health: ['바쁜 시기를 지나며 미뤄 둔 휴식이 아쉬워질 수 있습니다.', '익숙한 생활 리듬을 유지하기에 무리가 적은 때입니다.', '한동안 버겁던 일상에 조금씩 여유가 돌아올 수 있습니다.'],
  social: ['친한 사이에서도 서로의 사정을 헤아릴 여유가 줄어들 수 있습니다.', '오래 쌓은 신뢰가 관계의 중심을 잡아 줍니다.', '한동안 소식이 뜸했던 인연과 다시 가까워질 여지가 있습니다.'],
  study: ['익숙한 내용일수록 세부 조건을 지나치기 쉽습니다.', '공들여 익힌 내용을 차분히 다지는 때입니다.', '따로 익혀 둔 지식이 이어지면서 막혔던 부분을 이해하기 쉬워집니다.'],
};
export function togetherAdvice(month, tone, lunarTone, used, prior, comparisons=new Map()) {
  const favorable = (tone === 'good' || lunarTone === 'good') && ![tone,lunarTone].includes('low');
  const mixed = tone === 'mid' && lunarTone === 'mid';
  const ranked = [...month.cats].sort((a,b) => b.score - a.score);
  const area = favorable || mixed ? ranked[0] : ranked.at(-1);
  const others = ranked.filter(x=>x.score!==area.score);
  // Compare against a contrasting trend. Exposure only breaks ties
  // among fields moving in the same direction relative to the focus.
  const delta=field=>field.score-(prior?.cats.find(c=>c.key===field.key)?.score??field.score);
  const contrast=field=>Math.sign(delta(area))*Math.sign(delta(field));
  const pair=field=>area.key+'/'+field.key;
  const other=others.sort((a,b)=>contrast(a)-contrast(b) ||
    Number(used.has(pair(a)))-Number(used.has(pair(b))) ||
    Math.abs(delta(b)-delta(area))-Math.abs(delta(a)-delta(area)))[0];
  if (other) used.add(pair(other));
  const premise = tone===lunarTone ? '사주와 토정비결의 흐름이 일치하며' :
    (tone==='low'||lunarTone==='low') ? (tone==='low'?'사주에서 신중함을 강조하는 달로':'토정비결에서 신중함을 강조하는 달로')
      : (tone==='good'?'사주에서 기회가 보이는 달로':'토정비결에서 기회가 보이는 달로');
  const trend = trends[area.key][Math.sign(delta(area))+1];
  const tip = prior && !used.has(trend) ? ' '+trend : '';
  if (tip) used.add(trend);
  const changes=[area,other].flatMap(field=>{
    const before=field && prior?.cats.find(c=>c.key===field.key);
    if (!before) return [];
    const diff=delta(field);
    return [field.name+' '+(!diff?'변동 없음':Math.abs(diff)+'점 '+(diff>0?'상승':'하락'))];
  });
  const change=changes.length?' (지난달 대비 '+changes.join(', ')+')':'';
  const basis = premise+', '+(other
    ? area.name+'은 '+area.score+'점으로 '+other.name+'('+other.score+'점)보다 '+Math.abs(area.score-other.score)+'점 '+(area.score>other.score?'높습니다':'낮습니다')
    : '일곱 분야가 모두 '+area.score+'점으로 같습니다')+change;
  if (!other) return basis+'.'+tip;
  const key=[premise,pair(other),area.score>other.score,Math.sign(delta(area)),Math.sign(delta(other))].join('/');
  const previous=comparisons.get(key);
  const gap=Math.abs(area.score-other.score);
  comparisons.set(key,{m:month.m,gap});
  if (!previous) return basis+'.'+tip;
  const shift=gap===previous.gap?gap+'점으로 같습니다':previous.gap+'점에서 '+gap+'점으로 '+(gap>previous.gap?'커졌습니다':'줄었습니다');
  return premise+', '+previous.m+'월처럼 '+area.name+'('+area.score+'점)과 '+other.name+
    '('+other.score+'점)의 흐름이 이어지고, 두 분야의 격차는 '+shift+'.'+tip;
}
