// 띠 연도 페이지: 출생 연도를 고르면 서버가 넣어 둔 연생별 월간 흐름을 보여 준다(사주 엔진을 불러오지 않는다).
import { track } from './analytics.js';
import { monthStrip } from './month-strip.js';
import { myodEnabled } from '../domain/design-experiment.js';
import { tr } from '../i18n/runtime.js';
import { ttiMonthCards } from '../site/tti-months.js';
import { peekSession, load, readingVisit } from './profile.js';
import { birthYearOf, readerYear } from './reader-sign.js';
import { focusMonthLink, rememberMonth, returnMonth } from './month-visit.js';

export async function mountTti() {
  const select = document.querySelector('[data-cohort]');
  const source = document.getElementById('tti-cohort-data');
  if (!select || !source) return;
  const data = JSON.parse(source.textContent);
  const text = document.querySelector('[data-cohort-text]');
  const cycle = document.createElement('p');
  cycle.className = 'hint';
  cycle.hidden = true;
  cycle.dataset.cohortCycle = '';
  text.after(cycle);
  let touched = false;
  let manual = false;
  let active = 1;
  const flow = document.querySelector('[data-monthly-flow]');
  const controls = document.createElement('div');
  const article = select.closest('article');
  const personal = document.querySelector('[data-cohort-personal]');
  const links = '.cta a, [data-cohort-personal] a';
  if (myodEnabled()) {
    // 브라우저의 양식 자동 복원과 별개로 이 방문에서 보던 출생 연도와 월을 함께 복원한다.
    select.autocomplete = 'off';
    article.addEventListener('click', event => {
      if (!event.target.closest(links)) return;
      rememberMonth(event, article, links, {
        kind: 'zodiac', option: select.selectedIndex, visit: peekSession('a') ? readingVisit(true) : null,
      });
    });
    controls.className = 'sign-months';
    const label = select.closest('label');
    flow.parentElement.prepend(label,controls);
    if (personal) controls.after(personal);
    flow.parentElement.classList.add('annual-sign');
    const table = flow.parentElement.querySelector('details[open]');
    if (table) table.open = false;
  }
  function update() {
    const cohort = data.cohorts[select.value];
    if (personal) personal.hidden = !cohort;
    const peer = cohort && [Number(select.value) - 60, Number(select.value) + 60].find(year => data.cohorts[year]);
    cycle.hidden = !peer;
    cycle.textContent = peer ? tr(
      `${peer}년생과 60년 차이로 출생 연도의 간지가 같아요. 같은 간지를 쓰므로 연간 점수와 월별 점수는 같고, 생활 예시는 연령에 맞춰 달라져요.`,
      `The same year pillar repeats every 60 years. People born in ${peer} share this pillar, so both groups get the same annual and monthly scores. The examples reflect different stages of life.`,
    ) : '';
    const rows = cohort ? cohort.months : data.all;
    flow.innerHTML = ttiMonthCards(rows);
    const comparison = document.querySelector('[data-cohort-compare]');
    let choose;
    if (myodEnabled()) {
      const delta = document.createElement('p');
      delta.className = 'sign-difference';
      delta.hidden = !cohort;
      choose = m => {
        comparison?.querySelector('[data-viewing]')?.removeAttribute('data-viewing');
        comparison?.querySelector(`tbody tr:nth-child(${m})`)?.toggleAttribute('data-viewing', true);
        active = m;
        for (const [i,card] of [...flow.children].entries()) card.hidden = i !== m-1;
        if (cohort) delta.textContent = tr(m+'월 · 띠 공통 '+data.all[m-1].score+'점 → '+select.value+'년생 '+rows[m-1].score+'점', 'Month '+m+' · All '+data.all[m-1].score+' → Born '+select.value+' · '+rows[m-1].score);
      };
      controls.replaceChildren(monthStrip(rows, active, choose, undefined, undefined, true), delta);
    }
    const label = document.querySelector('[data-month-basis]');
    if (label) label.textContent = cohort ? tr(select.value+'년생 기준','Born in '+select.value) : tr('띠 공통','All birth years');
    if (comparison) {
      comparison.hidden = !cohort;
      comparison.textContent = '';
      if (cohort) {
        const table = document.createElement('table');
        table.className = 'grid-table';
        table.innerHTML = `<caption>${tr('공통 점수와 출생 연도별 점수','Common and birth-year scores')}</caption>
          <thead><tr><th scope="col">${tr('월','Month')}</th><th scope="col">${tr('공통','Common')}</th><th scope="col">${Number(select.value)}${tr('년생','')}</th><th scope="col">${tr('차이','Change')}</th></tr></thead>
          <tbody>${cohort.months.map((row,i) => {
            const common = data.all[i].score, delta = row.score - common;
            return `<tr><th scope="row">${row.m}${tr('월','')}</th><td>${common}</td><td>${row.score}</td><td>${delta > 0 ? '+' : ''}${delta}</td></tr>`;
          }).join('')}</tbody>`;
        comparison.append(table);
      }
    }
    choose?.(active);
    text.textContent = cohort ? tr(`${select.value}년생 · 연간 ${cohort.score}점. ${cohort.text}`, `Born ${select.value} · Annual score ${cohort.score}. ${cohort.text}`) : tr("출생 연도를 선택하면 해당 연생의 해석과 월별 점수만 보여드립니다.", "Choose a birth year to see its reading and monthly scores.");
  }
  select.addEventListener('reader-changed', e => {
    // 사용자가 직접 고른 출생 연도는 유지하고 자동 선택된 연도만 저장 정보에 맞춘다.
    const { birth, selected } = e.detail;
    if (manual && !selected) return;
    manual = false;
    touched = true;
    const value = data.cohorts[birth] ? String(birth) : '';
    if (select.value === value && !selected) return;
    active = 1;
    select.value = value;
    update();
  });
  select.addEventListener('change', () => { manual = touched = true; update(); });
  function chosen() {
    if (!data.cohorts[select.value]) return;
    track('zodiac_cohort_selected');
    select.removeEventListener('change', chosen);
  }
  if (personal) select.addEventListener('change', chosen);
  function restore() {
    const state = myodEnabled() && returnMonth('zodiac');
    if (!state || !select.options[state.option]) return;
    const now = birthYearOf(peekSession('a'));
    const sameReader = state.visit ? state.visit === readingVisit()
      : !now || !state.option || Number(select.options[state.option].value) === now;
    touched = true;
    manual = sameReader && Number(select.options[state.option].value) !== now;
    if (sameReader) select.selectedIndex = state.option;
    else select.value = data.cohorts[now] ? String(now) : '';
    active = sameReader ? state.month : 1;
    update();
    if (sameReader) focusMonthLink(article, links, state);
  }
  select.addEventListener('restore-zodiac-month', restore);
  restore();
  // 모듈을 불러오는 동안 이미 선택한 값도 반영한다.
  if (!touched && select.value) { manual = touched = true; update(); }
  if (!touched && myodEnabled()) update();
  select.dataset.ready = 'true';
  try {
    const person = peekSession('a') || await load('a');
    if (!person || touched) return;
    const { birth } = await readerYear(person);
    if (touched || !select.isConnected || !data.cohorts[birth]) return;
    select.value = String(birth);
    update();
  } catch { /* 저장 정보가 없거나 읽기 불가해도 수동 선택은 계속 가능 */ }
}
