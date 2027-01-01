import { editionIds, isEdition } from '../content/editions.js';
import { bundleId, fortuneProduct, purchasePrice, EDITION_EXTRA } from '../domain/fortune-products.js';
import { bundleYear } from '../domain/book-edition.js';
import { publicSamplePassages, sampleBirths } from './product-samples.js';
import { ageQuestion, editionSheets, editionSampleLabel } from './questions.js';
import { productPath } from './product-path.js';
import { uiIcon } from './icons.js';
import { esc } from './util.js';

import { stories, cover } from './reading-presentation.js';

function excerpt(id, today) {
  if (isEdition(id)) {
    const [flow, note] = editionSheets(id, today);
    return `<small>${editionSampleLabel}</small><section class="print-flow">${flow[1]}</section>
      ${note[1]}${ageQuestion(id)}`;
  }
  const product = id === 'bundle' ? 'annual' : id;
  const passage = publicSamplePassages(product, today)[0];
  const [title, body] = passage.sections[0];
  return `<small>가상 인물 예시 · ${esc(sampleBirths(product))}</small>
    <section class="print-flow"><h3>${esc(passage.title)}</h3><p>${esc(passage.intro)}</p></section>
    <h3>${esc(title)}</h3><p>${esc(body)}</p>`;
}

function preview(p, today) {
  const story = stories[p.id];
  return `<dialog id="sample-${p.id}" class="print-preview" aria-labelledby="sample-title-${p.id}">
    <header><h2 id="sample-title-${p.id}">${p.name} 미리보기</h2>
      <button type="button" data-close-dialog autofocus aria-label="견본 닫기">×</button></header>
    <div class="print-page">${excerpt(p.id, today)}</div>
    <footer data-commerce-list="shop_catalog" data-commerce-item="${p.id}">
      <a data-commerce-select href="${productPath(p.id, true)}#report-start">${story.action || '내 생일로 미리보기'} <span aria-hidden="true">↗</span></a></footer>
  </dialog>`;
}

function poster(p, year) {
  const { id, price, name } = p;
  const story = stories[id];
  const badge = story.badge || '24개월';
  return `<article id="read-${id}" class="reading-print" data-cover="${id}" data-commerce-list="shop_catalog" data-commerce-item="${id}" tabindex="-1" aria-labelledby="read-title-${id}">
    <div class="print-art">${cover(p, year)}<span class="print-stamp">${badge}</span></div>
    <div class="print-copy">
      <div class="print-label"><strong>${id === 'bundle' ? year + '년 ' : ''}${name}</strong><span>한 번 결제 · PDF 소장</span></div>
      <h2 id="read-title-${id}">${story.headline.map(esc).join('<br>')}</h2>
      <p>${esc(story.copy)}</p>
      <div class="print-cta">
        <button type="button" aria-haspopup="dialog" data-dialog="sample-${id}" aria-controls="sample-${id}" aria-label="${name} · ${esc(story.sample)} 미리 읽기">
          ${uiIcon('book')}<span>${esc(story.sample)} <b>미리 읽기</b></span><i aria-hidden="true">+</i>
        </button>
        <a data-commerce-select href="${productPath(id, true)}" aria-label="${name} · ${story.action || '내 생일로 보기'} ${price}원"><span>${story.action || '내 생일로 보기'}</span><strong>${price}원 <span aria-hidden="true">↗</span></strong></a>
      </div>
    </div>
  </article>`;
}

function shoppingPaths(year) {
  const book = fortuneProduct('bundle'), pair = fortuneProduct('compatibility');
  const editions = editionIds.map(fortuneProduct);
  const two = purchasePrice(book, 2).total.toLocaleString('ko-KR');
  const choice = (product, label, slot, hash = '') => `
    <div data-commerce-list="shop_catalog" data-commerce-item="${product.id}">
      <a href="${productPath(product.id, true)}${hash}" data-commerce-select data-ga-cta="${slot}">${label}</a>
    </div>`;
  return `<nav class="catalog-paths" aria-label="원하는 풀이 고르기">
    ${choice(book, `<b>한 해 전체</b><strong>${book.price}원</strong><small>${year} 운세책 ↗</small>`, 'catalog_book')}
    <details class="catalog-topics">
      <summary><b>한 가지 고민</b><strong>${editions[0].price}원</strong><small>강화판 고르기</small></summary>
      <div>${editions.map(p => choice(p, `<b>${esc(p.name.replace(' 강화판', ''))}</b> ${p.price}원 ↗`, 'catalog_topic')).join('')}</div>
    </details>
    ${choice(pair, `<b>둘의 궁합</b><strong>총 ${pair.price}원</strong><small>두 사람 사주 ↗</small>`, 'catalog_match')}
  </nav>
  <details class="catalog-two">
    <summary>궁합과 가족 운세책은 어떻게 다른가요?</summary>
    <p>가족 운세책은 결제 후 구매자가 한 사람씩 등록해요. 두 권 모두 구매한 브라우저의 보관함에 남아요. 각자 읽으려면 PDF를 따로 전해 주세요.</p>
    <div>
      ${choice(pair, `<b>둘의 관계를 함께 읽기</b>궁합 PDF 한 건<strong>두 사람 합계 ${pair.price}원 ↗</strong>`, 'compare_match')}
      ${choice(book, `<b>각자 한 권씩 받기</b>개인별 운세책 PDF<strong>두 권 합계 ${two}원 ↗</strong>`, 'compare_family', '#family')}
    </div>
  </details>`;
}

export const questionProducts = ['bundle', ...editionIds, 'compatibility'].map(fortuneProduct);

export function questionCatalog(today) {
  const year = bundleYear(today);
  const products = questionProducts;
  const single = fortuneProduct(editionIds[0]).price;
  const pairPrice = fortuneProduct(bundleId([editionIds[0]])).price.toLocaleString('ko-KR');
  return `<div class="reading-store">
    <header class="question-intro">
      <h1>유료 운세</h1>
      <a href="/shop/orders/">${uiIcon('book')}구매 보관함</a>
      <details class="print-prices">
        <summary>운세책에 강화판을 더할 때 가격 보기</summary>
        <p>강화판 단품 ${single}원 <span>운세책에 추가하면 <b>권당 +${EDITION_EXTRA}원</b></span></p>
        <p>운세책 ${products[0].price}원 + 강화판 1권 <strong>총 ${pairPrice}원</strong></p>
        <small>한 사람의 운세책에만 추가할 수 있어요. 궁합은 별도예요.</small>
      </details>
    </header>
    ${shoppingPaths(year)}
    <nav class="print-index" aria-label="상품 바로가기">
      <button type="button" hidden aria-label="이전 상품 보기" aria-controls="print-topics">‹</button>
      <div id="print-topics">
        ${products.map(p => `<a href="#read-${p.id}">${p.id === 'bundle' ? '운세책' : p.name.replace(' 강화판','')}</a>`).join('')}
      </div>
      <button type="button" hidden aria-label="다음 상품 보기" aria-controls="print-topics">›</button>
    </nav>
    <div class="question-list">${products.map(p => poster(p, year)).join('')}</div>
    ${products.map(p => preview(p,today)).join('')}
    <div class="question-foot"><a href="/today/">오늘의 운세 무료로 보기 ↗</a><a href="#main">맨 위로 ↑</a></div>
  </div>`;
}
