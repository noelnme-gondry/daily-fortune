import { bundleYear } from '../domain/book-edition.js';
import { chapterQuestions } from './myod-shop.js';
import { entryQuestions } from '../domain/product-entry.js';
import { createFortuneReport } from '../server/fortune-report.js';
import { passageBody } from '../server/reading-passages.js';
import { annualPassages } from '../server/reading-passages.js';
import { buildChart, year, yearMonths, isoDate } from '../engine/index.js';
import T from '../content/text.js';
import { esc } from './util.js';

const example = { name: '가상 인물', calendar: 'solar', gender: 'M', y: 1990, m: 5, d: 17, time: '14:30' };
const partner = { name: '가상 상대', calendar: 'solar', gender: 'F', y: 1994, m: 9, d: 12, time: '10:00' };
const sampleIds = {
  annual: Object.keys(entryQuestions).map(key => 'annual-' + key),
  tojeong: ['tojeong-1'],
  lifetime: ['lifetime-cycle'],
  compatibility: ['compatibility-overview', 'compatibility-talk', 'compatibility-love'],
};
// 요청자 정보는 받지 않는다. 한국 날짜가 바뀌면 고정 가상 사례를 새 기준일로 만든다.
let cachedDate;
const excerpts = new Map();
export function publicSamplePassages(id, today) {
  const date = isoDate(today);
  if (cachedDate !== date) { excerpts.clear(); cachedDate = date; }
  if (!excerpts.has(id)) {
    const people = id === 'compatibility' ? [example, partner] : [example];
    const targetYear = bundleYear(today);
    let passages;
    if (id === 'annual') {
      const chart = buildChart(example);
      passages = annualPassages(year(chart, targetYear), yearMonths(chart, targetYear, { areaReadings: true }));
    } else {
      passages = createFortuneReport({ productId: id, targetYear, people, privacyConsent: true }, today).passages;
    }
    excerpts.set(id, sampleIds[id].map(key => passages.find(p => p.id === key)));
  }
  return excerpts.get(id);
}

const sampleBirth = p => `양력 ${p.y}년 ${p.m}월 ${p.d}일 ${p.time}`;

function bookAnnualCareer(p, year) {
  const [, low] = p.sections;
  // 모바일 시안의 문장은 2027년 가상 인물 풀이의 요약이다. 다른 판은 계산된 원문을 쓴다.
  if (year !== 2027 || p.preview.heading !== '9월 · 76점' || !low?.[0].startsWith('6월 · 44점 ')) {
    return `<h3>${esc(p.title)}</h3>${passageBody(p)}`;
  }
  return `<h3>일이 풀리는 달과 일정에 여유를 둘 달</h3>
    <div class="book-month-reading"><h4>${esc(p.preview.heading)} <small>가장 높은 달</small></h4><p>일에서 좋은 평가를 받기 쉬운 달이에요. 중요한 발표나 협상 일정을 이달에 잡아보세요.</p></div>
    <div class="book-month-reading"><h4>${esc(low[0].replace(' (가장 낮은 달)', ''))} <small>가장 낮은 달</small></h4><p>일이 더디게 풀릴 수 있어요. 자료를 보내기 전에 숫자와 날짜를 한 번 더 확인해 보세요.</p></div>
    <details class="book-sample-context"><summary>풀이 근거와 월별 흐름 보기</summary>${passageBody(p)}</details>`;
}

export function bookContents(product, today) {
  const year = bundleYear(today);
  const annual = publicSamplePassages('annual', today);
  const [life] = publicSamplePassages('lifetime', today);
  const [tojeong] = publicSamplePassages('tojeong', today);
  const choices = {
    nature: ['nature-overview', '성격과 일·관계의 성향'],
    life: [life.id, '10년 단위로 보는 대운'],
    year: ['annual-career', '일곱 분야의 월별 점수와 풀이'],
    tojeong: [tojeong.id, '고른 해의 음력 열두 달'],
  };
  const chapterButtons = product.chapters.map(chapter => {
    const [sample, description] = choices[chapter.id];
    return `<button type="button" data-book-chapter="${chapter.id}" data-book-default="${sample}" aria-controls="book-samples" aria-expanded="false"><strong>${chapter.id === 'year' ? `${year}년 운세` : esc(chapter.title)}</strong><span data-myod-question="${chapter.id === 'year' ? description : esc(chapterQuestions[chapter.id])}">${description}</span></button>`;
  }).join('');
  const article = (chapter, key, body) => `<article data-book-panel="${chapter}" data-sample-passage="${key}" hidden>${body}</article>`;
  const panel = (chapter, p) => article(chapter, p.id, `<p class="sample-caption">가상 인물의 운세책 예시</p><h3>${esc(p.title)}</h3>${passageBody(p)}`);
  const fields = annual.map(p => {
    const field = T.catName[p.id.slice('annual-'.length)];
    return `<button type="button" class="sbtn" data-book-field="${p.id}" aria-controls="book-samples" aria-pressed="false">${field}</button>`;
  }).join('');
  return `<section class="book-contents" id="book-contents" data-book-contents aria-labelledby="book-contents-title">
    <h2 id="book-contents-title">내 운세책 목차</h2>
    <p class="book-contents-guide">목차를 눌러 내용을 미리 보세요.</p>
    <div class="book-chapters" data-book-chapters inert>${chapterButtons}</div>
    <div class="book-samples" id="book-samples" data-book-samples aria-live="polite" hidden>
      ${article('nature', 'nature-overview', '<h3>사주에서 읽는 성격과 일하는 방식</h3><p>사주 원국과 오행을 살펴보고, 타고난 성향이 일과 적성, 재물, 연애와 관계에서 어떻게 드러나는지 읽어요.</p>')}
      ${panel('life', life)}
      ${annual.map(p => article('year', p.id, `<p class="sample-caption">가상 인물의 운세책 예시</p><p class="book-sample-type">${year}년 ${T.catName[p.id.slice('annual-'.length)]}</p>${p.id === 'annual-career' ? bookAnnualCareer(p, year) : `<h3>${esc(p.title)}</h3>${passageBody(p)}`}`)).join('')}
      ${panel('tojeong', tojeong)}
      <div class="book-fields" role="group" aria-label="다른 분야의 운세 예시" data-book-fields hidden>${fields}</div>
    </div>
    <a class="btn book-buy" data-start-purchase href="#report-start">주문서 작성하기 · ${product.price}원</a>
    <details class="book-full-example"><summary>가상 인물의 운세책 전체 보기</summary>
      <figure class="book-preview"><figcaption><span>${sampleBirth(example)}로 계산한 가상 인물의 운세책입니다.</span><a href="/api/commerce/sample/book/" target="_blank" rel="noopener">새 창에서 크게 보기</a></figcaption><iframe src="/api/commerce/sample/book/" title="가상 인물의 운세책 미리보기" loading="lazy" sandbox="" referrerpolicy="no-referrer"></iframe></figure>
    </details>
  </section>`;
}

export function compatibilitySamples(today) {
  const entries = publicSamplePassages('compatibility', today);
  const inputs = [example, partner].map(sampleBirth).join(' / ');
  return `<section class="shop-samples" aria-label="구매와 예시">
    <div class="sample-purchase-bar"><a class="btn" data-start-purchase href="#report-start">두 사람 궁합 구매하기</a><span class="sample-mode-label">가상 인물 예시 열람 중</span></div>
    <details class="sample-disclosure" data-product-samples><summary>가상 두 사람의 궁합 예시 읽기</summary>
      <div class="sample-book"><p class="sample-caption">구매 전 예시 · 가상 인물 두 사람의 출생 정보로 계산한 발췌입니다.</p><p class="sample-birth">예시 생년월일 · ${inputs}</p>
      <label class="sample-picker">읽을 예시 <select class="input" data-sample-choice>${entries.map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join('')}</select></label>
      ${entries.map((p, i) => `<article data-sample-passage="${p.id}"${i ? ' hidden' : ''}><h2>${esc(p.title)}</h2>${passageBody(p)}</article>`).join('')}
      <button type="button" class="sbtn" data-close-sample aria-label="운세 예시 닫기">닫기</button></div>
    </details></section>`;
}
