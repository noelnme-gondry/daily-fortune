import { interpretation, constrain } from './interpretation.js';
import { readingVoice } from './reading-voice.js';
import { extraPractices } from '../content/daily-links.js';
import { dayConflicts, daySupport } from '../content/day-conflicts.js';
import { selectReading, takeDecision } from './reading-plan.js';
import { hash } from '../engine/core.js';

// 일별과 똑같이 근거의 부호와 제약을 먼저 보고 나서 한 장면에 속한 이유와 행동을 함께 고른다.
// 날짜나 이름으로 문구를 돌리지 않는다. 기간이 달라져 의미가 달라지는 어제·내일 등의 문장은 제외한다.
export function decisionScene(field,{main,counter,support,stage},used,edition=false) {
  if (!main) return null;
  const plan=constrain(field,interpretation(field,main[0],main[1],'base',0,stage),counter);
  const intent='과제/'+field+'/'+plan.id;
  if (used.has(intent)) return null;
  const facts=[field,main,counter,support].map(item=>Array.isArray(item)?item.slice(0,2):item);
  const candidates=[];
  const practice=edition ? extraPractices[field+'/'+plan.id] ?? [] : [];
  for (const row of [...plan.rows,...practice]) {
    if (!row.scene || !row.action) continue;
    const scene=readingVoice(row.scene),action=readingVoice(row.action);
    if ([scene,action].some(t=>/오늘|내일|어제|이번 주|지난주|다음 주|다음 달|지금 당장|메뉴|끼니|함께 먹을|골라\s*(?:봐|보세요)|[?“”]|해 봐요|괜찮아|넌 |너의 /.test(t)
      || !/(?:니다|세요|요)\.$/.test(t) || used.has(t))) continue;
    candidates.push({intent,scene,action,fit:practice.includes(row)?2:1,evidence:main,tie:hash(JSON.stringify(facts)+'|'+(row.id ?? action))});
  }
  // 운세책에서 같은 근거로 고르는 대표 장면은 남겨 두고, 강화판은 후속 실습을 우선한다.
  if (!edition) return selectReading(candidates);
  const first=selectReading(candidates.filter(item=>item.fit===1));
  return selectReading(candidates,{exclude:item=>item.scene===first?.scene || item.action===first?.action});
}

// 같은 기운이 한 분야에는 유리하고 다른 분야에는 걸림돌인 날을 찾는다.
// 서로 다른 신호나 동률인 약점을 억지로 연결하지 않는다.
function competingDays(field,rows,used) {
  const choices=[];
  for (const day of rows) {
    if (!day.peers || day.score<60 || !(day.main?.[1]>0)) continue;
    const risks=day.peers.filter(peer=>peer.score<50 && peer.main?.[0]===day.main[0] &&
      peer.main[1]<0 && dayConflicts[field]?.[peer.key]).sort((a,b)=>a.score-b.score);
    const [peer,next]=risks;
    if (!peer || peer.score===next?.score) continue;
    const [scene,action]=dayConflicts[field][peer.key];
    choices.push({day,peer,scene,action,parts:[scene],intent:field+'/'+peer.key+'/엇갈림',
      evidence:[day.main,peer.main],fit:day.score-peer.score});
  }
  return takeDecision(choices,used);
}

// 최고점 날에 같은 요인이 다른 분야까지 돕는 경우. 단독 최고인 이점만 함께 다룬다.
function linkedStrength(field,peaks,used) {
  const options=[];
  for (const day of peaks) {
    if (!day.peers || day.score<60 || !(day.main?.[1]>0)) continue;
    const [peer,next]=day.peers.filter(p=>daySupport[field]?.[p.key] && p.score>=60 &&
      p.main?.[0]===day.main[0] && p.main[1]>0).sort((a,b)=>b.score-a.score);
    if (!peer || (next && peer.score-next.score<5) || peer.counter || day.counter) continue;
    const [scene,action]=daySupport[field][peer.key];
    options.push({day,peer,scene,action,parts:[scene],intent:field+'/'+peer.key+'/동반',
      evidence:[day.main,peer.main],fit:peer.score});
  }
  return takeDecision(options,used);
}

// 24개월 표에서 고른 다음 달을 하루 단위로 다시 검사한다. 두 월의 지표나
// 4단계 일정과 다른 값이므로 기초 분야명과 날짜를 명시한다.
export function monthScene(field,rows,used) {
  const sorted=[...rows].sort((a,b)=>a.score-b.score || a.d-b.d);
  if (!sorted.length || sorted.at(-1).score-sorted[0].score<10) return null;
  // 점수가 좋아도 부담이 큰 날과 실제 도움이 있는 날을 섞지 않는다.
  const peaks=sorted.filter(row=>row.score===sorted.at(-1).score);
  const contrast=competingDays(field,peaks,used);
  if (contrast) return contrast;
  // 최고·최저를 무조건 앞세우지 않는다. 같은 요인이 두 분야에 실제로
  // 크게 기여했고 상대의 강세도 단독으로 뚜렷할 때에만 연결한다.
  const weak = sorted[0].score<50 && 50-sorted[0].score > sorted.at(-1).score-60;
  const ends = weak ? [sorted[0],sorted.at(-1)] : [sorted.at(-1),sorted[0]];
  for (const row of ends) {
    if (!row.main || (row.main[1]<0 ? row.score>=50 : row.score<60)) continue;
    if (row===sorted.at(-1)) {
      const pair=linkedStrength(field,peaks,used);
      if (pair) return pair;
    }
    const pick=decisionScene(field,row,used,true);
    if (!pick) continue;
    for (const key of [pick.intent,pick.action,pick.scene]) used.add(key);
    return { ...pick,day:row };
  }
  return null;
}
