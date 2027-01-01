import { tr } from '../i18n/runtime.js';
import { esc } from '../site/util.js';
import { applyReadingPreferences } from './reading-preferences.js';
import { initCommerceLists } from './purchase-analytics.js';
import { focusAnnualReturn } from './month-visit.js';

function fold(parent, title, ...nodes) {
  const details = document.createElement('details');
  details.className = 'letter-notes';
  const summary = document.createElement('summary');
  summary.textContent = title;
  details.append(summary, ...nodes.filter(Boolean));
  parent.append(details);
}

export function arrangeLetter(out, mode, chart, report, monthReturn) {
  out.classList.add('letter-result');
  const find = selector => out.querySelector(selector);
  const profile = find('.applied-profile');
  const summary = find('#reading-summary');
  const intro = find('.reading-navigation');
  if (mode === 'rank') {
    find('#rank-identity').hidden = false;
    find('[data-rank-intro]').hidden = true;
    const reveal = find('[data-rank-reveal]');
    reveal.setAttribute('aria-controls', 'rank-details rank-share');
    reveal.textContent = tr('분야별 순위와 내 특기 보기', 'Explore my rankings');
  }
  const primary = find('.reading-overview, .report-head');
  if (!summary && profile && primary) primary.after(profile);
  if (profile && intro && summary) profile.before(intro);
  if (!summary?.querySelector('.report-text') || !report?.overall) return;
  if (mode === 'year') {
    const marker = document.createElement('section');
    marker.className = 'personal-edition';
    summary.after(marker);
    marker.innerHTML = `<p class="hint">${tr('월별 점수는 ‘이달’과 같이 월운 65%와 세운 35%로 계산해요. 일진은 달력의 날짜별 점수에 반영돼요.', 'As in the monthly view, each score combines the monthly cycle (65%) and the annual cycle (35%). Daily cycles affect the individual dates on the calendar.')}</p>`;
    import('./edition-preview.js').then(m => {
      if (!marker.isConnected) return;
      const reader = m.monthReader(chart, report.year, { marker, initial: monthReturn?.month, tier: out.closest('[data-annual-tier]')?.dataset.annualTier });
      if (reader.querySelector('.month-view')) marker.prepend(reader);
      else marker.append(reader);
      initCommerceLists();
      if (monthReturn?.expanded) reader.querySelector('[data-month-scores]').open = true;
      if (monthReturn) focusAnnualReturn(out, monthReturn);
    }).catch(()=>marker.remove());
  }
  out.classList.add('letter-period');
  const text = summary.querySelector('.report-text');
  const notes = text.querySelector('.overall-basis');
  const note = text.querySelector('.score-note');
  const date = text.querySelector('.when');
  const line = document.createElement('div');
  line.className = 'letter-date';
  line.append(date);
  line.insertAdjacentHTML('beforeend',`<select data-reading-size aria-label="${tr('글자 크기','Text size')}"><option value="normal">${tr('기본 글자','Default')}</option><option value="large">${tr('큰 글자','Large')}</option></select>`);
  (intro || summary).before(line);
  const stamp = mode === 'tomorrow' ? 'night' : 'daily';
  text.insertAdjacentHTML('afterbegin',`<div class="postmark" aria-hidden="true"><img src="/myod/${stamp}.webp" width="60" height="60" alt="">M.Y.O.D</div><b class="recipient">TO. ${esc(chart.name || tr('나','Me'))} · ${tr('총운','Overall')} ${report.overall.score}${tr('점',' pts')}</b>`);
  const grid = find('.seven-picks');
  const fields = find('.daily-cats');
  const nav = find('.daily-links');
  const calendar = find('.box:has([data-reading-date])');
  if (grid) {
    out.classList.add('letter-day');
    // 날짜와 기간은 두 패널이 공유한다. 총운도 다른 분야와 같은 자리에서 본다.
    if (intro) line.querySelector('select').before(intro);
    const heading = find('.daily-intro h2');
    heading.textContent = '총운과 일곱 분야';
    heading.insertAdjacentHTML('afterend','<small>100점 기준</small>');
    const overall = nav.querySelector('[href="#reading-summary"]');
    overall.innerHTML = `<b>총운</b><strong>${report.overall.score}점</strong>`;
    grid.prepend(overall);
    nav.remove();
    grid.removeAttribute('aria-label');
    grid.setAttribute('aria-labelledby', heading.id);
    for (const link of grid.children) {
      link.setAttribute('aria-controls', link === overall ? 'daily-overall' : link.hash.slice(1));
    }
    const full = document.createElement('article');
    full.id = 'daily-overall';
    full.className = 'daily-overall card';
    full.setAttribute('aria-labelledby', 'daily-overall-title');
    full.innerHTML = `<header class="daily-cat-head"><h3 id="daily-overall-title">총운</h3><b class="num">${report.overall.score}점</b></header>`;
    if (notes) full.append(notes);
    full.append(note, summary.querySelector('.lucky'));
    for (const block of out.querySelectorAll('.m-symbols')) fold(block.parentElement, '행운의 색과 숫자', block);
    const top = report.cats.reduce((a,b)=>a.score>=b.score?a:b);
    fields.dataset.initial = find('[data-reading-end="month"]')?.dataset.readingOffer || top.key;
    fields.prepend(summary, full);
    summary.append(heading.parentElement, grid);
    const tools = document.createElement('div');
    tools.className = 'daily-tools';
    tools.append(profile);
    const jump = find('.m-month-jump');
    if (jump) tools.append(jump);
    fields.append(tools);
    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    status.dataset.areaStatus = '';
    grid.after(status);
  } else if (calendar) {
    out.classList.add('letter-calendar');
    summary.after(calendar);
    const detail = find('#calendar-day-detail');
    calendar.after(detail);
    if (nav) detail.after(nav);
    if (profile) detail.after(profile);
  } else if (profile) summary.after(profile);
  if (!grid) fold(summary, tr('풀이의 근거와 행운 정보','Reading notes and lucky details'),notes,note,summary.querySelector('.lucky'));
  applyReadingPreferences(out);
}
