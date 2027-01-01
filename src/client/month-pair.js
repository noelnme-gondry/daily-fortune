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
    ['love', 'money', '데이트 예산을 먼저 정하고, 그 안에서 해 보고 싶은 일을 하나씩 골라 보세요.'],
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
  if (tied.length) return ['가장 이른 달부터', `${tied.join('월, ')}월도 두 점수를 함께 보면 동점이에요.`];
  if (top.every(Boolean)) {
    const next = months[month] || months[month - 2];
    const scores = pair.map(item => next.cats.find(c => c.key === item.key).score);
    return ['두 운이 나란히 최고점', `${next.m}월에는 ${esc(pair[0].name)}이 ${scores[0]}점, ${esc(pair[1].name)}이 ${scores[1]}점이에요.`];
  }
  // 최고점 달이 여럿이면 두 번째 분야까지 가장 높은 달과 비교한다.
  const index = top[0] ? 1 : 0;
  const primary = pair[index], other = pair[1 - index];
  const alternative = peaks[index].map(m => ({
    m, score: months[m-1].cats.find(c => c.key === other.key).score,
  })).sort((a,b) => b.score - a.score)[0];
  const gain = other.score - alternative.score;
  const peak = months[alternative.m-1].cats.find(c => c.key === primary.key).score;
  return [`${alternative.m}월보다 <span>${esc(other.name)}이</span> ${gain}점 높아요`,
    `${esc(primary.name)}은 ${alternative.m}월에 ${peak}점으로 가장 높지만, 그달 ${esc(other.name)}은 ${alternative.score}점이에요.`];
}

function compareSelected(month, selected, recommended) {
  const differences = selected.map(({ name, score }, i) => {
    const diff = score - recommended.pair[i].score;
    const label = diff === 0 ? '같' : Math.abs(diff) + '점 ' + (diff > 0 ? '높' : '낮');
    return esc(name) + '이 ' + label;
  });
  return `${month}월에는 ${differences[0]}고 ${differences[1]}아요.`;
}

function bookLinks(year, stage, owned) {
  if (owned) return '<a href="/shop/orders/">구매 보관함에서 내 운세책 확인하기 →</a>';
  if (stage === 'student') return '';
  return `<img loading="lazy" alt="" width="46" height="69" src="/myod/${year === 2027 ? 'cover' : 'chart'}.webp">
    <div><strong>내 운세책</strong>
      <a href="/shop/bundle/#book-contents" data-compare></a>
    </div>
    <a class="btn" href="/shop/bundle/#report-start" data-duo-order>PDF 주문 · ${fortuneProduct('bundle').price}원</a>`;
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
    panel.className = 'month-duo';
    const options = months[0].cats.map(c => `<option value="${esc(c.key)}">${esc(c.name)}</option>`).join('');
    panel.innerHTML = `<summary></summary><div class="pair-fields">
      <div><select aria-label="첫 번째 운세">${options}</select><b></b></div>
      <div><select aria-label="두 번째 운세">${options}</select><b></b></div>
    </div>`;
    const summary = panel.querySelector('summary');
    const back = document.createElement('button');
    back.className = 'pair-return';
    back.type = 'button';
    back.hidden = true;
    back.addEventListener('click', () => {
      show();
      strip.querySelector('[aria-pressed=true]').focus({preventScroll:true});
    });
    const [first, second] = panel.querySelectorAll('select');
    const result = document.createElement('section');
    result.className = 'month-pair-result';
    const header = reading.parentElement?.querySelector('#daily-product-title');
    const originalTitle = header?.textContent;
    const scores = panel.querySelectorAll('.pair-fields b');
    let previousMonth, series, question, lastOwner, lastFrom;
    let primary = area || x;
    first.value = primary;
    second.value = primary === x ? y : x;
    function sync() {
      if (first.value === second.value) second.value = primary;
      primary = first.value;
      series = months.map(({ m, cats }) => ({
        m, score: cats.find(cat => cat.key === primary).score, other: cats.find(cat => cat.key === second.value).score,
      }));
      for (const option of second.options) option.disabled = option.value === primary;
      question = `${first.selectedOptions[0].text}과 ${second.selectedOptions[0].text}이 함께 좋은 달은?`;
    }
    function show(selected) {
      const now = todayKST();
      const from = year === now.y ? now.m : 1;
      const match = pairedMonth(months, primary, second.value, from);
      if (!match || bundleYear(now) !== year) {
        back.hidden = true;
        result.textContent = '운세책 연도가 바뀌었어요. 새로고침 후 다시 확인해 주세요.';
        return;
      }
      const month = selected || match.month;
      const [left, right] = match.pair.map(field => months[month-1].cats.find(cat => cat.key === field.key));
      const best = month === match.month;
      const [headline, note] = best ? explanation(match, months) :
        [`추천한 ${match.month}월과 비교하면`, compareSelected(month, [left, right], match)];
      const tip = best && picks.find(([a,b]) => (a === primary && b === second.value) || (b === primary && a === second.value))?.[2];
      paint(month, series, year+'년 두 분야 비교', match);
      back.hidden = best;
      back.textContent = `추천 ${match.month}월로 돌아가기`;
      scores[0].textContent = left.score+'점';
      scores[1].textContent = right.score+'점';
      if (header) header.textContent = `${year}년 두 분야 추천 월은 ${match.month}월`;
      // 드래그할 때마다 링크와 노출 관찰자를 다시 만들지 않는다.
      const owned = inLibrary(year);
      if (!selected || lastOwner !== owned || lastFrom !== from || !result.firstElementChild) {
        lastOwner = owned;
        lastFrom = from;
        const links = bookLinks(year, stage, owned);
        result.innerHTML = `<h3></h3><p></p>
          <details class="pair-rule"><summary>추천 기준</summary>
            <p>양력 ${from}~12월 중 두 점수의 낮은 쪽이 가장 높은 달을 골랐어요. 같으면 나머지 점수가 높은 달, 두 점수 모두 같으면 앞선 달을 먼저 보여 드려요.</p>
          </details>
          ${links ? '<div class="month-pair-links">'+links+'</div>' : ''}`;
        for (const link of result.querySelectorAll('a[href^="/shop/bundle/"]')) rememberBookArea(link, () => primary, year);
        initCommerceLists();
      }
      result.querySelector('h3').innerHTML = headline;
      result.querySelector('p').innerHTML = note + (tip ? ' ' + esc(tip) : '');
      const sample = result.querySelector('[data-compare]');
      if (sample) {
        sample.setAttribute('aria-label', `${month}월 ${left.name} 무료 견본`);
        sample.textContent = `${month}월 무료 견본 →`;
      }
      if (!revealed && !popupPreview(location.search)) {
        revealed = track('month_pair_reveal', { tool: panel.closest('[data-tool]')?.dataset.tool });
      }
      if (!selected && (strip.getBoundingClientRect().top < 62 ||
          result.querySelector('h3').getBoundingClientRect().bottom > window.innerHeight - 85)) {
        strip.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    }
    sync();
    summary.textContent = question;
    const gesture = document.createElement('small');
    gesture.className = 'pair-gesture';
    gesture.textContent = '좌우로 밀어 다른 달 보기';
    gesture.setAttribute('aria-hidden', 'true');
    strip.append(panel, back, gesture);
    panel.addEventListener('toggle', () => {
      if (!panel.isConnected) return;
      if (panel.open) {
        summary.textContent = '비교 닫기';
        previousMonth = Number(strip.querySelector('[data-month][aria-pressed=true]').dataset.month);
        reading.replaceWith(result);
        show();
      } else if (result.isConnected) {
        summary.textContent = question;
        back.hidden = true;
        result.replaceWith(reading);
        if (header) header.textContent = originalTitle;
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
