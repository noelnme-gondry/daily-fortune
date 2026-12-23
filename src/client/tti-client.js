// 띠 연도 페이지: 출생 연도를 고르면 서버가 넣어 둔 연생별 월간 흐름을 보여 준다(사주 엔진을 불러오지 않는다).
import { monthStrip } from './month-strip.js';
import { myodEnabled } from '../domain/design-experiment.js';
import { tr } from '../i18n/runtime.js';
import { ttiMonthCards } from '../site/tti-months.js';
import { peekSession, load } from './profile.js';
import { birthYearOf } from './reader-sign.js';

export async function mountTti() {
  const select = document.querySelector('[data-cohort]');
  const source = document.getElementById('tti-cohort-data');
  if (!select || !source) return;
  const data = JSON.parse(source.textContent);
  const text = document.querySelector('[data-cohort-text]');
  let touched = false;
  let active = 1;
  const flow = document.querySelector('[data-monthly-flow]');
  const controls = document.createElement('div');
  if (myodEnabled()) {
    controls.className = 'sign-months';
    const label = select.closest('label');
    flow.parentElement.prepend(label,controls);
    flow.parentElement.classList.add('annual-sign');
    const table = flow.parentElement.querySelector('details[open]');
    if (table) table.open = false;
  }
  function update() {
    const cohort = data.cohorts[select.value];
    const rows = cohort ? cohort.months : data.all;
    flow.innerHTML = ttiMonthCards(rows);
    if (myodEnabled()) {
      const delta = document.createElement('p');
      delta.className = 'sign-difference';
      delta.hidden = !cohort;
      const choose = m => {
        active = m;
        for (const [i,card] of [...flow.children].entries()) card.hidden = i !== m-1;
        if (cohort) delta.textContent = tr(m+'월 · 띠 공통 '+data.all[m-1].score+'점 → '+select.value+'년생 '+rows[m-1].score+'점', 'Month '+m+' · All '+data.all[m-1].score+' → Born '+select.value+' · '+rows[m-1].score);
      };
      controls.replaceChildren(monthStrip(rows,active,choose),delta);
      choose(active);
    }
    const label = document.querySelector('[data-month-basis]');
    if (label) label.textContent = cohort ? tr(select.value+'년생 기준','Born in '+select.value) : tr('띠 공통','All birth years');
    const comparison = document.querySelector('[data-cohort-compare]');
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
    text.textContent = cohort ? tr(`${select.value}년생 · 연간 ${cohort.score}점. ${cohort.text}`, `Born ${select.value} · Annual score ${cohort.score}. ${cohort.text}`) : tr("출생 연도를 선택하면 해당 연생의 해석과 월별 점수만 보여드립니다.", "Choose a birth year to see its reading and monthly scores.");
  }
  select.addEventListener('reader-changed', e => {
    touched = true;
    select.value = data.cohorts[e.detail] ? String(e.detail) : '';
    update();
  });
  select.addEventListener('change', () => { touched = true; update(); });
  // 모듈을 불러오는 동안 이미 선택한 값도 반영한다.
  if (select.value) { touched = true; update(); }
  if (myodEnabled() && !select.value) update();
  select.dataset.ready = 'true';
  try {
    const birth = birthYearOf(peekSession('a') || await load('a'));
    if (touched || !select.isConnected || !data.cohorts[birth]) return;
    select.value = String(birth);
    update();
  } catch { /* 저장 정보가 없거나 읽기 불가해도 수동 선택은 계속 가능 */ }
}
