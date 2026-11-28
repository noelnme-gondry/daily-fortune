import { entryQuestions } from '../domain/product-entry.js';
import { createFortuneReport } from '../server/fortune-report.js';
import { passageBody } from '../server/reading-passages.js';
import { isoDate } from '../engine/index.js';
import { esc } from './util.js';

const example = { name: '가상 인물', calendar: 'solar', gender: 'M', y: 1990, m: 5, d: 17, time: '14:30' };
const partner = { name: '가상 상대', calendar: 'solar', gender: 'F', y: 1994, m: 9, d: 12, time: '10:00' };
const sampleIds = {
  bundle: { annual: Object.keys(entryQuestions).map(key => 'annual-' + key), tojeong: ['tojeong-1'], lifetime: ['lifetime-cycle'] },
  compatibility: { compatibility: ['compatibility-overview', 'compatibility-talk', 'compatibility-love'] },
};
// 요청자 정보는 받지 않는다. 한국 날짜가 바뀌면 고정 가상 사례를 새 기준일로 만든다.
let cachedDate;
const excerpts = new Map();
function examplesFor(id, today) {
  const date = isoDate(today);
  if (cachedDate !== date) { excerpts.clear(); cachedDate = date; }
  if (!excerpts.has(id)) {
    const passages = [];
    for (const [productId, selected] of Object.entries(sampleIds[id])) {
      const people = productId === 'compatibility' ? [example, partner] : [example];
      const report = createFortuneReport({ productId, targetYear: today.y + 1, people, privacyConsent: true }, today);
      for (const key of selected) passages.push(report.passages.find(p => p.id === key));
    }
    excerpts.set(id, passages);
  }
  return excerpts.get(id);
}

export function productSamples(product, today) {
  const entries = examplesFor(product.id, today);
  const title = product.people === 2 ? '가상 두 사람의 궁합 예시' : '가상 인물의 운세 예시';
  const buy = product.people === 2 ? '두 사람 궁합 구매하기' : '내 운세 3종 구매하기';
  const subjects = product.people === 2 ? [example, partner] : [example];
  const inputs = subjects.map(p => `양력 ${p.y}년 ${p.m}월 ${p.d}일 ${p.time}`).join(' / ');
  return `<section class="shop-samples" aria-label="구매와 예시">
    <div class="shop-price sample-purchase-bar"><a class="btn" data-start-purchase href="#report-start">${buy} · ${product.price}원</a><small class="sample-terms">단건 결제 · 파일 포함</small><span class="sample-mode-label">가상 인물 예시 열람 중</span></div>
    <details class="sample-disclosure" data-product-samples><summary>${title} 읽기</summary>
      <div class="sample-book"><p class="sample-caption">구매 전 예시 · ${product.people === 2 ? '가상 인물 두 사람' : '가상 인물 한 사람'}의 출생 정보로 계산한 발췌입니다.</p><p class="sample-birth">예시 생년월일 · ${inputs}</p>
      <label class="sample-picker">읽을 예시 <select class="input" data-sample-choice>${entries.map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join('')}</select></label>
      ${entries.map((p, i) => `<article data-sample-passage="${p.id}"${i ? ' hidden' : ''}><h2>${esc(p.title)}</h2>${passageBody(p)}</article>`).join('')}
      <button type="button" class="sbtn" data-close-sample aria-label="운세 예시 닫기">닫기</button></div>
    </details></section>`;
}
