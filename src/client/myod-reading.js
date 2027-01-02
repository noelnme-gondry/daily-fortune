import { monthPair } from './month-pair.js';
import { monthStrip } from './month-strip.js';
import { track } from './analytics.js';
import { rememberBookArea } from './book-approach.js';
import { bindMonthJump, solarMonthLocks } from './month-lock.js';
import { yearMonths } from '../engine/fortune.js';
import { bookPreview, comparisonMonths, lockedLine } from '../domain/book-preview.js';
import { esc } from '../site/util.js';
import { isEnglish, tr } from '../i18n/runtime.js';

export function arrangeReadingForm(form) {
  const tool = form.closest('.tool');
  const home = tool.classList.contains('tool-home');
  tool.classList.add('m-reading-tool');
  if (tool.dataset.tool === 'today' && !isEnglish()) {
    const lead = tool.previousElementSibling?.querySelector('.page-hero .lead');
    if (lead) {
      lead.classList.add('m-input-lead');
      lead.textContent = '생년월일로 오늘의 총운과 일곱 분야를 살펴보세요.';
    }
  }
  const submit = form.querySelector('.form-actions');
  const person = form.querySelector('.person');
  const name = form.querySelector('.field-name');
  if (home) {
    name.querySelector('#a-name').required = false;
    name.querySelector('label').textContent = tr('표시 이름 (선택)', 'Display name (optional)');
    name.querySelector('.hint').textContent = tr('저장 목록과 결과에 표시해요.', 'Shown in your results and saved list.');
  }
  person.querySelector('.field-gender').after(name);
  const save = form.querySelector('#save-device');
  save.closest('label').hidden = true;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'm-remember';
  toggle.setAttribute('aria-description', tr('선택 후 운세를 보면 이 기기에 출생 정보를 저장해요.', 'When selected, saves birth details on this device after calculating.'));
  const sync = () => {
    toggle.setAttribute('aria-pressed', String(save.checked));
    toggle.textContent = save.checked ? tr('다음에도 이 정보로 보기 · 기기에 저장', 'Save on this device') : tr('다음에도 이 정보로 보기', 'Remember on this device');
  };
  save.addEventListener('change', sync);
  toggle.addEventListener('click', () => save.click());
  submit.before(toggle);
  const more = form.querySelector('.form-more');
  if (more) more.hidden = true;
  form.querySelector('.storage-options').hidden = true;
  form.querySelector('.storage-options + .hint').hidden = true;
  const status = form.querySelector('[data-storage-status]');
  status.textContent = '';
  submit.after(status);
  const info = document.createElement('details');
  info.className = 'm-reading-info';
  info.innerHTML = `<summary>${tr('이용 안내', 'Reading guide')}</summary><div></div>`;
  const body = info.querySelector('div');
  body.append(form.querySelector('[data-time-hint]'), form.querySelector('[data-dialog="a-time-method"]'), form.querySelector('#a-time-method'));
  if (!home) {
    tool.querySelector('.result-empty')?.remove();
    const extras = [...tool.parentElement.children].filter(el => el.matches('#tool ~ :is(.daybox, .note, .info-panels, .search-supplement, .box-sec, .prose)'));
    const publicReading = document.createElement('details');
    publicReading.className = 'm-public-reading';
    publicReading.open = true;
    publicReading.innerHTML = `<summary>${tr('날짜별 운세와 계산 예시', 'Dated readings and worked examples')}</summary><div></div>`;
    const publicBody = publicReading.querySelector('div');
    // Public examples remain readable on the first visit, before a personal reading exists.
    const introLink = tool.previousElementSibling?.querySelector('.note:has(a[href^="#"])');
    if (introLink) publicBody.append(introLink);
    for (const extra of extras) {
      (extra.matches('.info-panels') ? body : publicBody).append(extra);
    }
    tool.after(publicReading, info);
  } else form.after(info);
  const reveal = () => {
    const target = document.getElementById(location.hash.slice(1));
    const panel = target?.closest('.m-reading-info, .m-public-reading');
    if (panel) {
      panel.open = true;
      requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }
  };
  window.addEventListener('hashchange', reveal);
  reveal();
  return sync;
}

const questions = {
  career: '일이 언제 풀릴까?',
  money: '금전운, 몇 월이 최고일까?',
  love: '언제 마음을 전할까?',
  move: '언제 움직일까?',
  health: '언제 컨디션이 좋을까?',
  social: '언제 사람을 만나볼까?',
  study: '언제 공부가 잘될까?',
};

function nearbyScores(months, area, peak) {
  const start = Math.max(0, Math.min(peak.m - 2, months.length - 3));
  return months.slice(start, start + 3).map(month => {
    const cat = month.cats.find(row => row.key === area);
    return `<li${month.m === peak.m ? ' class="peak"' : ''}>${month.m}월 <b>${cat.score}점</b></li>`;
  }).join('');
}

export function personalizeOffer(offer, chart, year) {
  const area = offer.dataset.readingOffer;
  if (!questions[area]) return;
  const months = yearMonths(chart, year, { areaReadings: true });
  const peak = bookPreview(months, area);
  if (!peak) return;
  const link = offer.querySelector('a');
  const price = offer.querySelector('.daily-product-meta span').textContent;
  const owner = chart.name && chart.name !== '나' ? esc(chart.name) + '의' : '내';
  const scores = nearbyScores(months, area, peak);
  offer.classList.add('m-personal-book');
  offer.innerHTML = `<div class="m-book-cover">
    <img src="/myod/${year === 2027 ? 'cover' : 'chart'}.webp" width="160" height="240" alt="">
    <b>PDF <strong>${esc(price)}</strong></b></div>
    <div class="m-book-copy"><h3 id="daily-product-title">${questions[area]}</h3>
    <p>${owner} 운세책에서 ${year}년 ${esc(peak.name)}이 가장 높은 달을 골랐어요.</p>
    <button type="button" data-dialog="m-book-dialog" aria-haspopup="dialog" aria-controls="m-book-dialog">내 운세책 한 쪽 보기 <span aria-hidden="true">↗</span></button></div>
    <dialog class="m-book-page" id="m-book-dialog" aria-labelledby="m-page-title">
    <div class="m-page-title"><h3 id="m-page-title">${owner} 운세책</h3><button type="button" class="sbtn" data-close-dialog autofocus>닫기</button></div>
    <article><header>3부 · ${year}년 ${esc(peak.name)}</header>
    <h4>${peak.m}월 <span>${peak.score}점</span></h4>
    <p>${esc(peak.text)}</p>
    <ul aria-label="앞뒤 달 점수 비교">${scores}</ul>
    ${peak.tied.length ? `<p>${peak.tied.join('월, ')}월도 같은 점수예요.</p>` : ''}
    </article></dialog>`;
  link.setAttribute('href', link.getAttribute('href').split('#')[0] + '#book-contents');
  rememberBookArea(link, () => area, year);
  link.textContent = '운세책 전체 구성 보기 →';
  offer.querySelector('.m-book-copy').append(link);
  const inside = document.createElement('a');
  inside.href = link.href;
  inside.dataset.compare = '';
  inside.textContent = `${peak.name}이 실린 목차 보기 · 전체 ${price}`;
  rememberBookArea(inside, () => area, year);
  offer.querySelector('dialog article').append(inside);
}

// 오늘의 운세만 마지막 풀이 뒤에 한 달을 펼쳐 둔다. 분야를 바꿔도 같은 연도의 계산을 재사용한다.
export function showMonthOffer(offer, chart, year, cats, preferred, readingGrid, restoredMonth) {
  const highest = cats.reduce((a, b) => a.score >= b.score ? a : b);
  const months = yearMonths(chart, year, { areaReadings: true });
  const lock = solarMonthLocks(months, year);
  const link = offer.querySelector('[data-commerce-select]');
  const price = offer.querySelector('.daily-product-meta span').textContent;
  let selected;
  const contents = link.cloneNode(false);
  contents.className = 'm-all-chapters';
  contents.dataset.allChapters = '';
  contents.textContent = year + '년 운세책 목차 보기 →';
  contents.href = link.getAttribute('href').split('#')[0] + '#book-contents';
  link.dataset.compare = '';
  link.href = contents.getAttribute('href');
  for (const target of [link, contents]) rememberBookArea(target, () => selected, year);
  const jump = document.createElement('button');
  jump.className = 'm-month-jump';
  jump.type = 'button';
  jump.setAttribute('aria-controls', 'month-offer');
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'm-month-back';
  back.textContent = '↑ 오늘 운세 이어 읽기';
  back.hidden = true;
  function focusOffer() {
    back.hidden = false;
    offer.focus({ preventScroll: true });
    offer.scrollIntoView({ block: 'start', behavior: 'instant' });
    // On narrow screens the highest month can follow two full readings.
    const peak = offer.querySelector('.is-peak');
    if (peak && peak.getBoundingClientRect().top > window.innerHeight / 2) {
      peak.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
    track('premium_month_jump');
  }
  jump.addEventListener('click', () => {
    const comparison = offer.querySelector('.month-duo[open]');
    if (!comparison) return focusOffer();
    // 비교를 접어 원래 월별 본문이 돌아온 다음 그 위치로 이동한다.
    comparison.addEventListener('toggle', focusOffer, { once: true });
    comparison.open = false;
  });
  back.addEventListener('click', () => {
    jump.focus({ preventScroll: true });
    jump.scrollIntoView({ block: 'center', behavior: 'instant' });
    back.hidden = true;
  });
  function update(key, month) {
    const area = cats.find(cat => cat.key === key) || highest;
    if (area.key === selected) return false;
    const peak = bookPreview(months, area.key);
    if (!peak) return false;
    selected = area.key;
    const scores = nearbyScores(months, selected, peak);
    const start = Math.max(0, Math.min(peak.m - 2, months.length - 3));
    const readings = months.slice(start, start + 3).map(month => {
      const row = month.cats.find(c => c.key === selected);
      return `<section${month.m === peak.m ? ' class="is-peak"' : ''}><h4>${month.m}월 · ${row.score}점</h4><p${month.m === peak.m ? ' data-month-reading' : ''}>${esc(month.m === peak.m ? row.text : lockedLine(row.text))}</p></section>`;
    }).join('');
    jump.innerHTML = `<span>${year}년 내 ${esc(peak.name)} 최고점</span><b>${peak.m}월 전후 무료로 보기 ↓</b>`;
    offer.id = 'month-offer';
    offer.tabIndex = -1;
    offer.dataset.readingOffer = selected;
    offer.classList.add('m-month-offer');
    offer.dataset.readingEnd = 'month';
    offer.innerHTML = `<div class="m-month-heading">
      <div><strong>${area === highest ? '오늘 가장 높았던' : '오늘 살펴본'} ${esc(peak.name)}</strong>
      <h3 id="daily-product-title">${year}년엔 ${peak.m}월이 가장 높아요</h3></div>
      <img src="/myod/${year === 2027 ? 'cover' : 'chart'}.webp" width="48" height="72" alt=""></div>
      <ul aria-label="${esc(peak.name)} 월별 점수">${scores}</ul>
      ${peak.tied.length ? `<small>${peak.tied.join('월, ')}월도 같은 점수예요.</small>` : ''}
      <div class="three-months">${readings}</div>
      <p class="m-month-next">내 운세책 3부에는 열두 달의 ${esc(peak.name)} 점수를 포함해 일곱 분야의 점수와 달마다 눈여겨볼 분야의 풀이가 실립니다.</p>
      <small>내 운세책 PDF · ${esc(price)} 1회 결제</small>`;
    const panel = offer.querySelector('.three-months');
    const values = months.map(({m,cats}) => ({m,...cats.find(cat => cat.key === selected)}));
    const compareLabel = month => {
      const [selectedMonth, other] = comparisonMonths(values, month);
      link.textContent = `${peak.name} ${selectedMonth.m}월과 ${other.m}월 무료 비교`;
    };
    const read = month => {
      compareLabel(month);
      const row = values[month-1];
      const near = values.filter(v => Math.abs(v.m-month) === 1);
      panel.innerHTML = `<section class="is-peak"><h4>${month}월 · ${row.score}점</h4><p data-month-reading>${esc(month === peak.m ? row.text : lockedLine(row.text))}</p>${month === peak.m ? '' : lock(month, selected)}</section>` +
        near.map(v => `<section><h4>${v.m}월 · ${v.score}점</h4><p>${esc(lockedLine(v.text))}</p></section>`).join('');
      const order = panel.querySelector('.month-lock a');
      if (order) rememberBookArea(order, () => selected, year);
      bindMonthJump(panel, strip);
    };
    const initial = month ?? peak.m;
    const pair = monthPair(months, year, chart.birth, panel, selected);
    offer.classList.toggle('month-letter', Boolean(pair));
    if (pair) offer.querySelector('.m-month-next').prepend(offer.querySelector('.m-month-heading img'));
    const title = pair ? year+'년 '+peak.name : peak.name+' 월별 점수';
    const strip = monthStrip(values, initial, read, title, pair);
    if (initial !== peak.m) read(initial);
    offer.querySelector('ul').after(strip);
    panel.setAttribute('aria-live','polite');
    compareLabel(initial);
    // 무료 월 비교를 먼저 마친 뒤, 구분선 아래에서 PDF 구성과 가격을 안내한다.
    offer.querySelector('.m-month-next').before(link);
    offer.append(contents, back);
    return true;
  }
  if (!update(preferred, restoredMonth)) return null;
  readingGrid?.append(jump);
  return update;
}
