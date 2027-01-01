import { LAST_SIGN_KEY, myodEnabled } from '../domain/design-experiment.js';
import { compactHome } from './myod-home.js';
import { mountShelf } from './edition-shelf.js';
import { showBookmark } from './timing-bookmark.js';
import { ANIMAL_SLUG } from '../engine/core.js';
import { isEnglish, tr } from '../i18n/runtime.js';
import { animalName } from '../i18n/terms.js';
import { esc } from '../site/util.js';
import { shareUrl } from '../site/share-url.js';
import { wireShare } from './share.js';
import { track } from './analytics.js';

const hat = slug => `<img alt="" src="/myod/zodiac/${slug}.webp" width="64" height="64">`;
const signName = i => tr(animalName(i) + '띠', animalName(i));

// Keep the selected order for names, and use the same reading in either direction.
function initMatch(root) {
  const choices = ANIMAL_SLUG.map((slug,i) => `<option value="${slug}">${signName(i)}</option>`).join('');
  root.innerHTML = `<div class="m-pair">${[tr('내 띠','My sign'),tr('상대 띠','Other sign')].map(name =>
    `<label><span></span>${name}<select class="input">${choices}</select></label>`).join('')}</div><div class="m-match" aria-live="polite"></div>`;
  const [a,b] = root.querySelectorAll('select');
  let previous;
  try { previous = sessionStorage.getItem(LAST_SIGN_KEY); } catch { /* optional */ }
  a.value = ANIMAL_SLUG.includes(previous) ? previous : ANIMAL_SLUG[0];
  b.selectedIndex = (a.selectedIndex + 1) % ANIMAL_SLUG.length;
  function show() {
    for (const select of [a,b]) select.parentElement.querySelector('span').innerHTML = hat(select.value);
    const row = document.getElementById('tti-' + a.value)?.querySelectorAll('tbody tr')[b.selectedIndex];
    if (!row) return;
    const [,rel,score,reading] = row.cells;
    const grid = root.nextElementSibling?.querySelector('table.heat');
    if (grid) {
      const col = b.selectedIndex + 1;
      const line = grid.tBodies[0].rows[a.selectedIndex];
      const current = line.cells[col];
      for (const cell of grid.querySelectorAll('[data-match]')) cell.removeAttribute('data-match');
      for (const cell of [current, line.cells[0], grid.tHead.rows[0].cells[col]]) cell.toggleAttribute('data-match', true);
      const frame = grid.parentElement;
      frame.scrollLeft = current.offsetLeft + current.offsetWidth / 2 - (frame.clientWidth + line.cells[0].offsetWidth) / 2;
    }
    const relation = rel.textContent === tr('없음','None') ? '' : esc(rel.textContent) + ' · ';
    const match = root.querySelector('.m-match');
    const key = a.selectedIndex <= b.selectedIndex ? a.value + '-' + b.value : b.value + '-' + a.value;
    const copy = document.getElementById('pair-' + key);
    match.innerHTML = `<b>${signName(a.selectedIndex)} × ${signName(b.selectedIndex)} · ${esc(score.textContent)}${tr('점',' pts')}</b>`;
    if (copy) match.append(copy.content.cloneNode(true));
    else match.insertAdjacentHTML('beforeend', `<p>${relation}${esc(reading.textContent)}</p>`);
    // 조합이 바뀌면 이전 공개 범위와 공유 이벤트도 함께 교체한다.
    root.querySelector('.zodiac-share')?.remove();
    const share = document.createElement('details');
    share.className = 'zodiac-share';
    share.innerHTML = `<summary>${tr('이 띠 궁합 공유하기', 'Share this zodiac match')}</summary>
      <p>${tr('링크를 열면 선택한 두 띠와 궁합 점수, 짧은 풀이가 보여요. 이름, 생일, 구매한 PDF는 공유하지 않아요.',
        'Anyone with this link can see both signs, the score and a short reading. Names, birth dates and purchased PDFs stay private.')}</p>
      <button type="button" class="sbtn" data-share="copy">${tr('띠 궁합 링크 복사', 'Copy zodiac link')}</button>
      <button type="button" class="sbtn" hidden data-share="native">${tr('공유하기', 'Share')}</button>
      <span class="toast" role="status"></span>`;
    match.after(share);
    wireShare(share, {
      kind: 'zodiac', title: match.querySelector('b').textContent,
      url: shareUrl(location.origin, { k: 'zodiac', a: a.value, b: b.value }),
    });
  }
  function restore() {
    const pair = history.state?.zodiacPair;
    if (Array.isArray(pair) && pair.length === 2 && pair.every(sign => ANIMAL_SLUG.includes(sign))) {
      [a.value, b.value] = pair;
    }
    show();
  }
  root.addEventListener('change', () => {
    show();
    try { history.replaceState({ ...history.state, zodiacPair: [a.value, b.value] }, ''); }
    catch { /* 브라우저가 기록 갱신을 막아도 현재 조합을 표시한다. */ }
  });
  // 자동으로 표시한 예시와 뒤로 복원한 조합은 새 결과에 포함하지 않는다.
  root.addEventListener('change', () => track('zodiac_pair_result'), { once: true });
  root.addEventListener('restore-zodiac-pair', restore);
  restore();
}

function mountCatalog() {
  const hero = document.querySelector('.fortune-shop .shop-hero');
  if (hero) {
    hero.className = 'm-catalog-heading';
    hero.innerHTML = '<h1>운세책 · 궁합</h1><i aria-hidden="true">M.Y.O.D</i>';
  }
  for (const card of document.querySelectorAll('.fortune-shop .fortune-product')) {
    const template = card.querySelector('[data-catalog-card]');
    const link = card.querySelector('[data-commerce-select]');
    if (!template || !link) continue;
    const title = template.content.querySelector('h2');
    link.className = 'm-book-link';
    link.textContent = title.textContent;
    title.replaceChildren(link);
    card.className = 'm-catalog-card';
    card.replaceChildren(template.content);
  }
  const contents = document.querySelector('[data-compatibility-chapters]');
  const toggle = document.querySelector('details.shop-contents');
  if (contents && toggle) {
    const section = document.createElement('section');
    section.className = 'm-catalog-card m-compatibility';
    section.innerHTML = '<h2>궁합 목차</h2>';
    section.append(contents.content);
    toggle.replaceWith(section);
    contents.remove();
  }
  for (const node of document.querySelectorAll('[data-myod-question]')) {
    node.textContent = node.dataset.myodQuestion;
  }
}

export function initMyod() {
  if (!myodEnabled()) {
    document.querySelectorAll('.myod-only').forEach(node => node.remove());
    return;
  }
  if (document.querySelector('[data-myod-ilju]')) {
    import('./myod-ilju.js').then(m => m.initIljuCopy()).catch(() => {
      // 연결이 끊겨도 서버가 그린 일주 풀이를 계속 읽을 수 있다.
    });
  }
  for (const node of document.querySelectorAll('[data-myod-character]')) {
    node.textContent = node.dataset.myodCharacter;
    node.removeAttribute('data-myod-character');
  }
  if (location.pathname.endsWith('/guides/fortune-scores/')) {
    const hero = document.querySelector('.reading-guide .page-hero');
    if (hero) hero.insertAdjacentHTML('afterend','<section class="personal-edition" data-score-guide hidden></section>');
  }
  if (document.querySelector('[data-purchase-orders]')) {
    document.querySelector('.share-bar')?.remove();
    document.querySelector('.fortune-shop .shop-nav')?.remove();
  }
  const year = document.querySelector('[data-personal-year],[data-score-guide]');
  if (year) import('./edition-preview.js').then(m=>m.personalizedYear(year)).catch(()=>{});
  const profile = document.querySelector('.profiles-tab');
  if (profile) profile.textContent = tr('마이페이지', 'My page');
  const library = document.querySelector('.site-head [data-active-reader]');
  if (library && !document.querySelector('.letter-library') && !isEnglish()) {
    library.insertAdjacentHTML('afterend','<a class="letter-library" href="/shop/orders/" aria-label="구매 보관함"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q7 3 2 5V20Q7 18 12 21Q17 18 22 20V5Q17 3 12 6V21" stroke="currentColor" stroke-width="2" fill="none"/></svg></a>');
  }
  const coach = document.querySelector('[data-profile-coach] p');
  if (coach) coach.textContent = tr('마이페이지에서 저장한 사람을 고르거나 수정하고 구매한 운세도 볼 수 있어요.', 'Open My page to edit people and find your purchased reports.');
  document.querySelectorAll('.site-menu:not(.fortune-menu) a[href$="/shop/orders/"], .site-foot a[href$="/shop/orders/"]').forEach(link => (link.closest('li') || link).remove());
  if (document.querySelector('[data-fortune-product], .fortune-shop .shop-hero')) {
    document.querySelector('.fortune-shop .shop-nav')?.remove();
    document.querySelector('[data-fortune-product="bundle"] .shop-order-summary')?.remove();
  }
  const sample = document.querySelector('.home-reading:not(.m-sample)');
  if (sample) compactHome(sample);
  mountShelf(document.querySelector('.ed-shelf'));
  const front = document.querySelector('.m-home .m-front');
  if (front && !isEnglish() && document.body.hasAttribute('data-questions')) showBookmark(front);
  if (document.querySelector('.fortune-shop[lang=ko]')) mountCatalog();
  const list = document.querySelector('.tti-list');
  if (list && !list.parentElement.querySelector('.sign-grid')) {
    const grid = document.createElement('nav');
    grid.className = 'sign-grid';
    grid.setAttribute('aria-label',tr('띠 선택','Choose a sign'));
    for (const row of list.querySelectorAll('[data-animal]')) {
      const link = row.querySelector('.tti-name').cloneNode(true);
      link.replaceChildren();
      link.innerHTML = hat(row.dataset.animal);
      link.append(signName(ANIMAL_SLUG.indexOf(row.dataset.animal)));
      grid.append(link);
    }
    list.before(grid);
    const calendar = list.parentElement.querySelector('.daybox');
    if (calendar) list.after(calendar);
  }
  const week = document.querySelector('.tti-week-list[data-start]');
  if (week) {
    const article = document.querySelector('.m-daily + article');
    if (article) {
      const box = week.closest('.tti-week');
      article.before(box);
      import('./sign-week.js').then(m => m.wireWeek(week,article)).catch(() => {});
    }
  }
  const sign = document.querySelector('.m-daily')?.dataset.sign;
  if (sign) {
    try { sessionStorage.setItem(LAST_SIGN_KEY, sign); } catch { /* optional */ }
  }
  const pair = document.querySelector('[data-sign-match]');
  if (pair) initMatch(pair);
  const board = document.querySelector('[data-pillar-board]');
  if (board) import('./myod-pillars.js').then(m => m.mountBoard(board)).catch(() => {
    // The full ranking stays readable when a chunk cannot load.
    board.replaceChildren();
  });
}
