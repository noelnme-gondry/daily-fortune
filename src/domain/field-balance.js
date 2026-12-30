import { fieldLinks } from '../content/field-links.js';

// 비교 대상은 같은 기간의 실측 점수만 쓴다. 작은 편차, 공동 극값은
// 임의로 대표 하나를 뽑지 않는다. 아래 문턱은 표시용이며 채점에 쓰지 않는다.
export function fieldBalance(field, rows, seen = new Set()) {
  const self = rows.find(x=>x.key===field);
  if (!self || self.score<60 || !fieldLinks[field]) return null;
  const others = rows.filter(x=>x!==self);
  const edge = fn => {
    const tied = others.filter(x=>x.score===fn(...others.map(a=>a.score)));
    return tied.length===1 ? tied[0] : null;
  };
  const low = edge(Math.min), high = edge(Math.max);
  const pressure = low?.score<50 && self.score-low.score>=10;
  const support = high?.score>=60;
  for (const [peer,risk] of [[pressure && low,true],[support && high,false]]) {
    if (!peer) continue;
    const text = fieldLinks[field][peer.key]?.[Number(risk)];
    if (!text || seen.has(text)) continue;
    seen.add(text);
    const [reading,action] = text.split(/(?<=\.) /);
    return { peer, reading, action, pressure:risk };
  }
  return null;
}

// 최고점에 가까운 달이 이어질 때만 두 단계로 나눌 수 있는 일을 권한다.
const sustained = {
  career:'처음 맡는 일은 첫 달에 작은 범위부터 맡고, 뒤에 결과를 바탕으로 책임 범위를 정하는 편이 좋습니다.',
  money:'한 번의 큰 거래보다 첫 거래의 정산을 마친 뒤 다음 물량을 정하기에 알맞습니다.',
  love:'특별한 날 한 번을 기다리기보다 둘이 자주 만날 시간을 정해 두기 좋습니다.',
  move:'먼저 머물러 보고 나서 옮길 곳을 정할 만한 여유가 있습니다.',
  health:'처음부터 활동량을 늘리기보다 두 달 동안 이어 갈 수 있는 생활 습관을 들이기 좋습니다.',
  social:'한 자리에서 여러 사람을 만나기보다 첫 모임에서 마음이 맞았던 사람과 다음 약속을 잡기 좋습니다.',
  study:'첫 달에 배운 내용을 다음 달에는 자료를 덮고 스스로 풀어 볼 만합니다.',
};

// 같은 분야의 가장 높은 날에 실제로 보탬이 되거나 걸리는 다른 분야를 찾는다.
// 살펴야 할 분야가 겹칠 때에는 대표 하나를 임의로 정하지 않는다.
export function periodPair(key,values,fields) {
  const peak=Math.max(...values);
  const i=values.indexOf(peak);
  if (peak<60 || values.lastIndexOf(peak)!==i || !fields?.[i]) return null;
  const pair=fieldBalance(key,fields[i]);
  if (!pair) return null;
  const {peer,pressure}=pair;
  // 한 달 안에 같은 수준의 기회가 다시 있고 부담이 실제로 완화되는지 대조한다.
  const later=pressure && fields.findIndex((row,j)=>j>i && values[j]>=Math.max(60,peak-5)
    && row.find(x=>x.key===peer.key).score>=60);
  return {...pair,i,later:later>i?later:null};
}

// from: 이미 지난 달의 수. 남은 달만 견주고 이름은 원래 달로 적는다.
export function yearDecision(year, field, fallback, from = 0) {
  const rows = year.slice(from), label = i => i+1+from;
  const scores = rows.map(month=>month.find(x=>x.key===field).score);
  const peak = Math.max(...scores), low = Math.min(...scores);
  if (peak-low<4) return { text:fallback };
  const dates = n => scores.flatMap((s,i)=>s===n?[label(i)+'월']:[]).join('·');
  // 한 해에 한 번만 오르는 경우와 동점일 때를 구분한다.
  const highAt=scores.indexOf(peak);

  const facts = (from ? '남은 달 중 ' : '')+'최고 '+dates(peak)+' '+peak+'점, 최저 '+dates(low)+' '+low+'점';
  const contrast=periodPair(field,scores,rows);
  if (contrast?.later!=null) {
    const {peer,i,later,reading,action}=contrast;
    const resolved=rows[later].find(x=>x.key===peer.key);
    return {text:facts+' · '+label(i)+'월 '+peer.name+'('+peer.score+'점)을 보면 '+reading,
      reschedule:true,action:label(later)+'월에는 '+rows[later].find(x=>x.key===field).name+' '+scores[later]+'점에 '+peer.name+'도 '+resolved.score+'점입니다. '+action};
  }
  const close=i=>scores[i]>=60 && peak-scores[i]<=5;
  if (scores.lastIndexOf(peak)===highAt && sustained[field] && (close(highAt-1)||close(highAt+1))) {
    let start=highAt, end=highAt;
    while (close(start-1)) start--;
    while (close(end+1)) end++;
    const stretch=label(start)+'~'+label(end)+'월에는 '+Math.min(...scores.slice(start,end+1))+'점 이상이 이어집니다.';
    // 본 분야가 여러 달 강해도 함께 필요한 조건이 한 달만 받쳐 주거나
    // 정점에서 발목을 잡는다면 그 조건부터 확인한다.
    if (contrast) {
      const {peer,reading,action,pressure}=contrast;
      const holds=rows.slice(start,end+1).every(month=>month.find(x=>x.key===peer.key)?.score>=60);
      if (pressure || !holds || peer.score>=peak+5) {
        return {text:facts+' · '+stretch+' '+label(highAt)+'월 '+peer.name+'('+peer.score+'점)을 함께 보면 '+reading,
          action,span:[label(start),label(end)]};
      }
    }
    return {text:facts+' · '+stretch,action:sustained[field],span:[label(start),label(end)]};
  }
  const pair = fieldBalance(field,rows[highAt]);
  if (!pair) return { text:fallback ? facts+' · '+fallback : facts+'입니다.' };
  const at=label(highAt);
  const {peer,reading,action}=pair;
  return { text:facts+' · '+at+'월 '+peer.name+'('+peer.score+'점)을 함께 보면 '+reading, action };
}
