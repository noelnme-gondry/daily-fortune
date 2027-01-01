import { pairedMonth } from '../domain/month-pair.js';
import { lifeStage } from '../domain/life-stage.js';
import { bookBirthError, bundleYear } from '../domain/book-edition.js';
import { popupPreview } from '../domain/book-popup.js';
import { fortuneProduct } from '../domain/fortune-products.js';
import { todayKST } from '../engine/core.js';
import { esc } from '../site/util.js';
import { isEnglish } from '../i18n/runtime.js';
import { track } from './analytics.js';
import { inLibrary } from './book-popup.js';
import { rememberBookArea } from './book-approach.js';
import { initCommerceLists } from './purchase-analytics.js';

const topics = {
  adult: [
    ['love', 'money', '사랑과 돈', '데이트 예산을 정해 두고, 그 안에서 둘이 해 보고 싶은 일을 하나씩 골라 보세요.'],
    ['career', 'social', '일과 사람', '같이 일해 보고 싶은 사람에게 작은 제안 하나를 건네 보세요.'],
    ['move', 'money', '이사와 돈', '마음에 드는 두 집의 월세에 교통비까지 더해 비교해 보세요.'],
  ],
  later: [
    ['move', 'money', '여행과 돈', '가 보고 싶은 두 곳의 교통비와 숙박비를 합쳐 보세요.'],
    ['social', 'health', '모임과 휴식', '반가운 약속을 잡을 때 다음 날 쉴 시간도 비워 두세요.'],
    ['study', 'social', '배움과 인연', '배우고 싶던 것을 함께 해 볼 모임이 있는지 찾아보세요.'],
  ],
  student: [
    ['study', 'social', '공부와 친구', '친구와 서로 한 문제씩 골라 풀이 과정을 설명해 보세요.'],
    ['money', 'social', '용돈과 친구', '친구와 쓸 수 있는 금액을 먼저 정하고 놀 거리를 골라 보세요.'],
    ['study', 'health', '공부와 휴식', '복습할 날과 푹 쉴 날을 달력에 함께 표시해 보세요.'],
  ],
};

// 두 관심사를 겹친 작은 인장. 의미는 버튼의 한글 이름으로 전달한다.
const stamps = {
  love: '<path d="M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5Z"/>',
  money: '<path d="m4 6 4 13 4-12 4 12 4-13M3 12h18"/>',
  career: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V4h8v3M3 12l9 2 9-2m-9 1v3"/>',
  social: '<path d="M3 5c6-2 12-2 18 0v12H10l-5 4v-4H3Z"/><path d="M8 10q4 6 8 0"/>',
  move: '<path d="m3 11 9-8 9 8m-16-1v10h14V10m-9 10v-6h4v6"/>',
  study: '<path d="M12 7q-5-3-9-2v14q4-1 9 2 5-3 9-2V5q-4-1-9 2v14"/>',
  health: '<path d="M18 4a9 9 0 1 0 2 14A10 10 0 0 1 18 4Z"/>',
};
const stamp = key => `<svg aria-hidden="true" viewBox="0 0 24 24">${stamps[key]}</svg>`;

function explanation({ month, pair, peaks, tied }, months) {
  const top = peaks.map(list => list.includes(month));
  if (tied.length) return `${tied.join('월, ')}월도 같은 기준에서 동점이에요. 가장 이른 달부터 보여 드려요.`;
  if (top.every(Boolean)) return '두 분야 모두 이달에 최고점을 찍어요.';
  // 최고점 달이 여럿이면 두 번째 분야까지 가장 높은 달과 비교한다.
  const index = top[0] ? 1 : 0;
  const primary = pair[index], other = pair[1 - index];
  const alternative = peaks[index].map(m => ({
    m, score: months[m-1].cats.find(c => c.key === other.key).score,
  })).sort((a,b) => b.score - a.score)[0];
  const gain = other.score - alternative.score;
  return `${esc(primary.name)}만 보면 ${alternative.m}월이 최고예요. ${month}월에는 ${esc(other.name)}이 그때보다 ${gain}점 높아요.`;
}

function resultHtml(result, months, from, note) {
  const { month, pair } = result;
  return `<div class="duo-chart">
    <strong>${month}<small>월</small></strong>
    <div>${pair.map(({ name, score }) => `<div class="duo-score"><b>${esc(name)}</b><span>${score}점</span>
      <i aria-hidden="true" style="--points:${score}%"></i></div>`).join('')}</div>
  </div>
  <p>${explanation(result, months)}${note ? ' ' + esc(note) : ''}</p>
  <small>양력 ${from}~12월 · 매달 두 점수 중 낮은 점수를 비교해 가장 높은 달을 골랐어요. 동점이면 다른 점수도 봐요.</small>`;
}

// 노출과 결과 확인 모두 한 페이지에서 한 번만 센다. 프로필을 바꾸면 카드만 다시 그린다.
let revealed = false;
export function monthPair(months, year, birth) {
  const today = todayKST();
  if (!document.body.hasAttribute('data-paid-readings') || isEnglish() || year !== bundleYear(today) ||
      !birth || bookBirthError(birth) || months.length !== 12) return null;
  const stage = lifeStage(birth, today) || 'adult';
  const picks = topics[stage];
  const options = months[0].cats.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');
  const panel = document.createElement('section');
  panel.className = 'month-duo';
  panel.setAttribute('aria-label', '두 분야의 월별 운세 비교');
  panel.innerHTML = `<div class="duo-prompt">
    <div class="duo-top"><b>${year}년 · 무료</b><button type="button" aria-expanded="false" aria-controls="duo-custom" data-duo-custom>직접 조합하기 ＋</button></div>
    <h3>둘 다 챙기기 좋은 달은?</h3>
    <div class="duo-picks">${picks.map(([a,b,label],i) =>
      `<button type="button" data-duo-pick="${i}" aria-pressed="false"><span>${stamp(a)}${stamp(b)}</span>${label}</button>`).join('')}</div>
    <div class="duo-custom" id="duo-custom" hidden>
      <select aria-label="첫 번째 운세">${options}</select><span aria-hidden="true">＋</span>
      <select aria-label="두 번째 운세">${options}</select>
      <button type="button">두 운이 만나는 달 보기</button>
    </div>
  </div>
  <div class="duo-result" hidden><div class="duo-answer"></div><div class="duo-book"></div></div>
  <span role="status" class="duo-status"></span>`;
  const toggle = panel.querySelector('[data-duo-custom]');
  const custom = panel.querySelector('.duo-custom');
  const [first, second] = custom.querySelectorAll('select');
  const presets = [...panel.querySelectorAll('[data-duo-pick]')];
  const result = panel.querySelector('.duo-result');
  const answer = panel.querySelector('.duo-answer');
  const book = panel.querySelector('.duo-book');
  const status = panel.querySelector('.duo-status');

  function show(a, b) {
    const now = todayKST();
    if (bundleYear(now) !== year) {
      panel.replaceChildren('운세책 연도가 바뀌었어요. 새로고침 후 다시 확인해 주세요.');
      return;
    }
    const from = year === now.y ? now.m : 1;
    const match = pairedMonth(months, a, b, from);
    if (!match) return;
    const preset = picks.findIndex(([x,y]) => (a === x && b === y) || (a === y && b === x));
    presets.forEach((button, i) => button.setAttribute('aria-pressed', String(i === preset)));
    answer.innerHTML = resultHtml(match, months, from, picks[preset]?.[3]);
    result.hidden = false;
    const [left, right] = match.pair;
    status.textContent = `${match.month}월 · ${left.name} ${left.score}점, ${right.name} ${right.score}점`;
    book.replaceChildren();
    if (inLibrary(year)) {
      book.innerHTML = '<a href="/shop/orders/">구매 보관함에서 내 운세책 확인하기 →</a>';
    } else if (stage !== 'student') {
      book.innerHTML = `<p>내 운세책에는 12개월의 일곱 분야 점수와 주요 해설, 한 장짜리 연간 계획표가 담겨요.</p>
        <a href="/shop/bundle/#book-contents" data-compare>${match.month}월 ${esc(left.name)} 무료 견본 보기 →</a>
        <a href="/shop/bundle/#report-start" data-duo-order>내 운세책 PDF 주문하기 · ${fortuneProduct('bundle').price}원</a>`;
      for (const link of book.querySelectorAll('a')) rememberBookArea(link, () => a, year, match.month);
    }
    if (!revealed && !popupPreview(location.search)) {
      revealed = track('month_pair_reveal', { tool: panel.closest('[data-tool]')?.dataset.tool });
    }
    initCommerceLists();
    // 작은 화면 하단에서 조합을 눌러도 결과의 첫 줄이 바로 보이게 한다.
    if (answer.getBoundingClientRect().bottom > window.innerHeight - 80) {
      answer.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }
  function setOptions(a,b) {
    first.value = a;
    second.value = b;
    for (const option of second.options) option.disabled = option.value === a;
  }
  setOptions(picks[0][0], picks[0][1]);
  toggle.addEventListener('click', () => {
    custom.hidden = !custom.hidden;
    toggle.textContent = custom.hidden ? '직접 조합하기 ＋' : '조합 닫기 －';
    toggle.setAttribute('aria-expanded', String(!custom.hidden));
  });
  for (const [i, button] of presets.entries()) button.addEventListener('click', () => {
    const [a,b] = picks[i];
    setOptions(a,b);
    show(a,b);
  });
  custom.addEventListener('change', () => {
    // 첫 분야로 기존 두 번째 항목을 골랐다면 두 값을 서로 바꾼다.
    const previous = second.querySelector('option:disabled');
    setOptions(first.value, first.value === second.value ? previous.value : second.value);
    result.hidden = true;
    book.replaceChildren();
    status.textContent = '';
    presets.forEach(button => button.setAttribute('aria-pressed', 'false'));
  });
  custom.querySelector('button').addEventListener('click', () => show(first.value, second.value));
  return panel;
}
