// 유료 운세책 한 권: 표지 → 목차(링크) → 1 타고난 나 → 2 인생 흐름 → 3 연간 운세 → 4 토정비결
import { readFileSync } from 'node:fs';
import { STEM_H, BR_H, STEM_K, BR_K, BR_MAIN, DOW_K, tenGod, STEM_EL, BR_EL, groupOf, josa, pillarLabel } from '../engine/core.js';
import { natalProfile, lifeCycles, yearBook, ROLE_KO } from '../engine/book.js';
import { lunarWindow } from '../domain/book-decisions.js';
import { limits } from '../content/horizon.js';
import { periodScene, scenes as opportunities } from '../domain/period-scene.js';
import { longReading, decadeChange } from '../domain/life-judgment.js';
import { monthlyTurn } from '../domain/period-shifts.js';
import { monthContext, togetherAdvice, themeReading } from '../domain/book-context.js';
import { natalPortrait } from '../domain/natal-portrait.js';
import { bookPreview, expandedBookAreas } from '../domain/book-preview.js';
import { bookYearLabel } from '../domain/book-edition.js';
import { giText, methodText, stemText, strengthText, yongRemember, yongText } from '../content/natal-causes.js';
import { palaceReading } from '../content/palace-stages.js';
import { AdviceLedger } from '../domain/edition-actions.js';
import { periodTask } from '../domain/period-task.js';
import { studentStructure, studentCaution, studentTheme, studentPalace, studentTojeongLine } from '../content/student-book.js';
import { studentText } from '../domain/student-voice.js';
import { studentScenes, studentTasks } from '../content/student-life.js';
import { laterHtml } from '../domain/later-voice.js';
import { lifeStage, stageNote } from '../domain/life-stage.js';
import { hourNotes } from '../engine/hour-check.js';
import { editYear, bestDays, monthDays, dayLabel, dayTones } from '../domain/book-edit.js';
import { lunarOf } from '../engine/calendar.js';
import { esc } from '../site/util.js';
import {
  DAY_MASTER, STRENGTH, basisText, SEASON_TEXT, GYEOK, ELEMENT, METHOD_TEXT, SEASON_YONG, SPOUSE_PALACE,
  DAEUN_TG, PALACE, LIFE_STAGE, verdictOf, MONTH_TG,
} from '../content/book-text.js';
import { natalPractice, workReading, elementReading, partnershipReading, wealthReading } from '../domain/natal-context.js';
import T from '../content/text.js';

export const PAPER_STYLE = readFileSync(new URL('../styles/print-paper.css', import.meta.url), 'utf8');
export const BOOK_STYLE = PAPER_STYLE + '\n' + readFileSync(new URL('../styles/book.css', import.meta.url), 'utf8');
const editions = {
  'career-1': readFileSync(new URL('../styles/career.css', import.meta.url), 'utf8'),
  'edition-1': readFileSync(new URL('../styles/edition-book.css', import.meta.url), 'utf8'),
};
// 그림은 주문마다 저장하지 않고, 화면이나 PDF로 내보낼 때만 붙인다.
const art = ['cover', 'nature', 'life', 'year', 'tojeong'].map(name => `--art-${name}:url(data:image/jpeg;base64,${readFileSync(new URL(`./art/${name}.jpg`, import.meta.url)).toString('base64')})`).join(';');
const DRESSED_STYLE = `${BOOK_STYLE}\n:root{${art}}`;
const fonts = 'https://fonts.googleapis.com/css2?family=Gowun+Dodum&family=Noto+Sans+KR:wght@500;800&display=swap';
// 예전에 저장한 책에도 지금의 디자인을 입힌다. 본문은 구매 당시 그대로다.
export function dressBook(html) {
  // 강화판은 예전 파일에도 두 번째 스타일 시트가 있다. 해당 판본의 서식만 교체한다.
  const version = html.match(/<main\b[^>]* data-book-version="(career-1|edition-1)"/)?.[1];
  const sheet = version ? /<style>[\s\S]*?<\/style>(?:\s*<style>[\s\S]*?<\/style>)?/ : /<style>[\s\S]*?<\/style>/;
  const styles = version ? BOOK_STYLE + '\n' + editions[version] : DRESSED_STYLE;
  return html.replace(sheet, () => `<style>${styles}</style>`)
    .replace(/<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^"]*">/, () => `<link rel="stylesheet" href="${fonts}">`);
}
const CSP = "default-src 'none'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; base-uri 'none'; form-action 'none'";
export function bookDocument(title, body, version) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="${CSP}"><title>${esc(title)}</title><link rel="stylesheet" href="${fonts}"><style></style><style>${editions[version]}</style></head><body>${body}</body></html>`;
}
const p = text => `<p>${esc(text)}</p>`;
const ul = lines => `<ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
const tone = score => verdictOf(score).tone;
const badge = score => `<span class="book-badge is-${tone(score)}">${verdictOf(score).label}</span>`;
const bar = (name, score, extra = '') => `<div class="book-bar is-${tone(score)}"><span class="book-bar-name">${esc(name)}</span><span class="book-bar-track"><span style="width:${score}%"></span></span><b>${score}점</b>${extra}</div>`;
const section = (id, title, body, kicker = '') => `<section class="book-section" id="${id}"><h3>${kicker ? `<small>${esc(kicker)}</small>` : ''}${esc(title)}</h3>${body}</section>`;
// 어떤 오행이 나(일간)에게 비겁·식상·재성·관성·인성 가운데 무엇인지.
const elementGroup = (c, el) => (el - STEM_EL[c.dm] + 5) % 5;
const POS_KO = { hour: '시주', day: '일주', month: '월주', year: '연주' };

function pillarsTable(c) {
  const cols = ['hour', 'day', 'month', 'year'];
  const cell = pos => {
    const pl = c.pillars[pos];
    if (!pl) return '<td class="is-empty" colspan="1">시간<br>모름</td>';
    const tgS = pos === 'day' ? '나(일간)' : tenGod(c.dm, pl.s);
    return `<td><small>${tgS}</small><b class="el-${STEM_EL[pl.s]}">${STEM_H[pl.s]}</b><span>${STEM_K[pl.s]}</span><b class="el-${BR_EL[pl.b]}">${BR_H[pl.b]}</b><span>${BR_K[pl.b]}</span><small>${tenGod(c.dm, BR_MAIN[pl.b])}</small></td>`;
  };
  return `<table class="book-pillars"><thead><tr>${cols.map(pos => `<th>${POS_KO[pos]}</th>`).join('')}</tr></thead><tbody><tr>${cols.map(cell).join('')}</tr></tbody></table>`;
}

function elementBars(c) {
  const max = Math.max(...c.counts, 1);
  return `<div class="book-elements">${c.counts.map((n, e) => `<div class="el-${e}"><span>${ELEMENT[e].name}</span><span class="book-el-track"><span style="width:${n / max * 100}%"></span></span><b>${n}개</b></div>`).join('')}</div>`;
}

function cover(c, person, profile, y, today, tojeong) {
  const dm = DAY_MASTER[c.dm];
  const estimate = c.hasTime ? '' : ' (시주 제외 추정)';
  const birth = `${c.input.calendar === 'lunar' ? `음력 ${c.input.y}.${c.input.m}.${c.input.d}${c.input.leap ? '(윤달)' : ''} · ` : ''}양력 ${c.birth.y}.${c.birth.m}.${c.birth.d} · ${c.timeLabel} · ${c.gender === 'M' ? '남성' : '여성'}`;
  return `<header class="book-cover" id="cover"><div class="book-cover-frame"><p class="book-brand">M.Y.O.D</p><p class="book-cover-year">${y}</p><p class="book-cover-kicker">신년운세 · 평생 사주 · 토정비결</p><h1>${esc(person.name || '나')}의 운세</h1>${pillarsTable(c)}<dl class="book-cover-facts"><div><dt>태어난 날</dt><dd>${esc(birth)}</dd></div><div><dt>나의 일간</dt><dd>${esc(dm.name)} · ${esc(dm.image)}</dd></div><div><dt>사주의 틀</dt><dd>${esc(STRENGTH[profile.strength].title)} · ${esc(profile.structure.gyeok.name)}${estimate}</dd></div><div><dt>나를 돕는 기운</dt><dd>${ELEMENT[c.roles.yong].name} · ${ELEMENT[c.roles.hee].name}${estimate}</dd></div>${tojeong ? `<div><dt>토정비결</dt><dd>${tojeong.year}년 · ${tojeong.code}괘</dd></div>` : ''}</dl><p class="book-cover-date">풀이 기준일 ${today.y}년 ${today.m}월 ${today.d}일</p></div></header>`;
}

function toc(cycles, { y, days }, tojeong, student) {
  const item = (href, label, sub = '') => `<li><a href="#${href}"><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</a></li>`;
  return `<nav class="book-toc" id="toc" aria-label="목차"><h2>목차</h2><p class="book-toc-first"><a href="#summary">바쁘다면 여기부터 · 한 장으로 보는 내 운세</a></p><ol class="book-toc-parts">
    <li><a href="#part-1"><b>1</b><span>타고난 나</span></a><ol>${item('nature', '성격과 기질')}${item('structure', '사주의 구조', '강약·격국·나를 돕는 기운')}${item('work', '일과 적성')}${item('wealth', '재물')}${item('love', student ? '친구와 마음 나누기' : '연애와 결혼')}${item('health', '건강')}</ol></li>
    <li><a href="#part-2"><b>2</b><span>인생 흐름</span></a><ol>${item('life-graph', '평생 운 그래프')}${cycles.map(d => item(`cycle-${d.startYear}`, `${d.age}~${d.ageTo}세 · ${d.pillarText} 대운`, `${verdictOf(d.score).label}${d.current ? ' · 지금' : ''}`)).join('')}</ol></li>
    <li><a href="#part-3"><b>3</b><span>${y}년 운세</span></a><ol>${item('year-summary', '한눈에 보는 한 해')}${item('year-areas', '분야별 운')}${item('year-calendar', '좋은 날 달력', `${y}년 ${days.length}일`)}${item('year-plan', '한 장으로 보는 월별 계획표')}${item('year-months', '열두 달 운세')}</ol></li>
    ${tojeong ? `<li><a href="#part-4"><b>4</b><span>${tojeong.year}년 토정비결</span></a><ol>${item('tojeong-together', '사주와 토정비결 함께 읽기')}${item('tojeong-year', `${tojeong.code}괘 · 토정비결로 본 한 해`)}${item('tojeong-months', '음력 열두 달')}</ol></li>` : ''}
  </ol></nav>`;
}

const PART_ART = ['', 'nature', 'life', 'year', 'tojeong'];
const partHead = (n, title, lead) => `<header class="book-part-head is-${PART_ART[n]}" id="part-${n}"><p>PART ${n}</p><h2>${esc(title)}</h2>${p(lead)}<a class="book-top" href="#toc">목차로</a></header>`;

const columns = (rows, value, label, mark = () => '') => `<div class="book-columns" style="--n:${rows.length}">${rows.map(row => `<div class="is-${tone(value(row))}${mark(row)}"><b>${value(row)}</b><i style="height:${Math.max(6, value(row) * .62)}px"></i><span>${label(row)}</span></div>`).join('')}</div>`;
const monthsText = list => list.map(m => m + '월').join(' · ');

// 바쁜 사람이 이 한 장만 읽어도 되도록 네 파트의 결론을 모은다.
// 올해 책이면 이미 지난 달은 권하지 않는다. 60점 이상과 60점 미만을 섞어 권하지도 않는다.
function monthAdvice({ months, bestMonths, lowMonths, from }) {
  const lead = from.m > 1 ? '남은 달 중 ' : '';
  const best = months.reduce((a, b) => a.score >= b.score ? a : b);
  return [
    bestMonths.length ? `${lead}<b>${monthsText(bestMonths)}</b>에 중요한 약속과 결정을 모아 두세요.`
      : `${lead}60점 이상인 달이 없습니다. 상대적으로 나은 달은 <b>${best.m}월(${best.score}점)</b>입니다.`,
    lowMonths.length ? `${lead}<b>${monthsText(lowMonths)}</b>에는 새로 벌이기보다 하던 일을 지키세요.`
      : `${lead}60점 아래로 내려가는 달이 없습니다.`,
  ];
}
const lifeTheme = (tg, student) => (student && studentTheme[tg]) || DAEUN_TG[tg].theme;
const studentIn = (c, y) => lifeStage(c.birth, { y, m: 12, d: 31 }) === 'student';
function summaryPage(c, profile, cycles, yb, remaining, student) {
  const { from } = remaining;
  const dm = DAY_MASTER[c.dm], now = cycles.find(d => d.current), yong = ELEMENT[c.roles.yong];
  const row = cat => {
    const ranked = remaining.months.map(m => ({ m: m.m, score: m.cats.find(x => x.key === cat.key).score })).sort((a, b) => b.score - a.score || a.m - b.m);
    const [day] = bestDays(remaining.days, cat.key, 1);
    return `<tr><th>${esc(cat.name)}</th><td><b class="is-${tone(cat.score)}">${cat.score}</b></td><td>${ranked[0].m}월</td><td>${day.m}월 ${dayLabel(day)}</td><td>${ranked.at(-1).m}월</td></tr>`;
  };
  return `<section class="book-summary" id="summary"><h2>한 장으로 보는 내 운세</h2>
    <div class="book-summary-cards">
      <div><small>타고난 나</small><strong>${esc(dm.image)}</strong><span>${esc(dm.strengths.slice(0, 2).join(' · '))}</span></div>
      ${now ? `<div><small>지금 10년 · ${now.age}~${now.ageTo}세</small><strong>${esc(lifeTheme(now.tgB, now.age < 20))}</strong><span>${verdictOf(now.score).label} · ${now.score}점</span></div>` : ''}
      <div><small>${yb.y}년 · ${yb.overall}점</small><strong>${esc(yb.headline)}</strong><span>주제는 ${esc(lifeTheme(yb.tgB, student))}</span></div>
    </div>
    <h3>${yb.y}년 열두 달</h3>${columns(yb.months, m => m.score, m => m.m + '월', m => yb.bestMonths.includes(m.m) ? ' is-top' : '')}
    <h3>언제 움직일까</h3>${from.m > 1 || from.d > 1 ? `<p class="book-basis">달과 날짜는 ${from.m}월 ${from.d}일부터 연말까지의 점수로 골랐습니다.</p>` : ''}<table class="book-table book-when"><thead><tr><th>분야</th><th>${yb.y}년 점수</th><th>가장 좋은 달</th><th>가장 좋은 날</th><th>쉬어 갈 달</th></tr></thead><tbody>${yb.cats.map(row).join('')}</tbody></table>
    <p class="book-basis">가장 좋은 날은 하루씩 따로 본 점수라 가장 좋은 달이 아닌 달에 있을 수도 있습니다.</p>
    <ul class="book-remember">${monthAdvice(remaining).map(line => `<li>${line}</li>`).join('')}<li>힘이 되는 것은 <b>${esc(yong.color)}</b>, <b>${esc(yong.direction)}</b>, 그리고 ${esc(yongRemember(yong, elementGroup(c, c.roles.yong)))}</li></ul></section>`;
}

// 받는 사람이 그해에 학생이거나 예순다섯을 넘으면 생활에 맞춘 한 줄을 더한다.
const stageText = (c, yb, cat) => { const note = stageNote(c, { y: yb.y, m: 12, d: 31 }, yb.pillar, cat.key, cat.score); return note ? p(`${note.label} ${note.text}`) : ''; };
const hourBox = c => { const notes = hourNotes(c); return notes.length ? `<h4>태어난 시간을 모를 때</h4>${ul(notes)}` : ''; };

function partNature(c, person, profile, student) {
  const dm = DAY_MASTER[c.dm], st = profile.structure, b = st.basis;
  const yong = ELEMENT[c.roles.yong], hee = ELEMENT[c.roles.hee], gi = ELEMENT[c.roles.gi];
  const basis = basisText(b);
  const giGroup = elementGroup(c, c.roles.gi);
  const caution = giText(gi, giGroup);
  const total = profile.share;
  const domGroup = [0, 1, 2, 3, 4].sort((a, z) => total[z] - total[a])[0];
  const habitByField=natalPractice(profile,c.strong);
  const practice = key => {
    const row = studentScenes[key][domGroup];
    return [row[0], row[1], row[2 + c.dm % 3]];
  };
  const wealthText = student ? practice('money') : wealthReading(profile,habitByField?.wealth);
  const sp = profile.spouse;
  const love = student ? practice('love') : [SPOUSE_PALACE[sp.palace], ...partnershipReading(sp.rels)];
  if (sp.dohwa && !student) love.push('도화가 있는 사주는 여럿 사이에서 눈에 띄는 모습에 빗댑니다. 두 사람만 있을 때도 같은 마음인지 살피는 편이 좋습니다.');
  if (habitByField && !student) love.push(habitByField.love);
  const weak = profile.health.weakest, strong = profile.health.strongest;
  const runner=total.map((w,i)=>[w,i]).sort((a,b)=>b[0]-a[0]);
  const [first,next,third]=runner;
  const field=['social','career','money','health','study'][first[1]];
  const habit=student ? studentTasks.study[next[1]] : first[0]>next[0] && next[0]>third[0] && next[0]>=0.2
    ? (c.strong?opportunities:limits)[field][next[1]] : dm.advice;
  return partHead(1, '타고난 나', c.hasTime
    ? student ? '태어난 순간의 네 기둥으로 성격과 재능을 살펴봅니다. 용돈을 쓰거나 친구를 만날 때 어떤 모습인지 떠올려 보세요.' : '태어난 순간의 네 기둥(사주)에 담긴 성격, 재능, 돈과 사랑의 방식입니다. 평생 크게 변하지 않는 바탕입니다.'
    : '태어난 시각을 몰라 연·월·일 세 기둥으로 살폈습니다. 강약과 용신은 시주를 제외한 추정입니다.')
    + section('nature', '성격과 기질', `${hourBox(c)}<p class="book-lead">${esc(dm.name)} · ${esc(dm.image)}</p>${p(natalPortrait(profile, student))}<div class="book-duo"><div><h4>타고난 강점</h4>${ul(dm.strengths)}</div><div><h4>조심할 점</h4>${ul(dm.weaknesses)}</div></div><blockquote>${esc(habit)}</blockquote>`, '1-1')
    + section('structure', '사주의 구조', `<div class="book-chart">${pillarsTable(c)}${elementBars(c)}</div>
      <h4>${esc(STRENGTH[profile.strength].title)} (${esc(profile.strength)})</h4>${p(student ? STRENGTH[profile.strength].text : strengthText(profile.strength, c.groupW))}
      <ul class="book-checks"><li class="${b.deukryeong ? 'is-yes' : 'is-no'}"><b>태어난 달의 도움(득령)</b> ${esc(basis.month)}</li><li class="${b.deukji ? 'is-yes' : 'is-no'}"><b>태어난 날의 뿌리(득지)</b> ${esc(student ? basis.day.split('. ')[0] + '.' : basis.day)}</li><li class="${b.deukse ? 'is-yes' : 'is-no'}"><b>주변 글자의 도움(득세)</b> ${esc(student ? (b.deukse ? '나를 돕는 글자가 주변 글자의 절반을 넘습니다.' : '나를 돕는 글자가 주변 글자의 절반 이하입니다.') : basis.others)} (${b.others}글자 중 ${b.helping}글자)</li></ul>${p(SEASON_TEXT[b.season])}
      <h4>사주의 틀: ${esc(st.gyeok.name)}</h4>${p(student ? studentStructure[st.gyeok.name] : GYEOK[st.gyeok.name].text)}
      <h4>나를 돕는 기운: ${yong.name}${c.roles.hee !== undefined ? `, 그다음 ${hee.name}` : ''}</h4>${p(profile.strength === '중화' && st.method.startsWith('억부') ? METHOD_TEXT[st.method.replace('억부', '중화')] : methodText(st.method, elementGroup(c, c.roles.yong), METHOD_TEXT[st.method]))}${st.seasonalElement != null && SEASON_YONG[st.seasonalElement] ? p(SEASON_YONG[st.seasonalElement]) : ''}
      <div class="book-yong"><div><h5>${josa(yong.short, '이/가')} 뜻하는 것</h5><p>${esc(yongText(yong, elementGroup(c, c.roles.yong)))}</p></div><dl><div><dt>힘이 되는 색</dt><dd>${yong.color}</dd></div><div><dt>방향</dt><dd>${yong.direction}</dd></div><div><dt>계절</dt><dd>${yong.season}</dd></div></dl></div>
      ${p(student ? caution.split('. ')[0] + '. ' + studentCaution[giGroup] : caution)}`, '1-2')
    + section('work', '일과 적성', `${student ? practice('career').map(p).join('') : p(workReading(c.groupW,T.groupPersona[domGroup])) + (habitByField?p(habitByField.work):'')}<dl class="book-facts"><div><dt>${student ? '앞으로 탐색할 진로의 예' : '사주의 틀에 맞는 일'}</dt><dd>${esc(GYEOK[st.gyeok.name].jobs)}</dd></div><div><dt>나를 돕는 기운(${yong.short})의 분야</dt><dd>${esc(yong.fields)}</dd></div></dl>`, '1-3')
    + section('wealth', '재물', wealthText.map(p).join(''), '1-4')
    + section('love', student ? '친구와 마음 나누기' : '연애와 결혼', love.map(p).join(''), '1-5')
    + section('health', '건강', elementReading(ELEMENT[weak].name,ELEMENT[strong].name).map(p).join('')+(habitByField?p(habitByField.rhythm):''), '1-6');
}

function lifeGraph(cycles) {
  const w = 640, h = 220, pad = 34, step = (w - pad * 2) / Math.max(cycles.length - 1, 1);
  const pt = (d, i) => [pad + i * step, h - pad - (d.score / 100) * (h - pad * 2)];
  const path = cycles.map((d, i) => `${i ? 'L' : 'M'}${pt(d, i).map(v => v.toFixed(1)).join(' ')}`).join(' ');
  const dots = cycles.map((d, i) => { const [x, y] = pt(d, i); return `<g class="is-${tone(d.score)}${d.current ? ' is-now' : ''}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${d.current ? 7 : 5}"/><text x="${x.toFixed(1)}" y="${(y - 12).toFixed(1)}" text-anchor="middle">${d.score}</text><text class="book-graph-age" x="${x.toFixed(1)}" y="${h - 10}" text-anchor="middle">${d.age}세</text></g>`; }).join('');
  const grid = [25, 50, 75].map(v => { const y = h - pad - v / 100 * (h - pad * 2); return `<line x1="${pad}" x2="${w - pad}" y1="${y}" y2="${y}"/>`; }).join('');
  return `<figure class="book-graph"><svg viewBox="0 0 ${w} ${h}" role="img" aria-label="10년 단위 대운 점수 그래프"><g class="book-graph-grid">${grid}</g><path d="${path}"/>${dots}</svg><figcaption>10년 단위 대운 점수${cycles.some(d => d.current) ? ' · 진한 점이 지금 시기' : ''}</figcaption></figure>`;
}

function cyclePart(c, d, year, scenes) {
  const transition=decadeChange(d,scenes);
  const good = d.score >= 60;
  const side = t => t === 'bad' || (t === 'mid' && !good) ? 'bad' : 'good';
  const half = (tg,t,from,to,part) => {
    const helps=side(t)==='good';
    const {text,detail}=longReading(c,d,tg,helps,from,to,year,scenes);
    const reading=p(text)+(detail?'<small>'+esc(detail)+'</small>':'');
    return `<div class="book-half is-${helps?t:'bad'}"><h5>${from}~${to}년 · ${part} ${esc(tg)}${helps?'의 도움':'의 부담'}</h5>${reading}</div>`;
  };
  // 천간과 지지의 십신이 같으면 10년 내내 같은 주제라 한 칸으로 보여 준다.
  const halves = d.tgS === d.tgB && side(d.toneS) === side(d.toneB)
    ? `<div class="book-halves is-single">${half(d.tgS, d.toneS, d.startYear, d.endYear, '10년 내내 ·')}</div>`
    : `<div class="book-halves">${half(d.tgS, d.toneS, d.startYear, d.startYear + 4, '앞 5년 ·')}${half(d.tgB, d.toneB, d.startYear + 5, d.endYear, '뒤 5년 ·')}</div>`;
  const rels = d.palace.map(r => `<li><b>${PALACE[r.pos]} 자리와 ${r.rel}</b> ${esc(palaceReading(r.rel,r.pos,d.age,groupOf(d.tgS)))}</li>`);
  const light = d.past || d.age < 20;
  if (light) {
    rels.splice(0, rels.length, ...d.palace.map(r => `<span>${(d.age < 20 ? studentPalace : PALACE)[r.pos]} 자리 ${r.rel}</span>`));
    if (['합','충'].includes(d.stemRel)) rels.push(`<span>나(일간)와 ${d.stemRel}</span>`);
  } else if (d.stemRel === '합') rels.push('<li><b>나(일간)와 합</b> '+esc(stemText('합',groupOf(d.tgS),d.age))+'</li>');
  else if (d.stemRel === '충') rels.push('<li><b>나(일간)와 충</b> '+esc(stemText('충',groupOf(d.tgS),d.age))+'</li>');
  const chart = columns(d.years, r => r.score, r => `${String(r.y).slice(2)}년<br>${r.age}세`, r => r.y === year ? ' is-now' : '');
  const basis = `<p class="book-basis">풀이 근거 · 앞 5년의 천간 ${josa(STEM_K[d.s], '은/는')} ${ROLE_KO[d.roleS]}, 뒤 5년의 지지 ${josa(BR_K[d.b], '은/는')} ${ROLE_KO[d.roleB]}</p>`;
  return `<article class="book-cycle${d.current ? ' is-now' : ''}${d.past ? ' is-past' : ''}" id="cycle-${d.startYear}"><header><p>${LIFE_STAGE(d.age)} · ${d.startYear}~${d.endYear}년${d.current ? ' · <b>지금 이 시기</b>' : d.past ? ' · 지나온 시기' : ''}</p><h3>${d.age}~${d.ageTo}세 · ${esc(d.pillarText)} 대운</h3><div class="book-cycle-score">${badge(d.score)}<b>${d.score}점</b></div></header>
    ${transition?'<p class="book-lead">'+esc(transition)+'</p>':''}${chart}
    ${halves}
    ${rels.length ? `<h5>이 시기에 생기는 변화</h5>${light ? `<p class="book-tags">${rels.join('')}</p>` : `<ul class="book-rels">${rels.join('')}</ul>`}` : ''}
    ${d.past ? monthBars(d) : `<div class="book-cats">${d.cats.map(cat => bar(cat.name, cat.score)).join('')}</div>`}
    ${d.past ? '' : `<p class="book-peaks"><span>가장 좋은 해 <b>${d.peak.y}년(${d.peak.age}세) · ${d.peak.score}점</b></span><span>가장 조심할 해 <b>${d.dip.y}년(${d.dip.age}세) · ${d.dip.score}점</b></span></p>${basis}`}
    <a class="book-top" href="#toc">목차로</a></article>`;
}

function partLife(c, cycles, today, scenes) {
  const now = cycles.find(d => d.current);
  const best = [...cycles].filter(d => !d.past).sort((a, b) => b.score - a.score)[0];
  const first = cycles[0];
  return partHead(2, '인생 흐름', '사주의 운은 10년마다 바뀝니다(대운). 시기마다 해마다의 점수를 그래프로 그리고, 앞 5년과 뒤 5년에 할 일을 나눠 적었습니다.')
    + section('life-graph', '평생 운 그래프', `${lifeGraph(cycles)}${p(`${first.startYear}년(${first.age}세)에 첫 대운이 시작됩니다. 그 전의 어린 시절은 부모님의 운과 원래 사주의 영향이 큽니다.`)}${now ? p(`지금은 ${now.age}~${now.ageTo}세의 ${now.pillarText} 대운(${verdictOf(now.score).label}, ${now.score}점)입니다.`) : ''}${best ? p(`앞으로 가장 힘이 실리는 시기는 ${best.age}~${best.ageTo}세(${best.startYear}~${best.endYear}년)의 ${best.pillarText} 대운입니다.`) : ''}<table class="book-table"><thead><tr><th>나이</th><th>연도</th><th>대운</th><th>주제</th><th>판정</th></tr></thead><tbody>${cycles.map(d => `<tr class="${d.current ? 'is-now' : ''}"><td><a href="#cycle-${d.startYear}">${d.age}~${d.ageTo}세</a></td><td>${d.startYear}~${d.endYear}</td><td>${esc(d.pillarText)}</td><td>${esc(lifeTheme(d.tgB, d.age < 20))}</td><td>${badge(d.score)} ${d.score}</td></tr>`).join('')}</tbody></table>`, '2-1')
    + cycles.map(d => cyclePart(c, d, today.y, scenes)).join('');
}

const monthArea = (cat, label, color, days = '') => `<section class="is-${color}"><h5>${label} · ${esc(cat.name)} ${cat.score}점</h5>${p(cat.text)}${days}</section>`;
const dayLine = row => row ? `<p class="book-days"><b>${row.label}</b> ${row.text}</p>` : '';
const monthBars = m => `<div class="book-month-bars">${m.cats.map(cat => `<span class="is-${tone(cat.score)}"><em>${esc(cat.name.replace(/운$/, ''))}</em><b>${cat.score}</b></span>`).join('')}</div>`;

// 구매 전에 허용하는 범위는 가장 높은 한 달의 한 분야와 그 달의 점수표다.
function areaCard(year, peak, name) {
  const month = year.months.find(row => row.m === peak.m);
  const months = [peak.m, ...peak.tied].join('월, ') + '월';
  const color = peak.score < 45 ? 'bad' : peak.score >= 60 ? 'good' : 'mid';
  return `<article class="book-month-card is-${tone(peak.score)}">
    <header><div><small>${esc(name || '나')}의 운세책 · 3부</small><h4>${year.y}년 ${peak.m}월</h4></div>
    <div class="book-month-score"><b>${peak.score}점</b><small>${esc(peak.name)}</small></div></header>
    <p class="book-lead">${esc(peak.name)}이 가장 높은 달은 ${months}이에요.</p>
    <div class="book-month-areas" style="grid-template-columns:1fr">${monthArea(peak, peak.m + '월', color)}</div>
    ${monthBars(month)}</article>`;
}

export function bookExcerpt(card) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
    <style>${BOOK_STYLE}
      html, body { background:var(--paper); }
      .book-month-card { padding:16px; }
      .book-month-card header { margin:-16px -16px 14px; padding:14px 16px; align-items:center; gap:8px; }
      .book-month-card header > div:first-child { min-width:0; overflow-wrap:anywhere; }
      .book-month-card h4 { margin:4px 0 0; font-size:clamp(18px,7vw,22px); line-height:1.25; }
      .book-month-score { flex:none; flex-direction:column; align-items:flex-end; gap:0; white-space:nowrap; }
    </style></head><body>${card}</body></html>`;
}

function monthIndex(rows, calendar) {
  const solar = calendar === 'solar';
  const label = solar ? '양력' : '음력';
  return `<nav class="book-jump" aria-label="${label} 월별 바로가기"><b>${label}</b>${rows.map(row =>
    `<a href="#${calendar}-month-${row.m}">${row.m}월${solar ? `<strong>${row.score}</strong>` : ''}</a>`).join('')}</nav>`;
}

function yearCalendar(yb) {
  const days = dayTones(yb.days);
  const tones = { good: '힘이 실리는 날', low: '쉬어 갈 날' };
  const cell = ({ m, d, tone }) => tone
    ? `<span class="is-${tone}" role="img" aria-label="${m}월 ${d}일 · ${tones[tone]}">${d}</span>`
    : `<span>${d}</span>`;
  const grid = m => {
    const rows = days.filter(x => x.m === m), blanks = '<i></i>'.repeat(rows[0].dow);
    return `<div class="book-cal"><b>${m}월</b><div>${DOW_K.map(k => `<em>${k}</em>`).join('')}${blanks}${rows.map(cell).join('')}</div></div>`;
  };
  const key = Object.entries(tones).map(([tone, label]) => `<span class="is-${tone}">${label}</span>`).join('');
  return `<p class="book-cal-key">${key}${yb.y}년 일별 종합 점수의 상·하위 약 15%입니다. 경계 점수가 같으면 함께 표시합니다.</p><div class="book-cals">${yb.months.map(m => grid(m.m)).join('')}</div>`;
}

// 그달의 최고·최저 분야만 되풀이하지 않고 지난달에서 무엇이 달라졌는지 말한다.
const ranked = month => [...month.cats].sort((a, b) => b.score - a.score);
export function monthLead(top, low, prior) {
  const now = `${top.name}(${top.score}점)`, weak = `${low.name}(${low.score}점)`;
  const care = low.score < 45 ? '조심해야 합니다' : '상대적으로 약합니다';
  if (!prior) return `${josa(now, '이/가')} 가장 좋고, ${josa(weak, '은/는')} ${care}.`;
  const before = ranked(prior), was = key => prior.cats.find(x => x.key === key).score;
  const [first, last] = [before[0], before.at(-1)];
  const up = top.score - was(top.key), down = low.score - was(low.key);
  const move = n => n > 0 ? `지난달보다 ${n}점 올랐지만 여전히` : n < 0 ? `지난달보다 ${-n}점 더 내려` : '지난달과 똑같이';
  const head = first.key === top.key
    ? `${josa(top.name, '이/가')} 지난달에 이어 가장 높습니다(${top.score}점${up ? `, ${Math.abs(up)}점 ${up > 0 ? '상승' : '하락'}` : ''}).`
    : `가장 높은 분야가 ${first.name}에서 ${josa(now, '으로/로')} 바뀝니다.`;
  const tail = last.key === low.key
    ? `${josa(low.name, '은/는')} ${move(down)} 가장 낮으니(${low.score}점) ${low.score < 45 ? '서두르지 마세요' : '한 번 더 살피세요'}.`
    : down <= -10 ? `${josa(weak, '은/는')} 지난달보다 ${-down}점 내려 ${low.score < 45 ? '조심해야 합니다' : '이달에 가장 약합니다'}.`
      : `이달에 살필 분야는 ${last.name}에서 ${josa(weak, '으로/로')} 옮겨 갑니다.`;
  return head + ' ' + tail;
}

// 양력 달 카드에서 실제로 뽑은 두 분야를 사용한다. 지난 달은 일정 후보로 권하지 않는다.
function monthlyPlan(year, months, from) {
  const rows = months.map(({ m, top, low, score }) => `<li>
    <a href="#solar-month-${m}"><b>${m}월</b><span>총운 ${score}점</span>
      <span>${esc(top.name)} ${top.score}점</span><span>${esc(low.name)} ${low.score}점</span></a>
    <small>${m < from ? '돌아보기' : '내 일정'}</small></li>`).join('');
  return section('year-plan', year + '년 월별 계획표',
    `<p>양력 기준으로 달마다 점수가 가장 높은 분야와 낮은 분야를 하나씩 골랐어요. 달을 누르면 그달의 풀이로 이동합니다.</p>
    <ol class="book-year-plan">${rows}</ol>`, '3부 · 한 장으로 보기');
}

function partYear(c, yb, scenes, edited, remaining, student) {
  const { from, bestMonths, lowMonths } = remaining;
  const scope = from.m > 1 || from.d > 1 ? `${from.m}월 ${from.d}일부터 연말까지` : '';
  const rels = yb.palace.map(r => `<li><b>${(student ? studentPalace : PALACE)[r.pos]} 자리와 ${r.rel}</b> ${student ? '' : esc(palaceReading(r.rel,r.pos,yb.y-c.birth.y,groupOf(yb.tgS ?? yb.tgB)))}</li>`).join('');
  // 한 달씩 카드: 이달의 흐름 → 좋은 분야와 날짜 → 조심할 분야와 날짜 → 일곱 분야 점수
  const memory = new Map(), changes = new Set(), age = yb.y - c.birth.y;
  const months = edited.months.map(m => {
    const { top, low } = m, days = remaining.days.filter(x => x.m === m.m);
    // 책을 사기 전에 지난 달은 날짜를 권하지 않고 돌아볼 거리로만 싣는다.
    const over = m.m < from.m;
    const good = cat => over ? '' : dayLine(monthDays(days, cat.key));
    const extras = m.extras.map(x => monthArea(x, x.supplement ? '이달의 풀이' : '이 분야 최고점', x.score < 45 ? 'bad' : x.score < 60 ? 'mid' : 'good', good(x))).join('');
    const helps = ['yong', 'hee'].includes(m.roleB) || (m.roleB === 'han' && m.score >= 60);
    const verdict = verdictOf(m.score).label.replace('시기', '달');
    const prior = yb.months[m.m-2];
    const change = !student && !over && prior && monthlyTurn(m.cats,prior.cats,changes,m,scenes,age);
    const point = !student && !over && !change && periodScene(days,m.cats,m.tgB,'일',scenes,key=>periodTask(key,true,m.tgB,age));
    const summary = over ? `가장 높았던 분야는 ${top.name}(${top.score}점), 가장 낮았던 분야는 ${low.name}(${low.score}점)입니다.` : monthLead(top, low, prior);
    const areas = over
      ? [top, low, ...m.extras].filter(cat => cat.text).map(cat => monthArea(cat, '당시 풀이 · 이 분야 최고점', tone(cat.score))).join('')
      : monthArea(top, '잘 풀리는 분야', 'good', good(top))
        + monthArea(low, low.score < 45 ? '조심할 분야' : '살펴볼 분야', low.score < 45 ? 'bad' : 'mid', dayLine(monthDays(days, low.key, true))) + extras;
    return `<article class="book-month-card is-${tone(m.score)}${extras ? ' has-extras' : ''}" id="solar-month-${m.m}"><header><div><h4>${m.m}월${over ? ' · 지나온 달' : ''}</h4><small>${esc(m.pillarText)}월 · ${esc(m.tgS)}·${esc(m.tgB)}</small></div><div class="book-month-score"><span class="book-badge is-${tone(m.score)}">${verdict}</span><b>${m.score}점</b></div></header>
      <p class="book-lead">${esc(summary)}</p>${over ? '' : p(change || point || themeReading(memory, m.tgB, helps, MONTH_TG[m.tgB][helps ? 0 : 1], monthContext(m, yb.months), student ? age : null))}
      ${areas ? `<div class="book-month-areas">${areas}</div>` : ''}
      ${monthBars(m)}</article>`;
  }).join('');
  const active=yb.cats.map(field=>{
    const tally=remaining.months.map(m=>m.cats.find(x=>x.key===field.key).score);
    const stable=tally.filter(v=>v>=60).length;
    return {...field,stable};
  }).sort((a,b)=>b.stable-a.stable || b.score-a.score);
  const focus=active[0], risk=active.at(-1);
  const useStrength=focus.stable>=remaining.months.length/2;
  const topic=useStrength?focus:risk;
  const group = groupOf(yb.tgB);
  const aim = student ? studentScenes[topic.key]?.[group][2] ?? studentTasks[topic.key][group]
    : periodTask(topic.key,useStrength,yb.tgB,age);
  // 가장 약한 분야에도 힘이 붙는 달이 있는지 본다. 연간 최저라는
  // 이유만으로 해마다 같은 분야를 1년 내내 피하라는 조언은 하지 않는다.
  const room=remaining.months.filter(m=>m.cats.find(x=>x.key===topic.key).score>=60);
  const emphasis=(scope ? scope+' ' : '')+topic.name+'이 60점 이상인 달은 '+(room.length
    ? room.length===12?'열두 달 전부입니다.':room.map(m=>m.m+'월').join('·')+'입니다.' : '없습니다.');
  const direction=scenes.has(aim)?'':aim;
  scenes.add(aim);
  return partHead(3,`${yb.y}년 운세`, `${yb.y}년 ${pillarLabel(yb.pillar)}년 한 해의 흐름을 분야별·달별로 정리했습니다. 월은 양력 기준이고 점수는 매달 15일의 절기로 계산했습니다. 절기는 매달 4~8일쯤 바뀌므로 월초 며칠은 앞 달의 흐름에 가깝습니다.`)
    + section('year-summary', '한눈에 보는 한 해', `<div class="book-year-head"><div><b>${yb.overall}</b><span>점</span></div><div><p class="book-lead">${esc(yb.headline)}</p>${badge(yb.overall)}</div></div>${p(`${yb.y}년은 ${pillarLabel(yb.pillar)}년입니다. 천간은 ${yb.tgS}(${ROLE_KO[yb.roleS]}), 지지는 ${yb.tgB}(${ROLE_KO[yb.roleB]})으로 들어옵니다. 지지의 주제는 ‘${lifeTheme(yb.tgB, student)}’입니다.`)}${p([emphasis,direction].filter(Boolean).join(' '))}${(() => { const r = [...yb.cats].sort((a, b) => b.score - a.score); return p(`연간 최고 ${r.filter(x=>x.score===r[0].score).map(x=>x.name).join('·')}(${r[0].score}점) · 최저 ${r.filter(x=>x.score===r.at(-1).score).map(x=>x.name).join('·')}(${r.at(-1).score}점)`); })()}${rels ? `<ul class="book-rels">${rels}</ul>` : ''}<p class="book-peaks"><span>좋은 달 <b>${monthsText(bestMonths) || '없음'}</b></span><span>60점 미만 중 낮은 달 <b>${monthsText(lowMonths) || '없음'}</b></span></p>`, '3-1')
    + section('year-areas', '분야별 운', (scope ? p(`날짜 추천과 월별 순위는 ${scope}의 점수를 기준으로 합니다.`) : '') + edited.areas.map(cat => `<article class="book-area"><header><h4>${esc(cat.name)}</h4>${badge(cat.score)}<b>${cat.score}점</b></header><div class="book-area-body"><div>${p(cat.text)}${stageText(c, yb, cat)}<p class="book-days"><b>${yb.y}년 좋은 날</b> ${bestDays(remaining.days, cat.key).map(x => `${x.m}월 ${dayLabel(x)}`).join(' · ')}</p></div>${columns(yb.months, m => m.cats.find(x => x.key === cat.key).score, m => m.m)}</div></article>`).join(''), '3-2')
    + section('year-calendar', '좋은 날 달력', (scope ? p('지난 날짜도 한 해를 돌아볼 수 있도록 함께 표시했습니다.') : '') + yearCalendar(yb), '3-3')
    + monthlyPlan(yb.y, edited.months, from.m)
    + section('year-months', '열두 달 운세', `<p class="book-note">잘 맞는 날은 해당 분야의 일별 점수가 60점 이상인 날 중 최대 사흘, 쉬어 갈 날은 45점 미만인 날 중 최대 이틀입니다. 남은 날이 하루면 그날의 점수만 표시합니다.</p>${monthIndex(yb.months, 'solar')}<div class="book-month-list">${months}</div>`, '3-4');
}

// 사주(양력 달)와 토정비결(음력 달)을 같은 달끼리 겹쳐 읽는다. 양력 15일이 속한 음력 달을 짝으로 삼는다.
const sajuTone = score => score >= 60 ? 'good' : score < 45 ? 'low' : 'mid';
const TOGETHER = {
  'good-good': ['sure-good', '확실히 좋은 달'],
  'low-low': ['sure-low', '확실히 조심할 달'],
  'good-low': ['mixed', '움직이되 조심할 달'],
  'low-good': ['mixed', '기회는 있는 달'],
  'good-mid': ['good', '대체로 좋은 달'],
  'mid-good': ['good', '대체로 좋은 달'],
  'low-mid': ['low', '대체로 조심할 달'],
  'mid-low': ['low', '대체로 조심할 달'],
  'mid-mid': ['mid', '무난한 달'],
};
function togetherSection(yb, tj, hasTime, decisions, remaining, student) {
  const basis = hasTime
    ? '사주는 태어난 연·월·일·시의 여덟 글자로 풀었습니다.'
    : '출생 시각을 몰라 태어난 연·월·일의 여섯 글자로 사주를 풀었습니다. 시주와 다른 기둥의 관계는 해석에서 제외했습니다.';
  if (tj.year !== yb.y) return section('tojeong-together', '사주와 토정비결 함께 읽기', p(`${basis} 토정비결은 ${tj.year}년 기준이고 운세는 ${yb.y}년 기준이라 달끼리 겹쳐 보지 않습니다. 각 연도에 맞는 풀이를 참고하세요.`), '4-1');
  const used = new Set();
  const rows = yb.months.map(m => {
    const lunar = lunarOf({ y: yb.y, m: m.m, d: 15 });
    const t = lunar && lunar.y === tj.year ? tj.months[lunar.m - 1] : null;
    const s = sajuTone(m.score);
    const [cls, label, text] = t ? TOGETHER[`${s}-${t.tone}`] : [s === 'good' ? 'good' : s, s === 'good' ? '좋은 달' : s === 'low' ? '조심할 달' : '무난한 달', '토정비결은 지난해 괘의 끝자락(설 이전)이라 사주만으로 봅니다.'];
    const common=t && remaining.days.filter(day=>{
      if (day.m!==m.m) return false;
      const actual=lunarOf({y:yb.y,m:day.m,d:day.d});
      return actual && actual.y===tj.year && actual.m===lunar.m && actual.leap===lunar.leap;
    });
    const action=m.m < remaining.from.m ? '지나온 달의 두 풀이입니다.' : t && (lunarWindow(m,t,common,decisions,yb.weak) ||
      togetherAdvice(m, s, t.tone, used, yb.months[m.m - 2], t.themes, decisions));
    const reading = student ? studentText(action, { key: m.best.key, tg: m.tgB, up: s === 'good', seed: m.pillarText, used }) : action;
    return { m: m.m, score: m.score, s, t, lunar, cls, label, text: reading || text };
  });
  const upcoming = rows.filter(r => r.m >= remaining.from.m);
  const sure = upcoming.filter(r => r.cls === 'sure-good').map(r => r.m + '월'), care = upcoming.filter(r => r.cls === 'sure-low').map(r => r.m + '월');
  const st = sajuTone(yb.overall), best = remaining.months.reduce((a, b) => b.score > a.score ? b : a);
  const lead = st === tj.tone ? `사주와 토정비결이 같은 방향을 가리킵니다. ${st === 'good' ? '두 풀이 모두 밝은 한 해라 자신 있게 움직여도 좋습니다.' : st === 'low' ? '두 풀이 모두 조심하라고 하니 지키는 한 해로 삼으세요.' : '두 풀이 모두 좋고 나쁨이 섞여 있어, 달마다 강약을 조절하면 됩니다.'}`
    : st === 'low' || (st === 'mid' && tj.tone === 'good') ? `사주(${yb.overall}점)는 속도를 조절하라고 하고, 토정비결(${tj.code}괘)은 ${tj.label}입니다. 계획은 ${remaining.from.m > 1 ? '남은 달 중 ' : ''}사주에서 가장 높은 ${best.m}월(${best.score}점)을 중심으로 세우고, 토정비결은 기회를 살펴볼 때 참고하세요.`
    : `사주(${yb.overall}점)는 힘이 실리는 해인데 토정비결(${tj.code}괘)은 ${tj.label}입니다. 기준은 사주로 삼되, 토정비결이 조심하라는 달에는 한 번 더 확인하고 움직이세요.`;
  return section('tojeong-together', '사주와 토정비결 함께 읽기', `${p(basis + ' 토정비결은 음력 생일과 나이로 144괘 중 하나를 뽑습니다. 두 풀이는 계산 방법이 달라 결과도 다를 수 있습니다.')}<p class="book-lead">${esc(lead)}</p>${sure.length || care.length ? `<p class="book-peaks"><span>두 풀이가 모두 좋은 달 <b>${sure.join(' · ') || '없음'}</b></span><span>두 풀이가 모두 조심인 달 <b>${care.join(' · ') || '없음'}</b></span></p>` : ''}<table class="book-table book-together"><thead><tr><th>달(양력)</th><th>사주</th><th>토정비결</th><th>함께 읽으면</th></tr></thead><tbody>${rows.map(r => `<tr class="is-${r.cls}"><td>${r.m}월</td><td>${r.score}점 · ${r.s === 'good' ? '좋음' : r.s === 'low' ? '조심' : '보통'}</td><td>${r.t ? `음력 ${r.lunar.m}월 · ${r.t.tone === 'good' ? '좋음' : r.t.tone === 'low' ? '조심' : '보통'}` : '—'}</td><td><b>${esc(r.label)}</b><span>${esc(r.text)}</span></td></tr>`).join('')}</tbody></table>`, '4-1');
}

function partTojeong(tj, yb, hasTime, decisions, remaining, student) {
  if (!tj) return '';
  const words = line => student ? studentTojeongLine(line) : line;
  const months = tj.months.map(m => `<article class="book-month book-tj-month is-${m.tone}" id="lunar-month-${m.m}"><header><h4>음력 ${m.m}월</h4><b>${m.label}</b></header>${m.themes.length ? `<p class="book-tags">${m.themes.map(t => `<span>${esc(t)}</span>`).join('')}</p>` : ''}${m.phrase?'<blockquote>'+esc(m.phrase)+'</blockquote>':''}<p>${esc(words(m.line))}</p></article>`).join('');
  return partHead(4, `${tj.year}년 토정비결`, '조선의 토정 이지함이 지었다고 전하는 토정비결로 본 한 해입니다. 태어난 음력 날짜와 나이로 괘를 뽑고, 그 괘의 옛 풀이를 오늘의 말로 옮겼습니다. 3부의 사주 운세와 함께 참고하는 풀이입니다.')
    + togetherSection(yb, tj, hasTime, decisions, remaining, student)
    + section('tojeong-year', `${tj.code}괘 · 토정비결로 본 한 해`, `<div class="book-year-head"><div><b>${tj.code}</b><span>괘</span></div><div>${tj.phrase ? `<p class="book-lead">“${esc(tj.phrase)}”</p>` : ''}<span class="book-badge is-${tj.tone}">${esc(tj.label)}</span></div></div>${tj.summary.map(words).map(p).join('')}${tj.themes.length ? `<dl class="book-facts">${tj.themes.map(t => `<div><dt>${esc(t.name)}</dt><dd>${esc(words(t.text))}</dd></div>`).join('')}</dl>` : ''}<p class="book-note">괘 계산: (세는나이 ${tj.values.age} + 태세수 ${tj.values.taese}) ÷ 8 → 상괘 ${tj.upper}, (생월 날수 ${tj.values.monthDays} + 월건수 ${tj.values.wolgeon}) ÷ 6 → 중괘 ${tj.middle}, (생일 ${tj.values.birthDay} + 일진수 ${tj.values.iljin}) ÷ 3 → 하괘 ${tj.lower}. 음력 기준이며 풀이 기간은 ${tj.period}입니다.</p>`, '4-2')
    + section('tojeong-months', '음력 열두 달', `${monthIndex(tj.months, 'lunar')}<div class="book-months is-wide">${months}</div>`, '4-3');
}

function chapterFromYear(yb, area, name, student) {
  const peak = bookPreview(yb.months, area);
  return { peak, excerpt: peak ? areaCard(yb, peak, name) : '', summary: lifeTheme(yb.tgB, student) };
}

export function previewChapter(chart, year, area, name) {
  return chapterFromYear(yearBook(chart, year), area, name, studentIn(chart, year));
}

export function bundleBook({ chart: c, person, today, targetYear, tojeong, previewArea = 'career', spoken }) {
  const profile = natalProfile(c);
  const cycles = lifeCycles(c, today);
  const yb = yearBook(c, targetYear, today);
  const student = studentIn(c, targetYear);
  const { peak, excerpt, summary } = chapterFromYear(yb, previewArea, person.name, student);
  const name = person.name || '나';
  // 연간 점수·달력·무료 견본은 열두 달 전체, 앞으로의 권유는 발행일을 포함한 남은 날만 쓴다.
  const { from } = yb;
  const remaining = { ...yb, months: yb.months.filter(m => m.m >= from.m),
    days: yb.days.filter(x => x.m > from.m || (x.m === from.m && x.d >= from.d)) };
  const decisions = new AdviceLedger([], spoken);
  // 약속한 견본과 실제 날짜를 먼저 배정한다. 대운과 괘에서는 같은 과제를 다시 쓰지 않는다.
  const edited = editYear(yb, decisions, c, remaining, expandedBookAreas(process.env.FORTUNE_BOOK_MONTHLY_AREAS));
  const scenes = new AdviceLedger(decisions, spoken);
  const body = cover(c, person, profile, targetYear, today, tojeong) + `<nav class="book-jump book-nav" aria-label="운세책 빠른 이동"><a href="#toc">목차</a><a href="#summary">요약</a><a href="#part-1">타고난 나</a><a href="#part-2">인생 흐름</a><a href="#year-months">${targetYear}년 운세</a><a href="#tojeong-months">토정비결</a></nav>` + toc(cycles, yb, tojeong, student) + summaryPage(c, profile, cycles, yb, remaining, student)
    + `<div class="book-part">${partNature(c, person, profile, student)}</div><div class="book-part">${partLife(c, cycles, today, scenes)}</div><div class="book-part">${partYear(c, yb, scenes, edited, remaining, student)}</div>${tojeong ? `<div class="book-part">${partTojeong(tojeong, yb, c.hasTime, decisions, remaining, student)}</div>` : ''}`
    + '<footer class="book-footer"><p class="book-end">좋은 날은<br>미리 비워 두세요.</p><p class="book-end-note">오늘의 운세는 makeyourownday-fortune.com에서 날마다 볼 수 있습니다.</p><p>사주와 토정비결은 오래된 동양의 해석 체계로, 앞날을 확정하는 예언이 아닙니다. 좋은 운은 더 잘 쓰고, 조심할 운은 미리 대비하는 참고로 활용하세요.</p><p>이 파일에는 출생 정보가 담겨 있습니다. 개인적으로 보관해 주세요.</p><p>© make your own day · makeyourownday-fortune.com</p></footer>';
  // 만 65세부터는 한 해 풀이에서 직장과 시험을 전제한 문장을 이 나이의 생활로 바꾼다.
  const bodyFor = lifeStage(c.birth, { y: targetYear, m: 12, d: 31 }) === 'later' ? laterHtml(body, yb.tgB) : body;
  const title = `${name}의 운세 · ${bookYearLabel(targetYear, tojeong?.year)}`;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="${CSP}"><title>${esc(title)}</title><link rel="stylesheet" href="${fonts}"><style>${BOOK_STYLE}</style></head><body><main class="fortune-book" data-book-version="1"${student ? ' data-student' : ''}>${bodyFor}</main></body></html>`;
  return { html, title, summary, profile, cycles, year: yb, peak, excerpt };
}
