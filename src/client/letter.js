import { isEnglish, tr } from '../i18n/runtime.js';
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

// 연간 화면에 이미 공개된 최고점 분야의 마지막 조언을 사용한다.
// 연령에 맞게 바뀐 문장을 그대로 쓰고, 잠긴 분야 원문을 꺼내지 않는다.
function annualTakeaway(out, summary, report) {
  if (isEnglish()) return;
  const best = report.cats.reduce((a, b) => a.score >= b.score ? a : b);
  const article = out.querySelector('#reading-' + best.key);
  const sentences = article?.querySelector('p')?.textContent.split(/(?<=[.!?])\s+/);
  if (!sentences || sentences.length < 2) return;
  const tip = document.createElement('p');
  tip.className = 'annual-takeaway';
  const heading = document.createElement('strong');
  heading.textContent = best.name + ' · ' + best.score + '점';
  tip.append(heading, sentences.at(-1));
  summary.append(tip);
  return { tip, area: best.key };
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
    out.classList.add('letter-year');
    const takeaway = annualTakeaway(out, summary, report);
    const marker = document.createElement('section');
    marker.className = 'personal-edition';
    summary.after(marker);
    const basis = intro?.querySelector('[data-period-basis]');
    if (basis) marker.append(basis);
    import('./edition-preview.js').then(m => {
      if (!marker.isConnected) return;
      const reader = m.monthReader(chart, report.year, { marker, takeaway, initial: monthReturn?.month, tier: out.closest('[data-annual-tier]')?.dataset.annualTier });
      marker.prepend(reader);
      initCommerceLists();
      if (monthReturn?.expanded) reader.querySelector('[data-month-scores]').open = true;
      if (monthReturn) focusAnnualReturn(out, monthReturn);
    }).catch(() => {
      if (basis && marker.isConnected) intro.append(basis);
      marker.remove();
    });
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
  if (mode === 'year' && intro && !isEnglish()) line.querySelector('select').before(intro);
  const stamp = mode === 'tomorrow' ? 'night' : 'daily';
  text.insertAdjacentHTML('afterbegin',`<div class="postmark" aria-hidden="true"><img src="/myod/${stamp}.webp" width="60" height="60" alt="">M.Y.O.D</div><b class="recipient">TO. ${esc(chart.name || tr('나','Me'))} · <span>${tr('총운','Overall')} <strong>${report.overall.score}</strong>${tr('점',' pts')}</span></b>`);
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
    if (notes) {
      // 먼저 한 문장으로 요약하고, 이어지는 근거는 총운에서 빠짐없이 읽는다.
      const lead = text.querySelector('h2 + p');
      const [first, ...rest] = lead.textContent.split(/(?<=[.!?])\s+/);
      if (rest.length) {
        lead.textContent = first;
        const detail = document.createElement('p');
        detail.textContent = rest.join(' ');
        notes.querySelector('h3').after(detail);
      }
      full.append(notes);
    }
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
