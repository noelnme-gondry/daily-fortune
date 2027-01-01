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
    ['love', 'money', '데이트 예산을 정해 두고, 그 안에서 둘이 해 보고 싶은 일을 하나씩 골라 보세요.'],
    ['career', 'social', '같이 일해 보고 싶은 사람에게 작은 제안 하나를 건네 보세요.'],
    ['move', 'money', '마음에 드는 두 집의 월세에 교통비까지 더해 비교해 보세요.'],
  ],
  later: [
    ['move', 'money', '가 보고 싶은 두 곳의 교통비와 숙박비를 합쳐 보세요.'],
    ['social', 'health', '반가운 약속을 잡을 때 다음 날 쉴 시간도 비워 두세요.'],
    ['study', 'social', '배우고 싶던 것을 함께 해 볼 모임이 있는지 찾아보세요.'],
  ],
  student: [
    ['study', 'social', '친구와 서로 한 문제씩 골라 풀이 과정을 설명해 보세요.'],
    ['money', 'social', '친구와 쓸 수 있는 금액을 먼저 정하고 놀 거리를 골라 보세요.'],
    ['study', 'health', '복습할 날과 푹 쉴 날을 달력에 함께 표시해 보세요.'],
  ],
};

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

function bookLinks(month, name, year, stage) {
  if (inLibrary(year)) return '<a href="/shop/orders/">구매 보관함에서 내 운세책 확인하기 →</a>';
  if (stage === 'student') return '';
  return `<a href="/shop/bundle/#book-contents" data-compare aria-label="${month}월 ${esc(name)} 무료 견본">${month}월 무료 견본 →</a>
    <a href="/shop/bundle/#report-start" data-duo-order>운세책 PDF · ${fortuneProduct('bundle').price}원</a>`;
}

// 월별 그래프와 본문 자리를 그대로 쓴다. 접으면 비교 전의 월과 읽던 풀이를 복구한다.
let revealed = false;
export function monthPair(months, year, birth, reading, area) {
  const today = todayKST();
  if (!document.body.hasAttribute('data-paid-readings') || isEnglish() || year !== bundleYear(today) ||
      !birth || bookBirthError(birth) || months.length !== 12) return;
  const stage = lifeStage(birth, today) || 'adult';
  const picks = topics[stage];
  const [x, y] = picks.find(([a,b]) => a === area || b === area) || picks[0];
  return (strip, paint) => {
    const panel = document.createElement('details');
    panel.className = 'letter-notes month-duo';
    const options = months[0].cats.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');
    panel.innerHTML = `<summary></summary><div class="field">
      <select class="input" aria-label="첫 번째 운세">${options}</select>
      <select class="input" aria-label="두 번째 운세">${options}</select>
    </div>`;
    const summary = panel.querySelector('summary');
    const [first, second] = panel.querySelectorAll('select');
    const result = document.createElement('section');
    result.className = 'month-pair-result';
    result.setAttribute('aria-live', 'polite');
    result.setAttribute('aria-atomic', 'true');
    const header = reading.parentElement?.querySelector('.m-month-heading > div');
    const originalTitle = header?.innerHTML;
    let previousMonth, series;
    let primary = area || x;
    first.value = primary;
    second.value = primary === x ? y : x;
    function sync() {
      if (first.value === second.value) second.value = primary;
      primary = first.value;
      series = months.map(({ m, cats }) => ({ m, score: cats.find(cat => cat.key === primary).score }));
      for (const option of second.options) option.disabled = option.value === primary;
      summary.textContent = `${first.selectedOptions[0].text}과 ${second.selectedOptions[0].text}이 함께 좋은 달은?`;
    }
    function show(selected) {
      const now = todayKST();
      const from = year === now.y ? now.m : 1;
      const match = pairedMonth(months, primary, second.value, from);
      if (!match || bundleYear(now) !== year) {
        result.textContent = '운세책 연도가 바뀌었어요. 새로고침 후 다시 확인해 주세요.';
        return;
      }
      const month = selected || match.month;
      const [left, right] = match.pair.map(field => months[month-1].cats.find(cat => cat.key === field.key));
      const note = month === match.month ? explanation(match, months) :
        `두 분야를 함께 보면 ${match.month}월을 추천해요. ${match.pair.map(c => esc(c.name)+' '+c.score+'점').join(', ')}이에요.`;
      const tip = picks.find(([a,b]) => (a === primary && b === second.value) || (b === primary && a === second.value))?.[2];
      paint(month, series, left.name+' 월별 점수');
      if (header) header.innerHTML = `<strong>${year}년 · 두 분야 비교</strong><h3 id="daily-product-title">함께 좋은 달은 ${match.month}월이에요</h3>`;
      const links = bookLinks(month, left.name, year, stage);
      result.innerHTML = `<h3>${month}월 · <span>${esc(left.name)} ${left.score}점,</span> <span>${esc(right.name)} ${right.score}점</span></h3>
        <p>${note}${tip && month === match.month ? ' ' + esc(tip) : ''}</p>
        <small class="hint">양력 ${from}~12월 중 두 점수의 낮은 쪽이 가장 높은 달을 추천해요.</small>
        ${links ? '<div class="month-pair-links">'+links+'</div>' : ''}`;
      for (const link of result.querySelectorAll('a[href^="/shop/bundle/"]')) rememberBookArea(link, () => left.key, year, month);
      if (!revealed && !popupPreview(location.search)) {
        revealed = track('month_pair_reveal', { tool: panel.closest('[data-tool]')?.dataset.tool });
      }
      initCommerceLists();
      const heading = result.querySelector('h3');
      if (!selected && heading.getBoundingClientRect().bottom > window.innerHeight - 85) {
        panel.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }
    sync();
    strip.append(panel);
    panel.addEventListener('toggle', () => {
      if (!panel.isConnected) return;
      if (panel.open) {
        previousMonth = Number(strip.querySelector('[data-month][aria-pressed=true]').dataset.month);
        reading.replaceWith(result);
        show();
      } else if (result.isConnected) {
        result.replaceWith(reading);
        if (header) header.innerHTML = originalTitle;
        paint(previousMonth);
        initCommerceLists();
      }
    });
    panel.addEventListener('change', () => {
      sync();
      show();
    });
    return month => {
      if (!panel.open || !result.isConnected) return false;
      show(month);
      return true;
    };
  };
}
