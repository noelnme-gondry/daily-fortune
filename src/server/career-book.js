import { readFileSync } from 'node:fs';
import { portrait } from './edition-book.js';
import { bookDocument } from './bundle-book.js';
import { STEM_EL, BR_EL, BR_MAIN, tenGod, pillarLabel, elRel, DOW_K, STEM_H, BR_H } from '../engine/core.js';
import { daeunAt } from '../engine/chart.js';
import {
  CAL,
  label,
  careerMonths,
  QUESTIONS,
  CATS,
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
} from '../content/career.js';
import { esc } from '../site/util.js';
const Q = QUESTIONS.career,
  v = (o) => o.y * 1e4 + o.m * 100 + o.d;
const md = (o) => `${o.m}월 ${o.d}일`,
  ymd = (o) => `${o.y}년 ${md(o)}`;
// 달을 설명하는 이유는 그 달의 기둥에서만 고른다. 해의 기운을 넣으면 1년 내내 같은 이유가 나온다.
function drivers(c, date, q) {
  const [[ev]] = monthParts(c, date),
    map = new Map();
  Object.entries(q.mix).forEach(([k, w]) =>
    ev.acc[CATS.indexOf(k)].forEach((x, key) => map.set(key, (map.get(key) || 0) + x * w)),
  );
  for (const k of new Set(ev.acc.flatMap((m) => [...m.keys()]))) if (q.sig[k]) map.set(k, (map.get(k) || 0) + q.sig[k]);
  return [...map].filter(([k]) => SIGNAL[k]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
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
  const main = soon[0].move >= 60 ? soon[0] : all.find((m) => m.move >= 62) || soon[0];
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
    next = c.daeun.find((d) => d.startYear > y0);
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
    yong: elRel(dmEl, c.roles.yong),
    gi: elRel(dmEl, c.roles.gi),
    cur,
    next,
    today,
  };
}

// 한 달의 이유 두 문장. 한 책 안에서 같은 문장을 두 번 쓰지 않는다.
function reasons(m, used, { want = 'move', c } = {}) {
  const out = [],
    seen = new Set();
  const take = (axis, sign, n) => {
    for (const [k, x] of m.tags[axis]) {
      if (n <= 0) break;
      const column = (axis === 'move' ? 1 : 3) + (x < 0 ? 1 : 0);
      const pool = [SIGNAL[k][column], SIGNAL_VARIANTS[k]?.[column]].filter(Boolean);
      if ((c.dm + m.start.m + m.start.y) % 2) pool.reverse();
      const text = pool.find((t) => !used.has(t));
      if (!text || seen.has(k) || (sign && Math.sign(x) !== sign)) continue;
      used.add(text);
      seen.add(k);
      out.push(text);
      n--;
    }
  };
  if (want === 'move') {
    take('move', 1, 2);
    take('rise', m.rise >= 60 ? 1 : -1, 1);
  }
  if (want === 'rise') {
    take('rise', 1, 2);
    if (m.move < 55) take('move', -1, 1);
  }
  if (want === 'avoid') {
    take(m.move <= m.rise ? 'move' : 'rise', -1, 1);
    take(m.move <= m.rise ? 'rise' : 'move', -1, 1);
  }
  // 신호가 모자라면 오행으로 채운다. 달의 지지 → 천간 순서로 본다.
  const axis = want === 'avoid' ? (m.move <= m.rise ? 'move' : 'rise') : want,
    [[ev]] = monthParts(c, m.mid);
  for (const e of [BR_EL[ev.p.b], STEM_EL[ev.p.s]]) {
    if (out.length >= 2) break;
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
    if (out.length >= 2) break;
    if (!used.has(t)) {
      used.add(t);
      out.push(t);
    }
  }
  return out;
}
const EL = ['목(木)', '화(火)', '토(土)', '금(金)', '수(水)'];
// 지도의 짧은 말은 그 달의 이름과 같은 방향의 신호에서만 고른다.
const tagOf = (m) => {
  const low = m.label === 'hold',
    rows = low
      ? [...m.tags.move, ...m.tags.rise].sort((a, b) => a[1] - b[1])
      : m.tags[m.label === 'rise' ? 'rise' : 'move'],
    hit = low ? rows.find(([, x]) => x < 0) : rows[0];
  return hit ? SIGNAL[hit[0]][0] : low ? '힘이 고르게 빠짐' : '잔잔한 흐름';
};
const tone = (s) => (s >= 75 ? 'best' : s >= 62 ? 'good' : s >= 48 ? 'mid' : 'low');

export function laterMoveSummary(years, recommendedYear) {
  const later = years.filter(row => row.y > recommendedYear);
  if (!later.length) return `추천한 달이 속한 ${recommendedYear}년이 표의 마지막 해입니다. 이후 연도는 이 표에서 비교할 수 없습니다.`;
  const peak = Math.max(...later.map(row => row.move));
  const winners = later.filter(row => row.move === peak).map(row => row.y + '년');
  const score = winners.length > 1 ? `공동 ${peak}점` : `${peak}점`;
  const top = `추천한 달이 속한 ${recommendedYear}년 이후, 표에서 옮기기 점수가 가장 높은 해는 ${winners.join('·')}(${score})입니다.`;
  return peak >= 60 ? top : top + ' 다만 이 기간에는 옮기기 기운이 뚜렷한 해가 없습니다.';
}

export function careerBook(c, person, today) {
  const r = careerDeep(c, today),
    { main } = r,
    name = person.name || '나',
    used = new Set(),
    actUsed = {};
  const G = GROUP[r.g],
    act = (m, want) => {
      const col = ['move', 'rise', 'avoid'].indexOf(want),
        rows = m.tags[want === 'avoid' ? (m.move <= m.rise ? 'move' : 'rise') : want];
      for (const [k, x] of rows) {
        const t = Math.sign(x) === (want === 'avoid' ? -1 : 1) && ACT[k]?.[col];
        if (t && !used.has(t)) {
          used.add(t);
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
  const good = r.months.filter((m) => m.label === 'both' || m.label === 'move').length;
  const near = v(r.range.apply[0]) <= v(addDays(today, 30)),
    weak = main.move < 60;
  const firstRise = r.stay.find((m) => m.i < main.i && v(m.start) > v(today));
  const verdict = weak
    ? '지금은 이직을 서두르기보다 현재 역할과 조건을 먼저 점검해 보세요.'
    : near
      ? '가까운 시기에 기회가 있어요. 지원할 곳과 지금 자리를 비교해 보세요.'
      : firstRise
        ? `${month(firstRise)}에는 평가 면담을, ${month(main)}에는 새 자리와의 조건 비교를 권해요.`
        : `${month(main)}에 조건을 비교할 수 있도록 지원 일정을 잡아 보세요.`;
  const sub = weak
    ? `두 점수를 함께 살핀 후보 기간에도 옮기기는 60점 미만입니다. 꼭 움직여야 한다면 아래 일정을 참고하세요.`
    : `24개월 가운데 옮기기가 62점 이상인 달은 ${good}번입니다. 가까운 1년을 우선하고 인정받기 점수도 함께 고려했습니다.${r.later ? ` 더 기다릴 수 있다면 ${when(r.later)}이 한 단계 더 좋습니다.` : ''}`;
  const mini = (m) =>
    `<div class="d-two"><span>옮기기</span><i class="is-${tone(m.move)}"><u style="width:${m.move}%"></u></i><b>${m.move}</b><span>인정받기</span><i class="is-${tone(m.rise)}"><u style="width:${m.rise}%"></u></i><b>${m.rise}</b></div>`;
  const card = (m, want, title) =>
    `<article class="d-month is-${LABEL[m.label].tone}"><header><small>${esc(title)}</small><h4>${when(m)}</h4><em>${LABEL[m.label].name}</em></header>${mini(m)}<p>${reasons(m, used, { want, c }).map(esc).join(' ')}</p><p class="d-do"><b>이렇게 하세요</b> ${esc(act(m, want))}</p></article>`;
  const page = (id, no, title, lead, body) =>
    `<section class="d-page" id="${id}"><header class="d-head"><b>${no}</b><h2>${esc(title)}</h2><p>${esc(lead)}</p></header>${body}</section>`;
  const dayRow = ({ d, n }, i) =>
    `<li${i === 0 ? ' class="is-first"' : ''}><b>${String(d.y).slice(2)}.${d.m}.${d.d}</b><span>${DOW_K[dow(d)]}</span><em>${n}일 중 ${i + 1}위</em></li>`;
  const pl = (pos) =>
    c.pillars[pos]
      ? `<td><b class="el-${STEM_EL[c.pillars[pos].s]}">${STEM_H[c.pillars[pos].s]}</b><b class="el-${BR_EL[c.pillars[pos].b]}">${BR_H[c.pillars[pos].b]}</b></td>`
      : '<td class="is-empty">시간<br>모름</td>';
  const bestY = [...r.years].sort((a, b) => b.move - a.move)[0],
    bestR = [...r.years].sort((a, b) => b.rise - a.rise)[0];
  const mainY = r.years.find((y) => y.y === main.start.y);
  const lone =
    mainY && mainY.move < 60 && !weak
      ? `${mainY.y}년은 한 해 전체로 보면 움직임이 크지 않은 해입니다. 그래서 아무 때나 옮기기보다 ${md(main.start)}부터 시작되는 한 달을 골라 움직이는 것이 중요합니다.`
      : '';
  const steps = [];
  const today1 = addDays(today, 1);
  if (firstRise && !near)
    steps.push([
      when(firstRise),
      '현재 직장에서 평가 면담 잡기',
      '평가 면담을 잡고, 올해 한 일을 숫자로 정리해 보여 주세요. 여기서 얻은 직함과 연봉이 다음 자리의 출발선이 됩니다.',
    ]);
  steps.push([
    near ? range(today1, r.range.apply[1]) : range(addDays(r.range.apply[0], -30), addDays(r.range.apply[0], -1)),
    near ? '이력서 고치고 바로 보내기' : '이력서와 결과물 고치기',
    near ? `시간이 많지 않습니다. ${PLAN.resume[r.g]}` : PLAN.resume[r.g],
  ]);
  if (!near) steps.push([range(r.range.apply[0], r.range.apply[1]), '지원서 보내기', PLAN.apply[r.g]]);
  steps.push([
    range(r.range.meet[0], r.range.meet[1]),
    '면접 보기',
    '2장에 적은 질문 세 개를 꼭 물어보세요. 대답을 피하는 것도 대답입니다.',
  ]);
  steps.push([
    range(r.range.deal[0], r.range.leave[1]),
    '조건을 글로 받고, 그다음에 퇴사 말하기',
    `글로 받을 것은 ${PLAN.paper[r.yong]}입니다. ${PLAN.tell[r.g]}`,
  ]);
  if (firstRise && !near) {
    const dates = [firstRise.start, addDays(r.range.apply[0], -30), r.range.apply[0], r.range.meet[0], r.range.deal[0]];
    const sorted = steps.map((step, i) => ({ step, date: dates[i] })).sort((a, b) => v(a.date) - v(b.date));
    steps.splice(0, steps.length, ...sorted.map((item) => item.step));
  }
  const d = r.cur,
    nx = r.next;
  const body = `<main class="fortune-book d-book" data-book-version="career-1">
<nav class="book-jump book-nav" aria-label="직장운 목차"><a href="#answer">결론</a><a href="#me">면접</a><a href="#map">24개월</a><a href="#days">날짜</a></nav>
<header class="book-cover d-cover"><div class="book-cover-frame"><p class="book-brand"><img class="ed-career-bird" src="${portrait('career')}" alt="">M.Y.O.D</p><p class="book-cover-year">옮길까 남을까</p><p class="book-cover-kicker">직장운 강화판 · 앞으로 24개월</p><h1>${esc(name)}의 자리</h1><table class="book-pillars"><tbody><tr>${['hour', 'day', 'month', 'year'].map(pl).join('')}</tr></tbody></table><p class="book-cover-date">${c.birth.y}.${c.birth.m}.${c.birth.d} · ${esc(c.timeLabel)} · ${c.gender === 'M' ? '남성' : '여성'}<br>${ymd(today)} 기준으로 이번 절기부터 24개월을 살폈습니다.</p></div></header>
${page(
  'answer',
  1,
  '먼저, 답부터',
  '바쁘면 이 한 장만 읽으세요.',
  `<div class="d-answer"><small>${weak ? '꼭 옮긴다면' : '가장 권하는 때'}</small><strong>${when(main)}</strong><p>${esc(verdict)}</p></div><p>${esc(sub)}</p>${mini(main)}
<div class="d-three"><div><small>다른 후보</small>${
    r.picks
      .slice(1)
      .map((m) => `<b>${when(m)}</b>`)
      .join('') || '<b>뚜렷한 때 없음</b>'
  }</div><div><small>남아서 얻을 때</small>${r.stay.map((m) => `<b>${when(m)}</b>`).join('') || '<b>뚜렷한 때 없음</b>'}</div><div class="is-low"><small>결정을 미룰 때</small>${r.avoid.map((m) => `<b>${when(m)}</b>`).join('') || '<b>뚜렷한 때 없음</b>'}</div></div>
<h3>이 날짜부터 달력에 적으세요</h3><table class="d-dates"><tbody>${Object.entries(STEPS)
    .map(([k, q]) => {
      const f = r.days[k][0];
      return `<tr><th>${q.name}</th><td><b>${ymd(f.d)} ${DOW_K[dow(f.d)]}요일</b></td><td>${f.n}일 중 1위</td></tr>`;
    })
    .join('')}</tbody></table>
<p class="d-note">옮기기는 직장·이동·문서를, 인정받기는 직장·사람·돈을 함께 봅니다. 실제 제안과 계약 조건을 우선해 주세요. 60점이 보통입니다. 날짜 순위는 그 단계에 쓸 수 있는 평일끼리 비교한 것입니다.</p>`,
)}
${page(
  'me',
  2,
  '나는 어떤 자리에서 크나',
  '때를 고르기 전에, 어디로 갈지부터 정합니다.',
  `<div class="d-type"><small>일터에서의 나</small><strong>${G.type}</strong><p>${esc(c.strong ? G.strong : G.weak)}</p></div><div class="d-duo"><div><small>오래 가는 곳</small><p>${esc(G.fit)}</p></div><div class="is-low"><small>빨리 지치는 곳</small><p>${esc(G.drain)}</p></div></div>
<h3>면접에서 확인할 조건 · ${ASK[r.yong].need}</h3><p>당신의 사주에서 균형을 잡아 주는 기운을 일터의 말로 옮기면 이것입니다. 면접에서 아래 세 가지를 물어보세요.</p><ol class="d-ask">${ASK[r.yong].q.map((q) => `<li>${esc(q)}</li>`).join('')}</ol>
<h3>이런 곳은 한 번 더 살피세요</h3><p>${esc(WARN[r.gi])}</p><h3>면접에서 나를 소개할 때</h3><p>${esc(INTRO[c.dm])}</p>`,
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
${page('good', 4, '이직을 검토할 때', '왜 이때인지, 그 달에 무엇을 할지.', r.picks.map((m, i) => card(m, 'move', ['가장 권하는 때', '다른 후보', '다른 후보'][i])).join(''))}
${page('stay', 5, '남을 때와 멈출 때', '옮기지 않는 달에도 할 일이 있습니다.', (r.stay.map((m) => card(m, 'rise', '남아서 얻을 때')).join('') || '<p>24개월 안에 자리를 지키며 얻는 힘이 두드러지는 달은 없습니다. 남기로 했다면 기대를 낮추고 맡은 일을 줄이는 데 힘을 쓰세요.</p>') + (r.avoid.map((m) => card(m, 'avoid', '결정을 미룰 때')).join('') || '<p>반대로 꼭 피해야 할 만큼 낮은 달도 없습니다.</p>'))}
${page(
  'days',
  6,
  '날짜 고르기',
  `${when(main)}에 맞춰 단계마다 평일 사흘씩 골랐습니다. 주요 명절과 정기 휴일을 제외했습니다. 임시 휴일과 회사 일정은 확인해 주세요.`,
  `<div class="d-steps">${Object.entries(STEPS)
    .map(([k, q]) => `<div><h3>${q.name}</h3><p>${q.why}</p><ol>${r.days[k].map(dayRow).join('')}</ol></div>`)
    .join('')}</div>
<h3>그때까지 할 일</h3><ol class="d-plan">${steps.map(([w, t, x]) => `<li><small>${w}</small><b>${t}</b><p>${x}</p></li>`).join('')}</ol>`,
)}
${page(
  'years',
  7,
  '이번을 놓치면',
  `‘${LABEL.both.name.replace('달', '해')}’는 옮기기와 인정받기 점수가 함께 높은 해입니다.`,
  `<table class="d-years"><thead><tr><th>해</th><th>옮기기</th><th>인정받기</th><th>어떤 해인가</th></tr></thead><tbody>${r.years.map((y) => `<tr${y === bestY ? ' class="is-main"' : ''}><th>${y.y}년</th><td><b class="t-${tone(y.move)}">${y.move}</b></td><td><b class="t-${tone(y.rise)}">${y.rise}</b></td><td>${LABEL[label(y.move, y.rise)].name.replace('달', '해')}</td></tr>`).join('')}</tbody></table>
${lone ? `<p>${lone}</p>` : ''}<p>${esc(laterMoveSummary(r.years, main.start.y))} 표 전체에서 인정받기 최고점은 <b>${bestR.y}년(${bestR.rise}점)</b>입니다.</p>
${d ? `<h3>지금 지나는 10년</h3><p>${d.startYear}년부터 ${d.startYear + 9}년까지는 ${pillarLabel(d)} 대운입니다. ${DAEUN_WORK[tenGod(c.dm, BR_MAIN[d.b])]}</p>` : ''}${nx && nx.startYear - r.years[0].y <= 6 ? `<h3>${nx.startYear}년에 흐름이 바뀝니다</h3><p>이때부터 ${pillarLabel(nx)} 대운이 시작됩니다. ${DAEUN_WORK[tenGod(c.dm, BR_MAIN[nx.b])]}</p>` : ''}
<div class="d-end"><b>일정을 정하기 전에</b><p>새 직장의 역할과 조건을 서면으로 확인한 뒤 지금 자리와 비교하세요.</p></div><p class="d-note">사주는 오래된 해석 체계이며 합격이나 연봉을 보장하지 않습니다. 계약 조건과 생활비는 따로 확인하고 정하세요.</p>`,
)}
</main>`;
  return { html: bookDocument('옮길까, 남을까', body, STYLE), r, verdict };
}
const STYLE = readFileSync(new URL('../styles/career.css', import.meta.url), 'utf8');
