import { readFileSync } from 'node:fs';
import { studentEdition } from '../content/student-editions.js';
import { studentAction, studentDay, studentNatal, studentNotes, studentTip } from './student-guidance.js';
import { editions } from '../content/editions.js';
import { editionGod, editionPlan, compareMonths, monthNotes, monthDecision, worksheet } from '../domain/editions.js';
import { reconsider } from '../content/edition-guidance.js';
import { taskLedger } from '../domain/edition-actions.js';
import { natalBasis } from '../domain/edition-evidence.js';
import { closeGap, editionJudgment, leadingAxis } from '../domain/edition-judgment.js';
import { fieldPassage, peakPlan, caseGuide, changeGuide, chartQuestion, dayGuide, monthGuide } from './edition-guidance.js';
import { jointChoices } from '../content/edition-crosschecks.js';
import { workbooks } from '../content/edition-workbook.js';
import { addDays, groupOf, isoDate, josa, daysIn, parseISO, dow, DOW_K } from '../engine/core.js';
import { monthScene } from '../domain/decision-scene.js';
import { dayReadingFactors, yearMonths } from '../engine/fortune.js';
import T from '../content/text.js';
import { esc } from '../site/util.js';
import { monthPillar } from '../engine/calendar.js';
import { laterWindows } from '../domain/later-edition.js';
import { laterLabel } from '../domain/later-voice.js';
import { lifeStage, stageNote } from '../domain/life-stage.js';
import { hourNotes } from '../engine/hour-check.js';
import { bookDocument } from './bundle-book.js';

const style = readFileSync(new URL('../styles/edition-book.css', import.meta.url), 'utf8');
const art = new Map();
export function portrait(id) {
  if (!art.has(id)) {
    const path = new URL('../../public/myod/' + editions[id].image + '.webp', import.meta.url);
    art.set(id, 'data:image/webp;base64,' + readFileSync(path).toString('base64'));
  }
  return art.get(id);
}

const heading = (n, label) => `<header><em>M.Y.O.D &nbsp; / &nbsp; ${n}</em><h2>${label}</h2></header>`;
export function editionSummary(id, now, stage) {
  const spec = stage === 'student' ? studentEdition(id) : editions[id];
  const [left, right] = spec.pair.map(label => stage === 'later' ? laterLabel(id, label) : label);
  return `${now.label} · ${left} ${now.scores[0]}점, ${right} ${now.scores[1]}점`;
}

// 종이에서도 웹 도구와 같은 계산 결과를 예시로 읽을 수 있다.
function paperPractice(id, spec, notes, today, group) {
  let fields = spec.fields.map((name,i)=>name+' ________ '+(spec.units?.[i] || ''));
  let example = '';
  if (notes.prompts) {
    fields = notes.prompts.map(label=>label+' __________________________');
  } else if (spec.offsets) {
    const date = isoDate(addDays(today,28));
    const rows = worksheet(id,[date],isoDate(today),spec);
    example = `<b>예시 · 시험일이 ${date}이라면</b><div class="ed-calc">${rows.map(s=>`<span>${esc(s)}</span>`).join('')}</div>`;
    fields.push(...spec.offsets.map((n,i)=>`${n}일 전 · ${spec.stages[i][0]} ________`));
  } else {
    const samples = id==='money' && !spec.student ? notes.example : [notes.example];
    const results = samples.map(row=>{
      const answers = worksheet(id,row,isoDate(today),spec);
      return id==='money' && !spec.student ? row[2]+'시간 · '+answers[1] : answers.join(' / ');
    });
    const legend = notes.legend.replace(/\{(\d+)\}/g, (_, index) => samples[0][index].toLocaleString('ko-KR'));
    example = `<b>${esc(legend)}</b><div class="ed-calc">${results.map(s=>`<span>${esc(s)}</span>`).join('')}</div>`;
    fields.push(spec.result+' __________________');
  }
  return `<aside class="ed-practice">${example}<p>${esc(spec.student ? spec.guide : reconsider[id][group] ?? notes.result)}</p></aside>
    <div class="ed-print"><b>${spec.result}</b>${notes.prompts || spec.student ? '' :`<p>${spec.guide}</p>`}
    <div class="ed-lines">${fields.map(line=>`<span>${esc(line)}</span>`).join('')}</div></div>`;
}

function weeklyPlan(id, chart, notes, { name, action, key, picks }, index, used) {
  const weekdays = picks.map(({ date }) => dow(parseISO(date)));
  const candidates = picks.map(p=>({d:parseISO(p.date),score:p.score}));
  const hint = !notes.student && dayGuide(id, chart, key, index, candidates, used, notes);
  // 두 번째 날도 그날의 일진으로 읽는다. 후보 순위는 유지하고 이미 쓴 과제는 재사용하지 않는다.
  const alternate = !notes.student && dayGuide(id, chart, key, index, candidates.slice(1), used, notes, candidates[0]);
  const dates = picks.map(({ score, date }, i) => {
    const cue = notes.student ? studentDay(chart, candidates[i].d, key, notes.weeks[index][i]) : i ? alternate : hint;
    const basis = cue ? [cue.label,cue.reason].filter(Boolean).join(' · ') : '';
    const fallback = [0,6].includes(weekdays[i]) ? notes.weekend : notes.outcomes;
    return `<div>${i ? '다른 날' : '첫 후보'} · ${score}점<strong>${date} (${DOW_K[weekdays[i]]})</strong>
      <small>${esc(basis)}</small><p>${esc(cue?.action ?? fallback[index] ?? action)}</p></div>`;
  });
  return `<article><b>${index + 1}주차 · ${name} · ${T.catName[key]} 기준</b>
    <div class="ed-dates ed-choices">${dates.join('')}</div></article>`;
}

// 기준 달을 놓쳤을 때 두 조건을 모두 지킬 수 있는지 기존 24개월 표에서 확인한다.
export function nextWindow(spec, months, current) {
  const remaining = months.slice(months.indexOf(current)+1);
  if (!remaining.length) return '';
  const match = remaining.find(m=>m.scores.every((n,i)=>n>=current.scores[i]));
  if (match) {
    const [a,b] = match.scores.map((score,i)=>score-current.scores[i]);
    const [left,right] = spec.pair;
    const gain = delta => delta ? delta+'점 상승' : '동점';
    const change = a===b ? (a ? '둘 다 '+a+'점 상승' : '둘 다 동점')
      : gain(a)+' · '+gain(b);
    const interim = remaining.slice(0,remaining.indexOf(match));
    const early = current.scores.map((score,i)=>interim.find(m=>m.scores[i]>=score));
    const held = remaining[remaining.indexOf(match)+1]?.scores.every((v,i)=>v>=current.scores[i]);
    if (early.every(Boolean)) return `${josa(left,'은/는')} ${early[0].label}, ${josa(right,'은/는')} ${early[1].label}에 먼저 이달 수준에 닿아요. ${josa(left,'과/와')} ${josa(right,'이/가')} 모두 이달 점수 이상인 다음 기회는 ${match.label}이에요(${change}).`;
    if (early.some(Boolean)) {
      const i = early[0] ? 0 : 1;
      return `${josa(spec.pair[i],'은/는')} ${early[i].label}에 먼저 이달 점수에 닿지만 ${spec.pair[1-i]}까지 함께 보려면 ${match.label}이 첫 기회예요(${change}).`;
    }
    if (!interim.length) return held
      ? `바로 다음 달인 ${match.label}부터 두 달 연속, ${josa(left,'과/와')} ${right} 모두 이달 수준 이상이에요.`
      : `한 달만 미뤄도 ${match.label}에는 ${left} ${gain(a)}, ${right} ${gain(b)}입니다.`;
    const waits = interim.length;
    if (a!==b) return `다음 ${waits}개월은 ${josa(left,'과/와')} ${right} 모두 이달보다 낮다가 ${match.label}에 회복합니다. 이달보다 ${left} ${gain(a)}, ${right} ${gain(b)}입니다.`;
    return `${josa(left,'과/와')} ${josa(right,'이/가')} 모두 이달 점수 이상인 다음 기회는 ${match.label}이에요(${change}).`;
  }
  const next = current.scores.map((score,i)=>remaining.find(m=>m.scores[i]>=score));
  if (next.every(Boolean)) return `각 점수를 다시 만나는 첫 달은 ${spec.pair[0]} ${next[0].label}, ${spec.pair[1]} ${next[1].label}로 갈리고, 두 조건을 동시에 지킬 달은 남아 있지 않아요.`;
  if (next.some(Boolean)) {
    const i = next[0] ? 0 : 1;
    return `${josa(spec.pair[i],'은/는')} ${next[i].label}에 다시 이달 점수 이상이 되지만 ${josa(spec.pair[1-i],'은/는')} 남은 달에 이 점수까지 오르지 않아요.`;
  }
  return '남은 기간에는 두 항목 모두 이달 점수를 다시 만나기 어려워요.';
}

// 각 항목에서 차순위 달이 얼마나 가까운지 본다. 두 후보가 같은 달인지는 별도로 판단한다.
export function jointPriority(peak, runners) {
  const [left, right] = runners.map((row, i) => peak.scores[i] - row.scores[i] >= closeGap);
  if (left && right) return null;
  return left ? 0 : right ? 1 : 2;
}

function sharedWindow(spec, peaks, shared) {
  const loss = peaks.map((p,i)=>p.scores[i]-shared.scores[i]);
  const [left,right] = spec.pair;
  const when = shared.label;
  const scores = `${left} ${shared.scores[0]}점, ${right} ${shared.scores[1]}점`;
  if (!loss[0] && !loss[1]) return `첫 최고점은 따로 오지만 ${when}에는 두 최고점이 겹쳐요(${scores}).`;
  if (loss.includes(0)) {
    const i = loss.indexOf(0);
    return `${when}에는 ${spec.pair[i]} 최고점을 그대로 지키면서 ${spec.pair[1-i]}도 최고점과 ${loss[1-i]}점 차이예요(${scores}).`;
  }
  const i = Number(loss[0]>loss[1]);
  const cost = loss[0]===loss[1] ? `두 항목에서 똑같이 ${loss[0]}점씩`
    : `${josa(spec.pair[i],'은/는')} ${loss[i]}점, ${josa(spec.pair[1-i],'은/는')} ${loss[1-i]}점`;
  return `${when}에는 ${scores}으로, 각 최고점보다 ${cost} 낮습니다.`;
}

function turningPoint(id, chart, months, notes, chosen, spec) {
  const [now,...rest] = months;
  const better = rest.find(m=>m.scores.every((v,i)=>v>now.scores[i]));
  const label = better ? `${better.label} · 두 항목이 처음으로 이번 달을 함께 앞서요`
    : '남은 23개월에는 두 항목 모두 이번 달보다 높은 달이 없어요';
  const later = better ?? rest.reduce((a,b)=>Math.min(...a.scores)>=Math.min(...b.scores)?a:b);
  const axis = Number(later.scores[1]-now.scores[1] > later.scores[0]-now.scores[0]);
  const hint = better && !spec.student && changeGuide(id,chart,now,later,axis,chosen);
  const change = later.scores.map((v,i)=>{
    const d = v-now.scores[i];
    return spec.pair[i]+' '+(d===0?'동점':Math.abs(d)+'점 '+(d>0?'상승':'하락'));
  });
  const compare = better ? '이번 달과 비교' : later.label+' · 두 점수 중 낮은 쪽이 가장 높은 후보';
  return `<div class="ed-turn"><b>${label}</b><small>${compare} · ${change.join(' / ')}</small>
    ${hint ? `<small>${esc(hint.label)}</small>` : ''}<p>${esc(hint ? hint.reason+' '+hint.action : (better ? notes.lift : notes.limit))}</p></div>`;
}

const side = ([a, b]) => (Math.abs(a - b) < closeGap ? 2 : a > b ? 0 : 1);
const axis = m => leadingAxis(m.scores);

// 견본도 앞에서 사용한 조언을 제외한 뒤 같은 달의 실제 노트를 고른다.
export function stageLine(id, chart, today, score, midpoint = { ...today, d: 15 }) {
  const note = stageNote(chart, today, monthPillar(midpoint), id, score);
  return note ? `<p><b>${esc(note.label)}</b> ${esc(note.text)}</p>` : '';
}

export function editionPassages(id, chart, { months, peaks }, previous, spec = editions[id]) {
  const notes = spec.student ? studentNotes(id, spec) : workbooks[id], now = months[0];
  const chosen = taskLedger(id, previous);
  const natal = spec.student ? studentNatal(id, chart, axis(now), chosen) : chartQuestion(id,chart);
  chosen.add(natal.action);
  // 무료 미리보기와 같은 쪽을 먼저 읽는다.
  const judgment = editionJudgment(id,chart,now,spec);
  const current = spec.student ? studentTip(id,spec,chart,now,judgment?.axis ?? axis(now),judgment?.cause) : monthGuide(id,chart,now,axis(now),chosen,undefined,judgment);
  const runners = peaks.map((peak,n)=>months.filter(m=>m!==peak)
    .reduce((a,b)=>b.scores[n]>a.scores[n]?b:a));
  const peakNotes = peaks.map((m,n)=>spec.student ? studentTip(id,spec,chart,m,n,null,chosen) : monthGuide(id,chart,m,n,chosen,peakPlan(id,months,m,n,runners[n])));
  const turning = turningPoint(id,chart,months,notes,chosen,spec);
  const group = natalBasis(chart).index;
  if (!spec.student) chosen.add(reconsider[id][group] ?? notes.result);
  const cases = spec.cases.map(([title], i) => {
    const m = months[i];
    const variant = side(m.scores);
    const { chosen:[situation,example,response], label } = spec.student
      ? { chosen: notes.cases[i], label: studentTip(id,spec,chart,m,axis(m)).label }
      : caseGuide(id,chart,m,i,variant,notes,chosen,months[i+1]);
    const context = variant === 2 ? '두 점수가 비슷할 때' : josa(spec.pair[variant], '이/가')+' 앞설 때';
    return { title, m, context, label, situation, example, response };
  });
  return { natal, chosen, judgment, current, runners, peakNotes, turning, group, cases, notes };
}

export function editionBook(id, chart, person, today, previous) {
  const stage = lifeStage(chart.birth, today), student = stage === 'student';
  const spec = student ? studentEdition(id) : editions[id];
  const { months, peaks, steps } = editionPlan(id, chart, today);
  const [first, second] = peaks, now = months[0], last = months.at(-1);
  const [left, right] = spec.pair;
  const later = stage === 'later';
  const summary = editionSummary(id, now, stage);
  const focus = side(now.scores);
  const { natal, chosen, judgment, current, runners, peakNotes, turning, group, cases: rows, notes } = editionPassages(id, chart, { months, peaks }, previous, spec);
  const cases = rows.map(({ title, m, context, label, situation, example, response }, i) =>
    `<article data-case><b>0${i + 1} &nbsp; ${esc(title)}</b><small>${m.label} · ${context}${label ? ' · '+esc(label) : ''}</small><p>${esc(situation)}</p>
      <p class="ed-example">${esc(example)}</p><p>${esc(response)}</p></article>`);
  const order = first===second ? 2 : months.indexOf(first)<months.indexOf(second) ? 0 : 1;
  const onset = order===2 ? '두 항목의 첫 최고점이 겹쳐요' : (order ? right : left)+' 쪽 최고점이 먼저 와요';
  const shared = months.find(m=>m.scores.every((v,i)=>peaks[i].scores[i]-v<closeGap));
  const priority = order === 2 ? jointPriority(first, runners) : null;
  const overlap = !student && priority !== null ? jointChoices[id][priority]
    : shared && first !== second ? sharedWindow(spec,peaks,shared) : notes.peak[order];
  chosen.add(overlap);
  const { split, together, equal } = notes;
  const decision = { split, together, equal, pair: spec.pair };
  const bars = (m) =>
    m.scores
      .map(
        (score, n) =>
          `<div class="ed-bar"><span>${spec.pair[n]}</span><i><u style="width:${score}%"></u></i><b>${score}점</b></div>`,
      )
      .join('');
  const bestSoon = months.slice(1, 4).reduce((a, b) => (Math.max(...b.scores) > Math.max(...a.scores) ? b : a));
  const years = new Map();
  const windows = months.map((m) => {
    if (!years.has(m.y)) years.set(m.y, yearMonths(chart, m.y, { areaReadings: true }));
    const field = years.get(m.y)[m.m - 1].cats.find((c) => c.key === id);
    // 독립적인 두 지표를 쓰는 책에는 원래 월운 점수도 구분해서 실어 둔다.
    const task = notes.choice[side(m.scores)];
    const ledger = m === now || m === bestSoon ? chosen : taskLedger(id,chosen);
    const review = student ? studentTip(id,spec,chart,m,1-axis(m),null,ledger) : monthGuide(id,chart,m,1-axis(m),ledger);
    const lead = student && studentTip(id,spec,chart,m,axis(m),null,ledger);
    const reading = student ? lead.label+' — '+lead.reason+' '+lead.action : fieldPassage(id,chart,m,field,ledger,review);
    return { label:m.label, scores:m.scores, reading,
      review:review && { label:review.label, action:review.action, reason:review.reason }, field:field.name, score:field.score,
      task: spec.axes ? task : `${task} · ${field.name} ${field.score}점` };
  });
  const selected = [0, months.indexOf(bestSoon)];
  const [leftMonth, rightMonth] = selected.map((i) => windows[i]);
  // 무료 견본은 두 달의 점수만 비교한다. 구매본은 다음 후보 월의 실제
  // 분야별 일진을 별도로 확인한다. 일진과 월별 두 지표가 같은 척도는 아니다.
  const {y,m}=bestSoon;
  const daily=Array.from({length:daysIn(y,m)},(_,index)=>{
    const d=index+1;
    const peers=dayReadingFactors(chart,{y,m,d});
    return { ...peers.find(r=>r.key===id),d,peers };
  });
  const plan=monthScene(id,daily,chosen);
  if (plan) {
    const {day,peer,scene,action}=plan;
    const tag=day.main[0]+(day.main[1]<0?' 부담':' 도움');
    const constraint=peer ? ' · '+T.catName[peer.key]+' '+peer.score+'점에 같은 '+peer.main[0]+(peer.main[1]<0?' 부담':' 도움') : '';
    const advice=bestSoon.label+' '+day.d+'일 · '+rightMonth.field+' 일진 '+day.score+'점 · '+tag+constraint+' — '+(student ? studentAction(id, axis(bestSoon), groupOf(editionGod(chart,bestSoon)), chosen) : scene+' '+action);
    decision.comparison = { first:leftMonth.label, second:rightMonth.label, advice };
  } else {
    const changes = bestSoon.scores.map((v,i)=>v-now.scores[i]);
    const delta = Math.max(...changes.map(Math.abs));
    const changed = changes.findIndex(d=>Math.abs(d)===delta);
    if (!student && delta>=closeGap && Math.abs(changes[1-changed])!==delta) {
      const [weaker,stronger] = changes[changed]>0 ? [now,bestSoon] : [bestSoon,now];
      const detail = changeGuide(id,chart,weaker,stronger,changed,chosen);
      if (detail) {
        const advice = stronger.label+'의 '+spec.pair[changed]+' · '+detail.label+' — '+detail.reason+' '+detail.action;
        decision.comparison = { first:leftMonth.label, second:rightMonth.label, advice };
      }
    }
  }
  // 화면·인쇄·다시 선택한 달 모두 같은 원고와 같은 항목 이름을 사용한다.
  if (later) laterWindows(id, chart, months, windows, decision, selected[1]);
  const comparison = { ...spec, pair: decision.pair };
  // 이 문장은 조언이 아니라 다음 후보와 실제 점수 차이다.
  rightMonth.reading = [rightMonth.reading, nextWindow(comparison, months, bestSoon)].join(' ').trim();
  const alternatives = peaks.map((peak, n) => {
    const next = runners[n];
    const other = 1-n, diff = peak.scores[other]-next.scores[other];
    const hint = peakNotes[n];
    // 기본 비교에서 같은 달의 근거를 읽게 되면 최고점 카드에서는 그때 할 일만 먼저 싣는다.
    const duplicate = student && (peak === now || peak === bestSoon);
    const action = hint ? (duplicate ? hint.action : hint.reason+' '+hint.action) : (diff < 0 ? notes.tradeoff[n] : spec.actions[n]);
    const trade = diff<0 ? `${josa(spec.pair[other],'은/는')} 오히려 이때 ${-diff}점 더 높아요.`
      : diff>0 ? `이때는 ${spec.pair[other]} 점수도 ${diff}점 낮아요.`
        : `${spec.pair[other]} 점수는 두 달이 같아요.`;
    return `<article><b>${spec.pair[n]} · ${peak.label} · ${peak.scores[n]}점</b><small>${next.scores[n] === peak.scores[n] ? '공동 최고' : '다른 후보'} &nbsp; ${next.label} · ${next.scores[n]}점 &nbsp; ${trade}</small>${hint ? `<small>${esc(hint.window ?? '살필 조건')} · ${esc(hint.label)}</small>` : ''}<p>${esc(action)}</p></article>`;
  });
  const body = `<main class="fortune-book ed-book" data-book-version="edition-1" data-edition="${id}"${later ? ' data-later' : student ? ' data-student' : ''}>
    <nav>${[
      ['answer', '한눈에'],
      ['map', '24개월'],
      ['windows', '두 달 비교'],
      ['cases', '실전 노트'],
      ['days', '내 일정'],
    ]
      .map(([anchor, title]) => `<a href="#${anchor}">${title}</a>`)
      .join('')}</nav>
    <section id="answer">
    <div class="ed-cover"><div><b>M.Y.O.D &nbsp; / &nbsp; ${spec.name}</b><h1>${spec.title}</h1><small data-reader>${esc(person.name || '나')} · ${now.label}부터</small></div><img alt="" src="${portrait(id)}"></div>
    <h2>${now.label} · ${notes.choice[focus]}</h2>${bars(now)}
    <div class="ed-reason"><small>${esc(natal.label)}</small><p>${esc(natal.action)}</p>
    ${hourNotes(chart).slice(-1).map(line => `<small>${esc(line)}</small>`).join('')}${stageLine(id, chart, today, Math.max(...now.scores))}${judgment ? `<p data-judgment>이번 달 ${esc(judgment.text)}</p>` : ''}${current ? `<small>${esc(current.label)}</small>` : ''}<p>${esc(student ? current.action : current ? current.reason+' '+current.action : (focus === 2 ? notes.close : spec.focus[focus]))}</p></div>
    <h2>${onset}</h2><p>${overlap}</p>
    ${alternatives.join('')}
    <p class="ed-note">${spec.caution}</p></section>
    <section id="map">${heading('02', notes.map)}
    <p>${now.label} ~ ${last.label} · 양력 24개월</p>
    <div class="ed-grid">${months.map((m) => `<div class="ed-period${peaks.includes(m) ? ' peak' : ''}"><b>${m.label}</b>${bars(m)}</div>`).join('')}</div>
    ${turning}
    <p class="ed-note">${student ? notes.basis : spec.basis} 점수는 매달 15일의 절기로 계산했고, 절기가 바뀌는 4~8일쯤 전까지는 앞 달의 흐름에 가까워요. ${closeGap}점 미만 차이는 비슷하게 읽고, 각 항목의 첫 최고점은 연두색으로 표시했어요. 사건이 일어날 확률은 아니에요.</p></section>
    <section id="windows">${heading('03', '두 달을 나란히 보면')}
    <p class="ed-note">기본 비교 · 이번 달과 다음 석 달 중 두 항목을 통틀어 최고점이 나온 첫 달<br>순위 · 항목별 24개월 기준, 동점은 공동 순위</p>
    <div data-windows="${esc(JSON.stringify(windows))}" data-second="${selected[1]}" data-decision="${esc(JSON.stringify(decision))}"></div>
    <div class="ed-comparison">
      <div class="ed-dates">${compareMonths(comparison, leftMonth, rightMonth)
        .map((t) => `<div>${esc(t)}</div>`)
        .join('')}</div>
      ${monthNotes(comparison, windows, leftMonth, rightMonth).map((w) => `<article><b>${w.label} · ${esc(w.task)}</b><p><strong>${esc(w.summary)}</strong></p><p>${esc(w.text)}</p>${w.review ? `<small>${esc(w.review.label)}</small><p>${esc(w.review.reason)} ${esc(w.review.action)}</p>` : ''}</article>`).join('')}
      <p class="ed-example">${esc(monthDecision(windows,leftMonth,rightMonth,decision))}</p>
    </div>
    <p class="ed-note">${student ? `각 달의 ${josa(left,'과/와')} ${right} 점수에 영향을 준 근거를 살펴보세요.` : spec.axes ? `해설은 두 점수 중 ${leftMonth.field}의 월운을 풀었어요.` : `${josa(leftMonth.field,'은/는')} 연간 운세의 월별 점수로, 이 책의 두 항목과 계산 기준이 달라요.`}</p>
    </section>
    <section id="cases">${heading('04', spec.tool)}
    <div data-worksheet></div>
    <small>이달부터 세 달의 두 점수와 각 달에 작용한 근거를 살핀 예시</small>
    ${cases.join('')}
    ${paperPractice(id,spec,notes,today,group)}
    <small class="ed-online">입력값은 전송하지 않으며 PDF에도 남지 않아요.</small></section>
    <section id="days">${heading('05', '네 주 동안 직접 해 볼 일')}
    <p class="ed-note">${isoDate(addDays(today,1))} ~ ${isoDate(addDays(today,28))} · 매주 해당 분야의 일간 점수가 높은 두 날<br>동점은 이른 날짜부터 표시해요. ${student ? notes.date : '첫 후보의 일진을 참고하되 휴무나 마감이 겹치면 다른 날을 쓰세요.'}</p>
    ${steps.map((step, i) => weeklyPlan(id, chart, notes, { ...step, name: spec.stages[i][0] }, i, chosen)).join('')}</section>
  </main>`;
  return { html: bookDocument(spec.name, body, style), summary, through: last.through, tg: editionGod(chart, now) };
}
