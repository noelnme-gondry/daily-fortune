import { ANIMAL, ANIMAL_SLUG, sexagenary } from '../engine/core.js';
import { animalName } from '../i18n/terms.js';
import { tr } from '../i18n/runtime.js';
import { peekSession, load, toEngine } from './profile.js';

// 저장된 생일이 이 띠의 출생 연도인지: 띠는 입춘(2월 3~5일) 기준이라 경계가 애매한 날짜는 연결하지 않는다.
export function birthYearOf(p) {
  if (!p || !Number.isInteger(p.y)) return null;
  if (p.calendar === 'solar') return p.m > 2 || (p.m === 2 && p.d >= 6) ? p.y : null;
  // 음력 2~10월은 같은 양력 연도의 입춘 뒤에 있다
  return p.m >= 2 && p.m <= 10 ? p.y : null;
}

// 1984 was a 甲子 year. Near the boundary, use the chart engine's exact
// year pillar, including lunar conversion and birth time.
export async function readerYear(person) {
  const year = birthYearOf(person);
  if (year) return {birth: year, sign: sexagenary((year - 1984 + 120) % 60).b};
  const {buildChart, yearPillar} = await import('../engine/index.js');
  const chart = buildChart(toEngine(person));
  const sign = chart.pillars.year.b;
  const solar = chart.birth.y;
  return {sign, birth: yearPillar(solar).b === sign ? solar : solar - 1};
}

let revision = 0;
export async function showReader(selected) {
  const ticket = ++revision;
  const button = document.querySelector('[data-active-reader]');
  const marker = document.querySelector('[data-my-sign]');
  const person = selected || peekSession('a') || await load('a').catch(() => null);
  if (ticket !== revision || !button) return;
  button.hidden = true;
  button.textContent = '';
  marker?.replaceChildren();
  for (const row of document.querySelectorAll('[data-animal]')) row.classList.remove('my-sign-row');
  document.querySelector('.sign-grid [aria-description]')?.removeAttribute('aria-description');
  const picker = document.querySelector('[data-cohort]');
  const updateYear = birth => picker?.dispatchEvent(new globalThis.CustomEvent('reader-changed', {
    detail: { birth, selected: !!selected },
  }));
  if (!person) {
    updateYear(null);
    return;
  }
  const result = await readerYear(person).catch(() => null);
  if (!result || ticket !== revision) return;
  const { sign, birth } = result;
  const name = person.name || tr('나', 'Me');
  const label = name + ' · ' + tr(ANIMAL[sign] + '띠', animalName(sign));
  button.style.setProperty('--reader-image', `url('/myod/zodiac/${ANIMAL_SLUG[sign]}.webp')`);
  const reader = document.createElement('span');
  reader.textContent = name;
  const zodiac = document.createElement('span');
  zodiac.className = 'reader-zodiac';
  zodiac.textContent = label.slice(name.length);
  reader.append(zodiac);
  button.replaceChildren(reader, ' ▾');
  button.title = label;
  button.setAttribute('aria-label', label + tr(' 기준으로 보는 중. 사람 변경', ' selected. Change person'));
  button.hidden = false;
  const row = document.querySelector('[data-animal="' + ANIMAL_SLUG[sign] + '"]');
  if (row && marker) {
    row.classList.add('my-sign-row');
    const link = row.querySelector('a').cloneNode(true);
    const icon = document.querySelector(`.sign-grid a[href="${link.getAttribute('href')}"]`);
    icon?.setAttribute('aria-description', tr('내 띠', 'My sign'));
    link.className = 'my-sign-link';
    link.append(document.createTextNode(' · ' + name + tr('님의 띠 바로 보기', ' · Read my sign')));
    marker.append(link);
  }
  updateYear(birth);
}
