import { EDITION_EXTRA } from '../domain/fortune-products.js';
import { editions, editionIds } from '../content/editions.js';
import { editionPlan } from '../domain/editions.js';
import { isoDate } from '../engine/core.js';
import { buildChart } from '../engine/chart.js';
import { careerDeep } from '../server/career-book.js';
import { ASK, STEPS, LABEL } from '../content/career.js';
import { productPath } from './product-path.js';
import { portrait } from './reading-presentation.js';
import { scoreBars } from './score-bars.js';
import { esc } from './util.js';

const sample = () => buildChart({ calendar: 'solar', y: 1991, m: 4, d: 22, gender: 'M', time: null });
const md = date => `${date.m}월 ${date.d}일`;

function careerSample(chart, today) {
  const { main, days, yong } = careerDeep(chart, today);
  return [
    ['두 흐름', `<h3>${main.start.y}년 ${md(main.start)} ~ ${main.end.y !== main.start.y ? main.end.y + '년 ' : ''}${md(main.end)}</h3>
    ${scoreBars([['옮기기',main.move], ['인정받기',main.rise]])}
    <p>${LABEL[main.label].name} · ${LABEL[main.label].act[0]}</p>`],
    ['면접 질문', `<h3>${esc(ASK[yong].need)}</h3><ol>${ASK[yong].q.map(q => `<li>${esc(q)}</li>`).join('')}</ol>`],
    ['지원 일정', `<h3>단계마다 첫 번째 후보일</h3>${Object.entries(days).map(([k, rows]) => `<div class="q-date"><span>${STEPS[k].name}</span><b>${isoDate(rows[0].d)}</b></div>`).join('')}`],
  ];
}

function editionSample(id, chart, today) {
  const spec = editions[id];
  const { months, steps } = editionPlan(id, chart, today);
  return [
    ['두 흐름', `<h3>${months[0].label}</h3>${scoreBars(spec.pair.map((name,i)=>[name,months[0].scores[i]]))}<p>${spec.basis}</p>`],
    ['실전 노트', `<h3>${spec.cases[0][0]}</h3><p>${spec.cases[0][1]}</p><p>${spec.cases[0][2]}</p>`],
    ['준비 일정', `<h3>4주간의 첫 후보일</h3>${steps.map(step=>`<div class="q-date"><span>${step.name}</span><b>${step.picks[0].date}</b></div>`).join('')}`],
  ];
}

export const editionSampleLabel = '가상 인물 예시 · 양력 1991.4.22 남성, 시간 모름';

export function editionSheets(id, today) {
  return id === 'career' ? careerSample(sample(), today) : editionSample(id, sample(), today);
}

export function questionSamples(p, today) {
  const career = p.id === 'career';
  const samples = editionSheets(p.id, today);
  return `<div class="q-example">
      <span>${editionSampleLabel}</span>
      <div role="group" aria-label="견본 선택">${samples.map(([title],i) => `<button type="button" aria-pressed="${!i}" data-sample-index="${i}">${title}</button>`).join('')}</div>
      <div aria-live="polite">${samples.map(([, html], i) => `<section data-sample-sheet${i ? ' hidden' : ''}>${html}</section>`).join('')}</div>
    </div>
    <p class="q-fine">${career ? '운세책의 연간 직장운과 별도로, 이번 절기부터 24개 구간을 봅니다. 점수는 합격이나 승진을 보장하지 않아요.' : '24개월 비교와 실전 노트, 준비 일정은 PDF로도 받아요. 직접 입력하는 기능은 웹에서 이용하세요.'}</p>`;
}

export function editionOptions() {
  return `<fieldset class="q-extra" data-edition-options>
    <legend>강화판도 함께 볼까요?</legend>
    <p>운세책과 함께 살 때만 한 권에 +${EDITION_EXTRA}원이에요. 24개월 비교와 준비 일정을 별도 PDF로 드려요.</p>
    <div class="q-extra-list">${editionIds.map(id => {
      const { name, tool, axes, pair } = editions[id];
      const basis = axes ? `연간 운세와 같은 ${pair.join('·')} 점수` : '';
      return `<div class="q-extra-row"><label>
        <input type="checkbox" data-edition-extra="${id}" value="${id}"${id === 'career' ? ' data-career-extra' : ''}>
        <img src="/myod/${portrait(id)}.webp" width="42" height="50" alt="">
        <span><b>${esc(name)}</b><small>${esc(tool)}</small>${basis ? `<small>${esc(basis)}</small>` : ''}</span>
        <strong>+${EDITION_EXTRA}원</strong></label>
        <a href="${productPath(id,true)}" target="_blank" rel="noopener" aria-label="${esc(name)} 견본 보기 (새 창)">견본 ↗</a></div>`;
    }).join('')}</div>
    <output aria-live="polite" data-edition-total></output>
  </fieldset>`;
}
