import { yearMonths } from '../engine/fortune.js';
import { bookPreview } from '../domain/book-preview.js';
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
      lead.textContent = '생년월일을 입력하면 직장운부터 연애운까지 일곱 분야의 점수와 풀이를 볼 수 있어.';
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
    body.append(...extras);
    tool.after(info);
  } else form.after(info);
  const reveal = () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target && info.contains(target)) {
      info.open = true;
      requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }
  };
  window.addEventListener('hashchange', reveal);
  reveal();
  return sync;
}

const questions = {
  career: '내년엔 일이 언제 풀릴까?',
  money: '내년 금전운, 몇 월이 최고일까?',
  love: '내년엔 언제 마음을 전할까?',
  move: '내년엔 언제 움직일까?',
  health: '내년엔 언제 컨디션이 좋을까?',
  social: '내년엔 언제 사람을 만나볼까?',
  study: '내년엔 언제 공부가 잘될까?',
};

export function personalizeOffer(offer, chart, year) {
  const area = offer.dataset.readingOffer;
  if (!questions[area]) return;
  const months = yearMonths(chart, year, { areaReadings: true });
  const peak = bookPreview(months, area);
  if (!peak) return;
  const link = offer.querySelector('a');
  const price = offer.querySelector('.daily-product-meta span').textContent;
  const owner = chart.name && chart.name !== '나' ? esc(chart.name) + '의' : '내';
  const start = Math.max(0, Math.min(peak.m - 2, months.length - 3));
  const scores = months.slice(start, start + 3).map(month => {
    const cat = month.cats.find(row => row.key === area);
    return `<li${month.m === peak.m ? ' class="peak"' : ''}>${month.m}월 <b>${cat.score}점</b></li>`;
  }).join('');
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
  link.textContent = '운세책 전체 구성 보기 →';
  offer.querySelector('.m-book-copy').append(link);
}
