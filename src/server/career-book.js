import { lifeStage } from '../domain/life-stage.js';
import { studentCareer } from './student-career.js';
import { editions } from '../content/editions.js';
import { selectReading } from '../domain/reading-plan.js';
import { editionChoice } from '../domain/edition-choice.js';
import { combinedQuestion } from '../domain/edition-balance.js';
import { interpret } from '../domain/edition-interpretation.js';
import { readFileSync } from 'node:fs';
import { issue, secondaryBasis, taskLedger } from '../domain/edition-actions.js';
import { appraisalFindings, cycleOpenings, workPair, jobEnvironment, workExamples, fieldAssessment, secondLens, appraisal, careerFriction, fieldwork, offerChecks, relocationTerms, careerTerms, interviewTopics, returnOffer, longTerm } from '../content/career-choices.js';
import { chartQuestion, dayGuide, monthGuide } from './edition-guidance.js';
import { jobChecks, reviewChecks, pauseChecks } from '../content/edition-guidance.js';
import { contributions, origin, theme } from '../domain/edition-evidence.js';
import { editionGod } from '../domain/editions.js';
import { stageLine } from './edition-book.js';
import { hourNotes } from '../engine/hour-check.js';
import { portrait } from './edition-book.js';
import { editionJudgment } from '../domain/edition-judgment.js';
import { bookDocument } from './bundle-book.js';
import { groupOf, STEM_EL, BR_EL, BR_MAIN, tenGod, pillarLabel, elRel, DOW_K, STEM_H, BR_H } from '../engine/core.js';
import { daeunAt } from '../engine/chart.js';
import {
  CAL,
  label,
  RECOMMENDED,
  careerMonths,
  QUESTIONS,
  rawOf,
  monthParts,
  dayParts,
  yearParts,
  scale,
  lunarOf,
  dow,
  addDays,
} from '../domain/career-score.js';
import {
  SIGNAL_VARIANTS,
  GROUP,
  ASK,
  WARN,
  INTRO,
  LABEL,
  SIGNAL,
  STEPS,
  DAEUN_WORK,
  ELEMENT_REASON,
  PLAN,
  QUIET,
  ACT,
  FOLLOW_UP,
} from '../content/career.js';
import { esc } from '../site/util.js';
const Q = QUESTIONS.career,
  v = (o) => o.y * 1e4 + o.m * 100 + o.d;
const md = (o) => `${o.m}월 ${o.d}일`,
  ymd = (o) => `${o.y}년 ${md(o)}`;
// 달을 설명하는 이유는 그 달의 기둥에서만 고른다. 해의 기운을 넣으면 1년 내내 같은 이유가 나온다.
function drivers(c, date, q) {
  return contributions(monthParts(c,date).slice(0,1),q)
    .filter(f => SIGNAL[f.key]).map(f => [f.key, f.value]);
}
// 평일이면서 쉬는 날이 아닌 날. 음력 명절과 대체공휴일이 붙는 월요일까지 뺀다.
const FIXED = ['1-1', '3-1', '5-1', '5-5', '6-6', '7-17', '8-15', '10-3', '10-9', '12-25'];
const off = (o) => {
  const l = lunarOf(o),
    n = lunarOf(addDays(o, 1));
  return (
    FIXED.includes(`${o.m}-${o.d}`) ||
    (l.m === 1 && l.d <= 2) ||
    (n.m === 1 && n.d === 1) ||
    (!l.leap && l.m === 8 && [14, 15, 16].includes(l.d)) ||
    (l.m === 4 && l.d === 8 && !l.leap)
  );
};
const workday = (o) => {
  const w = dow(o);
  if (w === 0 || w === 6 || off(o)) return false;
  if (w === 1 && (off(addDays(o, -1)) || off(addDays(o, -2)))) return false;
  return (
    !(w === 2 && off(addDays(o, -2)) && off(addDays(o, -1))) &&
    !(w === 3 && off(addDays(o, -1)) && off(addDays(o, -2)) && off(addDays(o, -3)))
  );
};
const span = (a, b) => {
  const r = [];
  for (let d = a; v(d) <= v(b); d = addDays(d, 1)) r.push(d);
  return r;
};

export function careerDeep(c, today) {
  const months = careerMonths(c, today).map((m) => ({
    ...m,
    tags: { move: drivers(c, m.mid, Q.move), rise: drivers(c, m.mid, Q.rise) },
  }));
  const usable = months.filter((m) => v(m.end) >= v(addDays(today, 24)));
  const rank = (list, f) => [...list].sort((a, b) => f(b) - f(a) || a.i - b.i);
  const all = rank(usable, (m) => m.dec),
    soon = rank(
      usable.filter((m) => m.i <= 12),
      (m) => m.dec,
    );
  // 지금 고민하는 사람의 답이므로 1년 안에서 먼저 고른다. 그 안에 때가 없을 때만 더 멀리 본다.
  const main = soon[0].move >= 60 ? soon[0] : all.find((m) => m.move >= RECOMMENDED) || soon[0];
  const later = all[0].i > main.i && all[0].i > 12 && all[0] !== main && all[0].dec >= main.dec + 4 ? all[0] : null;
  const picks = [
    main,
    ...all
      .filter((m) => m !== main && m.move >= 60)
      .slice(0, 2)
      .sort((a, b) => a.i - b.i),
  ];
  const stay = rank(
    usable.filter((m) => !picks.includes(m) && m.move < 62 && m.rise >= 58),
    (m) => m.rise,
  )
    .slice(0, 2)
    .sort((a, b) => a.i - b.i);
  const avoid = rank(
    usable.filter((m) => !picks.includes(m) && !stay.includes(m) && m.move < 58 && m.rise < 58),
    (m) => -m.dec,
  )
    .slice(0, 2)
    .sort((a, b) => a.i - b.i);
  const S = main.start;
  let range = {
    apply: [addDays(S, -62), addDays(S, -21)],
    meet: [addDays(S, -20), addDays(S, 6)],
    deal: [addDays(S, 7), addDays(S, 17)],
    leave: [addDays(S, 18), addDays(main.end, 7)],
  };
  // 때가 코앞이면 남은 기간을 네 단계로 다시 나눈다.
  if (v(addDays(today, 32)) > v(S)) {
    const a = addDays(today, 2),
      n = span(a, addDays(main.end, 7)).length,
      at = (r) => addDays(a, Math.round(n * r) - 1);
    range = {
      apply: [a, at(0.35)],
      meet: [addDays(at(0.35), 1), at(0.65)],
      deal: [addDays(at(0.65), 1), at(0.82)],
      leave: [addDays(at(0.82), 1), at(1)],
    };
  }
  // 연휴가 낀 짧은 구간은 인접 단계와 겹치지 않도록 뒤로 늘린다.
  let cursor = addDays(today, 2);
  const days = {};
  for (const [key, q] of Object.entries(STEPS)) {
    const [a, b] = range[key];
    const start = v(cursor) > v(a) ? cursor : a;
    let end = b;
    const available = span(start, end).filter(workday);
    if (v(end) < v(start)) end = addDays(start, -1);
    while (available.length < 3) {
      end = addDays(end, 1);
      if (workday(end)) available.push(end);
    }
    range[key] = [start, end];
    cursor = addDays(end, 1);
    days[key] = available
      .map((d) => ({ d, score: scale(rawOf(dayParts(c, d), q), CAL.steps[key]), n: available.length }))
      .sort((a, b) => b.score - a.score || v(a.d) - v(b.d))
      .slice(0, 3);
  }
  const years = Array.from({ length: 6 }, (_, i) => today.y + (today.m === 12 ? 1 : 0) + i).map((y) => {
    const p = yearParts(c, y);
    return { y, move: scale(rawOf(p, Q.move), CAL.career.move.y), rise: scale(rawOf(p, Q.rise), CAL.career.rise.y) };
  });
  const g = c.groupW.indexOf(Math.max(...c.groupW)),
    dmEl = STEM_EL[c.dm];
  const y0 = years[0].y,
    cur = daeunAt(c, y0),
    next = cur ? daeunAt(c, cur.startYear + 10) : c.daeun.find((d) => d.startYear > y0);
  return {
    months,
    main,
    later,
    picks,
    stay,
    avoid,
    days,
    range,
    years,
    g,
    primaryGroup: c.groupW.filter(w=>w===c.groupW[g]).length===1 ? g : null,
    yong: elRel(dmEl, c.roles.yong),
    gi: elRel(dmEl, c.roles.gi),
    cur,
    next,
    today,
  };
}

// 한 구간에서 신호를 최대 두 가지 고른다. 행동은 같은 축과 방향의 근거에만 붙인다.
function reasons(m, used, { want = 'move', c } = {}) {
  const out = [],
    seen = new Set(),
    signals = [];
  const take = (axis, sign, n) => {
    for (const [k, x] of m.tags[axis]) {
      if (n <= 0) break;
      const column = (axis === 'move' ? 1 : 3) + (x < 0 ? 1 : 0);
      const pool = [SIGNAL[k][column], SIGNAL_VARIANTS[k]?.[column]].filter(Boolean);
      if (m.tags[axis][0]?.[0] === k) pool.reverse();
      const text = pool.find((t) => !used.has(t));
      if (!text || seen.has(k) || (sign && Math.sign(x) !== sign)) continue;
      used.add(text);
      seen.add(k);
      signals.push({ key: k, axis, sign: Math.sign(x) });
      out.push(text);
      n--;
    }
  };
  if (want === 'move') {
    take('move', 1, 1);
    take('rise', m.rise >= 60 ? 1 : -1, 1);
  }
  if (want === 'rise') {
    take('rise', 1, 1);
  }
  if (want === 'avoid') {
    take(m.move <= m.rise ? 'move' : 'rise', -1, 1);
    if (!out.length) take(m.move <= m.rise ? 'rise' : 'move', -1, 1);
  }
  // 신호가 모자라면 오행으로 채운다. 달의 지지 → 천간 순서로 본다.
  const axis = want === 'avoid' ? (m.move <= m.rise ? 'move' : 'rise') : want,
    [[ev]] = monthParts(c, m.mid);
  for (const e of [BR_EL[ev.p.b], STEM_EL[ev.p.s]]) {
    if (out.length >= (want === 'move' ? 2 : 1)) break;
    const f = c.fav[e],
      side = want === 'avoid' ? 'bad' : 'good';
    if (side === 'good' ? f <= 0 : f >= 0) continue;
    const t = ELEMENT_REASON[axis][side].map((x) => x.replace('{e}', EL[e])).find((x) => !used.has(x));
    if (t) {
      used.add(t);
      out.push(t);
    }
  }
  for (const t of QUIET[want === 'avoid' ? 'bad' : 'good']) {
    if (out.length >= (want === 'move' ? 2 : 1)) break;
    if (!used.has(t)) {
      used.add(t);
      out.push(t);
    }
  }
  return { text: out.join(' '), signals };
}
const EL = ['목(木)', '화(火)', '토(土)', '금(金)', '수(水)'];
// 지도의 짧은 말은 그 달의 이름과 같은 방향의 신호에서만 고른다.
const tagOf = (m) => {
  const low = m.label === 'hold',
    rows = low
      ? [...m.tags.move, ...m.tags.rise].sort((a, b) => a[1] - b[1])
      : m.tags[m.label === 'rise' ? 'rise' : 'move'],
    hit = rows.find(([, x]) => low ? x < 0 : x > 0);
  if (hit) return SIGNAL[hit[0]][0];
  if (m.move === m.rise) return '두 항목 동점';
  return (m.move > m.rise ? '옮기기' : '인정') + ' ' + Math.abs(m.move - m.rise) + '점 우위';
};
const tone = (s) => (s >= 75 ? 'best' : s >= 60 ? 'good' : s >= 45 ? 'mid' : 'low');

// 순위와 역할이 다른 이유를 두 점수의 실제 차이로 보여 준다.
export function compareCandidate(main, candidate) {
  const move = candidate.move - main.move;
  const rise = candidate.rise - main.rise;
  const delta = n => n === 0 ? '동점' : Math.abs(n) + '점 ' + (n > 0 ? '높음' : '낮음');
  const interval = candidate.i - main.i;
  const when = Math.abs(interval) + '개월 ' + (interval > 0 ? '뒤' : '앞');
  return `첫 추천과 비교 · ${when} · 옮기기 ${delta(move)} · 인정받기 ${delta(rise)}`;
}

export function laterMoveSummary(years, recommendedYear) {
  const later = years.filter(row => row.y > recommendedYear);
  if (!later.length) return `추천한 달이 속한 ${recommendedYear}년이 표의 마지막 해입니다. 이후 연도는 이 표에서 비교할 수 없습니다.`;
  const peak = Math.max(...later.map(row => row.move));
  const winners = later.filter(row => row.move === peak).map(row => row.y + '년');
  const score = winners.length > 1 ? `공동 ${peak}점` : `${peak}점`;
  const next = later[0];
  const highSoon = later.find(row=>row.move>=60 && row.move<peak && peak-row.move<5);
  const top = `추천한 달이 속한 ${recommendedYear}년 이후, 표에서 옮기기 점수가 가장 높은 해는 ${winners.join('·')}(${score})입니다.`;
  if (peak<60) return top + ' 다만 이 기간에는 옮기기 기운이 뚜렷한 해가 없습니다.';
  if (next.move===peak && winners.length===1) return `바로 다음 해인 ${next.y}년이 옮기기 ${peak}점으로 추천 연도 이후 가장 높습니다.`;
  if (highSoon && highSoon.y<later.find(row=>row.move===peak).y) {
    return `${highSoon.y}년에도 옮기기가 ${highSoon.move}점입니다. ${top}`;
  }
  return top;
}

function travelReading(month, signal) {
  if (signal.sign < 0) return '움직일 계기는 생겨도 새 팀에서 성과로 인정할지는 따로 따져야 합니다.';
  if (month.rise > month.move) return '출장이나 파견으로 역할을 넓히는 길도 새 직장과 비교해 볼 만합니다.';
  if (month.rise < 60) return '자리가 바뀌는 속도에 비해 평가는 더딜 수 있습니다.';
  if (month.rise === month.move) return '이동과 평가가 나란히 힘을 얻는 달입니다.';
  return '현장을 옮겼을 때 어떤 성과를 낼 수 있는지가 관건입니다.';
}

function workKind(topic) {
  if (['people','clash','notice'].includes(topic)) return 'people';
  if (['steady','chance','rule'].includes(topic)) return 'terms';
  return topic === 'change' ? 'change' : 'work';
}

// 같은 역마라도 새 자리의 평가 기준, 업무 결과, 수입 중 어디에 힘이 실리는지 따로 본다.
export function interviewTask(m, want, signal, r, used) {
  if (!signal) return null;
  const { key, axis, sign } = signal;
  const topic = theme(key);
  const kind = workKind(topic);
  const slot = want === 'avoid' ? 2 : want === 'rise' ? 1 : 0;
  const otherAxis = want === 'move' ? 'rise' : axis;
  const other = m.tags[otherAxis].map(([key,value]) => ({key,value}));
  const context = issue('career',other,m[otherAxis]);
  const related = other.find(f => f.key !== key && Math.abs(f.value)*3 >= Math.abs(other[0].value));
  const risk = other.find(f => f.value < 0 && Math.abs(f.value)*2 >= Math.abs(other[0].value));
  const checks = [jobChecks,reviewChecks,pauseChecks][slot];
  const bank = checks[kind] ?? checks.work;
  const options = [];
  if (slot > 0 && r.secondary && (slot === 2 || topic === 'rule')) {
    options.push([secondLens[r.secondary.index][slot-1],null,r.secondary.label]);
  }
  if (risk && (slot !== 2 ? context.first.value < 0 : risk.key === key && r.g !== r.gi && !context.counter)) {
    options.push([careerFriction[workKind(theme(risk.key))][slot], risk]);
  }
  if (related?.value > 0 && sign > 0) {
    const second = theme(related.key);
    if (slot === 0 && key === '역마') options.push([second === 'steady' ? ACT.역마[0] : fieldwork[second],related]);
    if (slot === 1 && topic === 'rule' && r.g !== r.yong) options.push([appraisal[second],related]);
  }
  // 월운의 구체적인 질문과 원국별 질문을 모두 후보로 남긴다.
  const specific = ACT[key]?.[slot];
  if (context?.first.key === key && (context.counter || context.support) && slot !== 2) options.push([specific]);
  if (slot === 2 && context?.counter && context.first.key === key) options.push([specific]);
  const relevant = bank[slot === 2 ? r.gi : r.yong];
  if (slot === 2 && context?.support) options.push([relevant]);
  options.push([bank[r.g]], [relevant], [specific]);
  const choice = selectReading(options.map((row,i)=>({row,fit:options.length-i})),{
    exclude:({row:[text]})=>!text || used.has(text),
  })?.row;
  if (!choice) return null;
  const [action, factor, lens] = choice;
  const support = factor && factor.key !== key ? {axis:otherAxis,key:factor.key,sign:Math.sign(factor.value)} : null;
  return { action, support, lens };
}

// 이동운이 강해도 새 자리에서 기여를 인정받을지는 별개로 확인한다.
export function careerLead(c, main, used = new Set()) {
  return monthGuide('career',c,main,main.move >= RECOMMENDED ? 1 : 0,used);
}

// 용신의 질문 한 가지에 옮기기와 인정받기의 실제 월운에서 나온 질문을 붙인다.
export function interviewQuestions({ main, yong, primaryGroup }) {
  const bank = ASK[yong].q;
  const questions = [jobEnvironment[yong][primaryGroup] ?? bank[0]];
  for (const [index,axis] of ['move','rise'].entries()) {
    const entries = main.tags[axis];
    // 역마처럼 공통으로 강한 신호는 월별 카드에서 이미 설명한다. 면접에서는 함께 작용한 조건을 묻는다.
    const strong = entries.filter(([,v])=>Math.abs(v)*3>=Math.abs(entries[0][1]));
    const other = main.tags[index ? 'move' : 'rise'];
    const sharedWith = key => other.find(([k,v])=>k===key && Math.abs(v)*3>=Math.abs(other[0][1]));
    // 한쪽에서 유리해도 다른 쪽에 불리하면 계약 전에 따져볼 조건이 다르다.
    const first = strong.find(([key,v])=>sharedWith(key)?.[1]*v<0)
      ?? strong.find(([,v])=>v<0) ?? strong.find(([key])=>!sharedWith(key))
      ?? strong.find(([key])=>theme(key)!=='change') ?? entries[0];
    if (!first) {
      questions.push(bank[index+1]);
      continue;
    }
    const topic = theme(first[0]);
    const shared = sharedWith(first[0]);
    const opposed = first[1]<0 || shared?.[1]<0;
    const relocation=topic==='change' && relocationTerms[primaryGroup];
    if (relocation && (opposed || !shared)) {
      questions.push(relocation[index]);
      continue;
    }
    questions.push(opposed || shared
      ? careerTerms[topic][(opposed?0:2)+index]
      : interviewTopics[topic][index]);
  }
  return questions;
}

function recognitionSummary(years, from) {
  const high = Math.max(...years.map(y=>y.rise));
  const tops = years.filter(y=>y.rise===high);
  const title = tops.map(y=>y.y+'년').join('·')+'('+high+'점)';
  const later = years.filter(y=>y.y>from);
  const peak = Math.max(...later.map(y=>y.move));
  const coincide = tops.find(y=>y.y>from && y.move===peak);
  if (coincide) return `${coincide.y}년은 인정받기도 표 전체에서 가장 높습니다(${high}점${tops.length>1?' 공동':''}).`;
  const top = tops[0];
  if (!later.length || tops.length>1) return `표 전체에서 인정받기 최고점은 ${title}입니다.`;
  if (top.y===from) return `인정받기는 추천한 달이 속한 ${title}에 이미 최고점입니다.`;
  const moving = later.find(y=>y.move===peak);
  if (top.y<moving.y) return `인정받기는 ${title}에 먼저 정점을 찍고 ${moving.y}년에는 ${moving.rise}점으로 낮아집니다.`;
  return `인정받기는 ${moving.y}년 ${moving.rise}점에서 ${title}까지 올라 그때가 표에서 가장 높습니다.`;
}

// 같은 일주와 같은 월별 후보라도 장기 근무 조건은 다를 수 있다.
// 연간 원점수에서 의미 있게 작용한 대운만 사용하며 월별 점수나 추천 순서에는 넣지 않는다.
export function employmentTerm(chart, year) {
  const drivers = contributions(yearParts(chart,year),Q.move);
  const cycle = drivers.find(f=>f.source===1);
  if (!cycle || Math.abs(cycle.value)*3<Math.abs(drivers[0].value)) return null;
  const [reason,action] = longTerm[theme(cycle.key)][Number(cycle.value<0)];
  const label = `${year}년 연간 옮기기 · ${origin(chart,cycle,'대운')} ${cycle.value>0?'도움':'부담'}`;
  return { label, reason, action };
}

// 현재 표에 없는 연도까지 대운의 기회로 확대하지 않는다.
export function cycleOpportunity(years, cycle, tg, used=new Set()) {
  const within=years.filter(x=>x.y>=cycle.startYear && x.y<cycle.startYear+10);
  const first=key=>within.find(x=>label(x.move,x.rise)===key);
  const both=first('both'), move=first('move'), rise=first('rise');
  if (!move && !rise && !both) return DAEUN_WORK[tg];
  const kind=both?'both':move && rise ? move.y<rise.y?'firstMove':'firstRise':move?'move':'rise';
  const when=both ? both.y+'년에는 ' : move && rise
    ? (move.y<rise.y ? move.y+'년에서 '+rise.y+'년 사이에는 ' : rise.y+'년에서 '+move.y+'년 사이에는 ')
    : (move||rise).y+'년에는 ';
  const angle=cycleOpenings[kind][groupOf(tg)];
  // 이웃한 대운의 오행과 기회가 같아도 십신의 음양에 따라 주안점은 달라진다.
  if (used.has(angle)) return DAEUN_WORK[tg];
  used.add(angle);
  return when+angle;
}

export function careerBook(c, person, today, earlier) {
  const r = careerDeep(c, today),
    { main } = r,
    name = person.name || '나',
    used = new Set(),
    tasks = taskLedger('career', earlier),
    actUsed = {};
  if (lifeStage(c.birth, today) === 'student') {
    const [now] = r.months;
    const stage = stageLine('career', c, today, Math.max(now.move, now.rise), now.mid);
    const { body, verdict } = studentCareer(c, person, today, r, portrait('career'), stage);
    return { html: bookDocument('나의 진로와 활동', body, STYLE), r, verdict };
  }
  const profile = {g:r.g, gi:r.gi, yong:r.yong, secondary:secondaryBasis(c)};
  const G = GROUP[r.g],
    act = (m, want, signals) => {
      for (const { key, axis, sign } of signals) {
        if (sign !== (want === 'avoid' ? -1 : 1)) continue;
        const col = want === 'avoid' ? 2 : axis === 'move' ? 0 : 1;
        const t = ACT[key]?.[col];
        if (t && !tasks.has(t)) {
          tasks.add(t);
          return t;
        }
      }
      const key = want === 'avoid' ? 'hold' : want === 'rise' ? 'rise' : m.label === 'both' ? 'both' : 'move';
      const a = LABEL[key].act,
        i = (actUsed[key] = (actUsed[key] ?? -1) + 1);
      return a[i % a.length];
    };
  const range = (a, b) => `${ymd(a)} ~ ${a.y === b.y ? md(b) : ymd(b)}`,
    when = (m) => range(m.start, m.end),
    month = (m) => `${m.start.y}년 ${m.start.m}월`;
  const good = r.months.filter((m) => m.move >= RECOMMENDED).length;
  const near = v(r.range.apply[0]) <= v(addDays(today, 30)),
    weak = main.move < 60;
  const firstRise = r.stay.find((m) => m.i < main.i && v(m.start) > v(today));
  const [defaultFollow, common] = FOLLOW_UP[r.yong];
  const [entry, reward, hiring, recognition] = offerChecks[r.yong];
  const [paper, condition] = Math.abs(main.move-main.rise)<5 ? [PLAN.paper[r.yong],common]
    : main.move>main.rise ? [entry,hiring] : [reward,recognition];
  const [fit, drain, follow = defaultFollow, finalCheck] = workExamples[r.g][r.yong] ?? [G.fit, G.drain];
  const natal = chartQuestion('career',c);
  const second = profile.secondary;
  const linked = second && r.primaryGroup!==null && workPair[r.primaryGroup][second.index];
  const working = linked || (c.strong ? G.strong : G.weak);
  used.add(natal.action);
  const lead = careerLead(c, main, used);
  const judgment = editionJudgment('career', c, r.months[0]);
  tasks.add(natal.action);
  if (lead) tasks.add(lead.action);
  const fallback = weak
    ? '후보 중에서도 옮기기는 60점에 못 미칩니다. 현재 직장에서 가장 바꾸고 싶은 조건이 새 자리에서 달라지는지 먼저 물어보세요.'
    : firstRise && !near
      ? `${month(firstRise)}에 맡을 수 있는 다음 역할을 물어보세요. ${month(main)}에는 그 답과 새 팀이 제시한 역할을 나란히 비교할 수 있습니다.`
      : near
        ? '지원 일정이 가깝습니다. 공고를 고를 때 지금 하던 일 중 그만두고 싶은 일도 함께 찾아보세요. 그것까지 그대로 맡는 자리라면 서두를 이유가 적습니다.'
        : `${month(main)}에 지금 회사와 새 자리의 조건을 비교하려면 지원서 제출 후보일은 ${ymd(r.days.apply[0].d)}입니다. 공고가 먼저 닫히면 마감을 따르세요.`;
  const nearCheck = main.move-main.rise>=5 ? '공고 마감 전에 첫 평가를 언제 받는 자리인지 살펴보세요.'
    : main.rise-main.move>=5 ? '지원할 자리가 지금 맡은 역할보다 나은지 따져볼 시간이 짧습니다.'
      : '지원이 가까우니 실제 마감을 먼저 확인하세요.';
  const timing = weak ? '후보 중에서도 옮기기는 60점에 못 미칩니다.'
    : firstRise && !near ? `${month(firstRise)}에는 옮기기 ${firstRise.move}점에 인정받기 ${firstRise.rise}점이어서 현 직장과 먼저 이야기해 볼 만합니다.`
    : near ? nearCheck : `지원서 제출 첫 후보는 ${ymd(r.days.apply[0].d)}입니다.`;
  const verdict = lead ? `${lead.reason} ${lead.action} ${timing}` : fallback;
  const streak = [];
  for (const m of r.months) {
    if (m.move < 62) continue;
    if (streak.at(-1)?.at(-1).i !== m.i-1) streak.push([]);
    streak.at(-1).push(m);
  }
  const run = streak.find(seq=>seq.includes(main));
  const longest = [...streak].sort((a,b)=>b.length-a.length || Number(b===run)-Number(a===run))[0];
  const span = longest && range(longest[0].start,longest.at(-1).end);
  const laterRun = run && longest && run[0].i < longest[0].i;
  const continuity = !run ? '첫 추천은 인정받기까지 함께 본 결과입니다.'
    : run!==longest && run.length<longest.length ? laterRun
      ? longest.some(m=>m.rise>=main.rise)
        ? '면접을 늦춘다면 이 구간에서 첫 추천만큼 평가도 뒷받침되는 달을 고를 수 있습니다.'
        : '면접 날짜를 잡을 여지는 더 넓지만, 인정받기 점수는 첫 추천에 못 미칩니다.'
      : '기간은 이쪽이 더 길지만 첫 추천은 평가와 준비할 시간까지 함께 봤습니다.'
      : run[0]===main ? '첫 추천이 이 구간의 시작입니다.'
        : run.at(-1)===main ? '첫 추천이 이 구간의 끝이어서 다음 달에는 옮기기가 낮아집니다.'
          : '첫 추천은 이 구간 안에 있어 앞뒤로 일정을 조정할 여지가 있습니다.';
  const stretch = longest?.length>1 && (streak.length===1
    ? `추천 기준인 옮기기 62점 이상이 ${good}개월이고 ${span}에 모여 있습니다.`
    : longest===run ? `62점 이상인 ${good}개월 가운데 추천일을 포함한 ${span}이 최장 구간입니다(${longest.length}개월).`
      : `옮기기 62점 이상은 ${streak.length}개 구간에 걸쳐 총 ${good}개월이고, ${span}이 가장 깁니다(${longest.length}개월).`);
  const sub = (stretch
    ? `${stretch} ${continuity}`
    : good ? `옮기기 62점 이상인 ${good}개월이 모두 한 달씩 떨어져 있어요. 공고가 나올 때까지 기다리면 서류를 준비할 시간이 짧습니다.`
      : '24개월 동안 옮기기가 62점에 닿지 않아요. 먼저 지금 자리에서 바꿀 수 있는 조건을 물어보세요.')
    + ' 옮기기 65%, 인정받기 35%로 두 점수를 함께 보고 가까운 1년을 우선했습니다.'
    + (r.later ? ` ${when(r.later)}에는 ${r.later.rise>main.rise && r.later.move>main.move ? '두 점수가 모두 더 높습니다.' : r.later.move>main.move ? '옮기기가 더 높지만 인정받기는 더 오르지 않습니다.' : '인정받기가 더 높지만 옮기기는 더 오르지 않습니다.'}` : '');
  const mini = (m) =>
    `<div class="d-two"><span>옮기기</span><i class="is-${tone(m.move)}"><u style="width:${m.move}%"></u></i><b>${m.move}</b><span>인정받기</span><i class="is-${tone(m.rise)}"><u style="width:${m.rise}%"></u></i><b>${m.rise}</b></div>`;
  const card = (m, want, title) => {
    const { text, signals } = reasons(m, used, { want, c });
    const mainSignal = signals.find(s => s.sign === (want === 'avoid' ? -1 : 1));
    const [[ev]] = monthParts(c,m.mid);
    const basis = mainSignal ? origin(c,{ev,key:mainSignal.key,source:0}) : '';
    const perspective = m===r.picks[1] && employmentTerm(c,m.start.y);
    const long = perspective && !tasks.has(perspective.action) && !used.has(perspective.reason) ? perspective : null;
    const axes = ['move','rise'].map(key=>m.tags[key].map(([key,value])=>({key,value,ev,source:0})));
    const opposite = axes[0][0]?.value * axes[1][0]?.value < 0;
    const joint = !long && opposite && mainSignal?.key!=='역마' && combinedQuestion('career',c,axes,tasks);
    const guarded=!long && !joint && want!=='rise' && mainSignal?.key!=='역마'
      && editionChoice('career',c,axes,[m.move,m.rise],want==='rise'?1:0,tasks);
    const choice = long || joint || guarded || interviewTask(m,want,mainSignal,profile,tasks);
    const task = choice?.action ?? act(m,want,signals);
    tasks.add(task);
    if (guarded) {
      tasks.add(guarded.reason);
      for (const k of guarded.keys) tasks.add(k);
    }
    const cross = choice?.support ?? (mainSignal?.axis === 'move' && signals.find(s=>s.axis === 'rise'));
    const extra = choice?.lens ? ' · 원국에서 두 번째로 큰 '+choice.lens+'도 고려' : '';
    const factors = mainSignal && m.tags[mainSignal.axis].map(([key,value])=>({key,value,ev,source:0}));
    const focus = factors?.find(f=>f.key===mainSignal.key);
    const evidence = !long && !joint && focus && Math.abs(focus.value)*3>=Math.abs(factors[0].value)
      && interpret('career',c,focus,factors,used,mainSignal.axis==='rise' ? appraisalFindings : undefined);
    if (evidence) evidence.keys.forEach(key=>used.add(key));
    // 역마 하나로 이동을 권하지 않는다. 옮기는 힘과 실제 평가에 함께 작용한 조건을 구별한다.
    const supportsRise = cross?.axis === 'rise' && cross.sign > 0 && m.tags.rise.some(
      ([key, value]) => key === cross.key && value * 3 >= Math.abs(m.tags.rise[0][1]),
    );
    const assessment = mainSignal?.key === '역마' && mainSignal.sign > 0 && mainSignal.axis === 'move'
      && evidence && (!evidence.second || evidence.second.key===cross?.key) && supportsRise && fieldAssessment[theme(cross.key)];
    const combined = assessment && !used.has(assessment);
    if (combined) used.add(assessment);
    const combinedCause=combined && '옮기기 · '+origin(c,focus)+' 도움';
    const cause = combinedCause || (guarded ? guarded.label : joint ? joint.label : long ? long.label : evidence ? (mainSignal.axis==='move'?'옮기기':'인정받기')+' · '+evidence.basis+extra : mainSignal ? `${basis} · ${mainSignal.axis==='move'?'옮기기':'인정받기'} ${mainSignal.sign>0?'도움':'부담'}${extra}` : '');
    const assessmentBasis = combined ? ' · 인정받기 · '+origin(c,{ev,key:cross.key,source:0})+' 도움' : '';
    const contrast = cross && `${cross.axis === 'rise' ? '인정받기' : '옮기기'}에는 ${origin(c,{ev,key:cross.key,source:0})} 신호가 ${cross.sign>0?'힘을 보탭니다':'부담이 됩니다'}.`;
    const firstLine = text.split(/(?<=[.!?])\s+/)[0];
    const travel = mainSignal?.key === '역마' && cross && travelReading(m,cross);
    const opener = travel && !used.has(travel) ? travel : firstLine;
    const reading = guarded ? guarded.reason : joint ? joint.reason : combined ? assessment : long ? long.reason : evidence ? evidence.reason
      : contrast && !used.has(contrast) ? `${opener} ${contrast}` : text;
    if (long) used.add(long.reason);
    if (travel) used.add(travel);
    if (contrast) used.add(contrast);
    const prompt = want === 'avoid' ? '확답하기 전에' : want === 'rise' ? '다음 면담에서' : '확인할 일';
    const comparison = want === 'move' && m !== main ? compareCandidate(main, m) : '';
    return `<article class="d-month is-${LABEL[m.label].tone}" data-group="${groupOf(editionGod(c, m))}"><header><small>${esc(title)}</small><h4>${when(m)}</h4><em>${LABEL[m.label].name}</em></header>${mini(m)}${comparison ? `<small>${esc(comparison)}</small>` : ''}${basis ? `<small class="d-basis">${esc(cause+assessmentBasis)}</small>` : ''}<p>${esc(reading)}</p><p class="d-do"><b>${prompt}</b> ${esc(task)}</p></article>`;
  };
  const page = (id, no, title, lead, body) =>
    `<section class="d-page" id="${id}"><header class="d-head"><b>${no}</b><h2>${esc(title)}</h2><p data-judgment>${esc(lead)}</p></header>${body}</section>`;
  const dayRow = ({ d, n }, i) =>
    `<li${i === 0 ? ' class="is-first"' : ''}><b>${String(d.y).slice(2)}.${d.m}.${d.d}</b><span>${DOW_K[dow(d)]}</span><em>${n}일 중 ${i + 1}위</em></li>`;
  const pl = (pos) =>
    c.pillars[pos]
      ? `<td><b class="el-${STEM_EL[c.pillars[pos].s]}">${STEM_H[c.pillars[pos].s]}</b><b class="el-${BR_EL[c.pillars[pos].b]}">${BR_H[c.pillars[pos].b]}</b></td>`
      : '<td class="is-empty">시간<br>모름</td>';
  const bestY = [...r.years].sort((a, b) => b.move - a.move)[0];
  const mainY = r.years.find((y) => y.y === main.start.y);
  const previous = r.months[main.i-1], following = r.months[main.i+1];
  const edge = previous?.move>=RECOMMENDED && following?.move>=RECOMMENDED ? '전후 한 달도 옮기기 62점 이상이니 면접과 인계를 나눠 잡을 여지가 있습니다.'
    : previous?.move>=RECOMMENDED ? '직전 달도 옮기기 62점 이상이니 조건을 일찍 듣는 편이 낫습니다.'
      : following?.move>=RECOMMENDED ? '협상이 길어지면 다음 달도 옮기기 62점 이상인 후보입니다.'
        : main.rise>=main.move ? '같은 기간에 현재 팀의 평가 결과도 받아 본 뒤 조건을 비교하세요.'
          : '옮기기 62점 이상인 달이 양옆으로 이어지지 않아 경력 증빙은 미리 준비하는 편이 낫습니다.';
  const annualContrast = mainY && (main.rise<mainY.rise
    ? `${mainY.y}년 연간 운세에서 옮기기는 ${mainY.move}점입니다. ${md(main.start)}부터는 옮기기 ${main.move}점으로 높아져도 인정받기는 연간 ${mainY.rise}점보다 낮은 ${main.rise}점입니다.`
    : mainY.rise>=RECOMMENDED
      ? `${mainY.y}년에는 인정받기(${mainY.rise}점)가 옮기기(${mainY.move}점)를 앞섭니다. 다만 ${md(main.start)}부터 한 달은 이직 쪽도 ${main.move}점입니다.`
      : `${mainY.y}년 전체의 옮기기는 ${mainY.move}점이지만 ${md(main.start)}부터의 한 달은 ${main.move}점입니다.`);
  const lone =
    mainY && mainY.move < 60 && !weak
      ? `${annualContrast} ${edge}`
      : '';
  const steps = [];
  // 첫 후보일의 과제와 별개로 차순위 날에 할 수 있는 준비를 고른다.
  const stageNotes = Object.entries(STEPS).map(([key,q],i)=>dayGuide('career',c,q,i,r.days[key],tasks));
  const fallbackTask = (key,i,original) => {
    const note = dayGuide('career',c,STEPS[key],i,r.days[key].slice(1),tasks,null,r.days[key][0]);
    return note ? `${md(r.days[key][1].d)} · ${note.action}` : original;
  };
  const today1 = addDays(today, 1);
  if (firstRise && !near)
    steps.push([
      when(firstRise),
      '현재 직장에서 평가 면담 잡기',
      returnOffer[r.g],
    ]);
  steps.push([
    near ? range(today1, r.range.apply[1]) : range(addDays(r.range.apply[0], -30), addDays(r.range.apply[0], -1)),
    near ? '마감 확인 후 지원하기' : '이력서와 결과물 고치기',
    near ? fallbackTask('apply',0,PLAN.resume[r.g]) : PLAN.resume[r.g],
  ]);
  if (!near) steps.push([range(r.range.apply[0], r.range.apply[1]), '지원서 보내기', fallbackTask('apply',0,PLAN.apply[r.g])]);
  steps.push([
    range(r.range.meet[0], r.range.meet[1]),
    '면접 보기',
    fallbackTask('meet',1,PLAN.interview[r.g]),
  ]);
  steps.push([
    range(r.range.deal[0], r.range.leave[1]),
    '이동을 정했다면 인계 일정 조율하기',
    `${paper}부터 서면으로 확인하세요. ${fallbackTask('leave',3,PLAN.tell[r.g])}`,
  ]);
  if (firstRise && !near) {
    const dates = [firstRise.start, addDays(r.range.apply[0], -30), r.range.apply[0], r.range.meet[0], r.range.deal[0]];
    const sorted = steps.map((step, i) => ({ step, date: dates[i] })).sort((a, b) => v(a.date) - v(b.date));
    steps.splice(0, steps.length, ...sorted.map((item) => item.step));
  }
  const [yearFactor] = contributions(yearParts(c,bestY.y),Q.move);
  const yearBasis = yearFactor && origin(c, yearFactor, yearFactor.source ? '대운' : '세운');
  const workAngles = new Set();
  const d = r.cur,
    nx = r.next;
  const followThrough = finalCheck ?? [
    '답이 모호하면 지원할 때 들은 업무 분담과 실제 당직표를 대조해 보세요.',
    '검토가 여러 번 필요하면 첫 시안을 언제 보여 줄 수 있는지도 물어보세요.',
    '확정된 월 지급액만으로 감당할 수 있는 출퇴근 비용을 정해 보세요.',
    '그 범위를 넘는 일이 들어왔을 때 다시 승인받을 절차를 물어보세요.',
    '교육을 마친 뒤 처음 혼자 처리할 일을 실제 예로 들어 달라고 해 보세요.',
  ][r.yong];
  const body = `<main class="fortune-book d-book" data-book-version="career-1">
<nav class="book-jump book-nav" aria-label="직장운 목차"><a href="#answer">결론</a><a href="#me">면접</a><a href="#map">24개월</a><a href="#days">날짜</a></nav>
<header class="book-cover d-cover"><div class="book-cover-frame"><p class="book-brand"><img class="ed-career-bird" src="${portrait('career')}" alt="">M.Y.O.D</p><p class="book-cover-year">옮길까 남을까</p><p class="book-cover-kicker">직장운 강화판 · 앞으로 24개월</p><h1 data-reader>${esc(name)}의 자리</h1><table class="book-pillars"><tbody><tr>${['hour', 'day', 'month', 'year'].map(pl).join('')}</tr></tbody></table><p class="book-cover-date">${c.birth.y}.${c.birth.m}.${c.birth.d} · ${esc(c.timeLabel)} · ${c.gender === 'M' ? '남성' : '여성'}<br>${ymd(today)} 기준으로 이번 절기부터 24개월을 살폈습니다.</p></div></header>
${page(
  'answer',
  1,
  '먼저, 답부터',
  editions.career.title + ' 지원할 시기와 실제로 옮길 조건을 따로 살폈습니다.',
  `<div class="d-answer"><small>${weak ? '꼭 옮긴다면' : '가장 권하는 때'}</small><strong>${when(main)}</strong>${lead ? `<small class="d-basis">${esc(lead.label)}</small>` : ''}<p>${esc(verdict)}</p></div>${judgment ? `<p data-judgment>지금 절기에 ${esc(judgment.text)}</p>` : ''}<p>${esc(sub)}</p>${mini(main)}
<div class="d-three"><div><small>다른 후보</small>${
    r.picks
      .slice(1)
      .map((m) => `<b>${when(m)}</b>`)
      .join('') || '<b>뚜렷한 때 없음</b>'
  }</div><div><small>남아서 얻을 때</small>${r.stay.map((m) => `<b>${when(m)}</b>`).join('') || '<b>뚜렷한 때 없음</b>'}</div><div class="is-low"><small>결정을 미룰 때</small>${r.avoid.map((m) => `<b>${when(m)}</b>`).join('') || '<b>뚜렷한 때 없음</b>'}</div></div>
<h3>단계별 첫 후보일</h3><table class="d-dates"><tbody>${Object.entries(STEPS)
    .map(([k, q]) => {
      const f = r.days[k][0];
      return `<tr><th>${q.name}</th><td><b>${ymd(f.d)} ${DOW_K[dow(f.d)]}요일</b></td><td>${f.n}일 중 1위</td></tr>`;
    })
    .join('')}</tbody></table>
<p class="d-note">60점이 보통이며 옮기기는 직장·이동·문서, 인정받기는 직장·사람·돈을 함께 봅니다. 날짜 순위는 각 단계의 평일 기준이며 실제 제안과 계약 조건이 우선입니다.</p>`,
)}
${page(
  'me',
  2,
  '나는 어떤 자리에서 크나',
  '때를 고르기 전에, 어디로 갈지부터 정합니다.',
  `<div class="d-type"><small>${esc(natal.label)} · 용신으로 본 ${ASK[r.yong].need}</small><strong>${G.type}</strong><p>${esc(working)}</p>${stageLine('career', c, today, Math.max(r.months[0].move, r.months[0].rise), r.months[0].mid)}${hourNotes(c).slice(-1).map((line) => `<small>${esc(line)}</small>`).join('')}</div><div class="d-duo"><div><small>오래 가는 곳</small><p>${esc(fit)}</p></div><div class="is-low"><small>빨리 지치는 곳</small><p>${esc(drain)}</p></div></div>
<h3>용신으로 본 ${ASK[r.yong].need} · 이직과 평가</h3><p>${esc(natal.action)}</p><ol class="d-ask">${interviewQuestions(r).map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
<h3>조건이 분명하지 않을 때</h3><p>${esc(follow)}</p><p>${esc(WARN[r.gi])}</p><h3>면접에서 나를 소개할 때</h3><p>${esc(INTRO[c.dm])}</p>`,
)}
${page(
  'map',
  3,
  '24개월 지도',
  '지금 지나는 달부터 절기가 바뀌는 날을 기준으로 나눴습니다.',
  `<div class="d-legend">${Object.values(LABEL)
    .map((l) => `<span class="is-${l.tone}">${l.name}</span>`)
    .join(
      '',
    )}</div><div class="d-map">${r.months.map((m) => `<div class="is-${LABEL[m.label].tone}${m === main ? ' is-main' : ''}"><small>${String(m.start.y).slice(2)}.${m.start.m}.${m.start.d}~${m.end.m}.${m.end.d}</small><b>${LABEL[m.label].name}</b><span>${tagOf(m)}</span><em>옮기기 <strong>${m.move}</strong></em><em>인정 <strong>${m.rise}</strong></em></div>`).join('')}</div>`,
)}
${page('good', 4, '이직을 검토할 때', '추천 순서와 옮기기 점수 순서는 다를 수 있어요. 인정받기와 준비 기간도 반영합니다.', r.picks.map((m, i) => card(m, 'move', ['가장 권하는 때', '다른 후보', '다른 후보'][i])).join(''))}
${page('stay', 5, '남을 때와 멈출 때', '현재 자리에서 제안할 일과 확답을 보류할 이유를 나눴습니다.', (r.stay.map((m) => card(m, 'rise', '남아서 얻을 때')).join('') || '<p>24개월 안에 자리를 지키며 얻는 힘이 두드러지는 달은 없습니다. 현재 자리에 남는다면 역할 변경에 대한 답을 들을 수 있는 면담 날짜부터 잡아 보세요.</p>') + (r.avoid.map((m) => card(m, 'avoid', '결정을 미룰 때')).join('') || '<p>별도로 결정을 미룰 후보는 없어요. 맡을 일이 달라지는 조건이라면 그 부분부터 다시 물어보세요.</p>'))}
${page(
  'days',
  6,
  '날짜 고르기',
  `${when(main)}에 맞춰 단계마다 평일 사흘씩 골랐습니다. 주요 명절과 정기 휴일을 제외했습니다. 임시 휴일과 회사 일정은 확인해 주세요.`,
  `<div class="d-steps">${Object.entries(STEPS)
    .map(([k,q], i) => {
      const hint = stageNotes[i];
      return `<div><h3>${q.name}</h3>${hint ? `<small class="d-basis">첫 후보 · ${esc([hint.label,hint.reason].filter(Boolean).join(' · '))}</small>` : ''}<p>${esc(hint?.action ?? q.why)}</p><ol>${r.days[k].map(dayRow).join('')}</ol></div>`;
    })
    .join('')}</div>
<h3>준비 순서와 두 번째 후보일에 할 일</h3><ol class="d-plan">${steps.map(([w, t, x]) => `<li><small>${w}</small><b>${t}</b><p>${x}</p></li>`).join('')}</ol>`,
)}
${page(
  'years',
  7,
  '이번을 놓치면',
  `‘${LABEL.both.name.replace('달', '해')}’는 옮기기와 인정받기 점수가 함께 높은 해입니다.`,
  `<table class="d-years"><thead><tr><th>해</th><th>옮기기</th><th>인정받기</th><th>어떤 해인가</th></tr></thead><tbody>${r.years.map((y) => `<tr${y === bestY ? ' class="is-main"' : ''}><th>${y.y}년</th><td><b class="t-${tone(y.move)}">${y.move}</b></td><td><b class="t-${tone(y.rise)}">${y.rise}</b></td><td>${LABEL[label(y.move, y.rise)].name.replace('달', '해')}</td></tr>`).join('')}</tbody></table>
${yearBasis ? `<small class="d-basis">${bestY.y}년 옮기기 · ${esc(yearBasis)} · ${yearFactor.value > 0 ? '도움' : '부담'}</small>` : ''}
${lone ? `<p>${lone}</p>` : ''}<p>${esc(laterMoveSummary(r.years, main.start.y))} ${esc(recognitionSummary(r.years, main.start.y))}</p>
${d ? `<h3>${r.years[0].y}년이 속한 대운</h3><p>${d.startYear}년부터 ${d.startYear + 9}년까지는 ${pillarLabel(d)} 대운입니다. ${cycleOpportunity(r.years,d,tenGod(c.dm, BR_MAIN[d.b]),workAngles)}</p>` : ''}${nx && nx.startYear - r.years[0].y <= 6 ? `<h3>${nx.startYear}년에 흐름이 바뀝니다</h3><p>이때부터 ${pillarLabel(nx)} 대운이 시작됩니다. ${cycleOpportunity(r.years,nx,tenGod(c.dm, BR_MAIN[nx.b]),workAngles)}</p>` : ''}
<div class="d-end"><b>결정하기 전에 살필 조건</b><p>${esc(condition)} ${esc(followThrough)}</p></div><p class="d-note">사주는 오래된 해석 체계이며 합격이나 연봉을 보장하지 않습니다. 계약 조건과 생활비는 따로 확인하고 정하세요.</p>`,
)}
</main>`;
  return { html: bookDocument('옮길까, 남을까', body, STYLE), r, verdict };
}
const STYLE = readFileSync(new URL('../styles/career.css', import.meta.url), 'utf8');
