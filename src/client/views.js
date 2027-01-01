import { daeunThrough } from '../engine/chart.js';
import { hourNotes } from '../engine/hour-check.js';
import { publishedDay } from '../domain/published-day.js';
// 계산 결과를 HTML로 그리는 함수들 (브라우저 전용, 순수 문자열 생성)
import {
  STEM_H, BR_H, EL_H, STEM_EL, BR_EL, TG, TG_SLUG, iljuSlug, pillarKo, pillarLabel, isoDate,
} from '../engine/index.js';

import { annualPlan } from './annual-plan.js';
import { bookLock } from './month-lock.js';
import { lockedLine } from '../domain/book-preview.js';
import { TIPS } from '../content/tips.js';
import { pillarTable } from './pillar-table.js';
import { chartRelations } from './reading-explorer.js';
import { myodEnabled } from '../domain/design-experiment.js';
import { myodSymbols, myodDailyBody } from './myod-daily.js';
import { isEnglish, tr } from '../i18n/runtime.js';
import { term, elementName, weekdayName } from '../i18n/terms.js';
import { chartColorPalettes, reportColorPalettes } from '../domain/lucky-colors.js';
import { chartColors, luckyBanner } from './lucky-colors.js';
import { chartBasis, cycleAgeNote } from './chart-basis.js';
import { STRENGTH_BANDS } from '../domain/chart-rules.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const hz = (p) => `${STEM_H[p.s]}${BR_H[p.b]}`;
const bandKey = (s) => (s >= 75 ? 'high' : s >= 60 ? 'good' : s >= 45 ? 'mid' : 'low');
const BAND = { high: '대길', good: '길', mid: '평', low: '주의' };
export const band = (s) => `<span class="band band-${bandKey(s)}">${term(BAND[bandKey(s)])}</span>`;
const tgLink = (t) => (TG.includes(t) ? `<a href="/saju/sipsin/${TG_SLUG[TG.indexOf(t)]}/">${term(t)}</a>` : term(t));
const STRENGTHS = STRENGTH_BANDS.map(b => b.label);
export const elChip = (role, el) => `<span class="chip el el-${el}"><em>${term(role)}</em><b>${elementName(el)}(${EL_H[el]})</b>${tip(tr('용신은 균형을 돕도록 고른 오행, 희신은 그 방향을 거드는 오행, 기신은 반대 방향으로 보는 오행이에요. 이 서비스의 가중치와 계절 보정으로 정하며 학파마다 다를 수 있어요.', 'The useful element supports the model’s balancing direction; the supporting element assists it, and the challenging element works against it. The model uses weights and seasonal adjustments; schools may differ.'), tr('이 오행 역할의 뜻', 'Meaning of this element role'))}</span>`;
const SS_LINK = { '도화살': 'dohwa', '역마살': 'yeokma', '화개살': 'hwagae', '천을귀인': 'cheoneul-gwiin', '문창귀인': 'munchang-gwiin', '양인살': 'yangin', '괴강살': 'gwegang', '백호살': 'baekho' };

// 정보 아이콘 (서버 util.tip과 같은 마크업)
let tipSeq = 0;
export function tip(text, label = tr('설명 보기', 'Read explanation')) {
  const id = `tip-c${++tipSeq}`;
  return `<span class="tipwrap"><button type="button" class="info" aria-expanded="false" aria-label="${esc(label)}" aria-describedby="${id}" data-tip-id="${id}">i</button><span role="tooltip" id="${id}" class="tip">${esc(text)}</span></span>`;
}

export function ring(score) {
  const r = 54, C = 2 * Math.PI * r;
  return `<div class="ring" role="img" aria-label="${tr(`종합 ${score}점`, `Overall ${score} out of 100`)}"><svg viewBox="0 0 132 132" aria-hidden="true"><circle class="bg" cx="66" cy="66" r="${r}"></circle><circle class="fg" cx="66" cy="66" r="${r}" stroke-dasharray="${(C * score / 100).toFixed(1)} ${C.toFixed(1)}"></circle></svg><div class="val"><b>${score}</b>${band(score)}</div></div>`;
}

/* ── 원국 카드 ───────────────────────────── */
export function chartCard(c, profile, today, { compact = false } = {}) {
  const max = Math.max(...c.counts, 3);
  const elbars = c.counts.map((n, e) => `<div class="elbar el-${e}"><b>${elementName(e)} ${EL_H[e]}</b><div class="track"><i style="width:${(n / max) * 100}%"></i></div><span class="num">${n}</span></div>`).join('');
  const si = STRENGTHS.indexOf(c.strengthLabel);
  const ss = [...new Set(c.natalSS.map(([n]) => n))];
  const cur = c.daeun.filter((d) => d.startYear <= today.y).pop();
  const p = profile;
  const birth = `${p.calendar === 'lunar' ? tr(`음력 ${p.leap ? '윤' : ''}`, `Lunar ${p.leap ? 'leap ' : ''}`) : tr('양력 ', 'Solar ')}${p.y}.${String(p.m).padStart(2, '0')}.${String(p.d).padStart(2, '0')} · ${esc(c.timeLabel)}`;
  const day = c.pillars.day;
  const table = `<section class="chart-card card" aria-label="${tr('사주 원국', 'Saju birth chart')}">
    <div class="chart-head"><h2>${tr(`${esc(c.name || '나')}의 사주 원국`, c.name ? `${esc(c.name)}'s saju birth chart` : 'Your saju birth chart')} ${tip(TIPS.chart, tr('사주 원국 보는 법', 'How to read your birth chart'))}</h2><span class="muted">${birth}${p.calendar === 'lunar' ? tr(` (양력 ${isoDate(c.birth)})`, ` (Solar ${isoDate(c.birth)})`) : ` · ${c.lunarText}`} · ${c.gender === 'F' ? tr('여성', 'Female') : tr('남성', 'Male')}${c.dst ? tr(' · 서머타임 보정', ' · Daylight saving adjustment') : ''}</span></div>
    <div class="chart-body">
      <p class="chart-start">${tr('일간은 나를 읽는 기준 글자예요.', 'The Day Master is the reference character for reading you.')} <b>${STEM_H[c.dm]} · ${elementName(STEM_EL[c.dm])}</b> ${tip(tr('일간은 태어난 날의 위 글자입니다. 나머지 글자를 이 글자와 비교해 성향과 관계를 읽습니다.', 'The Day Master is the upper character of your birth day. Other characters are compared with it to interpret traits and relationships.'), tr('일간이란?', 'What is a Day Master?'))}</p>${pillarTable(c, tip)}
      <div class="meta">
        <div><h3>${tr(`오행 분포 (겉글자 ${c.hasTime ? 8 : 6}자)`, `Five Elements (${c.hasTime ? 8 : 6} visible characters)`)} ${tip(tr('오행은 목·화·토·금·수, 다섯 성질로 글자를 분류하는 방식이에요. 아래 막대는 겉글자 개수이고, 0이라고 그 성질이나 재능이 없다는 뜻은 아니에요.', 'Five Elements classify characters as Wood, Fire, Earth, Metal or Water. These bars count visible characters; zero does not mean a missing personal quality.'), tr('오행 분포 설명', 'Element distribution'))}</h3><div class="elbars">${elbars}</div></div>
        <div><h3>${tr('일간 강약', 'Day Master strength')} — ${term(c.strengthLabel)} ${tip(TIPS.strength, tr('일간 강약 설명', 'Day Master strength explained'))}</h3><div class="gauge">${STRENGTHS.map((_, i) => `<span class="${i === si ? 'on' : ''}"></span>`).join('')}</div><div class="gauge-labels">${STRENGTHS.map((s, i) => `<span class="${i === si ? 'on' : ''}">${term(s)}</span>`).join('')}</div></div>
        <div><h3>${tr('용신 · 희신 · 기신', 'Useful, supporting & challenging elements')} ${tip(TIPS.roles, tr('용신 설명', 'Element roles'))}</h3><div class="chips">${elChip('용신', c.roles.yong)}${elChip('희신', c.roles.hee)}${elChip('기신', c.roles.gi)}</div></div>
        <div><h3>${tr('일주 · 신살 · 대운', 'Day pillar, symbolic stars & luck cycle')} ${tip(TIPS.extras, tr('일주·신살·대운 설명', 'Pillars, stars and cycles'))}</h3><div class="chips"><a class="chip" href="/saju/ilju/${iljuSlug(day)}/"><em>${tr('일주', 'Day pillar')}</em><b class="hz">${hz(day)}</b> ${tr(`${pillarKo(day)}일주`, pillarLabel(day))}</a>${ss.map((n) => (SS_LINK[n] ? `<a class="chip" href="/saju/sinsal/${SS_LINK[n]}/">${term(n)}</a>` : `<span class="chip">${term(n)}</span>`)).join('')}${cur ? `<span class="chip"><em>${tr('현재 대운', 'Current luck cycle')}</em><b class="hz">${hz(cur)}</b> ${tr(`${cur.age}세~`, `Age ${cur.age}+`)}</span>` : ''}</div></div>
      </div>
    </div>
    ${!isEnglish() && !c.hasTime ? `<details class="reading-fold"><summary>태어난 시간을 모르면 달라질 수 있는 부분</summary>${hourNotes(c).map(t => `<p>${esc(t)}</p>`).join('')}</details>` : ''}
    ${compact ? '' : chartBasis(c, today) + chartRelations(c)}
  </section>`;
  if (compact) {
    return `<div class="m-chart">
      <div class="m-chart-head"><img alt="" src="/myod/chart.webp" width="76" height="76" loading="lazy">
      <div><h2>${tr('내 사주 한눈에 보기', 'Your chart at a glance')}</h2>
      <p>${tr(`${pillarKo(day)}일주 · 일간 ${STEM_H[c.dm]} · ${elementName(STEM_EL[c.dm])}`, pillarLabel(day))}</p></div></div>
      ${chartBasis(c, today, true)}
      <details class="m-pillars"><summary>${tr('원국표와 오행 분포 보기', 'Birth chart and element distribution')}</summary>${table}</details></div>`;
  }
  return table;
}

/* ── 공통 리포트 ───────────────────────────── */
export function reportHead(r, when) {
  const low = [...r.cats].sort((a, b) => a.score - b.score)[0];
  const lead = r.overall.outlook || low?.text?.split(/(?<=[.!?])\s+/)[0] || r.overall.text;
  return `<section class="report-head card">${ring(r.overall.score)}<div class="report-text"><div class="when">${when}</div><h2 data-result-heading>${esc(r.overall.headline)}</h2><p>${esc(lead)}</p>${r.overall.text && r.overall.text !== lead ? `<section class="overall-basis"><h3>${tr('이 흐름이 나온 이유', 'How this reading was calculated')}</h3><p data-overall-basis>${esc(r.overall.text)}</p></section>` : ''}<p class="score-note">${tr('점수는 이 서비스의 계산 기준이며, 성공 확률을 뜻하지 않습니다.', 'Scores reflect this service’s calculation rules, not a probability of success.')}</p></div></section>`;
}
function readingParagraph(text,weekly) {
  if (!weekly) return '<p>'+esc(text)+'</p>';
  const sentences=text.split(/(?<=[.!?])\s+/);
  return '<p>'+sentences.map(t=>/\d+점/.test(t)
    ? '<strong data-week-scores>'+esc(t)+'</strong>' : esc(t)).join(' ')+'</p>';
}
const stageLine = c => c.stage ? `<p class="hint" data-life-stage><b>${esc(c.stage.label)}</b> ${esc(c.stage.text)}</p>` : '';
export function catList(cats, withText = true, scope = null, weekly = false) {
  return `<section class="cats">${cats.map((c) => `<article class="cat"${scope ? ` id="${scope}-${c.key}" tabindex="-1" aria-labelledby="${scope}-${c.key}-title"` : ''}><div class="cat-top"><h3${scope ? ` id="${scope}-${c.key}-title"` : ''}>${c.name}</h3>${band(c.score)}<div class="track"><i style="width:${c.score}%"></i></div><span class="num">${c.score}</span></div>${withText && c.text ? readingParagraph(c.text,weekly) : ''}${withText ? stageLine(c) : ''}${withText && c.dates ? '<p class="muted" data-'+(weekly?'week':'month')+'-scores>'+esc(c.dates)+'</p>' : ''}</article>`).join('')}</section>`;
}
export function readingAreaLinks(cats, scope = 'reading') {
  return `<nav class="daily-links area-switch${scope === 'reading' ? ' reading-area-nav' : ''}" aria-label="${tr('분야별 운세 바로가기', 'Jump to a reading area')}">${scope === 'reading' ? `<a href="#reading-summary" data-reading-area>${tr('종합', 'Overview')}</a>` : ''}${cats.map(cat => `<a href="#${scope}-${cat.key}"${scope === 'reading' ? ' data-reading-area' : ''}>${esc(cat.name)}<b>${cat.score}${tr('점', ' pts')}</b></a>`).join('')}</nav>`;
}
function dailyCategories(cats, id, stories, symbols) {
  const selectable = stories && id === 'reading';
  const picker = selectable ? `<nav class="area-switch seven-picks" aria-label="분야별 상세 풀이">${cats.map((cat,i) =>
    `<a href="#reading-${cat.key}" data-reading-area><b>${esc(cat.name)}</b><strong>${cat.score}점</strong><span>${esc(stories[i].headline)}</span></a>`).join('')}</nav>` : '';
  return `<section class="daily-cats${selectable ? ' seven-readings' : ''}" aria-labelledby="${id}-title"><div class="daily-intro"><h2 id="${id}-title">${tr('일곱 분야의 운세', 'Seven areas of your reading')}</h2></div>${picker}
    ${cats.map((cat, i) => `<article class="daily-cat card" id="${id}-${cat.key}" tabindex="-1" aria-labelledby="${id}-${cat.key}-title"><header class="daily-cat-head"><h3 class="daily-cat-name" id="${id}-${cat.key}-title">${esc(cat.name)}</h3><b class="num">${cat.score}${tr('점', ' points')}</b>${band(cat.score)}</header>
      ${stories ? myodDailyBody(stories[i], symbols) : cat.reading.reason !== undefined ? `<div class="daily-reading-body is-plain"><p class="daily-outlook" data-daily-outlook>${esc(cat.reading.outlook)}</p>${cat.reading.reason ? `<p class="daily-reason" data-daily-basis>${esc(cat.reading.reason)}</p>` : ''}<p class="daily-action" data-daily-action>${esc(cat.reading.action)}</p><p class="daily-change" data-daily-change>${esc(cat.reading.change)}</p></div>` : `<div class="daily-reading-body"><p class="daily-outlook" data-daily-outlook${cat.reading.basis === cat.reading.outlook ? ' data-daily-basis' : ''}>${esc(cat.reading.outlook)}</p>
      <div class="daily-aspects"><section><h4>${tr('이렇게 드러날 수 있어요', 'How it may show up')}</h4><p data-daily-opportunity>${esc(cat.reading.opportunity)}</p></section><section><h4>${tr('치우치기 쉬운 쪽', 'When the balance tips')}</h4><p data-daily-caution>${esc(cat.reading.caution)}</p></section></div>
      <p class="daily-action" data-daily-action>${esc(cat.reading.action)}</p>
      <section class="daily-context">${cat.reading.basis && cat.reading.basis !== cat.reading.outlook ? `<h4>${tr('내 사주와 만난 요소', 'The factors meeting your chart')}</h4><p data-daily-basis>${esc(cat.reading.basis)}</p>` : ''}<h4>${tr('전날과 비교하면', 'Compared with the previous day')}</h4><p data-daily-change>${esc(cat.reading.change)}</p></section></div>`}${stageLine(cat)}
    </article>`).join('')}</section>`;
}
export function luckyRow(l) {
  return `<section class="lucky card" aria-label="${tr('오행 상징에 따른 참고 요소', 'Five Element symbolic references')}"><div><span>${tr('행운의 색', 'Lucky color')}</span><b>${l.color}</b></div><div><span>${tr('행운의 숫자', 'Lucky number')}</span><b class="num">${l.number}</b></div><div><span>${tr('참고 방향', 'Symbolic direction')}</span><b>${l.dir}</b></div><div><span title="${tr('용신·희신 오행에 연결된 시진이며 시간대별 운세 비교 결과가 아닙니다.', 'An interval associated with your useful or supporting element, not a comparison of hourly fortunes.')}">${tr('오행 참고 시간', 'Symbolic time')}</span><b>${l.time}</b></div></section>`;
}
const same = (a, b) => a.y === b.y && a.m === b.m && a.d === b.d;

function periodOverview(r, when, banner = true, scope = 'reading') {
  return `<div class="reading-overview" data-result-summary id="${scope}-summary" role="region" aria-label="${tr('종합 운세', 'Overall reading')}" tabindex="-1">${reportHead(r, when)}${luckyRow(r.lucky)}</div>${readingAreaLinks(r.cats, scope)}${banner ? luckyBanner(reportColorPalettes(r.lucky)) : ''}`;
}

let dailySequence = 0;
export function dayView(r, { banner = true, chart, dayType = 'today', scope = `daily-${++dailySequence}` } = {}) {
  const stories = chart && myodEnabled() && !isEnglish() ? publishedDay(chart, r, dayType) : null;
  return periodOverview(r, `<span>${r.label}</span><span class="hz">${hz(r.pillar)}日</span><span>${r.lunar}</span>`, false, scope) + dailyCategories(r.cats, scope, stories, stories ? myodSymbols(r, dayType) : '') + (banner ? luckyBanner(reportColorPalettes(r.lucky)) : '');
}
export function weekView(r, today) {
  const best = Math.max(...r.days.map((d) => d.score));
  const strip = r.days.map((d) => `<button type="button" data-reading-date="${isoDate(d.date)}" aria-controls="calendar-day-detail" aria-pressed="false" title="${esc(d.short)} ${d.score}${tr('점 상세', ' points, details')}" class="wd${d.score === best ? ' best' : ''}${same(d.date, today) ? ' today' : ''}"><span class="d">${d.label} ${d.short}</span><span class="p">${hz(d.pillar)}</span><span class="bar"><i style="height:${d.score}%"></i></span><b>${d.score}</b></button>`).join('');
  return periodOverview(r, `<span>${r.label}</span>`) +
    `<section class="box card"><div class="box-head"><h3>${tr('요일별 흐름', 'Your week at a glance')}</h3><span class="muted">${tr('빨간 테두리 = 오늘', 'Red outline = today')}</span></div><div class="week">${strip}</div><div class="chips">${r.bestByCat.map((b) => `<span class="chip"><em>${b.name}</em>${b.day}${tr('요일', '')}</span>`).join('')}</div></section>` +
    calendarDetail() + catList(r.cats, true, 'reading', myodEnabled() && !isEnglish());
}
const calendarDetail = () => `<section class="calendar-day-detail" id="calendar-day-detail" role="region" aria-label="${tr('선택한 날짜의 운세', 'Reading for the selected date')}" tabindex="-1" hidden></section>`;
export function monthView(r, today) {
  const lead = (r.days[0].dow + 6) % 7;
  const cells = [1, 2, 3, 4, 5, 6, 0].map((d) => `<div class="h">${weekdayName(d)}</div>`).join('') + '<div class="c blank"></div>'.repeat(lead) +
    r.days.map((d) => { const s = Math.max(0, Math.round((d.score - 30) * 1.25)); return `<button type="button" data-reading-date="${isoDate(d.date)}" aria-controls="calendar-day-detail" aria-pressed="false" class="c${s > 52 ? ' hot' : ''}${same(d.date, today) ? ' today' : ''}" style="--s:${Math.min(85, s)}" title="${d.date.m}/${d.date.d} ${d.score}${tr("점 상세", " points, details")}"><span class="dn">${d.date.d}</span><span class="ps">${hz(d.pillar)}</span><b class="day-score" aria-label="${tr("종합", "Overall")} ${d.score}${tr("점", " pts")}">${d.score}${tr("점", " pts")}</b></button>`; }).join('');
  const dl = (arr) => arr.map((d) => `<span class="chip"><b class="num">${d.date.m}/${d.date.d}</b> ${hz(d.pillar)} · ${d.score}${tr("점", " pts")}</span>`).join('');
  const scores = r.days.map(d => d.score);
  const remaining = r.remainingDays;
  const schedule = remaining?.length ? `<div data-remaining-days>
    <h4>${remaining.length === 1 ? tr('이달의 마지막 날 · 오늘', 'Today · last day of the month')
      : tr('오늘부터 월말까지 · 점수가 높은 순', 'Today through month end · highest scores first')}</h4>
    <div class="chips">${dl(remaining)}</div></div>` : '';
  const range = tr(`이달의 일별 점수는 ${Math.min(...scores)}~${Math.max(...scores)}점입니다. 아래에는 ${r.upcoming ? '남은 날 중 ' : ''}점수가 높은 쪽에서 네 날, 낮은 쪽에서 세 날을 골랐습니다. 같은 점수의 다른 날은 달력에서 확인할 수 있어요.`,
    `Daily scores this month range from ${Math.min(...scores)} to ${Math.max(...scores)}. The lists show four dates from the upper end and three from the lower end. Other dates may have the same score; select a calendar day for its reading.`);
  return periodOverview(r, `<span>${r.label}</span><span class="hz">${hz(r.pillar)}月</span>`) +
    `<section class="box card"><div class="box-head"><h3>${tr("날짜별 기운", "Daily scores")}</h3><span class="legend">${tr("낮음", "Low")} <i style="background:var(--paper)"></i><i style="background:color-mix(in srgb, var(--accent) calc(45 * var(--calendar-tint)), var(--paper))"></i><i style="background:color-mix(in srgb, var(--accent) calc(85 * var(--calendar-tint)), var(--paper))"></i> ${tr("높음", "High")}</span></div><div class="cal">${cells}</div>${schedule}<p class="hint">${range}</p>
      ${!isEnglish() && r.termDay > 1 ? `<p class="hint">${r.termDay}일 ${r.termTime}(한국 시각)에 절기가 바뀝니다. 그 전까지는 지난달 기운에 가깝습니다. 이달 점수는 15일의 월주와 연주를 기준으로 계산했습니다.</p>` : ''}
      <div class="split"><div><h4>${tr(r.upcoming ? "남은 날 중 점수가 높은 날" : "이달 안에서 점수가 높은 날", "Higher-scoring dates this month")}</h4><div class="chips">${dl(r.goodDays)}</div></div><div><h4>${tr(r.upcoming ? "남은 날 중 점수가 낮은 날" : "이달 안에서 점수가 낮은 날", "Lower-scoring dates this month")}</h4><div class="chips">${dl(r.badDays)}</div></div></div></section>` +
    calendarDetail() + catList(r.cats, true, 'reading');
}
function ymChart(months, curM) {
  const W = 600, H = 200, L = 30, R = 8, Tp = 20, B = 26;
  const iw = W - L - R, ih = H - Tp - B, bw = iw / 12;
  const y = (v) => Tp + ih * (1 - v / 100);
  let g = '';
  for (const v of [25, 50, 75, 100]) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"></line><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
  const bars = months.map((m, i) => {
    const x = L + i * bw + bw * 0.22, w = bw * 0.56;
    const cls = m.m === curM ? 'cur' : m.score < 45 ? 'dim' : '';
    return `<rect class="bar ${cls}" x="${x.toFixed(1)}" y="${y(m.score).toFixed(1)}" width="${w.toFixed(1)}" height="${(ih * m.score / 100).toFixed(1)}" rx="3"></rect><text class="v" x="${(x + w / 2).toFixed(1)}" y="${(y(m.score) - 5).toFixed(1)}" text-anchor="middle">${m.score}</text><text x="${(x + w / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle">${tr(`${m.m}월`, `M${m.m}`)}</text>`;
  }).join('');
  return `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tr("월별 종합 점수", "Monthly overall scores")}">${g}${bars}</svg>`;
}
// locked: 그 해의 책을 파는 동안에는 책에 실리는 풀이를 가장 좋은 분야와 달만 전문으로, 나머지는 한 문장으로 보인다.
export function yearView(yr, months, today, { detailed = yr.year <= today.y, offline = false, locked = false } = {}) {
  const top = rows => rows.reduce((a, b) => a.score >= b.score ? a : b);
  const bestArea = locked && top(yr.cats), bestMonth = locked && top(months);
  const areas = locked ? yr.cats.map(c => c === bestArea ? c : { ...c, text: lockedLine(c.text) }) : yr.cats;
  const monthText = m => locked && m !== bestMonth ? lockedLine(m.text) : m.text;
  const curM = yr.year === today.y ? today.m : -1;
  const dy = yr.daeun ? `<span>${tr("대운", "Luck cycle")} <span class="hz">${hz(yr.daeun)}</span></span>` : '';
  const overview = periodOverview(yr, `<span>${tr(`${yr.year}년 총운`, `${yr.year} annual reading`)}</span><span class="hz">${hz(yr.pillar)}年</span>${dy}`, !offline) + catList(areas, true, 'reading') + (locked ? bookLock(`${bestArea.name} 말고 여섯 분야의 풀이는 운세책 3부에서 이어져요.`, '일곱 분야 모두 읽기') : '');
  const calendar =
    `<section class="box card"><div class="box-head"><h3>${tr(`${yr.year}년 월별 흐름`, `Monthly scores for ${yr.year}`)}</h3><span class="muted">${tr("각 달 15일의 절기 월주 기준", "Based on the solar-term month pillar on the 15th")}</span></div>${ymChart(months, curM)}</section>` +
    `<div class="months">${months.map((m) => `<article class="mcard card${m.m === curM ? ' cur' : ''}"><div class="mcard-top"><h3>${tr(`${m.m}월`, `M${m.m}`)}<small>${hz(m.pillar)}</small></h3><span class="num">${m.score}</span></div><h4>${esc(m.headline)}</h4>${detailed ? `<p>${esc(monthText(m))}</p>` : ''}<div class="chips"><span class="chip"><em>${tr("강점", "Strength")}</em>${m.best.name} ${m.best.score}</span>${detailed && m.worst ? `<span class="chip"><em>${tr("주의", "Take care")}</em>${m.worst.name} ${m.worst.score}</span>` : ''}</div></article>`).join('')}</div>`;
  if (locked) return overview + calendar + bookLock(`최고점인 ${bestMonth.m}월은 무료예요. 운세책에는 열두 달의 점수와 주요 분야 풀이가 실려요.`, '열두 달 모두 읽기');
  if (!detailed) return overview + calendar;
  const report = offline
    ? `<section class="reading-chapter" id="reading-annual">${overview}</section>
       <section class="reading-chapter" id="reading-months">${calendar}</section>`
    : overview + calendar;
  return report + annualPlan(yr, months, isEnglish() || curM < 0 ? 0 : curM - 1);
}

/* ── 만세력 ───────────────────────────── */
export function manseOverview(c, profile, today) {
  return `<div class="reading-overview" data-result-summary>${chartCard(c, profile, today)}${chartColors(c)}${luckyBanner(chartColorPalettes(c))}</div>`;
}
export function manseView(c, today) {
  const rows = daeunThrough(c, today?.y).map((d) => `<div class="dcard"><span class="muted">${tr(`${d.age}세 · ${d.startYear}년~`, `Age ${d.age} · ${d.startYear} onward`)}</span><b>${hz(d)}${tr(" 대운", " cycle")}</b></div>`).join('');
  const tgRows = c.cols.slice().reverse().map((x) => `<tr><th scope="row">${term(x.label)}</th><td><span class="hz el-${STEM_EL[x.s]}">${STEM_H[x.s]}</span> ${tgLink(x.tgS)}</td><td><span class="hz el-${BR_EL[x.b]}">${BR_H[x.b]}</span> ${tgLink(x.tgB)}</td><td class="hz">${x.hidden.map((h) => STEM_H[h]).join(' ')}</td><td>${term(x.stage)}</td></tr>`).join('');
  return `<section class="box card"><h3>${tr("기둥별 상세", "Pillar details")}</h3><p class="hint">${c.pillars.hour ? tr('입력한 시각을 포함해 네 기둥을 비교합니다. 일주부터 읽고 시주의 천간·지지가 더하는 부분을 살펴보세요.', 'All four pillars include the supplied birth time. Start with the day pillar, then inspect the stem and branch added by the hour.') : tr('시각 미상으로 년·월·일 세 기둥만 계산했습니다. 출생 시각을 알게 되면 같은 생일로 다시 계산해 시주를 비교할 수 있습니다.', 'Only the year, month and day pillars were calculated. If you learn the birth time, run the same date again to compare the hour pillar.')}</p><div class="table-wrap"><table><thead><tr><th scope="col">${tr("기둥", "Pillar")}</th><th scope="col">${tr("천간 · 십신", "Heavenly stem · Ten God")}</th><th scope="col">${tr("지지 · 십신", "Earthly branch · Ten God")}</th><th scope="col">${tr("지장간", "Hidden stems")}</th><th scope="col">${tr("12운성", "Life stage")}</th></tr></thead><tbody>${tgRows}</tbody></table></div></section>
    <section class="box card"><div class="box-head"><h3>${tr("대운", "Ten-year luck cycle")}</h3><span class="muted">${cycleAgeNote()}</span></div><div class="daeun-list">${rows}</div></section>
    <section class="box card manse-basis"><h3>${tr('다른 만세력과 결과가 다를 때', 'When another birth chart differs')}</h3><p>${tr('여덟 글자와 해석은 확인할 기준이 다릅니다. 먼저 출생 입력을 맞추고, 그다음 해석 규칙을 비교해 보세요.', 'Check the birth inputs before comparing interpretation rules. The pillars and their interpretation follow different checks.')}</p><ol><li><b>${tr('양력·음력·윤달과 출생 시간', 'Calendar, leap month and birth time')}</b><p>${tr('년·월주는 절입 시각, 일·시주는 동경 127.5° 평균태양시를 사용합니다. 한국의 과거 표준시·서머타임을 반영하지만 출생 도시·해외 시간대는 보정하지 않습니다.', 'Year and month pillars follow solar-term boundaries. Day and hour pillars use mean solar time at 127.5°E with historical Korean time zones and daylight saving. Birth cities and overseas time zones are not adjusted.')}</p></li><li><b>${tr('밤 자시와 시간 모름', 'Late Zi hour and unknown time')}</b><p>${tr('현행 한국 표준시에서는 23:30부터 다음 날 일주로 계산합니다. 시간을 모르면 시주는 제외하고, 절기·대운은 정오를 기준으로 잡으므로 경계 부근에는 차이가 날 수 있습니다.', 'With current Korean standard time, the day pillar changes at 23:30. Unknown time omits the hour pillar and uses noon for solar terms and luck cycles, so results near boundaries can differ.')}</p></li><li><b>${tr('오행 개수와 강약·용신', 'Element counts, strength and useful elements')}</b><p>${tr('위 막대는 겉글자 개수입니다. 강약은 월지·일지와 지장간에 가중치를 주는 이 서비스의 규칙으로 판정합니다. 조후·합화·격국을 적용하는 다른 방식과 결론이 달라도 곧바로 계산 오류를 뜻하지는 않습니다.', 'The bars count visible characters. This service assesses strength with weighted month/day branches and hidden stems. Schools using climate, transformations or chart patterns may reach different conclusions without a pillar-calculation error.')}</p></li></ol><a href="/about/">${tr('이 서비스의 계산 규칙 보기', 'Read the calculation rules')}</a></section>`;
}
