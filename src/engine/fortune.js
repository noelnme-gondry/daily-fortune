import { personalSignal } from '../content/signal-readings.js';
import { yearDecision, fieldBalance, periodPair } from '../domain/field-balance.js';
import { annualGuidance, recoveryPlan } from '../domain/annual-guidance.js';
import { myodWeekText } from '../domain/myod-week.js';
import { readingVoice } from '../domain/reading-voice.js';
import { calendarMonthReading, monthPassage, publishedReading } from '../domain/published-reading.js';
import { laterMonths } from '../domain/life-stage.js';
import { isEnglish, tr } from '../i18n/runtime.js';
import { term, stemName, branchName, elementName, weekdayName } from '../i18n/terms.js';
// 기간 운세: 기간의 간지(일진·월운·세운·대운)가 원국과 맺는 관계를 7개 분야 점수와 해설로 바꾼다.
import T from '../content/text.js';
import {
  STEM_H, BR_H, EL_H, STEM_EL, BR_EL, BR_MAIN, STAGES, STAGE_W,
  fromUTC, DAY_MS, pick, fill, josa, clamp, hash, addDays, dow, daysIn, fmtDate, fmtShort,
  tenGod, stageOf, branchRels, stemHe, stemChung, pillarLabel, brHours,
} from './core.js';
import { dayPillar, monthPillar, solarTerms, JEOL, yearPillar, yearPillarOfDate, lunarText } from './calendar.js';
import { daeunAt } from './chart.js';
import { readingAction, readingCycle, readingHeadline, dayChangeText, weekRhythm } from '../domain/reading.js';
import { periodTrace } from '../domain/reading-decision.js';
import { periodPractice } from '../domain/period-practice.js';
import { practiceCalendar } from '../domain/practice-calendar.js';
import { bandOf } from '../domain/score-band.js';
import { calibration } from './calibration.js';
import { readingContext } from '../domain/reading-context.js';
import { locateEffects, periodFocus, yearRhythm, periodReading, plainReading, plainText } from '../domain/plain-reading.js';
import { weekPrefix } from '../content/plain-reading.js';
import { personalPractices, dailyOverview, dailyReading } from '../domain/daily-reading.js';

export const CATS = ['career', 'money', 'love', 'move', 'health', 'social', 'study'];
const CAT_W = [1, 1, 1, 0.6, 0.9, 0.8, 0.6];
//            직장  금전  연애  이동  건강  대인  학업
const TG_EFF = {
  '비견': [0, -1, -0.5, 0, 1, 1.5, 0],
  '겁재': [-0.5, -2, -1, 0.5, 0.5, 0.5, 0],
  '식신': [1, 1.5, 1, 0, 1.5, 1, 0.5],
  '상관': [-1, 1, 1, 0.5, -0.5, -1, 0.5],
  '편재': [0.5, 2, 0.5, 1.5, 0, 1, -1],
  '정재': [0.5, 2, 0.5, -0.5, 0, 0.5, -0.5],
  '편관': [0.5, -0.5, -0.5, 0.5, -1.5, -0.5, 0],
  '정관': [2, 0.5, 0, -0.5, 0, 1, 0.5],
  '편인': [0, -1, -0.5, 1, 0, -0.5, 1.5],
  '정인': [1, 0, 0, -0.5, 1, 0.5, 2],
};
const LOVE_ADJ = {
  M: { '편재': 1, '정재': 1.2, '비견': -0.5, '겁재': -0.6 },
  F: { '편관': 2, '정관': 1.6, '상관': -1.2, '식신': -0.2 },
};
const POS_KO = { year: '년지', month: '월지', day: '일지', hour: '시지' };
const REL_EFF = {
  day: { '합': { love: 2, social: 1, health: 0.5 }, '삼합': { love: 1, social: 1 },
    '충': { love: -1.5, move: 2, health: -1.5, career: -0.5, money: -0.5 }, '형': { health: -1.5, social: -1, love: -1, study: -0.5 },
    '원진': { love: -1.5, social: -1 }, '해': { social: -0.5, love: -0.6 }, '파': { social: -0.5, money: -0.6 } },
  month: { '합': { career: 1.5, social: 0.5, money: 0.5 }, '삼합': { career: 0.8 }, '충': { career: -1, move: 1.5, social: -0.5 },
    '형': { career: -1, health: -0.5, study: -0.5 }, '원진': { career: -0.5, social: -0.5 }, '해': { career: -0.3 }, '파': { career: -0.5 } },
  year: { '합': { social: 0.6, money: 0.3 }, '삼합': { social: 0.3 }, '충': { move: 1.5, health: -0.5, social: -0.5, money: -0.4 },
    '형': { health: -0.5 }, '원진': { social: -0.3 } },
  hour: { '합': { social: 0.4, love: 0.3 }, '충': { move: 0.6, health: -0.4 }, '형': { health: -0.3 } },
};
// 분야 점수는 분야마다 평균과 폭이 다르다. 하나로 맞추면 사주와 상관없이 건강은 낮고 이동은 높게 나온다.
// 종합 점수의 [평균, 폭]은 무작위 원국 300개 × 기간 표본으로 맞췄다.
const OVERALL = { day: [1.03, 3.7], week: [1.12, 2.2], ym: [1.18, 4.3], year: [1.28, 4.7], daeun: [1.26, 6.0] };

/* ── 기둥 평가 ───────────────────────────── */
export function evalPillar(c, p) {
  const acc = CATS.map(() => new Map());
  const add = (ci, key, v) => { if (!v || ci < 0) return; acc[ci].set(key, (acc[ci].get(key) || 0) + v); };
  const favS = c.fav[STEM_EL[p.s]], favB = c.fav[BR_EL[p.b]];
  const L = favS + 1.3 * favB;
  CATS.forEach((_, i) => add(i, '오행', 0.4 * L));
  const st = stageOf(c.dm, p.b);
  const stw = STAGE_W[STAGES.indexOf(st)];
  CATS.forEach((cat, i) => add(i, '운성', (cat === 'health' ? 0.55 : 0.2) * stw));
  const tgS = tenGod(c.dm, p.s), tgB = tenGod(c.dm, BR_MAIN[p.b]);
  [[tgS, 0.8, favS], [tgB, 1.0, favB]].forEach(([tg, w, f]) => {
    CATS.forEach((cat, i) => {
      let e = TG_EFF[tg][i];
      if (cat === 'love') e += LOVE_ADJ[c.gender][tg] || 0;
      if (e) add(i, tg, w * (e + 0.35 * f));
    });
  });
  for (const pos of c.positions) {
    for (const r of branchRels(p.b, c.pillars[pos].b)) {
      const eff = REL_EFF[pos][r];
      if (eff) for (const cat in eff) add(CATS.indexOf(cat), POS_KO[pos] + r, eff[cat]);
    }
  }
  if (stemHe(p.s, c.dm)) { add(2, '간합', 1.5); add(5, '간합', 1); add(0, '간합', 0.3); }
  if (stemChung(p.s, c.dm)) { add(4, '간충', -1); add(5, '간충', -1); add(0, '간충', -0.5); add(3, '간충', 0.5); }
  if (c.ss.dohwa.has(p.b)) { add(2, '도화', 2); add(5, '도화', 0.5); }
  if (c.ss.yeokma.has(p.b)) { add(3, '역마', 3); add(0, '역마', 0.5); add(1, '역마', 0.3); }
  if (c.ss.hwagae.has(p.b)) { add(6, '화개', 1); add(5, '화개', -0.5); }
  if (c.ss.gwiin.has(p.b)) { CATS.forEach((_, i) => add(i, '귀인', 0.5)); add(5, '귀인', 1); add(0, '귀인', 0.6); }
  if (c.ss.hongran.has(p.b)) add(2, '홍란', 1.5);
  if (c.ss.munchang === p.b) { add(6, '문창', 2); add(0, '문창', 0.4); }
  if (c.ss.yangin === p.b) { add(4, '양인', -1); add(1, '양인', -0.5); add(0, '양인', 0.4); }
  // 오행 요인이 어느 오행에서 왔는지: 풀이 문장에 '나를 돕는 물(水) 기운'처럼 이름을 붙인다.
  const elW = [0, 0, 0, 0, 0];
  elW[STEM_EL[p.s]] += favS; elW[BR_EL[p.b]] += 1.3 * favB;
  return { acc, L, elW, stage: st, tgS, tgB, p };
}

export function combine(parts) {
  const acc = CATS.map(() => new Map());
  let L = 0;
  const elW = [0, 0, 0, 0, 0];
  for (const [ev, w] of parts) {
    ev.acc.forEach((m, i) => m.forEach((v, k) => acc[i].set(k, (acc[i].get(k) || 0) + v * w)));
    L += ev.L * w;
    ev.elW?.forEach((v, e) => { elW[e] += v * w; });
  }
  return { acc, L, elW };
}

const sumMap = (m) => { let s = 0; m.forEach((v) => { s += v; }); return s; };
export const PERIOD_SCORE_LIMITS = Object.freeze([8, 99]);
const scoreOf = (raw, [mean, width]) => clamp(Math.round(60 + 40 * Math.tanh((raw - mean) / width)), ...PERIOD_SCORE_LIMITS);
export function scoresOf(comb, kind) {
  const raws = comb.acc.map(sumMap);
  const cats = raws.map((r, i) => scoreOf(r, calibration[kind][i]));
  const wsum = CAT_W.reduce((a, b) => a + b, 0);
  const overallRaw = raws.reduce((s, r, i) => s + r * CAT_W[i], 0) / wsum * 1.35;
  return { raws, cats, overall: scoreOf(overallRaw, OVERALL[kind]) };
}
export { bandOf };


/* ── 문장 ───────────────────────────── */
function factorText(c, cat, k, sign) {
  const tbl = T.cat[cat].factor[k + c.gender] || T.cat[cat].factor[k] || T.generic[k];
  return tbl ? (tbl[sign > 0 ? 0 : 1] || '') : '';
}
const isGeneric = (c, cat, k) => !T.cat[cat].factor[k] && !T.cat[cat].factor[k + c.gender];
function topFactors(c, cat, m) {
  const list = [...m.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const find = (sign, generic) => list.find(([k, v]) => v * sign > 0.25 && isGeneric(c, cat, k) === generic && factorText(c, cat, k, sign));
  const pos = find(1, false), neg = find(-1, false);
  return { pos, neg, posG: pos ? null : find(1, true), negG: neg ? null : find(-1, true) };
}
// 한국어 풀이의 기간 이름: '1월은'·'이번 달은' → 달, '내년에는'·'2027년에는' → 해
const unitOf = P => /월은$|달은$/.test(P) ? '달' : /년에는$|내년|올해/.test(P) ? '해' : /주는$/.test(P) ? '한 주' : '날';
// 점수대에 맞는 요인을 먼저: 좋은 점수는 도운 요인, 낮은 점수는 부담된 요인. 반대쪽은 크게 작용할 때만 덧붙인다.
function plainFactors(factors, score) {
  const { pos, neg, posG, negG } = factors;
  const help = pos || posG, burden = neg || negG;
  // 45~59점은 도움과 부담이 섞인 구간이다. 뚜렷하게 더 큰 쪽을 먼저 말한다.
  const mixed = score >= 45 && score < 60 && help && burden;
  const main = score >= 60 ? help
    : mixed ? (help[1] > Math.abs(burden[1]) + 0.25 ? help : burden)
      : burden || (score >= 45 ? help : null);
  const other = main && main[1] > 0 ? neg : pos;
  // 반대쪽이 크거나, 섞인 구간에서 크기가 비슷하면 둘 다 말한다.
  const close = other && main && Math.abs(other[1]) > Math.abs(main[1]) - (mixed ? 0.25 : 0);
  return { main, counter: other && (Math.abs(other[1]) > 0.6 || close) ? other : null };
}
// Secondary support must come from the same calculation, with the same
// sign. Never replace a selected counterweight to make two texts different.
function withSupport(selected, weights) {
  const { main, counter } = selected;
  if (!main || counter) return selected;
  let support;
  for (const [id, value] of weights) {
    if (id === main[0] || main[1] * value <= 0 || Math.abs(value) <= 0.25) continue;
    if (!support || Math.abs(value) > Math.abs(support[1])) support = [id, value];
  }
  return { ...selected, support };
}
export function catText(c, cat, m, score, P, key, used, elW, rhythm, timeline) {
  if (!isEnglish()) {
    const factors = withSupport(plainFactors(topFactors(c, cat, m), score), m);
    const unit = unitOf(P);
    const seed = unit === '해' ? hash(JSON.stringify([cat,score,factors,rhythm])) : hash(key + cat);
    const reading = periodReading(cat, score, { ...factors, unit, seed, actionSeed: hash(cat + '|action|' + key), elW, rhythm, timeline });
    if (unit !== '해') return plainText(reading);
    // 최고점 한 달을 연간 내내 권하지 않는다. 연중 반대 근거가 있으면 그 제약이 우선이다.
    // 한 해 동안 실제로 높은 달이 이어지거나 두 분야가 함께 작용하는 경우는
    // 그 비교에 맞는 조언을 쓴다. 그 외에는 원국과 세운에 대응하는 과제를 읽는다.
    // 한 달의 호조가 연간 판단을 덮지 않게 한다. 두 날짜를 실제로
    // 비교해 불리한 조건을 피할 때만 월별 실행 순서가 우선이다.
    const personal=annualGuidance(cat,score,{...factors,natal:c.groupW,scores:timeline?.scores});
    const turn=timeline?.turn;
    const plan=turn && recoveryPlan(cat,turn,c.groupW,timeline.scores);
    if (plan) {
      return [reading.conclusion,reading.reason,plan.reason,plan.action].filter(Boolean).join(' ');
    }
    const action=timeline?.reschedule ? timeline.action : personal || timeline?.action;
    return [reading.conclusion, reading.reason, action].filter(Boolean).join(' ');
  }
  const band = bandOf(score);
  const C = T.cat[cat];
  // 보조 문장(다만/그래도)은 같은 요인이 한 리포트 안에서 두 번까지만 나오게 한다
  const fresh = (f) => { if (!f || !used) return f; const n = used.get(f[0]) || 0; if (n >= 2) return null; used.set(f[0], n + 1); return f; };
  const { pos, neg, posG, negG } = topFactors(c, cat, m);
  const parts = [fill(pick(C.lead[band], key + cat + 'L'), { P })];
  if (band === 'high' || band === 'good') {
    const main = pos || posG;
    if (main) parts.push(factorText(c, cat, main[0], 1));
    if (neg && neg[1] < -0.6 && fresh(neg)) parts.push(tr('다만 ', 'However, ') + factorText(c, cat, neg[0], -1));
  } else {
    const main = neg || negG;
    if (main) parts.push(factorText(c, cat, main[0], -1));
    if (pos && pos[1] > 0.6 && fresh(pos)) parts.push(tr('그래도 ', 'Even so, ') + factorText(c, cat, pos[0], 1));
  }
  const factor = leadingFactor({ pos, posG, neg, negG }, score)?.[0];
  const topic = readingAction(cat, score, { factor, identity: key }).id;
  let adv = periodPractice(topic, key);
  if (cat === 'health' && (band === 'low' || band === 'mid')) adv += tr(' 이 점수로 건강 상태나 질환을 판단할 수는 없습니다.', ' This score does not assess health or illness.');
  parts.push(adv);
  return parts.join(' ');
}
function favSentence(c, L) {
  const row = T.fav.find(([th]) => L >= th);
  return fill(row[1], { yong: `${elementName(c.roles.yong)}(${EL_H[c.roles.yong]})`, gi: `${elementName(c.roles.gi)}(${EL_H[c.roles.gi]})` });
}
function strongestSpecial(comb) {
  const tot = new Map();
  comb.acc.forEach((m) => m.forEach((v, k) => { if (T.relSummary[k]) tot.set(k, (tot.get(k) || 0) + Math.abs(v)); }));
  let best = null;
  tot.forEach((v, k) => { if (!best || v > best[1]) best = [k, v]; });
  return best && best[1] > 0.4 ? T.relSummary[best[0]] : '';
}
export function headline(sc, unit) {
  const idx = sc.cats.map((s, i) => [s, i]);
  if (sc.overall >= 58) {
    const top = idx.slice().sort((a, b) => b[0] - a[0])[0][1];
    return tr(`${T.headTop[CATS[top]]} ${unit}`, `${unit}: ${T.headTop[CATS[top]]}`);
  }
  const low = idx.slice().sort((a, b) => a[0] - b[0])[0][1];
  return tr(`${T.headLow[CATS[low]]} ${unit}`, `${unit}: ${T.headLow[CATS[low]]}`);
}
const LUCKY_BR = [[3], [5, 6], [4, 7, 10], [8, 9], [11]];
function lucky(c, key) {
  const el = pick([0, 0, 1], key + 'lucky') ? c.roles.hee : c.roles.yong;
  const E = T.element[el];
  const b = pick(LUCKY_BR[el], key + 'lt');
  return { el, color: pick(E.color, key + 'lc'), number: pick(E.number, key + 'ln'), dir: E.dir, time: tr(`${branchName(b)}시 ${brHours(b)}`, `${branchName(b)} hour ${brHours(b)}`) };
}
function leadingFactor(factors, score) {
  const { pos, neg, posG, negG } = factors;
  return plainFactors(factors, score).main || pos || posG || neg || negG;
}

const chartCalendars = new WeakMap();
function dailyPractices(chart, date) {
  if (!chartCalendars.has(chart)) chartCalendars.set(chart, practiceCalendar(cycle => {
    const { dEv, comb } = dayComb(chart, fromUTC(cycle * DAY_MS));
    const scores = scoresOf(comb, 'day');
    return CATS.map((cat, i) => {
      const factor = leadingFactor(topFactors(chart, cat, dEv.acc[i]), scores.cats[i])?.[0];
      const topic = readingAction(cat, scores.cats[i], { factor, cycle, identity: chart.key }).id;
      return personalPractices(cat, factor, topic, cycle, chart.key);
    });
  }));
  return chartCalendars.get(chart)(readingCycle(date));
}

function periodContrast(key,series) {
  const fields=series.map(row=>CATS.map((key,i)=>({key,name:T.catName[key],score:row[i]})));
  return periodPair(key,series.map(row=>row[CATS.indexOf(key)]),fields);
}

function pairFrom({pair,field,scores,fields},from) {
  if (!from) return pair;
  const next=periodPair(field,scores.slice(from),fields.slice(from).map(row=>CATS.map((key,i)=>({key,name:T.catName[key],score:row[i]}))));
  return next && {...next,i:next.i+from,later:next.later==null?null:next.later+from};
}

function buildReport(c, comb, kind, ctx) {
  const sc = scoresOf(comb, kind === 'month' ? 'ym' : kind);
  const key = c.key + '|' + ctx.key;
  const used = new Map();
  const usedReasons = new Set();
  const shortPeriod = kind === 'day' || kind === 'week';
  const cats = CATS.map((cat, i) => {
    const base = { key: cat, name: T.catName[cat], score: sc.cats[i] };
    if (ctx.published && kind === 'month' && !isEnglish()) {
      const timeline = ctx.timeline(i);
      const factors = withSupport(plainFactors(topFactors(c,cat,comb.acc[i]),base.score),comb.acc[i]);
      let trace;
      const reading = periodReading(cat,base.score,{...factors,unit:'달',seed:hash(key+cat),
        elW:comb.elW,timeline:{...timeline,trace:ctx.trace && (data => { trace = data; })}});
      const pair=timeline.pair;
      if (pair?.later!=null) {
        const {peer,i,later}=pair;
        // 최고점에 무리할 이유와 두 조건을 함께 만족하는 실행일을 나눈다.
        // 달마다 숫자만 다른 점수 상승 문장을 독립 조언으로 되풀이하지 않는다.
        reading.reason+=' '+(i+1)+'일은 '+base.name+' '+timeline.scores[i]+'점이지만 '+peer.name+'은 '+peer.score+'점입니다.';
        if (!timeline.recentConflicts.includes(peer.key)) reading.reason+=' '+pair.reading;
        const better=timeline.fields[later][CATS.indexOf(peer.key)];
        reading.action=(later+1)+'일('+base.name+' '+timeline.scores[later]+'점, '+peer.name+' '+better+'점) — '+reading.action;
      }
      const {text, dates} = calendarMonthReading(timeline.scores,reading,timeline.from);
      if (trace) ctx.trace({...trace,text,action:readingVoice(reading.action)});
      return {...base,text,dates};
    }
    if (!shortPeriod) return { ...base, text: catText(c, cat, comb.acc[i], sc.cats[i], ctx.P, key, used, comb.elW, !isEnglish() && ctx.rhythm?.(i, cat), !isEnglish() && ctx.timeline?.(i)) };
    if (!isEnglish()) {
      // 날짜 순번은 결론의 표현에만 적용한다.
      const factors = plainFactors(topFactors(c, cat, ctx.dayFactors?.[i] || comb.acc[i]), sc.cats[i]);
      // B 주간은 다른 분야에 같은 근거가 있어도 이 분야의 풀이에서 지우지 않는다.
      const seed = (ctx.cycle ?? 0) + hash(c.key + '|' + cat);
      const plain = plainReading(cat, sc.cats[i], {
        ...factors, unit: kind === 'day' ? '날' : '한 주', seed,
        elW: ctx.dayEl || comb.elW, used: ctx.formatWeek || ctx.published ? undefined : usedReasons,
      });
      if (kind === 'day') {
        // 기본 보기에도 같은 날의 실제 작용만 쓴다. 반대 근거가 있으면 보조 근거로 바꾸지 않는다.
        const { main, counter, support } = withSupport(factors, ctx.dayFactors[i]);
        const evidence = [main, counter, support].filter(Boolean).map(([id, value]) => ({ id, value }));
        const copy = publishedReading({ key: cat, score: sc.cats[i], evidence });
        plain.action = [copy.reason, copy.scene, copy.action].filter(Boolean).join(' ');
        const change = dayChangeText(sc.cats[i], ctx.previous.cats[i]);
        const reading = { outlook: plain.conclusion, reason: plain.reason, action: plain.action, change, text: [plainText(plain), change].join(' ') };
        return { ...base, focus: plain.title, reading, text: reading.text };
      }
      const rhythm = weekRhythm(ctx.days, i);
      if (ctx.published || ctx.formatWeek) {
        const timeline = ctx.timeline(i);
        const context = readingContext(cat,sc.cats[i],factors,timeline);
        context.previous=timeline.previous;
        plain.context = context;
        plain.reason = locateEffects(plain.reason,[factors.main,factors.counter],{...timeline,context});
        periodFocus(plain,cat,'한 주',context);
        if (ctx.trace) plain.diagnostic=()=>periodTrace(context,timeline,context.renderedAction??plain.action);
      }
      if (ctx.published) {
        plain.context.pair=pairFrom({pair:periodContrast(cat,ctx.days.map(d=>d.cats)),field:cat,scores:ctx.days.map(d=>d.cats[i]),fields:ctx.days.map(d=>d.cats)},plain.context.from);
        const {headline} = publishedReading({...base,evidence:[]},'week');
        const {text:body,dates} = myodWeekText(plain,rhythm,cat,true);
        const text = readingVoice(body);
        const action = readingVoice(plain.context.renderedAction ?? plain.action);
        ctx.trace?.({...plain.diagnostic(),text,action});
        return {...base,focus:headline,text,dates};
      }
      const text = ctx.formatWeek?.(plain, rhythm, cat) ?? [rhythm.text, plainText(plain)].join(' ');
      if (plain.diagnostic) ctx.trace({...plain.diagnostic(),text});
      return { ...base, focus: plain.context?.intent ? plain.title : weekPrefix(plain.band, rhythm.kind) + plain.title, text };
    }
    // 일간 해설은 매일 달라지는 일진의 요인을 먼저 읽는다. 월·년 배경에 가려지지 않게 한다.
    const factors = topFactors(c, cat, ctx.dayFactors?.[i] || comb.acc[i]);
    const { pos, neg } = factors;
    const main = leadingFactor(factors, sc.cats[i]);
    const practice = ctx.practices?.[i];
    const action = readingAction(cat, sc.cats[i], { factor: main?.[0], cycle: ctx.cycle, identity: c.key, topic: practice?.[3] });
    const basis = [];
    if (main) basis.push((ctx.dayFactors ? tr('일진 해석에서 ', 'In the day pillar: ') : '') + factorText(c, cat, main[0], main[1]));
    const counter = main?.[1] > 0 ? neg : pos;
    if (counter && Math.abs(counter[1]) > 0.6 && (used.get(counter[0]) || 0) < 2) {
      basis.push(tr('함께 살필 점은 다음과 같습니다. ', 'Also consider: ') + factorText(c, cat, counter[0], counter[1]));
      used.set(counter[0], (used.get(counter[0]) || 0) + 1);
    }
    if (kind === 'day') {
      const reading = dailyReading(cat, bandOf(sc.cats[i]), {
        main, counter: basis.length > 1 ? counter : null, action: tr(practice[0], practice[1]), basis: basis.join(' '),
        cycle: ctx.cycle, identity: c.key, change: dayChangeText(sc.cats[i], ctx.previous.cats[i]),
      });
      return { ...base, focus: action.headline, actionId: action.id, reading: { ...reading, behavior: practice[2] }, text: reading.text };
    }
    const parts = [weekRhythm(ctx.days, i).text, periodPractice(action.id, key), ...basis];
    return { ...base, focus: action.headline, actionId: action.id, text: parts.join(' ') };
  });
  const ranked = cats.slice().sort((a, b) => b.score - a.score);
  const lines = [];
  if (ctx.intro) lines.push(ctx.intro);
  if (!shortPeriod) {
    lines.push(favSentence(c, comb.L));
    const sp = strongestSpecial(comb);
    if (sp) lines.push(sp);
  }
  const top = ranked[0], low = ranked[ranked.length - 1];
  lines.push(tr(`${top.name}(${top.score}점)이 가장 돋보이고, ${josa(`${low.name}(${low.score}점)`, '은/는')} 한 번 더 살피는 편이 좋습니다.`, `${top.name} (${top.score}) stands out most, while ${low.name} (${low.score}) deserves extra attention.`));
  let focus = sc.overall >= 58 ? top : low;
  if (shortPeriod && !isEnglish()) {
    // 한국어 일간·주간 제목: 점수 차이가 8점 이내인 상위(또는 하위) 세 분야까지 날짜에 따라 번갈아 내세운다.
    const side = sc.overall >= 58 ? ranked : ranked.slice().reverse();
    const close = side.slice(0, 3).filter(cat => Math.abs(cat.score - side[0].score) <= 8);
    focus = close[(ctx.cycle ?? 0) % close.length];
  }
  const title = shortPeriod
    ? ctx.days && isEnglish() ? readingHeadline(focus.focus, weekRhythm(ctx.days).kind) : focus.focus
    : headline(sc, ctx.unit);
  const overall = { score: sc.overall, headline: title, text: lines.join(' ') };
  if (!isEnglish() && kind === 'day') {
    overall.outlook = [focus.reading.outlook, focus.reading.reason].filter(Boolean).join(' ');
    if (ctx.which === 'tomorrow') {
      const previous = ctx.previous.cats[CATS.indexOf(focus.key)];
      const difference = focus.score - previous;
      const opening = difference >= 8 ? `내일 ${josa(focus.name, '은/는')} 오늘보다 좋아집니다.` : difference <= -8 ? `내일 ${josa(focus.name, '은/는')} 오늘보다 조심해야 합니다.` : '';
      overall.outlook = [opening, focus.reading.outlook, focus.reading.reason].filter(Boolean).join(' ');
    }
  }
  else if (!isEnglish() && kind === 'week') {
    // 주간: 한 주의 요일 흐름을 먼저 말하고, 대표 분야의 결론을 잇는다.
    const flow = { rising: '주초보다 주말로 갈수록 기운이 좋아집니다.', falling: '주말보다 주초에 기운이 좋습니다.', steady: '요일마다 기운의 차이가 크지 않습니다.' }[weekRhythm(ctx.days).kind] || '';
    overall.outlook = [flow, focus.text.split(/(?<=[.!?])\s+/).find(line => /한 주입니다\.$/.test(line))].filter(Boolean).join(' ');
  }
  else if (!isEnglish()) overall.outlook = focus.text.split(/(?<=[.!?])\s+/).find(line => /입니다\.$/.test(line) && !/점수가 높습니다|최고점/.test(line)) || focus.text.split(/(?<=[.!?])\s+/)[0];
  else if (kind === 'day') overall.outlook = `${dailyOverview(bandOf(sc.overall))} ${lines.at(-1)}`;
  return {
    kind, key: ctx.key, label: ctx.label,
    overall, focusKey: focus.key,
    cats, lucky: lucky(c, key),
  };
}
function introFor(c, ev, first) {
  const dmName = `${stemName(c.dm)}${tr('', ' ')}${elementName(STEM_EL[c.dm])}`;
  const s = `${stemName(ev.p.s)}(${STEM_H[ev.p.s]})`, b = `${branchName(ev.p.b)}(${BR_H[ev.p.b]})`;
  if (isEnglish()) {
    const relation = ev.tgS === ev.tgB
      ? `The stem ${s} and branch ${b} both represent ${term(ev.tgB)}.`
      : `The stem ${s} represents ${term(ev.tgS)}, and the branch ${b} represents ${term(ev.tgB)}.`;
    return `${first} Your Day Master is ${dmName}. ${relation} ${term(ev.tgB)} symbolizes ${T.tgMeaning[ev.tgB]}.`;
  }
  const tg = ev.tgS === ev.tgB
    ? `천간 ${josa(s, '과/와')} 지지 ${b} 모두 ${josa(ev.tgB, '이/가')} 됩니다.`
    : `천간 ${josa(s, '은/는')} ${ev.tgS}, 지지 ${josa(b, '은/는')} ${josa(ev.tgB, '이/가')} 됩니다.`;
  return `${first} ${dmName} 일간인 당신에게 ${tg} ${josa(ev.tgB, '은/는')} ${T.tgMeaning[ev.tgB]}입니다.`;
}

/* ── 기간별 운세 ───────────────────────────── */
// 하루 점수: 오늘 일진 50% · 전날 일진 20% · 월운 20% · 세운 10%.
// 전날 기운을 조금 이어받아 날마다 점수가 크게 출렁이지 않게 한다(하루 변동 중앙값 약 23% 감소).
export const DAY_WEIGHTS = Object.freeze({ day: 0.5, previousDay: 0.2, month: 0.2, year: 0.1 });
function dayComb(c, o) {
  const dEv = evalPillar(c, dayPillar(o));
  const background = {
    previousDay: evalPillar(c, dayPillar(addDays(o, -1))),
    month: evalPillar(c, monthPillar(o)),
    year: evalPillar(c, yearPillarOfDate(o)),
  };
  const parts = Object.entries(background).map(([source, ev]) => [ev, DAY_WEIGHTS[source]]);
  return { dEv, background, comb: combine([[dEv, DAY_WEIGHTS.day], ...parts]) };
}
// 운세책의 날짜 고르기: 문장 없이 한 해의 하루 점수만 계산한다. day()와 같은 점수다.
export function yearDays(c, y) {
  const rows = [];
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= daysIn(y, m); d++) {
    const date = { y, m, d }, scores = scoresOf(dayComb(c, date).comb, 'day');
    rows.push({ m, d, dow: dow(date), score: scores.overall, cats: Object.fromEntries(CATS.map((key, i) => [key, scores.cats[i]])) });
  }
  return rows;
}
// 일간 문구 달력을 재구성할 때 전체 리포트나 영문 행동 달력을 재귀적으로 만들지 않는다.
export function dayReadingFactors(c, date, diagnostic=false) {
  const { dEv, comb, background } = dayComb(c, date);
  const scores = scoresOf(comb, 'day').cats;
  return CATS.map((key, i) => ({
    key, score: scores[i], elW: dEv.elW,
    stage: dEv.stage,
    ...(diagnostic ? {drivers:[...dEv.acc[i]].map(([id,value])=>({id,value}))} : {}),
    background: Object.entries(background).flatMap(([source, ev]) =>
      [...ev.acc[i]].filter(([,v]) => Math.abs(v) > 0.25)
        .map(([id,value]) => ({ source, id, value, elements: ev.elW })),
    ).sort((a,b) => Math.abs(b.value) * DAY_WEIGHTS[b.source] - Math.abs(a.value) * DAY_WEIGHTS[a.source]),
    ...withSupport(plainFactors(topFactors(c, key, dEv.acc[i]), scores[i]), dEv.acc[i]),
  }));
}

export function day(c, o, which = 'today') {
  const { dEv, comb } = dayComb(c, o);
  const previous = scoresOf(dayComb(c, addDays(o, -1)).comb, 'day');
  const word = which === 'dated' ? fmtDate(o) : which === 'tomorrow' ? tr('내일', 'Tomorrow') : tr('오늘', 'Today');
  const r = buildReport(c, comb, 'day', {
    key: `d${o.y}-${o.m}-${o.d}`, P: tr(`${word}은`, word), unit: tr('날', 'Day'), label: fmtDate(o),
    which, cycle: readingCycle(o), practices: dailyPractices(c, o), dayFactors: dEv.acc, dayEl: dEv.elW, previous,
    intro: introFor(c, dEv, tr(`${word}은 ${pillarLabel(dEv.p)}일입니다.`, `${word} is a ${pillarLabel(dEv.p)} day.`)),
  });
  r.date = o; r.pillar = dEv.p; r.pillarText = tr(`${pillarLabel(dEv.p)}일`, `${pillarLabel(dEv.p)} day`); r.lunar = lunarText(o);
  return r;
}
function weekEvidence(c,start) {
  const days = [];
  const parts = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(start, i);
    const { dEv, comb } = dayComb(c, d);
    const sc = scoresOf(comb, 'day');
    days.push({ date: d, label: weekdayName(dow(d)), short: fmtShort(d), pillar: dEv.p, pillarText: pillarLabel(dEv.p), score: sc.overall, cats: sc.cats });
    parts.push([comb, 1 / 7]);
  }
  const comb = combine(parts);
  return {days,parts,comb};
}
const recentWeeks = new WeakMap();
function priorWeek(c,start) {
  if (!recentWeeks.has(c)) recentWeeks.set(c,new Map());
  const cache=recentWeeks.get(c);
  const key=readingCycle(start,'week');
  if (cache.has(key)) return cache.get(key);
  const {days,parts,comb}=weekEvidence(c,start);
  const scores=scoresOf(comb,'week').cats;
  const facts=CATS.map((cat,i)=>readingContext(cat,scores[i],plainFactors(topFactors(c,cat,comb.acc[i]),scores[i]),
    {natal:c.groupW,scores:days.map(d=>d.cats[i]),rows:parts.map(([ev])=>['',ev.acc[i]])}));
  if (cache.size>=14) cache.delete(cache.keys().next().value);
  cache.set(key,facts);
  return facts;
}
export function week(c,o,{formatWeek,trace,published=false,today}={}) {
  const start = addDays(o, -((dow(o) + 6) % 7));
  const {days,parts,comb}=weekEvidence(c,start);
  // 주중에 보면 이미 지난 요일은 권하지 않는다.
  const from = published && !isEnglish() && today ? Math.max(0,days.findIndex(({date})=>date.y===today.y && date.m===today.m && date.d===today.d)) : 0;
  const prior=[];
  if ((published || formatWeek) && !isEnglish()) for (let i=1;i<=12;i++) {
    const previous=addDays(start,-7*i);
    if (previous.y<1900) break;
    prior.push(priorWeek(c,previous));
  }
  const end = addDays(start, 6);
  const r = buildReport(c, comb, 'week', {
    key: `w${start.y}-${start.m}-${start.d}`, P: tr('이번 주는', 'This week'), unit: tr('한 주', 'Week'), label: `${fmtShort(start)} ~ ${fmtShort(end)}`,
    timeline: i=>({ from,natal:c.groupW,field:CATS[i], previous:prior.map(row=>row[i]), scores:days.map(day=>day.cats[i]), rows:parts.map(([ev],j)=>[days[j].label+'요일',ev.acc[i]]) }),
    cycle: readingCycle(start, 'week'), days, intro: weekRhythm(days).text, formatWeek, trace, published,
  });
  r.start = start; r.days = days;
  r.bestByCat = CATS.map((cat, i) => { const b = days.slice().sort((x, y) => y.cats[i] - x.cats[i])[0]; return { cat, name: T.catName[cat], day: b.label, short: b.short }; });
  return r;
}
// Reconstruct prior forecasts from the same chart, not page visits. Cache
// only calculated inputs for comparisons. Never return the cached days.
const observations = new WeakMap();
function monthEvidence(c,y,m) {
  if (!observations.has(c)) observations.set(c,new Map());
  const recent=observations.get(c);
  const key=y*12+m;
  if (recent.has(key)) return recent.get(key);
  const mp = monthPillar({ y, m, d: 15 });
  const mEv = evalPillar(c, mp);
  const n = daysIn(y, m);
  const days = [];
  const dParts = [], fieldScores = [];
  for (let d = 1; d <= n; d++) {
    const o = { y, m, d };
    const { dEv, comb } = dayComb(c, o);
    const scores = scoresOf(comb, 'day');
    fieldScores.push(scores.cats);
    days.push({ date: o, pillar: dEv.p, score: scores.overall, dow: dow(o) });
    dParts.push([dEv, 1 / n]);
  }
  // 월 점수는 연간표·운세책·강화판과 같은 값이다. 일진은 이달 안의 변화로만 읽는다.
  const comb = monthComb(c, y, m).comb;
  const scores=scoresOf(comb,'ym').cats;
  const facts=CATS.map((cat,i)=>{
    const factors=withSupport(plainFactors(topFactors(c,cat,comb.acc[i]),scores[i]),comb.acc[i]);
    const timeline={natal:c.groupW,fields:fieldScores,field:cat,month:mEv.acc[i],scores:fieldScores.map(s=>s[i]),rows:dParts.map(([ev],j)=>[(j+1)+'일',ev.acc[i]])};
    timeline.pair=periodContrast(cat,fieldScores);
    return {timeline,context:readingContext(cat,scores[i],factors,timeline)};
  });
  const data={mp,mEv,comb,days,facts};
  if (recent.size>=11) recent.delete(recent.keys().next().value);
  recent.set(key,data);
  return data;
}
// today를 주면 이미 지난 날은 권하지 않는다. 점수와 결론은 한 달 내내 같다.
export function month(c,y,m,{trace, published=false, today}={}) {
  const from = !isEnglish() && today && today.y===y && today.m===m ? today.d-1 : 0;
  const {mp,mEv,comb,days:raw,facts}=monthEvidence(c,y,m);
  const days=raw.map(row=>({...row,date:{...row.date},pillar:{...row.pillar}}));
  const previous=[];
  if (!isEnglish()) for (let back=1;back<=9;back++) {
    const prior=m-back;
    if (y===1900 && prior<=0) break;
    previous.push(monthEvidence(c,prior>0?y:y-1,prior>0?prior:prior+12).facts);
  }
  const r = buildReport(c, comb, 'month', {
    published, trace,
    timeline: i=>({...facts[i].timeline,trace,from,pair:pairFrom(facts[i].timeline,from),previous:previous.map(row=>row[i].context),
      recentConflicts:previous.slice(0,3).flatMap(row=>{
        const {pair}=row[i].timeline;
        return pair?.later!=null?[pair.peer.key]:[];
      })}),
    key: `m${y}-${m}`, P: tr('이번 달은', 'This month'), unit: tr('한 달', 'Month'), label: tr(`${y}년 ${m}월`, `${y}-${String(m).padStart(2, '0')}`),
    intro: introFor(c, mEv, tr(`이번 달은 ${pillarLabel(mp)}월입니다.`, `This is a ${pillarLabel(mp)} month.`)),
  });
  r.pillar = {...mp}; r.pillarText = tr(`${pillarLabel(mp)}월`, `${pillarLabel(mp)} month`); r.days = days;
  const remaining = today && today.y === y && today.m === m ? days.slice(today.d - 1) : [];
  const byScore = (a, b) => b.score - a.score || a.date.d - b.date.d;
  // 일곱 날을 채울 수 없는 월말에는 월 전체 순위를 유지하고, 남은 일정은 별도로 비교한다.
  if (remaining.length && remaining.length < 7) r.remainingDays = remaining.sort(byScore);
  const left = days.length-from>=7 ? days.slice(from) : days;
  r.upcoming = left.length<days.length;
  // 월주 표본은 정오 기준이라 오후에 든 절기는 다음 날에야 반영된다.
  const boundary = solarTerms(y).find(t => t.name === JEOL[m - 1]);
  r.termDay = boundary?.date.d;
  r.termTime = boundary?.time;
  const sorted = left.slice().sort(byScore);
  r.goodDays = sorted.slice(0, 4).sort((a, b) => a.date.d - b.date.d);
  r.badDays = sorted.slice(-3).sort((a, b) => a.date.d - b.date.d);
  return r;
}
function annualBasis(c, y) {
  const yp = yearPillar(y);
  const yEv = evalPillar(c, yp);
  const dy = daeunAt(c, y);
  const parts = [[yEv, dy ? 0.68 : 1]];
  if (dy) parts.push([evalPillar(c, dy), 0.32]);
  return { yp, yEv, dy, comb: combine(parts) };
}
// 대운에서 선택한 해의 판단 근거도 연간 점수와 동일한 세운·대운 합산값을 읽는다.
export function annualFactors(c,y,key) {
  const {comb}=annualBasis(c,y);
  const i=CATS.indexOf(key);
  const score=scoresOf(comb,'year').cats[i];
  const weights=comb.acc[i];
  return {score,...withSupport(plainFactors(topFactors(c,key,weights),score),weights)};
}
// Chart tables and life stages use scores alone. They must not generate
// twelve additional monthly readings for every year in a person's life.
export function yearOverview(c, y) {
  const sc = scoresOf(annualBasis(c, y).comb, 'year');
  return {
    overall: { score: sc.overall, headline: headline(sc, tr('한 해', 'Year')) },
    cats: CATS.map((key, i) => ({ key, name: T.catName[key], score: sc.cats[i] })),
  };
}
// 한 해가 무난해도 한 달만 크게 꺾이면 연평균을 그대로 권하지 않는다.
// 그 달의 가중 근거가 실제로 음수일 때만 별도 대비책을 고른다.
// 연간 점수와 월 점수는 기준이 다르므로 열두 달의 평균과 비교한다.
export function annualDips(scores) {
  const low=Math.min(...scores), mean=scores.reduce((a,b)=>a+b,0)/scores.length;
  const months=scores.flatMap((score,i)=>score===low ? [i] : []);
  return mean>=55 && low<50 && mean-low>=15 && months.length<=2 ? months : [];
}

export function year(c, y, which = 'this', { today } = {}) {
  // 올해를 보면 이미 지난 달은 권하지 않는다. 연간 점수는 그대로다.
  const from = !isEnglish() && today?.y===y ? today.m-1 : 0;
  const { yp, yEv, dy, comb } = annualBasis(c, y);
  let intro = introFor(c, yEv, tr(`${y}년은 ${pillarLabel(yp)}년입니다.`, `${y} is a ${pillarLabel(yp)} year.`));
  if (dy) intro += tr(` 이 해는 ${dy.age}세부터 이어지는 ${pillarLabel(dy)} 대운(${tenGod(c.dm, dy.s)}·${tenGod(c.dm, BR_MAIN[dy.b])})의 영향 아래 있습니다.`, ` This year falls within the ${pillarLabel(dy)} major luck cycle that begins at age ${dy.age}, associated with ${term(tenGod(c.dm, dy.s))} and ${term(tenGod(c.dm, BR_MAIN[dy.b]))}.`);
  const projections = !isEnglish() && Array.from({ length: 12 }, (_, j) => projectedMonth(c,y,j+1));
  const months = projections && projections.map(x=>x.sc.cats);
  const fields = months && months.map(row=>CATS.map((key,i)=>({key,name:T.catName[key],score:row[i]})));
  const decisions = fields && CATS.map((cat,i)=>yearDecision(fields,cat,yearRhythm(months,i,cat,from),from));
  const rhythm = i => decisions[i].text;
  const timeline=i=>{
    const scores=months.map(row=>row[i]);
    const field=CATS[i];
    const dips=annualDips(scores).filter(m=>m>=from), focus=dips[0] ?? -1;
    let turn;
    if (focus>=0 && !decisions[i].reschedule) {
      const weights=projections[focus].comb.acc[i];
      const factors=withSupport(plainFactors(topFactors(c,field,weights),scores[focus]),weights);
      if (factors.main?.[1]<0) turn={...factors,score:scores[focus],month:focus+1,months:dips.map(m=>m+1)};
    }
    return {natal:c.groupW,scores,turn,from,action:decisions[i].action,reschedule:decisions[i].reschedule,
      field,rows:projections.map((x,j)=>[(j+1)+'월',x.comb.acc[i]])};
  };
  const r = buildReport(c, comb, 'year', { timeline, rhythm, key: `y${y}`, P: isEnglish() ? `In ${y}` : which === 'next' ? '내년에는' : `${y}년에는`, unit: tr('한 해', 'Year'), label: tr(`${y}년`, String(y)), intro });
  r.year = y; r.pillar = yp; r.pillarText = tr(`${pillarLabel(yp)}년`, `${pillarLabel(yp)} year`); r.daeun = dy;
  return r;
}
const firstTwo = (s) => s.split(/(?<=\.)\s+/).slice(0, 2).join(' ');
// The quarterly guidance and the printed month table share the same blend.
function monthComb(c, y, m) {
  const mp = monthPillar({ y, m, d: 15 });
  const mEv = evalPillar(c, mp);
  const yEv = evalPillar(c, yearPillarOfDate({ y, m, d: 15 }));
  return { mp, mEv, comb: combine([[mEv, 0.65], [yEv, 0.35]]) };
}
function projectedMonth(c, y, m) {
  const month = monthComb(c, y, m);
  return { ...month, sc: scoresOf(month.comb, 'ym') };
}
export function yearMonths(c, y, { areaReadings = false } = {}) {
  const out = [], guidance = new Set();
  const projections=Array.from({length:12},(_,i)=>projectedMonth(c,y,i+1));
  for (let m = 1; m <= 12; m++) {
    const {mp, mEv, comb, sc} = projections[m-1];
    const key = `${c.key}|ym${y}-${m}`;
    const ranked = CATS.map((cat, i) => [cat, sc.cats[i], i]).sort((a, b) => b[1] - a[1]);
    const top = ranked[0], low = ranked[ranked.length - 1];
    const monthText = (cat, i) => {
      const score = sc.cats[i];
      if (isEnglish()) return catText(c, cat, comb.acc[i], score, `In month ${m}`, key, undefined, comb.elW);
      const {main, counter, support} = withSupport(plainFactors(topFactors(c, cat, comb.acc[i]), score), comb.acc[i]);
      const basis = personalSignal(periodReading(cat, score, { main, counter, support, unit:'달', seed:hash(key + cat), elW:comb.elW }).reason, c.groupW);
      const compare = () => fieldBalance(cat, CATS.map((key,n)=>({key,name:T.catName[key],score:sc.cats[n]})), guidance);
      return monthPassage(cat, score, [main, counter, support], m, basis, guidance, compare,
        {scores:projections.map(row=>row.sc.cats[i]),natal:c.groupW,tg:mEv.tgB,main,counter});
    };
    out.push({
      m, pillar: mp, pillarText: pillarLabel(mp), tgS: mEv.tgS, tgB: mEv.tgB, score: sc.overall,
      cats: CATS.map((cat, i) => ({ key: cat, name: T.catName[cat], score: sc.cats[i],
        ...(areaReadings ? { text: monthText(cat, i) } : {}),
      })),
      headline: headline(sc, tr('달', 'Month')),
      // 한국어: 가장 좋은 분야의 결론·이유·할 일에 가장 약한 분야의 결론을 덧붙인다.
      text: isEnglish() ? firstTwo(catText(c, top[0], comb.acc[top[2]], top[1], tr(`${m}월은`, `In month ${m}`), key))
        : [catText(c, top[0], comb.acc[top[2]], top[1], `${m}월은`, key, undefined, comb.elW), low[1] < 45 ? `다만 ${josa(T.catName[low[0]] + '(' + low[1] + '점)', '은/는')} 조심하세요. ${catText(c, low[0], comb.acc[low[2]], low[1], `${m}월은`, key, undefined, comb.elW).split(/(?<=[.!?])\s+/)[0]}` : ''].filter(Boolean).join(' '),
      best: { name: T.catName[top[0]], score: top[1] },
      worst: low[1] < 45 ? { name: T.catName[low[0]], score: low[1] } : null,
    });
  }
  // 책과 구매 전 미리보기가 같은 글을 싣도록 원문을 만드는 자리에서 한 번만 바꾼다.
  return areaReadings ? laterMonths(c, { y, m: 12, d: 31 }, out, false) : out;
}
export function daeunScores(c, d) {
  return scoresOf(combine([[evalPillar(c, d), 1]]), 'daeun');
}
// 점수 기준을 만드는 표본: 기간마다 실제 계산과 같은 합산값을 돌려준다.
export function periodCombs(c, y = 2027) {
  const steps = (n, gap) => Array.from({ length: n }, (_, i) => addDays({ y, m: 1, d: 4 }, i * gap));
  return {
    day: steps(48, 23).map(o => dayComb(c, o).comb),
    week: steps(24, 42).map(o => weekEvidence(c, o).comb),
    ym: [y - 1, y, y + 1].flatMap(year => Array.from({ length: 12 }, (_, i) => monthComb(c, year, i + 1).comb)),
    year: Array.from({ length: 12 }, (_, i) => annualBasis(c, y - 5 + i).comb),
    daeun: c.daeun.map(d => combine([[evalPillar(c, d), 1]])),
  };
}
