// 무료 운세 한 분야의 한국어 풀이: 점수대에 맞는 결론 → 그 기간에 들어온 요인으로 이유 → 할 일 한 가지.
// 결론과 할 일은 점수대 안에서만 고르므로 점수와 반대되는 문장이 나오지 않는다.
import { decisionsFor, describeDecision } from '../content/driver-decisions.js';
import { readingContext, selectFor } from './reading-context.js';
import { driverImpact } from '../content/driver-impact.js';
import { TITLE, CONCLUSION, ACTION, pairedReason, reasonText } from '../content/plain-reading.js';
import { periodChoices } from './period-practice.js';
import { hash } from '../engine/core.js';

import { bandOf as plainBand } from './score-band.js';
export { plainBand };
const rotate = (list, seed) => list[((seed % list.length) + list.length) % list.length];

// seed: 하루·한 주는 날짜 순번(연속한 날에 다른 문장), 달·해는 기간 열쇠의 해시
// used: 같은 날 다른 분야에서 이미 쓴 이유 문장. 귀인처럼 모든 분야에 걸리는 요인이 일곱 번 반복되지 않게 한다.
export function plainReading(cat, score, { main, counter, unit, seed, elW, used, actionSeed = seed * 3 + 2 }) {
  const band = plainBand(score);
  const fill = text => text.replaceAll('{U}', unit);
  const reasons = [];
  const fresh = text => text && !used?.has(text) ? (used?.add(text), text) : null;
  const first = main && fresh(reasonText(main[0], main[1], cat, false, elW));
  if (first) reasons.push(first);
  const counterOk = counter && counter[0] !== main?.[0];
  const second = counterOk && (first ? fresh(reasonText(counter[0], counter[1], cat, true, elW)) : null);
  if (second) reasons.push((counter[1] < 0 ? '다만 ' : '그래도 ') + second);
  else if (!first && counterOk) { const alone = fresh(reasonText(counter[0], counter[1], cat, false, elW)); if (alone) reasons.push(alone); }
  return {
    band,
    title: fill(rotate(TITLE[cat][band], hash(`t${seed}`))),
    conclusion: fill(rotate(CONCLUSION[cat][band], seed)),
    reason: reasons.join(' '),
    action: rotate(ACTION[cat][band], actionSeed),
  };
}
// Compare the field's daily scores, not the overall calendar. Tied
// windows stay tied. A small difference is not a reason to move a plan.
// For a flat month compare shorter stretches, so one hectic week isn't
// mistaken for the whole month. Round only after averaging each interval.
function windowMeans(days, i, size) {
  const means = [];
  for (let start = 0; start < days.length; start += size) {
    const rows = days.slice(start, start + size);
    means.push(Math.round(rows.reduce((sum, row) => sum + row[i], 0) / rows.length));
  }
  return means;
}
// Each decision is useful at a different point of a plan. Pick inside
// the field, preserve the measured low and high windows, including ties.
const calendarPlans = {
  career:['초안을 공유','역할을 의논','밀린 일을 마무리','새 일을 제안','결과를 보고','인수인계를 시작'],
  money:['고정 지출을 정리','정산을 요청','비용을 비교','쓸 금액을 확정','지급 조건을 의논','필요한 물건을 구입'],
  love:['만날 날을 의논','서운한 마음을 표현','둘만의 시간을 마련','다음 계획을 제안','고마운 마음을 표현','오래 미룬 얘기를 시작'],
  move:['먼 곳을 방문','여러 곳에 들를 일정을 소화','약속 장소를 답사','바깥 볼일을 해결','새로운 길을 탐색','여행을 시작'],
  health:['가벼운 운동을 시작','오래 걸리는 일정을 소화','생활 습관을 조정','활동량을 조절','운동을 재개','야외 활동을 계획'],
  social:['도움을 요청','친구를 초대','오해를 해소','새 모임에 참여','공동 작업을 시작','역할을 조율'],
  study:['새 단원을 시작','자료를 정리','어려운 문제에 도전','배운 내용을 복습','발표를 연습','문서를 검토'],
};
function comparePeriods(means, labels, cat, slot) {
  const high = Math.max(...means), low = Math.min(...means);
  if (high - low < 4) return '';
  const at = value => labels.filter((_, j) => means[j] === value).join('·');
  const a = at(low), b = at(high);
  if (slot!==undefined) {
    const plan=typeof slot==='object' ? selectFor(slot,calendarPlans[cat],'calendar') : rotate(calendarPlans[cat],slot);
    if (slot.scores && high<60) return plan+'해야 한다면 '+a+'보다 '+b+' 쪽이 부담이 적습니다.';
    if (slot.scores && low>=60) return plan+'하기에는 '+a+'도 괜찮지만 '+b+' 쪽이 더 좋습니다.';
    return plan+'할 시기를 고른다면 '+a+'보다 '+b+' 쪽이 상대적으로 여유롭습니다.';
  }
  return {
    career: `일을 제안할 시기를 고른다면 ${a}보다 ${b} 쪽이 한결 수월합니다.`,
    money: `지출에 더 신경 쓸 때는 ${a} 무렵이고, 상대적으로 여유가 있는 때는 ${b}입니다.`,
    love: `마음을 꺼내기에는 ${a}보다 ${b} 쪽이 조금 더 편하겠습니다.`,
    move: `바깥 일정은 ${a}에 몰아 잡기보다 ${b}에도 나누는 편이 좋겠습니다.`,
    health: `활동량을 늘릴 계획이라면 ${a}보다 ${b}에 여유를 두고 시작해 보세요.`,
    social: `여럿이 만나는 자리는 ${a}보다 ${b}에 더 편하게 어울릴 수 있겠습니다.`,
    study: `집중이 필요한 일은 ${a}보다 ${b}에 시간을 넉넉히 잡아 보세요.`,
  }[cat];
}
export function monthRhythm(days, i, cat, slot) {
  const sections = [days.slice(0, 10), days.slice(10, 20), days.slice(20)];
  const means = sections.map(rows => Math.round(rows.reduce((sum, row) => sum + row[i], 0) / rows.length));
  const broad = comparePeriods(means, ['초순', '중순', '하순'], cat, slot);
  if (broad) return broad;
  const weeks = windowMeans(days.slice(0, 21), i, 7);
  weeks.push(windowMeans(days.slice(21), i, 10)[0]);
  return comparePeriods(weeks, ['1~7일', '8~14일', '15~21일', '22일 이후'], cat, slot);
}
export function yearRhythm(months, i, cat) {
  const means = windowMeans(months, i, 3);
  return comparePeriods(means, ['1분기', '2분기', '3분기', '4분기'], cat);
}
// Each band keeps its original actions and adds practical choices aimed at
// the same outcome. Never advise expansion from a low-scoring pool.
const periodTopics = {
  career: ['scope priority', 'priority handoff', 'draft record', 'brief draft'],
  money: ['budget recurring', 'recurring receipt', 'comparison shared', 'value comparison'],
  love: ['space listening', 'listening promise', 'thanks plans', 'invitation thanks'],
  move: ['buffer route', 'route packing', 'meeting booking', 'visit meeting'],
  health: ['rest sleep', 'unwind desk', 'pace meal', 'meal pace'],
  social: ['boundary agreement', 'reply roles', 'credit request', 'request credit'],
  study: ['routine review', 'review source', 'practice question', 'explain practice'],
};
const actions = new Map();
const studyActions = {
  mid: [
    '공부한 범위에서 자주 헷갈리는 개념 두 개를 골라 차이만 적어 보세요.',
    '읽고 바로 이해된 내용도 며칠 뒤에 다시 설명해 보면 놓친 부분이 보입니다.',
    '지금 쓰는 자료에서 두 번 이상 찾아본 부분에 표시해 두면 다음 복습이 한결 수월합니다.',
    '문서를 다시 볼 때는 한 번에 한 항목씩, 날짜를 먼저 보고 그다음에 금액을 확인해 보세요.',
  ],
};
const moneyActions = {
  low: ['들어올 돈을 미리 쓸 계획이라면 입금이 늦어져도 괜찮을지 먼저 살펴보세요.', '예상치 못한 지출에 쓸 몫을 남기고 나머지로 계획을 다시 짜 보세요.', '누군가와 함께 돈을 쓴다면 정산하기 전까지 혼자 부담할 금액부터 따져 보세요.'],
  mid: ['비슷한 금액이 반복해서 나가는 곳부터 살펴보세요.', '지금 꼭 사야 하는 것과 다음에 사도 되는 것을 나눠 보세요.'],
  good: ['처음 해 보는 일로 수입이 생긴다면 준비에 들인 시간과 비용을 빼고 얼마가 남는지 따져 보세요.', '평소보다 여유가 생기면 그동안 미뤄 둔 지출부터 가늠해 보세요.', '들어온 돈에서 다음에 꼭 쓸 몫을 먼저 떼어 두세요.'],
  high: ['조건이 좋은 제안이 여럿이라면 실제로 정산되는 시기까지 비교해 보세요.', '여유가 생긴 김에 미뤄 둔 장기 계획의 첫 비용을 계산해 보세요.'],
};
// Period totals can mask very different days. Locate the strongest actual
// contribution of the SAME driver and sign. Do not infer it from a total.
export function locateEffects(reason, factors, timeline) {
  if (!timeline || !reason) return reason;
  const active = factors.filter(Boolean);
  return reason.split(/(?<=[.!?])\s+/).map((line,i)=>{
    if (!active[i]) return line;
    const [key,value] = active[i];
    const rows = timeline.rows.map(([label,map])=>[label,(map.get(key)||0)*Math.sign(value)]);
    const max = Math.max(...rows.map(x=>x[1]));
    const peak = rows.filter(x=>x[1]===max);
    const recurring = rows.filter(([,v])=>v>0.25).length;
    // Distinguish a background pattern from a brief spike. The outcome
    // depends on whether the driver is the lead or offsets another one.
    const cases = decisionsFor(timeline.field,key,value);
    if (timeline.context && cases.length) {
      const impact = driverImpact(timeline.field,key,value,i>0);
      const lead = line.match(/^(다만 |그래도 |또 )/)?.[0] || '';
      const pool = [line.slice(lead.length), impact, ...cases.map(([,result])=>describeDecision(key,value,result))].filter(Boolean);
      // Select against other evidence too, so a counterweight can change
      // the practical implication. The sign and source stay attached.
      line = lead + selectFor(timeline.context,pool,'effect:'+key);
    } else if (timeline.field && (i>0 || (peak.length>1 && recurring>=Math.ceil(rows.length/2)))) {
      const impact=driverImpact(timeline.field,key,value,i>0);
      if (impact) line=(line.match(/^(다만 |또 |그래도 )/)?.[0]||'')+impact;
    }
    if (timeline.month) {
      const sign=Math.sign(value);
      const base=sign*(timeline.month.get(key)||0);
      const source=base>0 ? '월운과 같은 방향으로' : base<0 ? '월운과는 반대로' : '일별 흐름에서';
      if (max<=0.25 || peak.length>3 || peak.length===rows.length) {
        const hits=rows.filter(([,v])=>v>0.25);
        if (!hits.length || hits.length===rows.length) return line;
        const a=hits.filter(([d])=>parseInt(d,10)<=10).length;
        const b=hits.filter(([d])=>parseInt(d,10)>20).length;
        if (a===b) return line;
        const when=a>b ? '하순보다 초순에' : '초순보다 하순에';
        return line.replace(/^(다만 |그래도 |또 )?/,lead=>lead+when+' 더 자주 ');
      }
      const dates=peak.map(x=>x[0]).join('·');
      const best = Math.max(...timeline.scores), low=Math.min(...timeline.scores);
      const aligned=timeline.scores.some((score,j)=>peak.includes(rows[j]) && score===(sign>0?best:low));
      const context=aligned && best>low && peak.length===1 ? (sign>0?'이 분야의 점수가 가장 높은 ':'이 분야의 점수가 가장 낮은 ') : source+' ';
      return line.replace(/^(다만 |그래도 |또 )?/,lead=>lead+context+dates+'에 특히 ');
    }
    if (max<=0.25 || peak.length>3 || peak.length===rows.length) return line;
    if (timeline.context && peak.length===1) {
      const scores=timeline.scores, j=rows.indexOf(peak[0]);
      const high=Math.max(...scores),low=Math.min(...scores);
      const sameDay = scores[j]===(value>0 ? high : low);
      // Report a divergence only if that day is also at the opposite extreme.
      const opposite = scores[j]===(value>0 ? low : high);
      if (high-low>=8 && (sameDay || opposite)) {
        const where = peak[0][0];
        const tag = scores[j]===high ? '점수가 가장 높은 ' : '점수가 가장 낮은 ';
        const prefix = opposite ? where+'은 '+(value>0?'이 분야에서 점수가 가장 낮지만 ':'이 분야에서 점수가 가장 높지만 ') : tag+where+'에 특히 ';
        return line.replace(/^(다만 |그래도 |또 )?/,lead=>lead+prefix);
      }
    }
    return line.replace(/^(다만 |그래도 |또 )?/, lead=>lead+peak.map(x=>x[0]).join('·')+'에 특히 ');
  }).join(' ');
}

export function periodFocus(reading,cat,unit,context) {
  const bank = CONCLUSION[cat][reading.band];
  reading.conclusion = selectFor(context, bank, 'conclusion').replaceAll('{U}',unit);
  if (unit==='한 주') reading.action = selectFor(context,ACTION[cat][reading.band],'practice');
  if (unit==='한 주' && cat==='career' && reading.band==='good' && context.main?.[0]==='편재' && context.shape[0]>=5) {
    reading.action = ACTION.career.good.find(t=>t.includes('진행 상황을 공유')) ?? reading.action;
  }
  return reading;
}
function actionBank(cat,band) {
  const topic = cat + '-' + band;
  if (!actions.has(topic)) {
    const terms = periodTopics[cat][['low','mid','good','high'].indexOf(band)].split(' ');
    const extra = periodChoices(terms.map(t => cat + '-' + t)).map(([ko]) => ko)
      .filter(t => !/이번 주|주말|모레|어젯|아침에 일어나|방금/.test(t));
    const specific = { money: moneyActions, study: studyActions }[cat]?.[band] ?? [];
    actions.set(topic, [...new Set([...ACTION[cat][band], ...extra, ...specific])]);
  }
  return actions.get(topic);
}
function periodAction(cat, band, actionSeed, context) {
  const pool = actionBank(cat,band);
  if (context) return selectFor(context,pool,'practice',p=>actionBank(cat,plainBand(p.score)));
  // FNV's low bits follow short cycles. Use the full unsigned range so
  // the first sentence and advice don't share a modulo pattern.
  return pool[Math.floor((actionSeed / 4294967296) * pool.length)];
}
// A reason shared by two areas still belongs to both. Period reports never
// consume reasons from a shared set. Keep the two contributions independently.
// The same monthly average may describe one usable stretch or scattered
// days. Only recommend a multi-day plan when the consecutive scores bear it out.
const stretches = {
  career:[
    ['초안을 돌리고 받은 의견까지 반영','일을 나눠 맡고 중간에 한 번 점검','밀린 일부터 끝내고 새 일에 착수','첫 제안을 보낸 뒤 후속 질문에 답'],
    ['마감 전에 검토할 여유를 남겨 두세요','회의 사이에 빈 시간을 잡아 두세요','새로 맡을 일의 범위부터 좁혀 보세요','급한 요청에 답할 시간을 따로 비워 두세요'],
  ],
  money:[
    ['여러 곳의 조건을 비교하고 최종 금액을 확인','들어온 돈을 확인하고 먼저 나갈 비용부터 정리','정산 내역을 주고받고 빠뜨린 항목을 확인','필요한 물건을 골라 두고 며칠간 가격을 비교'],
    ['입금이 늦어져도 감당할 만큼만 쓰세요','큰 지출을 약속하기 전에 여유분을 남겨 두세요','예정에 없던 결제는 한 번 더 생각해 보세요','이미 내기로 한 비용부터 따로 빼 두세요'],
  ],
  love:[
    ['먼저 안부를 묻고 만날 시간을 의논','가볍게 말을 건넨 뒤 다음 만남을 제안','서로의 바람을 듣고 함께할 일을 계획','만난 뒤 좋았던 순간을 다시 이야기'],
    ['답을 재촉하기 전에 상대의 일정도 물어보세요','서운한 마음이 가라앉을 시간을 두세요','한꺼번에 여러 문제를 꺼내지 마세요','어색해진 대화는 잠깐 쉬어 가세요'],
  ],
  move:[
    ['멀리 가는 김에 주변 일정까지 소화','첫날에 길을 익히고 다음 날 본격적으로 이동','한 방향에 있는 볼일들을 나눠서 해결','숙소 주변을 먼저 보고 갈 곳을 결정'],
    ['오가는 길에 여유를 두세요','먼 곳의 약속을 연달아 잡지 마세요','다른 경로도 미리 알아 두세요','문을 여는 시간과 도착할 시간을 맞춰 보세요'],
  ],
  health:[
    ['가벼운 운동을 시작하고 몸의 반응을 확인','바깥 활동을 조금씩 늘려 내게 맞는 속도를 파악','일어나는 시간을 맞춰 생활 리듬을 조정','활동과 휴식을 번갈아 배치'],
    ['잠들기 전 일거리를 줄이세요','약속 중간에 앉아 쉴 시간을 잡아 두세요','평소보다 일찍 일정을 마무리하세요','바쁜 날 다음에는 일정 하나를 비워 두세요'],
  ],
  social:[
    ['소개받은 사람과 연락을 이어 가며 만남을 계획','먼저 도움을 청하고 받은 제안을 검토','각자의 생각을 들은 뒤 역할을 조정','관심사가 통하는 사람과 다음 모임을 준비'],
    ['한 사람의 말만 듣고 판단하기 전에 시간을 두세요','여럿이 만나는 자리를 줄이세요','다른 사람의 부탁까지 떠안지 마세요','의견이 갈리면 결론을 서두르지 마세요'],
  ],
  study:[
    ['새 내용을 익히고 복습까지 마무리','초고를 쓰고 다시 읽으며 문장을 정리','한 번 풀어 본 문제에 다른 풀이를 적용','발표를 연습한 뒤 부족한 부분을 보충'],
    ['진도를 줄이고 막힌 곳을 다시 읽으세요','긴 과제는 짧게 나눠서 하세요','중요한 문서를 내기 전에 한 번 더 살펴보세요','낯선 내용보다 익숙한 부분부터 짚어 보세요'],
  ],
};
export function monthWindow(cat, scores, band, context) {
  const caution = band==='low' || (band==='mid' && scores.some(x=>x<45));
  const active = scores.map(x=>caution ? x<45 : x>=60);
  if (active.every(Boolean) || !active.some(Boolean)) return '';
  let span=0, run=0;
  const starts=[];
  active.forEach((ok,i)=>{
    run=ok ? run+1 : 0;
    if (run>span) { span=run; starts.length=0; }
    if (span && run===span) starts.push(i+1-run);
  });
  // A single favourable day cannot support a multi-step recommendation.
  if ((!caution && span<2) || starts.length>3) return '';
  const plan = selectFor(context,stretches[cat][Number(caution)],'stretch');
  const dates = starts.map(s=>span>1 ? (s+1)+'~'+(s+span)+'일' : (s+1)+'일');
  const where = dates.join('·');
  const prior=context.previous?.[0];
  const previousSpan=prior && prior.scores.reduce(([best,run],s)=>{
    const length=(caution?s<45:s>=60) ? run+1 : 0;
    return [Math.max(best,length),length];
  },[0,0])[0];
  const extended=prior && span>=previousSpan+3;
  const compressed=prior && span<=previousSpan-3;
  if (caution) return where+'에는 '+(extended?'지난달보다 부담이 오래 이어지니 ':'')+plan+'.';
  if (extended) return '좋은 날이 지난달보다 길게 이어지는 '+where+'에 '+plan+'해 보세요.';
  if (compressed) return '지난달만큼 긴 여유는 없지만 '+where+'에는 '+plan+'할 수 있습니다.';
  if (span<=3) return where+'은 '+plan+'하기 좋은 구간입니다.';
  const inside = scores.flatMap((v,i)=>starts.some(s=>i>=s && i<s+span) ? [v] : []);
  const peak = Math.max(...inside);
  const hits = scores.flatMap((v,i)=>v===peak && starts.some(s=>i>=s && i<s+span) ? [i+1] : []);
  if (hits.length===1 && peak-Math.min(...inside)>=8) {
    const point=hits[0], offset=point-1-starts[0];
    const task = offset===0 ? '가장 중요한 일부터 시작' : offset===span-1 ? '준비한 일을 마무리' : '중요한 일에 집중';
    return where+'은 '+plan+'하기 좋은 구간으로, 그 안에서는 '+point+'일에 '+task+'해 보세요.';
  }
  return where+'은 '+plan+'하기 좋은 구간입니다.';
}

export function periodReading(cat, score, { main, counter, support, unit, seed, elW, rhythm, timeline, actionSeed = hash('action|' + seed) }) {
  const context = timeline?.month && readingContext(cat,score,{main,counter,support},timeline);
  if (context) {
    context.previous=timeline.previous??[];
    timeline={...timeline,context};
  }
  const reading = plainReading(cat, score, {
    main, counter, unit, seed, elW,
  });
  if (context) {
    periodFocus(reading,cat,unit,context);
    seed = hash(context.key);
    const prior=context.previous[0];
    if (prior && main && prior.main) {
      const delta=score-prior.score;
      if (main[0]===prior.main[0] && main[1]*prior.main[1]<0) {
        reading.conclusion=main[0]+' 기운이 지난달과 달리 '+(main[1]>0?'힘을 보탭니다. ':'부담으로 작용합니다. ')+reading.conclusion;
      } else if (Math.abs(delta)>=8) {
        const priorFocus = prior.main[0];
        const current = main[0];
        const changed = priorFocus!==current;
        const trend = delta>0 ? '지난달보다 점수가 올랐고' : '지난달보다 점수가 내렸고';
        const sign = main[1]>0 ? '도움' : '부담';
        // Only describe a change of focus, not a causal attribution
        // of the score difference to the single strongest factor.
        if (changed) {
          const [open,dips]=context.shape;
          const [wasOpen,wasLow]=prior.shape;
          if (delta>0 && dips<wasLow) reading.conclusion='지난달보다 조심할 날이 줄어 '+reading.conclusion;
          else if (delta<0 && open<wasOpen) reading.conclusion='지난달보다 여유 있는 날은 줄었고, '+reading.conclusion;
          else reading.conclusion=trend+', '+reading.conclusion;
        } else if (Math.abs(main[1]-prior.main[1])>0.25) {
          const strength=Math.abs(main[1])>Math.abs(prior.main[1])?'커졌습니다. ':'줄었습니다. ';
          reading.conclusion=current+'의 '+sign+'이 지난달보다 '+strength+reading.conclusion;
        } else reading.conclusion=trend+', '+reading.conclusion;
      }
    }
    rhythm = monthRhythm(context.scores.map(x=>[x]),0,cat,context);
    timeline.trace?.({cat,score,main,counter,support,shape:context.shape});
  }
  const period = unit === '해' ? '한 해가 가기' : '이달이 가기';
  const reasons = [main, counter, support].filter(Boolean).map(([id, value], i) => {
    const line = (context && i>0 && pairedReason(cat,main,[id,value],elW)) ||
      reasonText(id, value, cat, i > 0 && !support, elW) ||
      id + (value > 0 ? ' 기운이 힘을 보탭니다.' : ' 기운이 부담으로 작용합니다.');
    return (i ? (support ? '또 ' : value < 0 ? '다만 ' : '그래도 ') : '') + line;
  });
  reading.reason = locateEffects(reasons.join(' '),[main,counter,support],timeline) || (unit === '해'
    ? '한 해의 흐름을 한 가지 기운만으로 설명하기는 어렵습니다.'
    : '한 달의 점수에는 월운과 하루하루의 흐름, 연운이 함께 반영됩니다.');
  if (rhythm) reading.reason += ' '+rhythm;
  if (context) {
    const interval=monthWindow(cat,context.scores,reading.band,context);
    if (interval) reading.reason += ' '+interval;
  }
  // A supportive element cannot justify an opening that predicts poor concentration.
  if (cat === 'study' && reading.band === 'mid' && main?.[0] === '오행') {
    const leads = main[1] > 0
      ? ['차분히 읽으면 이해가 빨라지는', '전에 막혔던 부분이 눈에 들어오는', '익숙한 자료에서 새 단서를 찾는', '복잡한 내용을 정리하기 좋은', '공부한 내용을 내 말로 설명하기 좋은', '조용히 파고들수록 진도가 나는']
      : ['공부할 환경부터 정비하면 좋은', '짧게 여러 번 보는 편이 나은', '한 번에 한 과목씩 보는 게 편한', '새 내용보다 복습에 무게를 둘', '읽은 내용을 다시 짚어 볼 필요가 있는', '공부와 휴식의 간격을 조절할'];
    reading.conclusion = rotate(leads, seed) + ' ' + unit + '입니다.';
  }
  // In the middle band, a clash with another person calls for a different
  // study strategy than a concentration problem. Preserve the selected reason.
  if (cat === 'study' && reading.band === 'mid' && main?.[1] < 0 && /충|형|원진|파|해/.test(main[0])) {
    const conflicts = [
      '함께 공부하다 의견이 갈리면 각자 참고한 자료부터 비교해 보세요.',
      '헷갈리는 설명은 들은 대로 적고, 질문할 부분을 한 가지씩 짚어 보세요.',
      '피드백을 받았다면 바로 답하기보다 고쳐야 할 부분을 먼저 확인해 보세요.',
      '여러 사람이 함께 쓰는 문서라면 마지막으로 검토할 사람을 정해 두세요.',
    ];
    reading.action = context ? selectFor(context,conflicts,'conflict') : conflicts[Math.floor((actionSeed / 4294967296) * conflicts.length)];
    return reading;
  }
  reading.action = periodAction(cat, reading.band, actionSeed, context).replace('오늘 끝낼', '먼저 끝낼').replace('오늘 갈', '하루에 들를')
    .replace('오늘 배운', '새로 배운').replace('오늘의 할 일입니다', '우선입니다')
    .replace('오늘은 ', '').replace('오늘 ', period + ' 전에 ');
  return reading;
}
export const plainText = r => [r.conclusion, r.reason, r.action].filter(Boolean).join(' ');
