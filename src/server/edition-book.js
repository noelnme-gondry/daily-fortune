import { readFileSync } from 'node:fs';
import { editions } from '../content/editions.js';
import { editionPlan, compareMonths, monthNotes } from '../domain/editions.js';
import { yearMonths } from '../engine/fortune.js';
import T from '../content/text.js';
import { esc } from '../site/util.js';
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
export function editionSummary(id, now) {
  const [left, right] = editions[id].pair;
  return `${now.label} · ${left} ${now.scores[0]}점, ${right} ${now.scores[1]}점`;
}

export function editionBook(id, chart, person, today) {
  const spec = editions[id],
    { months, peaks, steps } = editionPlan(id, chart, today);
  const [first, second] = peaks,
    now = months[0],
    last = months.at(-1);
  const [left, right] = spec.pair;
  const gap = now.scores[0] - now.scores[1];
  const summary = editionSummary(id, now);
  const contrast =
    first === second
      ? `두 흐름 모두 ${first.label}에 가장 높아요. 둘 중 하나를 먼저 고르기 어렵다면 지금 더 필요한 일부터 시작하세요.`
      : `${left} 점수는 ${first.label}, ${right} 점수는 ${second.label}에 가장 높아요. 먼저 오는 시기는 ${first.y * 12 + first.m < second.y * 12 + second.m ? left : right} 쪽이에요.`;
  const bars = (m) =>
    m.scores
      .map(
        (score, n) =>
          `<div class="ed-bar"><span>${spec.pair[n]}</span><i><u style="width:${score}%"></u></i><b>${score}점</b></div>`,
      )
      .join('');
  const years = new Map();
  const windows = months.map((m) => {
    if (!years.has(m.y)) years.set(m.y, yearMonths(chart, m.y, { areaReadings: true }));
    const field = years.get(m.y)[m.m - 1].cats.find((c) => c.key === id);
    return { label: m.label, scores: m.scores, reading: field.text, field: field.name, score: field.score };
  });
  const bestSoon = months.slice(1, 4).reduce((a, b) => (Math.max(...b.scores) > Math.max(...a.scores) ? b : a));
  const selected = [0, months.indexOf(bestSoon)];
  const [leftMonth, rightMonth] = selected.map((i) => windows[i]);
  const alternatives = peaks.map((peak, n) => {
    const next = months.filter((m) => m !== peak).reduce((a, b) => (b.scores[n] > a.scores[n] ? b : a));
    return `<article><b>${spec.pair[n]} · ${peak.label} · ${peak.scores[n]}점</b><p>${spec.actions[n]}</p><small>다른 후보 &nbsp; ${next.label} · ${next.scores[n]}점</small></article>`;
  });
  const body = `<main class="fortune-book ed-book" data-book-version="edition-1" data-edition="${id}">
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
    <div class="ed-cover"><div><b>M.Y.O.D &nbsp; / &nbsp; ${spec.name}</b><h1>${spec.title}</h1><small>${esc(person.name || '나')} · ${now.label}부터</small></div><img alt="" src="${portrait(id)}"></div>
    <h2>${now.label}, 지금은</h2>${bars(now)}<p>${Math.abs(gap) < 5 ? '두 점수 차이가 5점 미만입니다. 지금은 어느 한쪽에 의미를 크게 두지 말고 실제 여건부터 살펴보세요.' : spec.focus[gap > 0 ? 0 : 1]}</p>
    <h2>둘의 흐름이 가장 높은 달</h2><p>${contrast}</p>
    ${alternatives.join('')}
    <p class="ed-note">${spec.caution}</p></section>
    <section id="map">${heading('02', '24개월, 두 흐름을 함께 보면')}
    <p>${now.label} ~ ${last.label} · 양력 기준</p>
    <div class="ed-grid">${months.map((m) => `<div class="ed-period${peaks.includes(m) ? ' peak' : ''}"><b>${m.label}</b>${bars(m)}</div>`).join('')}</div>
    <p class="ed-note">${spec.basis} 각 흐름에서 최고점이 같은 달이 여럿이면 가장 이른 달에 표시했어요. 점수는 사주 해석의 상대적인 흐름이며 사건이 일어날 확률이 아닙니다.</p></section>
    <section id="windows">${heading('03', '두 달을 나란히 보면')}
    <p>처음에는 이번 달과 다음 석 달 중 두 흐름을 통틀어 최고점이 나온 달을 골랐어요. 순위는 24개월 중의 위치입니다. 웹에서는 비교할 두 달을 직접 고를 수 있어요.</p>
    <div data-windows="${esc(JSON.stringify(windows))}" data-second="${selected[1]}"></div>
    <div class="ed-comparison">
      <div class="ed-dates">${compareMonths(spec, leftMonth, rightMonth)
        .map((t) => `<div>${esc(t)}</div>`)
        .join('')}</div>
      ${monthNotes(spec, windows, leftMonth, rightMonth).map((w) => `<article><b>${w.label} · ${w.field} ${w.score}점</b><p><strong>${esc(w.summary)}</strong></p><p>${esc(w.text)}</p></article>`).join('')}
    </div>
    <blockquote>${spec.actions[2]}</blockquote>
    <p class="ed-note">본문은 내 운세책의 월별 ${leftMonth.field} 기준입니다. 위의 두 지표를 계산한 방법은 24개월 비교표 아래에서 확인하세요.</p>
    </section>
    <section id="cases">${heading('04', spec.tool)}
    <div data-worksheet></div>
    ${spec.cases.map(([title, copy, line], i) => `<article><b>0${i + 1} &nbsp; ${title}</b><p>${copy}</p><blockquote>${line}</blockquote></article>`).join('')}
    <div class="ed-print"><b>${spec.result}</b><p>${spec.guide}</p>${spec.fields.map((field, i) => `<div>${field} &nbsp; _________ ${spec.units?.[i] || ''}</div>`).join('')}</div>
    <p class="ed-note">웹에서는 상황이나 일정을 바꿔 볼 수 있어요. 입력한 값은 전송하거나 PDF에 남기지 않아요.</p></section>
    <section id="days">${heading('05', '달력에 적어 둘 네 가지')}
    <p>${today.y}년 ${today.m}월 ${today.d}일 다음 날부터 4주 동안 일주일에 한 단계씩 제안해요. 각 주의 해당 분야 일간 점수가 높은 두 날입니다. 실제 일정에 맞는 날을 고르세요.</p>
    ${steps.map(({ name, action, key, picks }, i) => `<article><b>${i + 1}주차 · ${name}</b><h3>${action}</h3><p>${T.catName[key]} 기준</p><div class="ed-dates">${picks.map((p, j) => `<div>${j ? '다른 날' : '첫 후보'} · ${p.score}점<strong>${p.date}</strong></div>`).join('')}</div></article>`).join('')}
    <p class="ed-note">${spec.caution} 날짜 점수는 무료 일간 운세와 같은 기준이에요.</p></section>
  </main>`;
  return { html: bookDocument(spec.name, body, style), summary, through: last.through };
}
