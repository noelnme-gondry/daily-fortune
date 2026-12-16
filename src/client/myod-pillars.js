import { myodIlju } from '../content/myod-ilju.js';
import { iljuCopy } from './myod-ilju.js';
import { tr, isEnglish } from '../i18n/runtime.js';
import { esc } from '../site/util.js';
import { buildChart } from '../engine/chart.js';
import { pillarH } from '../engine/core.js';
import { load, sessionLoad, toEngine } from './profile.js';

const photo = row => `<img alt="" width="68" height="68" src="/myod/zodiac/${row.sign}.webp">`;
const points = row => row.mean + tr('점',' pts');
const place = row => tr((row.tied ? '공동 ' : '') + row.rank + '위', (row.tied ? 'T' : '') + '#' + row.rank);

// Build the picker from the very same sorted, tied rows as the accessible full table.
export async function mountBoard(root) {
  const data = Array.from(document.querySelectorAll('a[data-pillar]'), link => ({
    ...link.dataset, rank: link.closest('tr').cells[0].textContent, mean: link.closest('tr').cells[2].textContent,
    url: link.getAttribute('href')
  }));
  if (data.length !== 60) return;
  data.forEach((row,i) => {
    row.index = i;
    row.tied = data[i-1]?.rank === row.rank || data[i+1]?.rank === row.rank;
  });
  const ordered = [...data].sort((a,b) => a.label.localeCompare(b.label,document.documentElement.lang));
  root.innerHTML = `<section class="m-podium">
    <header><b>${tr('일주 평균 TOP 3','Top 3 day pillars')}</b><span>${tr('일주마다 8,640개 조합','8,640 charts each')}</span></header>
    <div>${[1,0,2].map(i => `<button type="button" data-choose="${i}"><span>${photo(data[i])}<b>${place(data[i])}</b></span><strong>${esc(data[i].label)}</strong>${points(data[i])}</button>`).join('')}</div></section>
    <div class="m-find"><label>${tr('일주 선택','Select')}<select class="input">${ordered.map(r=>`<option value="${r.index}">${esc(r.label)} (${r.pillar})</option>`).join('')}</select></label>
    <a href="${document.querySelector('.m-tabs a').getAttribute('href')}">${tr('내 일주 찾기','Find mine')}</a><button type="button" hidden>${tr('내 일주','Mine')}</button></div>
    <div class="m-current" aria-live="polite"></div>
    <h2>${tr('60일주 전체 순위','All 60 day pillars')}</h2>
    <div class="m-rows"></div><nav class="m-pages" aria-label="${tr('순위 페이지','Ranking pages')}">${Array.from({length:6},(_,i)=>`<button type="button" data-block="${i}">${i+1}</button>`).join('')}</nav>`;
  const find = root.querySelector('.m-find'), select = find.querySelector('select');
  let mine, selected, touched = false;
  function page(index) {
    root.querySelector('.m-rows').innerHTML = data.slice(index*10,index*10+10).map(r =>
      `<button type="button" data-choose="${r.index}" aria-pressed="${selected === r}"><span>${place(r)}</span>${photo(r)}<b>${esc(r.label)} <small>${r.pillar}</small></b><strong>${points(r)}</strong></button>`).join('');
    root.querySelectorAll('[data-block]').forEach(button => button.setAttribute('aria-current', Number(button.dataset.block) === index ? 'page' : 'false'));
  }
  function choose(row, initial = false) {
    selected = row;
    select.value = String(row.index);
    const copy = isEnglish() || !row.iljuIndex
      ? esc(row.description) + ' ↗'
      : iljuCopy(myodIlju(Number(row.iljuIndex)));
    root.querySelector('.m-current').innerHTML = `<div>${photo(row)}<span>${row === mine ? tr('내 일주','My day pillar') : row.pillar}<strong>${esc(row.label)}</strong></span>
      <span><strong>${place(row)}</strong>${points(row)}</span></div><a href="${esc(row.url)}">${copy}</a>`;
    page(initial ? 0 : Math.floor(row.index/10));
  }
  select.addEventListener('change', () => { touched = true; choose(data[select.value]); });
  root.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    touched = true;
    if (btn.dataset.block !== undefined) return page(Number(btn.dataset.block));
    const fromList = !!btn.closest('.m-rows');
    choose(btn.closest('.m-find') ? mine : data[btn.dataset.choose]);
    if (fromList) { select.focus({ preventScroll: true }); find.scrollIntoView({block:'center'}); }
  });
  choose(data[0], true);
  const full = root.parentElement.querySelector('.table-wrap:has([data-pillar])');
  if (full) {
    const more = document.createElement('details');
    more.className = 'm-table';
    const summary = document.createElement('summary');
    summary.textContent = tr('60일주 특징과 점수 전체 보기','All day pillars, scores and traits');
    full.replaceWith(more);
    more.append(summary, full);
  }
  try {
    const p = sessionLoad('a') || await load('a');
    if (!p) return;
    const day = pillarH(buildChart(toEngine(p)).pillars.day);
    mine = data.find(r => r.pillar === day);
    if (!mine) return;
    find.querySelector('a').hidden = true;
    find.querySelector('button').hidden = false;
    if (!touched) choose(mine, true);
  } catch { /* No usable profile: keep the public selector and calculation link. */ }
}
