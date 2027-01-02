import { monthPair } from './month-pair.js';
import { buildChart } from '../engine/chart.js';
import { ttiDay } from '../engine/tti.js';
import { animalName } from '../i18n/terms.js';
import { day, yearMonths } from '../engine/fortune.js';
import { addDays, isoDate, todayKST, pillarKo, STEM_H } from '../engine/core.js';
import { esc } from '../site/util.js';
import { tr, isEnglish } from '../i18n/runtime.js';
import { toEngine, sessionLoad, load } from './profile.js';
import { check, readForm } from './birth-form.js';
import { monthStrip } from './month-strip.js';
import { track } from './analytics.js';
import { bookPreview, comparisonMonths, featuredAreas, firstSentence, lockedLine } from '../domain/book-preview.js';
import { bookBirthError, bundleYear } from '../domain/book-edition.js';
import { lifeStage } from '../domain/life-stage.js';
import { bindMonthJump, lunarMonthLock, solarMonthLocks } from './month-lock.js';
import { fortuneProduct } from '../domain/fortune-products.js';
import { inLibrary } from './book-popup.js';
import { rememberBookArea } from './book-approach.js';

// 이미 공개된 최고점 달에서만 한 쪽을 보여 주고, 나머지 달은 실제 목차에 있는 제목만 소개한다.
function annualSample(marker, months, peak, year) {
  const sample = document.createElement('details');
  sample.className = 'annual-sample';
  const today = todayKST();
  const current = year > today.y ? 1 : today.m;
  const other = months.find(month => month.m !== peak.m && month.m >= current);
  const [field] = featuredAreas(peak);
  const owned = inLibrary(year);
  sample.innerHTML = `<summary>내 책에서 한 쪽 더 보기${owned ? ' · 구매 보관함' : ''}</summary>
    <h3>${year}년 최고점인 ${peak.m}월 · ${peak.score}점</h3>
    <p><b>${esc(field.name)} ${field.score}점</b> ${esc(field.text)}</p>
    ${other ? `<p>책에서 이어 읽기 · ${other.m}월 ${esc(featuredAreas(other)[0].name)} 해설</p>` : ''}
    <p>1부 타고난 나 · 2부 인생 흐름<br>3부 ${year}년 운세 · 4부 토정비결</p>
    <a href="${owned ? '/shop/orders/' : '/shop/bundle/#book-contents'}">${owned ? '구매 보관함에서 확인하기' : '목차와 PDF 견본 무료로 보기'} →</a>`;
  if (!owned) rememberBookArea(sample.querySelector('a'), () => field.key, year, peak.m);
  marker.append(sample);
}

// 연간 요약에서 읽은 분야로 연결한다. 총운 최고점과 해당 분야의 최고점은 다른 달일 수 있다.
function annualPreview({ tip, area }, months, year) {
  const link = document.createElement('a');
  link.dataset.annualPreview = '';
  if (inLibrary(year)) {
    link.href = '/shop/orders/';
    link.textContent = '구매 보관함에서 내 운세책 보기 →';
  } else {
    const peak = bookPreview(months, area);
    if (!peak) return;
    link.href = '/shop/bundle/#book-contents';
    link.dataset.compare = '';
    link.textContent = `${peak.m}월 ${peak.name} 풀이 무료로 보기 →`;
    rememberBookArea(link, () => area, year, peak.m);
  }
  tip.append(link);
}

export function monthReader(chart, year, { area, initial, labelPreview, tier, marker, takeaway } = {}) {
  const months = yearMonths(chart,year,{areaReadings:true});
  const rows = months.map(m => area ? {m:m.m,...m.cats.find(t=>t.key === area)} : m);
  const peak = rows.reduce((a,b) => a.score >= b.score ? a : b);
  const root = document.createElement('div');
  root.className = 'edition-months';
  const excerpt = document.createElement('div');
  excerpt.setAttribute('aria-live','polite');
  // 지금 파는 책의 연도는 가장 높은 한 달만 전문을 보여 준다. 지난 연도는 그대로 무료다.
  const onSale = document.body.hasAttribute('data-paid-readings') && !isEnglish() &&
    tier !== 'full' && year === bundleYear(todayKST());
  const lock = onSale && solarMonthLocks(months, year);
  const compare = onSale && marker && tier === 'locked';
  if (compare && !bookBirthError(chart.birth) && lifeStage(chart.birth, todayKST()) !== 'student') {
    annualSample(marker, months, peak, year);
    if (takeaway) annualPreview(takeaway, months, year);
  }
  function choose(n) {
    const locked = onSale && n !== peak.m;
    const excerptText = text => esc(labelPreview ? text.replace(/^\d+월 \d+점 · /, '') : text);
    const body = text => excerptText(locked ? lockedLine(text) : text);
    const m = months[n-1];
    const [top,low] = featuredAreas(m);
    const featured = area ? rows[n-1] : top;
    const offer = onSale && labelPreview && !locked
      ? `<p class="sample-next">이달의 풀이 전문은 무료예요. 운세책에는 열두 달의 점수와 주요 분야 해설이 담겨요.
        <a data-sample-order href="#report-start">내 운세책 주문서 · ${fortuneProduct('bundle').price}원</a></p>` : '';
    excerpt.innerHTML = `<h3>${tr(n+'월','Month '+n)} · ${esc(featured.name)} ${featured.score}${tr('점',' pts')}</h3>
      <p>${body(featured.text)}</p>
      ${area?'':`<h4>${esc(low.name)} · ${low.score}${tr('점',' pts')}</h4><p>${body(low.text)}</p>`}
      ${locked ? lock(n, area, Boolean(labelPreview)) : offer}
      <details data-month-scores><summary>${tr('이달의 일곱 분야','All seven scores')}</summary>
      ${m.cats.map(t=>`<div class="edition-score"><b>${esc(t.name)}</b><meter min="0" max="100" value="${t.score}" aria-label="${esc(t.name)}"></meter>${t.score}</div>`).join('')}
      </details>`;
    if (area) {
      const pair = comparisonMonths(rows,n);
      root.querySelector('[data-full-months]').innerHTML = (onSale ? [peak] : pair)
        .map(row=>`<h4>${row.m}월 ${esc(row.name)}</h4><p>${esc(row.text)}</p>`).join('');
      root.querySelector('.sample-pair').innerHTML = pair.map((row,i) => {
        const summary = onSale && row.m !== peak.m ? lockedLine(row.text) : firstSentence(row.text);
        const purpose = !i ? '선택한 달' : row === peak ? '가장 높은 달' : '가장 낮은 달';
        return `<section class="pair-${i}"><small>${purpose}</small><h4>${row.m}월 · ${row.score}점</h4>
          <p>${excerptText(summary)}</p></section>`;
      }).join('');
    }
    bindMonthJump(excerpt, root);
    if ((locked || offer) && labelPreview) labelPreview(excerpt);
    else if (locked) rememberBookArea(excerpt.querySelector('.month-lock a'), () => featured.key, year);
  }
  if (area) {
    root.innerHTML = `<div class="sample-pair"></div>
      <details class="book-sample-context sample-original"><summary>${onSale ? peak.m+'월 풀이 전문 읽기' : '두 달의 풀이 전문 읽기'}</summary><div data-full-months></div></details>`;
    const details = root.querySelector('details');
    details.addEventListener('toggle', () => {
      if (details.open) track('product_sample_read', { product_id:'bundle', sample_reading:'annual-'+area });
    });
  }
  const title = area ? year+'년 '+peak.name : tr(year+'년 월별 총운',year+' monthly scores');
  root.append(monthStrip(rows, initial || peak.m, choose, title,
    compare ? monthPair(months, year, chart.birth, excerpt) : undefined, Boolean(labelPreview)), excerpt);
  choose(initial || peak.m);
  return root;
}

export async function personalizedYear(root) {
  let revision = 0;
  let guide, timer;
  // 날짜만 바뀌면 링크와 키보드 초점은 유지하고 두 점수만 함께 바꾼다.
  function refreshScores() {
    window.clearTimeout(timer);
    if (!guide || !root.isConnected || document.hidden) return;
    const time = Date.now(), today = todayKST(time);
    const midnight = Date.parse(isoDate(addDays(today, 1)) + 'T00:00:00+09:00');
    timer = window.setTimeout(refreshScores, midnight - time);
    if (guide.date === isoDate(today)) return;
    guide.personal.textContent = day(guide.chart, today).overall.score;
    guide.common.textContent = ttiDay(guide.chart.pillars.year.b, today).score;
    guide.date = isoDate(today);
  }
  if (root.hasAttribute('data-score-guide')) {
    window.addEventListener('focus', refreshScores);
    window.addEventListener('pageshow', refreshScores);
    document.addEventListener('visibilitychange', refreshScores);
    window.addEventListener('pagehide', () => window.clearTimeout(timer));
  }
  async function draw(selected) {
    const ticket = ++revision;
    guide = null;
    window.clearTimeout(timer);
    root.replaceChildren();
    root.hidden = true;
    const person = selected || sessionLoad('a') || await load('a').catch(()=>null);
    if (ticket !== revision || !person || check(person)) return;
    const chart = buildChart(toEngine(person));
    if (root.hasAttribute('data-score-guide')) {
      const sign = chart.pillars.year.b;
      const who = esc(person.name || tr('나','Me'));
      const animal = esc(animalName(sign));
      root.innerHTML = `<h2>${tr('오늘의 두 점수는 어떻게 계산할까요?','How today’s scores work')}</h2>
        <div class="score-example">
        <a href="${tr('','/en')}/today/">${who} · ${tr('개인 총운','Personal')}<strong></strong></a>
        <a href="${tr('','/en')}/tti/today/">${animal}${tr('띠 공통',' sign')}<strong></strong></a></div>
        <p>${tr('띠별 점수는 같은 띠라면 모두 같아요. 개인 총운은 태어난 연월일과 알고 있는 출생 시각까지 반영해요. 두 점수 모두 100점 기준이며 일이 일어날 확률을 뜻하지 않아요.', 'Everyone with the same sign shares one score. Your own chart uses the birth date and, when known, time. Both scores are out of 100. Neither is a probability.')}</p>`;
      const [personal, common] = root.querySelectorAll('.score-example strong');
      guide = { chart, personal, common };
      refreshScores();
      root.hidden = false;
      return;
    }
    const year = +root.dataset.personalYear;
    root.innerHTML = `<h2>${esc(chart.name || tr('나','Me'))} · ${tr(year+'년 내 운세',year+' personal outlook')}</h2>`;
    root.append(monthReader(chart,year));
    root.hidden = false;
  }
  document.addEventListener('profile-selected',e=>{if(e.detail.slot==='a') draw(e.detail.profile);});
  document.addEventListener('profiles-changed',()=>draw());
  await draw();
}

// 한 페이지에서 같은 공개 괘를 여러 번 입력해도 진행 중인 요청과 응답을 재사용한다.
async function readHexagram(cache, code) {
  if (!cache.has(code)) {
    const pending = fetch(`/data/tojeong/${code}.json`, { signal: AbortSignal.timeout(10000) })
      .then(async response => {
        if (!response.ok) throw new Error('Missing Tojeong reading');
        const data = await response.json();
        if (!data.interpretation || !Array.isArray(data.excerpts) || data.excerpts.length !== 12 ||
          data.excerpts.some((row, i) => row?.m !== i + 1 || !row.label || !row.line)) throw new Error('Invalid Tojeong reading');
        return data;
      }).catch(error => { cache.delete(code); throw error; });
    cache.set(code, pending);
  }
  return cache.get(code);
}

async function tojeongPreview(node,input,year,cache,labelPreview) {
  const { calculateTojeong } = await import('../domain/tojeong.js');
  const result = calculateTojeong(input, year);
  const t = await readHexagram(cache, result.code);
  node.innerHTML = `<b>${year}년 · 토정비결 ${t.code}괘</b><h3>음력 열두 달의 흐름</h3><p>${esc(t.interpretation)}</p>
    <div class="lunar-grid">${t.excerpts.map(v=>`<button type="button"><b>${v.m}월</b>${esc(v.label)}</button>`).join('')}</div><div aria-live="polite"></div>`;
  const buttons = [...node.querySelectorAll('button')];
  function show(m) {
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===m)));
    const entry = t.excerpts[m-1];
    node.lastElementChild.innerHTML = `<b>음력 ${m}월 · ${esc(entry.label)}</b><p>${esc(m === 1 ? entry.line : firstSentence(entry.line))}</p>${m === 1 ? '' : lunarMonthLock(m)}`;
    if (m !== 1) labelPreview(node.lastElementChild);
  }
  buttons.forEach((b,i)=>b.addEventListener('click',()=>show(i+1)));
  show(1);
}

async function renderExcerpt(node,subject,chapter,field,edition,toYear,cache,labelPreview,initial) {
  const input = toEngine(subject);
  const chart = buildChart(input);
  if (chapter==='year') {
    node.append(monthReader(chart, edition, { area: field, labelPreview, initial }));
    return;
  }
  if (chapter==='tojeong') return tojeongPreview(node,input,toYear,cache,labelPreview);
  const { lifetime } = await import('../engine/lifetime.js');
  const {dayMaster,daeun} = lifetime(chart,todayKST());
  if (chapter==='nature') {
    node.innerHTML = `<div class="edition-master"><span>${STEM_H[chart.dm]}</span><div><b>내 일간 · ${esc(dayMaster.title)}</b><h3>${esc(dayMaster.image)}</h3></div></div>
      <p>${esc(dayMaster.summary)}</p><div class="edition-traits">${dayMaster.strengths.slice(0,2).map(s=>`<b>${esc(s)}</b>`).join('')}</div>`;
    return;
  }
  const i = daeun.findIndex(q=>q.current);
  const cur = daeun[i] || daeun[0];
  const start = Math.max(0,Math.min(i-1,daeun.length-3));
  node.innerHTML = `<b>${i<0?'첫 대운':'지금의 대운'}</b><h3>${cur.pillarText} 대운 · ${esc(cur.keyword)}</h3>
    <div class="edition-eras">${daeun.slice(start,start+3).map(q=>`<div class="${q===cur?'active':''}"><small>${q.startYear}–${q.startYear+9}</small><b>${pillarKo(q)} 대운</b>${esc(q.best)}</div>`).join('')}</div>
    <p>${cur.startYear}년부터 ${cur.startYear+9}년까지는 ‘${esc(cur.best)}’에 주목해 보세요.</p>`;
}

export function mountPreviews(product, form, pair, bulk, showQuantityIssue) {
  if (isEnglish()) return;
  const book = product.querySelector('#book-contents');
  const host = document.createElement('div');
  host.className = 'edition-preview';
  host.hidden = true;
  const slots = pair ? ['a','b'] : ['a'];
  if (book) {
    const open = product.querySelector('.open-edition');
    open.addEventListener('click',event=>{
      event.preventDefault();
      const first = book.querySelector('[data-book-chapter]');
      if (!book.querySelector('[aria-expanded=true]')) first.click();
      first.focus({preventScroll:true});
      book.scrollIntoView({block:'start'});
    });
    open.inert = false;
    book.querySelector('[data-book-samples]').prepend(host);
  } else if (pair) form.querySelector('[data-purchase-submit]').before(host);
  else return;
  const topics = {
    nature: ['어떤 일을 할 때 강점이 드러날까요?', '나를 나타내는 일간과 오행의 분포를 읽고, 성격과 일에서 반복되는 강점을 살펴봅니다.'],
    life: ['지금은 어느 대운을 지나고 있을까요?', '대운이 바뀌는 해와 그 전후에 두드러지는 분야를 비교합니다.'],
    year: ['가장 눈여겨볼 달은 언제일까요?', '열두 달의 총운을 비교하고 그달에 특히 눈여겨볼 두 분야의 풀이를 읽습니다.'],
    tojeong: ['음력으로 보면 어느 달이 좋을까요?', '음력 생일로 구한 괘에서 한 해의 주제와 달마다 조심할 점을 읽습니다.'],
  };
  let restorePanel;
  let revision = 0;
  const readings = new Map();
  let previous;
  const checkout = book && product.querySelector('#report-start');
  const focus = target => {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'center', behavior: 'instant' });
  };
  // 같은 상품 안에서는 별칭 경로와 fresh 쿼리를 유지한다. 인물과 선택된 달은 현재 DOM에만 둔다.
  if (checkout) {
    const currentLink = '.month-lock a[href="#report-start"], [data-sample-order]';
    let resume;
    form.addEventListener('input', event => {
      if (event.target.id !== 'purchase-year') resume = null;
    });
    document.addEventListener('profiles-changed', () => { resume = null; });
    host.addEventListener('click', event => {
      if (!event.target.closest(currentLink) || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      event.preventDefault();
      // 인원 수정은 현재 견본을 그대로 두고, 실제 주문서로 넘어갈 때만 방문 기록을 만든다.
      if (!bulk.price()) {
        showQuantityIssue();
        return;
      }
      const buttons = [...host.querySelectorAll('[data-month], .lunar-grid button')];
      resume = {
        key: host.closest('[data-book-panel]')?.dataset.samplePassage,
        overall: host.dataset.part === 'year' && !book.querySelector('[data-book-field][aria-pressed=true]'),
        monthIndex: buttons.findIndex(button => button.getAttribute('aria-pressed') === 'true'),
      };
      history.replaceState({ ...history.state, bookMonth: true }, '');
      history.pushState({ ...bulk.orderState(), bookCheckout: true }, '', '#report-start');
      checkout.focus({ preventScroll: true });
      checkout.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    window.addEventListener('popstate', async event => {
      if (product.querySelector('[data-purchase-review][aria-busy=true]')) return;
      // 주문 확인에서 자동으로 닫은 목차도 주문서 다음에 돌아올 때만 복구한다.
      if (event.state?.bookMonth && resume?.key && !form.hidden && !host.querySelector(currentLink)) {
        const saved = resume;
        book.dispatchEvent(new window.CustomEvent('restore-book-month', { detail: saved }));
        await refresh().catch(() => {});
        if (resume !== saved || !history.state?.bookMonth) return;
        host.querySelectorAll('[data-month], .lunar-grid button')[saved.monthIndex]?.click();
      }
      const target = event.state?.bookMonth ? host.querySelector(currentLink) : event.state?.bookCheckout ? checkout : null;
      if (target) requestAnimationFrame(() => {
        if (target.isConnected && !form.hidden && (history.state?.bookMonth || history.state?.bookCheckout)) focus(target);
      });
    });
  }
  function attach(label, node) {
    const panel = book?.querySelector('[data-book-panel]:not([hidden])');
    if (panel) {
      const original = [...panel.childNodes];
      panel.replaceChildren(host);
      restorePanel = () => {
        book.querySelector('[data-book-samples]').prepend(host);
        panel.replaceChildren(...original);
      };
    }
    host.replaceChildren(label,node);
    host.hidden = false;
  }
  async function refresh() {
    const chapter = book?.querySelector('[data-book-chapter][aria-expanded=true]')?.dataset.bookChapter;
    const selected = book?.querySelector('[data-book-field][aria-pressed=true]');
    const people = slots.map(s=>readForm(form,s));
    const missing = people.some(p=>check(p));
    const dateIssue = !pair && !missing && bookBirthError(people[0]);
    const blocked = form.inert || form.hidden || bulk?.many();
    const toYear = Number(form.querySelector('#purchase-year')?.value);
    const caption = () => {
      if (missing) return '무료 운세책 미리보기';
      const names = slots.map((s,i)=>readForm(form,s).name || (i?'상대':'나')).join(' × ');
      return names + (pair ? ' · 무료 궁합 미리보기' : ' · 무료 운세책 미리보기') + (selected ? ' · ' + selected.textContent : '');
    };
    // blur 때 발생하는 change가 누르던 버튼을 교체하지 않도록 이름은 별도로 표시한다.
    const key = !blocked && chapter && !missing && JSON.stringify([
      chapter, selected?.dataset.bookField, chapter === 'tojeong' ? toYear : null, toEngine({ ...people[0], name: '' }),
    ]);
    if (key && key === previous) {
      const label = host.querySelector('.sample-caption');
      if (label) label.textContent = caption();
      return;
    }
    previous = key;
    const request = ++revision;
    // 마지막 입력의 change가 버튼을 누르는 도중 발생해도, 새 궁합을 계산하는 동안
    // 기존 영역을 접지 않는다. 접으면 mouseup이 다른 요소에서 발생해 제출이 취소된다.
    if (!pair) {
      host.hidden = true;
      host.replaceChildren();
    }
    restorePanel?.();
    restorePanel = null;
    if (blocked) return;
    if (!chapter && !pair) return;
    const node = document.createElement('div');
    const label = document.createElement('strong');
    label.className = 'sample-caption';
    label.textContent = caption();
    if (dateIssue) {
      node.textContent = dateIssue;
    } else if (missing) {
      if (pair) {
        host.hidden = true;
        host.replaceChildren();
        return;
      }
      if (location.hash.startsWith('#sample-') || book.querySelector('[data-pick-field]:not([hidden])')) return;
      const [title, copy] = topics[chapter];
      node.innerHTML = `<h3>${title}</h3><p>${copy}</p><a href="#report-start">내 생일로 이 장 보기 →</a>`;
    } else if (pair) {
      try {
        const { compat } = await import('../engine/compat.js');
        const result = compat(...people.map(p=>buildChart(toEngine(p))),todayKST());
        node.innerHTML = `<b>두 사람의 첫 장</b><h3>${esc(result.headline)}</h3><p>${esc(result.lines[0])}</p>`;
      } catch {
        if (request === revision) {
          host.hidden = true;
          host.replaceChildren();
        }
        return;
      }
    } else {
      const field = selected?.dataset.bookField.replace('annual-','');
      host.dataset.part = chapter;
      const pending = document.createElement('p');
      pending.setAttribute('role','status');
      pending.textContent = '입력한 정보로 미리보기를 준비하고 있어요.';
      attach(label,pending);
      try {
        await renderExcerpt(node,people[0],chapter,field,+product.dataset.readingYear,toYear,readings,bulk.labelPreview,Number(selected?.dataset.bookMonth));
      } catch {
        if (request !== revision) return;
        node.innerHTML = `<p role="alert">입력한 정보로 ${chapter === 'tojeong' ? '토정비결을' : '이 장의 풀이를'} 불러오지 못했어요. 예시는 숨겨 두었어요. 입력한 정보는 그대로예요.</p><button type="button" class="sbtn">다시 시도</button>`;
        node.querySelector('button').addEventListener('click', async () => {
          previous = null;
          const next = revision + 1;
          await refresh();
          if (revision === next && document.activeElement === document.body) {
            const target = host.querySelector('button') || host;
            if (target === host) target.tabIndex = -1;
            focus(target);
          }
        });
      }
      if (revision === request) pending.replaceWith(node);
      return;
    }
    if (revision!==request) return;
    host.dataset.part = chapter || 'pair';
    label.textContent = caption();
    attach(label,node);
  }
  const update = () => refresh().catch(()=>{ /* Keep the public chapter and order form available. */ });
  book?.addEventListener('click',e=>{
    const target = e.target.closest('[data-book-chapter],[data-book-field]');
    if (target) update();
  });
  for (const event of ['change','input']) form.addEventListener(event,update);
  form.addEventListener('preview-refresh',update);
  document.addEventListener('profile-selected',update);
  window.addEventListener('hashchange', () => {
    if (history.state?.bookMonth || history.state?.bookCheckout) return;
    update();
  });
  update();
}
