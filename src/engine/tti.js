import { READING_ACTIONS } from '../content/reading-actions.js';
import { nextStepEn, youngYearText, youngMonthText } from '../content/zodiac-age.js';
import { monthStory, periodTip } from '../domain/zodiac-period.js';
import { tr, isEnglish } from '../i18n/runtime.js';
import { term, animalName, elementName } from '../i18n/terms.js';
// 띠별 운세: 해·날의 간지와 띠(년지)의 관계만으로 계산하는 대중용 운세. 개인 사주보다 단순하지만 같은 규칙으로 결정론적이다.
import T from '../content/text.js';
import TT from '../content/tti.js';
import {
  fromUTC, DAY_MS, BR_EL, STEM_EL, DOHWA, YEOKMA, fill, pick, clamp, elRel, tenGod, relKey, pillarLabel, samjaeBranches, hongran, cheonhui,
} from './core.js';
import { yearPillar, monthPillar, dayPillar } from './calendar.js';
import { bandOf } from './fortune.js';
import { factorTheme, readingAction, readingCycle, zodiacReading, zodiacDayReading, zodiacFocus, zodiacRelationText, zodiacElementText } from '../domain/reading.js';
import { periodPractice } from '../domain/period-practice.js';
import { zodiacDayCalendar } from '../domain/zodiac-day-calendar.js';
import { TITLE } from '../content/plain-reading.js';
import { plainBand } from '../domain/plain-reading.js';
import { zodiacCategoryOutlook, zodiacYearSummary } from '../domain/zodiac-outlook.js';

const REL_W = { '합': 14, '삼합': 10, '같음': -3, '없음': 0, '충': -14, '형': -8, '원진': -8, '해': -5, '파': -4 };
const ELEM_W = [2, -2, 4, -5, 6];
const COHORT_W = { '비견': 0, '겁재': -3, '식신': 4, '상관': -1, '편재': 3, '정재': 4, '편관': -4, '정관': 3, '편인': -2, '정인': 4 };
const SAMJAE_NAME = ['들삼재', '눌삼재', '날삼재'];
const SAMJAE_W = [-5, -8, -4];
const MONTH_TOPIC = { social: ['대인운', 'Relationships'], career: ['업무운', 'Work'], move: ['이동운', 'Travel'], money: ['재물운', 'Money'], study: ['학업운', 'Study'] };

// 같은 해석 근거를 가진 띠끼리는 활용 장면을 순서대로 배정한다.
// 띠 이름만 바꾸거나 점수에 임의 가산점을 넣어 차이를 만들지 않는다.
function sceneOffset(tti, p) {
  const signature = (t) => [relKey(p.b, t), elRel(BR_EL[t], BR_EL[p.b]), elRel(BR_EL[t], STEM_EL[p.s])].join('|');
  const current = signature(tti);
  let offset = 0;
  for (let t = 0; t < tti; t++) if (signature(t) === current) offset++;
  return offset;
}

export function samjaeOf(tti, y) {
  const idx = samjaeBranches(tti).indexOf(yearPillar(y).b);
  return idx < 0 ? null : { idx, name: term(SAMJAE_NAME[idx]) };
}
// 그 해에 삼재가 드는 띠 3개와 단계
export function samjaeYear(y) {
  const out = [];
  for (let t = 0; t < 12; t++) { const s = samjaeOf(t, y); if (s) out.push({ tti: t, ...s }); }
  return out;
}

const nextStep = {
  비견:'함께 하던 일에서 이제는 혼자 판단해도 될 부분이 보입니다.',
  겁재:'여럿이 돈을 모으는 자리에서는 이득보다 각자 질 책임을 먼저 살펴보세요.',
  식신:'오래 해 온 취미를 다른 사람에게 가르치며 보람을 느낄 수 있습니다.',
  상관:'기존 방식을 바꾸는 이유를 차분히 설명하면 새로운 제안이 더 잘 전달됩니다.',
  편재:'새로 만난 사람을 통해 활동 범위와 거래 규모를 넓힐 기회가 있습니다.',
  정재:'정기적으로 들어오는 돈에서 먼저 떼어 둔 몫이 차곡차곡 쌓입니다.',
  편관:'평소보다 무거운 과제도 작은 단위로 나누면 경험으로 남길 수 있습니다.',
  정관:'꾸준히 맡아 온 일에서 신뢰를 얻고 역할이 넓어지기 좋습니다.',
  편인:'새로운 자료를 접하면서 오래 품었던 질문의 답을 찾을 수 있습니다.',
  정인:'경험 있는 사람의 조언이 문서의 중요한 조건을 짚는 데 도움이 됩니다.',
};
const youngFocus = {
  비견:'친구와 역할을 나누며 스스로 해낼 수 있는 일이 늘어요.',
  겁재:'친구와 겨루다 마음이 급해질 수 있어요.',
  식신:'좋아하는 놀이에서 잘하는 일을 발견하기 쉬워요.',
  상관:'기발한 생각이 떠오르면 친구들 의견도 같이 들어 보세요.',
  편재:'새 모임에서 평소에 못 해 본 활동을 만날 수 있어요.',
  정재:'조금씩 모으는 즐거움을 알아가는 때예요.',
  편관:'어려운 과제일수록 도움을 청하면 배울 점이 많아요.',
  정관:'맡은 일을 끝까지 해내서 칭찬받을 기회가 있어요.',
  편인:'궁금한 걸 혼자 파고드는 재미가 큰 해예요.',
  정인:'어른과 같이 살펴본 내용이 오래 기억에 남아요.',
};
const annualEditions=new Map();
export function ttiYear(tti,y) {
  if (isEnglish()) return annualReading(tti,y);
  if (!annualEditions.has(y)) {
    if (annualEditions.size>=3) annualEditions.delete(annualEditions.keys().next().value);
    const peers=new Set();
    annualEditions.set(y,Array.from({length:12},(_,sign)=>annualReading(sign,y,peers)));
  }
  return globalThis.structuredClone(annualEditions.get(y)[tti]);
}
function annualReading(tti, y, peers) {
  const yp = yearPillar(y);
  const rel = relKey(yp.b, tti);
  const e = elRel(BR_EL[tti], BR_EL[yp.b]);
  const es = elRel(BR_EL[tti], STEM_EL[yp.s]);
  const sj = samjaeOf(tti, y);
  const base = 62 + REL_W[rel] + ELEM_W[e] + ELEM_W[es] * 0.5 + (sj ? SAMJAE_W[sj.idx] : 0);
  const dohwa = DOHWA[tti % 4] === yp.b, yeokma = YEOKMA[tti % 4] === yp.b;
  const hong = hongran(tti) === yp.b || cheonhui(tti) === yp.b;
  const raw = {
    career: base + (e === 3 ? 5 : 0) + (es === 3 ? 3 : 0) + (rel === '충' ? -4 : 0),
    money: base + (e === 2 ? 8 : 0) + (e === 1 ? -3 : 0) + (sj ? -3 : 0),
    love: base + (dohwa ? 10 : 0) + (hong ? 8 : 0) + (rel === '원진' ? -5 : 0),
    move: base + (yeokma ? 12 : 0) + (rel === '충' ? 18 : 0),
    health: base + (rel === '충' || rel === '형' ? -6 : 0) + (sj ? -4 : 0) + (e === 4 ? 4 : 0),
  };
  const score = clamp(Math.round(base), 28, 95);
  const context = { cycle: y, offset: sceneOffset(tti, yp), identity: `zodiac-year|${rel}|${e}|${es}` };
  const cats = Object.entries(raw).map(([cat, v]) => {
    const s = clamp(Math.round(v), 25, 96);
    const factor = cat === 'love' && (dohwa || hong) ? '도화' : cat === 'move' && yeokma ? '역마'
      : rel === '없음' || rel === '같음' ? ['비견', '식신', '정재', '정관', '정인'][e] : rel;
    const tip = isEnglish()
      ? periodPractice(readingAction(cat, s, { ...context, factor }).id, tti + '|' + y)
      : periodTip(cat,s,{relation:factorTheme(factor),element:factorTheme(['비견','식신','정재','정관','정인'][es])},true,peers);
    return { key: cat, name: T.catName[cat], score: s, text: isEnglish() ? `${zodiacCategoryOutlook(cat, s)} ${tip}` : tip };
  });
  const a = animalName(tti);
  const basis = [zodiacRelationText(rel), zodiacElementText(e, es)];
  if (sj) basis.push(tr(`${sj.name}에 해당해 종합·재물·건강 점수에 감점을 반영했습니다.`, `${sj.name} is reflected as a reduction in the overall, money and wellbeing scores.`));
  if (dohwa) basis.push(tr('도화를 애정 점수의 가점 요인으로 반영했습니다.', 'Peach Blossom contributes positively to the love score.'));
  if (yeokma) basis.push(tr('역마를 이동 점수의 가점 요인으로 반영했습니다.', 'Travel Horse contributes positively to the travel score.'));
  if (hong) basis.push(tr('홍란·천희를 애정 점수의 가점 요인으로 반영했습니다.', 'Red Matchmaker or Heavenly Joy contributes positively to the love score.'));
  const good = [], caution = [];
  for (let m = 1; m <= 12; m++) {
    const r = relKey(monthPillar({ y, m, d: 15 }).b, tti);
    if (r === '합' || r === '삼합') good.push(m);
    if (r === '충' || r === '형' || r === '원진') caution.push(m);
  }
  const luckyEl = (BR_EL[tti] + 4) % 5;
  const E = T.element[luckyEl];
  // 기준 해에서 100년 전까지의 출생 연도를 매년 다시 구성한다.
  const cohorts = [], examples=new Set();
  for (let by = y - 100; by <= y; by++) {
    const bp = yearPillar(by);
    if (bp.b !== tti) continue;
    const tg = tenGod(bp.s, yp.s);
    const age = y - by;
    const topic = readingAction(zodiacFocus(rel, e, es), score, { factor: tg, cycle: y, identity: String(by) });
    const adjusted = clamp(Math.round(base + COHORT_W[tg]), 25, 96);
    let text;
    if (age < 20) {
      text = youngYearText(age, tg, youngFocus[tg]);
    } else {
      const opening = cohorts.some(c => c.tg === tg) ? tr(nextStep[tg], nextStepEn[tg]) : TT.cohort[tg];
      const focus = isEnglish() ? periodPractice(topic.id, by + '|' + y)
        : periodTip(zodiacFocus(rel, e, es), adjusted,{relation:factorTheme(rel),cohort:factorTheme(tg),element:['peer','expression','wealth','duty','learning'][e]},false,examples);
      text = `${opening} ${focus}`;
    }
    cohorts.push({ birthYear: by, pillar: bp, pillarText: pillarLabel(bp), age, tg, score: adjusted, text });
  }
  const focus = zodiacReading({ rel, e, es, score, ...context });
  const headline = focus.headline;
  return {
    tti, animal: a, year: y, pillar: yp, pillarText: pillarLabel(yp), rel, samjae: sj, score, headline,
    summary: zodiacYearSummary(cats), basis: basis.join(' '), cats, goodMonths: good, cautionMonths: caution,
    lucky: { el: luckyEl, color: E.color.join('·'), number: E.number.join('·'), dir: E.dir }, cohorts,
  };
}

export function ttiDayState(tti, dp) {
  const rel = relKey(dp.b, tti);
  const e = elRel(BR_EL[tti], BR_EL[dp.b]);
  const es = elRel(BR_EL[tti], STEM_EL[dp.s]);
  return { rel, e, es, focus: zodiacFocus(rel, e, es) };
}

const signReadings = zodiacDayCalendar(cycle => {
  const pillar = dayPillar(fromUTC(cycle * DAY_MS));
  return Array.from({ length: 12 }, (_, sign) => ttiDayState(sign, pillar));
});

export function ttiDay(tti, o) {
  const cycle = readingCycle(o);
  const dp = dayPillar(o);
  const { rel, e, es, focus } = ttiDayState(tti, dp);
  const mrel = relKey(monthPillar(o).b, tti);
  const score = clamp(Math.round(60 + REL_W[rel] * 0.95 + ELEM_W[e] * 0.9 + ELEM_W[es] * 0.5 + REL_W[mrel] * 0.25), 22, 97);
  const { theme, reading } = signReadings(cycle)[tti];
  const key = `ttid${tti}|${o.y}-${o.m}-${o.d}`;
  const a = animalName(tti);
  const band = bandOf(score);
  const copy = zodiacDayReading(focus, score, reading);
  // 대표 제목은 점수에 맞는 그날의 결론을 앞에 두고, 띠마다 다른 생활 요령을 뒤에 붙인다.
  if (!isEnglish()) {
    const titles = TITLE[focus][plainBand(score)];
    copy.headline = `${titles[(cycle + tti) % titles.length].replaceAll('{U}', '날')} · ${copy.headline}`;
  }
  const E = T.element[(BR_EL[tti] + 4) % 5];
  return { tti, animal: a, score, band, rel, focus, detailContext: { theme, branch: e, stem: es, dayBranch: dp.b, cycle }, ...copy, behavior: reading.id, color: pick(E.color, key + 'c'), number: pick(E.number, key + 'n') };
}

// 일별 총점과 같은 요인을 상세 화면에 그대로 공개한다.
export function ttiDayDetails(tti, o) {
  const dp = dayPillar(o), mp = monthPillar(o);
  const rel = relKey(dp.b, tti), mrel = relKey(mp.b, tti);
  const e = elRel(BR_EL[tti], BR_EL[dp.b]), es = elRel(BR_EL[tti], STEM_EL[dp.s]);
  if (isEnglish()) return [
    { label: 'Today’s branch relationship', value: REL_W[rel] * 0.95, text: `${pillarLabel(dp)} day · ${term(rel)}. ${zodiacRelationText(rel)}` },
    { label: 'Today’s elements', value: ELEM_W[e] * 0.9 + ELEM_W[es] * 0.5, text: `${zodiacElementText(e, es)} This describes how the elements of the ${pillarLabel(dp)} day relate to ${animalName(tti)}.` },
    { label: 'This month’s background', value: REL_W[mrel] * 0.25, text: mrel === '없음' ? `The ${pillarLabel(mp)} month has no major combination or clash with ${animalName(tti)}, leaving the daily pattern more apparent.` : `The branch of the ${pillarLabel(mp)} month forms ${term(mrel).toLowerCase()} with ${animalName(tti)}. This is a background theme throughout the month.` },
  ];
  return [
    { label: '오늘의 지지 관계', value: REL_W[rel] * 0.95, text: `${pillarLabel(dp)}일 · 관계: ${rel}. ${zodiacRelationText(rel)}` },
    { label: '오늘의 오행', value: ELEM_W[e] * 0.9 + ELEM_W[es] * 0.5, text: `${zodiacElementText(e, es)} ${pillarLabel(dp)}일의 오행이 ${animalName(tti)}띠의 오행과 맺는 관계입니다.` },
    { label: '이번 달의 바탕', value: REL_W[mrel] * 0.25, text: mrel === '없음' ? `${pillarLabel(mp)}월은 ${animalName(tti)}띠와 특별한 합충이 없어 오늘 하루의 흐름이 그대로 드러납니다.` : `${pillarLabel(mp)}월의 지지와 ${animalName(tti)}띠의 관계는 ${mrel}입니다. 한 달 내내 은은하게 깔리는 기운입니다.` },
  ];
}

function monthFacts(annual,mp,adjustment) {
  const rel=relKey(mp.b,annual.tti), e=elRel(BR_EL[annual.tti],BR_EL[mp.b]);
  const score=clamp(Math.round(annual.score*0.35+(60+REL_W[rel]+ELEM_W[e])*0.65+adjustment),22,97);
  return {rel,e,score,focus:zodiacFocus(rel,e)};
}
const editions=new Map();
function zodiacEdition(y,annual,cohort) {
  if (!editions.has(y)) {
    if (editions.size>=3) editions.delete(editions.keys().next().value);
    const pillars=Array.from({length:12},(_,i)=>monthPillar({y,m:i+1,d:15}));
    const assign=(a,c,ledger)=>{
      const used=new Set();
      return pillars.map((mp,i)=>{
        const {rel,e,score,focus}=monthFacts(a,mp,c?COHORT_W[c.tg]:0);
        const basis={relation:factorTheme(rel)??(rel==='같음'?'peer':null),
          element:['peer','expression','wealth','duty','learning'][e],cohort:factorTheme(c?.tg)};
        return monthStory(focus,MONTH_TOPIC[focus][0],score,basis,used,ledger[i]);
      });
    };
    const shared=pillars.map(()=>new Set());
    const common=Array.from({length:12},(_,t)=>assign(ttiYear(t,y),null,shared));
    editions.set(y,{assign,common,groups:new Map()});
  }
  const {assign,common,groups}=editions.get(y);
  const t=annual.tti;
  if (!cohort) return common[t];
  if (!groups.has(t)) {
    const peers=common[t].map(text=>new Set([text]));
    groups.set(t,new Map(annual.cohorts.map(c=>[c.birthYear,assign(annual,c,peers)])));
  }
  return groups.get(t).get(cohort.birthYear);
}

export function ttiMonths(tti, y, birthYear = null) {
  const annual = ttiYear(tti, y);
  const cohort = birthYear === null ? null : annual.cohorts.find((c) => c.birthYear === birthYear);
  if (birthYear !== null && !cohort) throw new RangeError(tr('해당 띠의 출생 연도를 선택해 주세요.', 'Select a birth year that belongs to this zodiac sign.'));
  const edition = !isEnglish() && zodiacEdition(y,annual,cohort);
  const adjustment = cohort ? COHORT_W[cohort.tg] : 0;
  const seenFocus = new Set();
  const usedScenes = new Set();
  const usedPractices = new Set();
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1, mp = monthPillar({ y, m, d: 15 });
    const {rel,e,score,focus}=monthFacts(annual,mp,adjustment);
    const context = { cycle: y * 12 + m, offset: sceneOffset(tti, mp), identity: `zodiac-month|${birthYear ?? 'all'}` };
    let text;
    if (cohort?.age < 20) {
      text = youngMonthText(m, bandOf(score), cohort.age);
    } else if (!isEnglish()) {
      text = edition[i];
    } else if (!seenFocus.has(focus)) {
      text = zodiacReading({ rel, e, score, ...context }).text;
    } else {
      let action = readingAction(focus, score, context);
      for (let step = 1; usedScenes.has(action.id) && step < READING_ACTIONS[focus].length; step++) {
        action = readingAction(focus, score, { ...context, offset: context.offset + step });
      }
      usedScenes.add(action.id);
      const scene = action.id === 'money-receipt' && score < 60
        ? tr('기다리던 정산이 늦어지면 쓸 돈의 순서도 달라질 수 있어요.', 'If a payment is late, the order in which you cover expenses may change.')
        : action.text;
      text = `${tr(...MONTH_TOPIC[focus])} · ${scene} ${periodPractice(action.id, context.identity + '|' + context.cycle, usedPractices)}`;
    }
    seenFocus.add(focus);
    return { m, score, pillarText: pillarLabel(mp), rel, text };
  });
  if (!isEnglish()) {
    for (let i = 1; i < months.length; i++) {
      const from=months[i-1].rel,to=months[i].rel;
      if (cohort && from!==to) months[i].transition={from,to};
      if (!cohort && ['합','삼합'].includes(to) && ['충','형','파'].includes(from))
        months[i].text+=' 지난달보다 합의점을 찾기 쉬우니, 어긋났던 약속이 있다면 다시 맞춰 보세요.';
      if (!cohort && ['충','파'].includes(to) && ['합','삼합'].includes(from))
        months[i].text+=' 지난달보다 일정이 어긋나기 쉬우니, 동행이 있다면 출발 전에 시간을 다시 확인하세요.';
    }
  }
  return months;
}

export function ttiCompat(a, b, usedPractices) {
  const rel = relKey(a, b);
  const e = elRel(BR_EL[a], BR_EL[b]);
  const base = { '합': 90, '삼합': 86, '같음': 70, '없음': 72, '충': 46, '원진': 48, '형': 53, '해': 58, '파': 60 }[rel];
  const adj = [0, 3, -2, -2, 3][e];
  // 합충이 없는 경우에만 오행의 실제 방향으로 풀이 주제를 좁힌다.
  const neutral = e===0 ? ['social-roles','social-credit'] :
    e===1 || e===4 ? ['social-credit','social-request'] : ['social-boundary','social-reply'];
  const topic = { '충': 'social-agreement', '형': 'social-roles', '원진': 'social-reply', '해': 'social-boundary', '파': 'social-request' }[rel]
    || (rel === '없음' ? neutral : ['social-credit', 'social-roles', 'social-agreement']);
  const practice = periodPractice(topic, [Math.min(a, b), Math.max(a, b), rel].join('|'), usedPractices);
  const source = e === 3 || e === 4 ? b : a;
  const target = source === a ? b : a;
  const sign = n => tr(`${animalName(n)}띠의 ${elementName(BR_EL[n])}`, `${animalName(n)}’s ${elementName(BR_EL[n])}`);
  const basis = e === 0
    ? tr(`두 띠의 지지 오행은 모두 ${elementName(BR_EL[a])}입니다. 지지 관계의 기본 점수 ${base}점이 그대로 적용됩니다.`, `Both branches have the ${elementName(BR_EL[a])} element, so the base relationship score of ${base} is unchanged.`)
    : e === 1 || e === 4
      ? tr(`${sign(source)} 기운이 ${sign(target)} 기운을 북돋는 상생입니다. 기본 ${base}점에 ${adj}점을 더합니다.`, `${sign(source)} nourishes ${sign(target)}, adding ${adj} points to the base score of ${base}.`)
      : tr(`${sign(source)} 기운이 ${sign(target)} 기운을 누르는 상극입니다. 기본 ${base}점에서 ${-adj}점을 뺍니다.`, `${sign(source)} restrains ${sign(target)}, subtracting ${-adj} points from the base score of ${base}.`);
  const reading = fill(TT.compat[rel], { a: animalName(a), b: animalName(b) });
  return { a, b, rel, score: clamp(base + adj, 30, 97), text: reading + (isEnglish() ? ' ' + practice : ''), reading, basis, practice };
}
// 띠별로 잘 맞는 띠(육합·삼합)와 조심할 띠(충·원진·형)
export function ttiMatches(tti) {
  const good = [], bad = [];
  for (let t = 0; t < 12; t++) {
    if (t === tti) continue;
    const r = relKey(tti, t);
    if (r === '합' || r === '삼합') good.push({ tti: t, rel: r });
    if (r === '충' || r === '원진' || r === '형') bad.push({ tti: t, rel: r });
  }
  return { good, bad };
}
