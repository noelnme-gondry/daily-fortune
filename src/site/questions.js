import { studentEdition } from '../content/student-editions.js';
import { studentCareerSample } from '../server/student-career.js';
import { EDITION_EXTRA } from '../domain/fortune-products.js';
import { editions, editionIds } from '../content/editions.js';
import { laterLabel } from '../domain/later-voice.js';
import { editionComparison } from '../domain/edition-comparison.js';
import { editionForAge } from '../server/fortune-report.js';
import { steadyEdition } from '../content/edition-steady.js';
import { editionPlan, worksheet } from '../domain/editions.js';
import { isoDate } from '../engine/core.js';
import { buildChart } from '../engine/chart.js';
import { editionPassages } from '../server/edition-book.js';
import { careerDeep, careerLead, interviewQuestions } from '../server/career-book.js';
import { ASK, STEPS, LABEL } from '../content/career.js';
import { productPath } from './product-path.js';
import { portrait, stories } from './reading-presentation.js';
import { scoreBars } from './score-bars.js';
import { esc } from './util.js';

const sample = () => buildChart({ calendar: 'solar', y: 1991, m: 4, d: 22, gender: 'M', time: null });
const md = date => `${date.m}월 ${date.d}일`;

function passage(tip, fallback) {
  return tip ? `<small>${esc(tip.label)}</small><p class="sample-reason">${esc(tip.reason)}</p><p class="sample-action">${esc(tip.action)}</p>` : `<p>${esc(fallback)}</p>`;
}

function careerSample(chart, today, student) {
  const reading = careerDeep(chart, today);
  const { main, days, yong } = reading;
  if (student) {
    const { spec, tip, questions } = studentCareerSample(chart, reading);
    return [
      ['새 활동', `<h3>${isoDate(main.start)} ~ ${isoDate(main.end)}</h3>${scoreBars([[spec.pair[0], main.move], [spec.pair[1], main.rise]])}${passage(tip)}`],
      ['물어볼 것', `<h3>${spec.tool}</h3><ol>${questions.map(q=>`<li>${esc(q)}</li>`).join('')}</ol>`],
      ['일정', `<h3>단계별 첫 후보일</h3>${Object.values(days).map((rows,i)=>`<div class="q-date"><span>${spec.stages[i][0]}</span><b>${isoDate(rows[0].d)}</b></div>`).join('')}`],
    ];
  }
  return [
    ['이직과 평가', `<h3>${main.start.y}년 ${md(main.start)} ~ ${main.end.y !== main.start.y ? main.end.y + '년 ' : ''}${md(main.end)}</h3>
    ${scoreBars([['옮기기',main.move], ['인정받기',main.rise]])}
    ${passage(careerLead(chart, main), LABEL[main.label].name)}`],
    ['면접 질문', `<h3>${esc(ASK[yong].need)} · 이직과 평가</h3><ol>${interviewQuestions(reading).map(q => `<li>${esc(q)}</li>`).join('')}</ol>`],
    ['지원 일정', `<h3>단계마다 첫 번째 후보일</h3>${Object.entries(days).map(([k, rows]) => `<div class="q-date"><span>${STEPS[k].name}</span><b>${isoDate(rows[0].d)}</b></div>`).join('')}`],
  ];
}

function editionSample(id, chart, today, student) {
  const spec = student ? studentEdition(id) : editions[id];
  const plan = editionPlan(id, chart, today);
  const { months, steps } = plan;
  const { current, cases, natal, judgment } = editionPassages(id, chart, plan, undefined, spec);
  if (student && judgment) current.reason = '이번 달 ' + judgment.text;
  const { title, m, situation, example, response } = cases[stories[id].example ?? 0];
  return [
    ['이달 비교', `<h3>${months[0].label}</h3>${scoreBars(spec.pair.map((name,i)=>[name,months[0].scores[i]]))}${passage(current, natal.action)}`],
    [student ? '활동 예시' : stories[id].tab, `<h3>${esc(title)}</h3><small>${esc(m.label)}</small><p>${esc(situation)}</p><blockquote>${esc(example)}</blockquote><p>${esc(response)}</p>`],
    ['4주 일정', `<h3>매주 먼저 살펴볼 날</h3>${steps.map((step,i)=>`<div class="q-date"><span>${spec.stages[i][0]}</span><b>${step.picks[0].date}</b></div>`).join('')}`],
  ];
}

export const editionSampleLabel = '가상 인물 예시 · 양력 1991.4.22 남성, 시간 모름';

export function editionSheets(id, today, student = false, later = false) {
  const chart = student || later ? buildChart({ calendar: 'solar', y: today.y - (student ? 12 : 68), m: 4, d: 22, gender: 'M', time: null }) : sample();
  const sheets = id === 'career' ? careerSample(chart, today, student) : editionSample(id, chart, today, student);
  if (!later) return sheets;
  const { tg } = editionComparison(id, chart, today);
  return sheets.map(([label, html], index) => {
    const title = id === 'career' ? ['활동과 보람','물어볼 것','방문 일정'][index] : index === 1 ? '생활 예시' : label;
    const text = editionForAge(steadyEdition(html, chart.strong), id, chart, today, tg);
    return [title, text];
  });
}

// 실제 웹 도구와 같은 계산식으로, 범위를 제한한 가상 숫자만 쓴다.
function moveExercise(stage) {
  const student = stage === 'student';
  const spec = student ? studentEdition('move') : editions.move;
  const name = text => stage === 'later' ? laterLabel('move', text) : text;
  const values = student ? [40000, 60000, 50, 30, 20] : [700000, 800000, 90, 45, 20];
  const cost = student ? [10000,100000,5000] : [300000,1500000,50000];
  const ranges = [cost, cost, [5,150,5], [5,150,5], [1,31,1]];
  return `<details class="sample-worksheet" data-exercise="${stage}">
    <summary>${name(spec.tool)} · 가상 숫자로 체험</summary>
    <p>슬라이더로 가상 값을 바꿔 보세요. 입력값은 저장하거나 전송하지 않아요.</p>
    ${spec.fields.map((field,i) => {
      const [min,max,step] = ranges[i];
      return `<label>${name(field)} <b>${values[i].toLocaleString('ko-KR')}${spec.units[i]}</b>
        <input type="range" min="${min}" max="${max}" step="${step}" value="${values[i]}" autocomplete="off" aria-label="${name(field)} (${spec.units[i]})"></label>`;
    }).join('')}
    <output aria-live="polite">${name(worksheet('move', values, null, spec).join(' · '))}</output>
    <small>값을 직접 넣는 계산기는 구매 후 웹에서만 쓸 수 있어요. PDF에는 비교 기준과 작성란이 실려요.</small>
  </details>`;
}

export function questionSamples(p, today) {
  const career = p.id === 'career';
  const example = (samples, label, stage = 'adult') => `<div class="q-example rd-excerpt">
      <span>${label}</span>
      <div role="group" aria-label="견본 선택">${samples.map(([title],i) => `<button type="button" aria-pressed="${!i}" aria-controls="sheet-${p.id}-${i}" data-sample-index="${i}">${title}</button>`).join('')}</div>
      <div aria-live="polite">${samples.map(([, html], i) => `<section id="sheet-${p.id}-${i}" data-sample-sheet${i ? ' hidden' : ''}>${html}</section>`).join('')}</div>
      ${p.id === 'move' ? moveExercise(stage) : ''}
    </div>`;
  return `<label class="sample-stage">가상 견본 바꾸기 <select class="input" data-sample-stage>
    <option value="adult">일반</option><option value="student">만 20세 미만</option><option value="later">만 65세 이상</option>
    </select></label>
    <p class="hint">견본은 가상 인물 기준이에요. 내 풀이는 입력한 생일에 맞춰져요.</p>
    ${example(editionSheets(p.id, today), editionSampleLabel)}
    <template data-student-samples>${example(editionSheets(p.id, today, true), `학생 가상 인물 예시 · 양력 ${today.y - 12}.4.22 남성, 시간 모름`, 'student')}</template>
    <template data-later-samples>${example(editionSheets(p.id, today, false, true), `만 65세 이상 가상 인물 예시 · 양력 ${today.y - 68}.4.22 남성, 시간 모름`, 'later')}</template>
    <p class="q-fine">${career ? '운세책의 연간 직장운과 별도로, 이번 절기부터 24개 구간을 봅니다. 점수는 합격이나 승진을 보장하지 않아요.' : 'PDF에는 24개월 풀이와 실전 노트, 준비 일정이 담겨요. 직접 입력은 웹에서만 가능해요.'}</p>`;
}

// 생일을 입력하기 전에도 실제 책에서 달라지는 질문을 함께 보여 준다.
export function ageQuestion(id) {
  const { title } = editions[id];
  const question = laterLabel(id, title);
  return `<small>만 20세 미만은 ‘${esc(studentEdition(id).title)}’로 풀어 드려요.</small>` +
    (question === title ? '' : `<small>만 65세부터는 ‘${esc(question)}’로 풀어 드려요.</small>`);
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
        <span><b>${esc(name)}</b><small>${esc(tool)}</small>${ageQuestion(id)}${basis ? `<small>${esc(basis)}</small>` : ''}</span>
        <strong>+${EDITION_EXTRA}원</strong></label>
        <a href="${productPath(id,true)}" target="_blank" rel="noopener" aria-label="${esc(name)} 견본 보기 (새 창)">견본 ↗</a></div>`;
    }).join('')}</div>
    <output aria-live="polite" data-edition-total></output>
  </fieldset>`;
}
