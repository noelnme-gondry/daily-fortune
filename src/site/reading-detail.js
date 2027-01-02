import { editions } from '../content/editions.js';
import { bundleId, EDITION_EXTRA, fortuneProduct } from '../domain/fortune-products.js';
import { bookPromotion } from './book-promotion.js';
import { stories, portrait, cover } from './reading-presentation.js';
import { ageQuestion, questionSamples } from './questions.js';
import { bookContents, compatibilitySamples } from './product-samples.js';
import { chapterList } from './myod-shop.js';
import { uiIcon } from './icons.js';
import { esc } from './util.js';

function photo(id) {
  return `<img class="rd-photo" src="/myod/${portrait(id)}.webp" alt="" width="78" height="78">`;
}

export function orderHeader(p, review = false) {
  const compare = !review && editions[p.id];
  return `<div class="rd-step">
    ${photo(p.id)}
    <div><b>${esc(p.name)}</b>
      ${compare ? `<small>${p.id === 'career' ? '두 절기' : '두 달'} 무료 비교</small>` : ''}
      <ol aria-label="${compare ? '비교 단계' : '주문 단계'}">
        <li${review ? '' : ' aria-current="step"'}>출생 정보</li>
        <li${review ? ' aria-current="step"' : ''}>${compare ? '점수 비교' : '주문 확인'}</li>
      </ol>
    </div>
  </div>`;
}

export function receipt(p) {
  return `<div class="rd-receipt">
    ${photo(p.id)}
    <div><b data-order-name>${esc(p.name)}</b><span data-selected-books hidden></span><span>1회 결제 · 웹 열람과 PDF</span></div>
    <strong data-order-price aria-live="polite" aria-atomic="true">${p.price}원</strong>
  </div>`;
}

export function readingDetail(p, ctx, checkout) {
  const {id, name, price} = p;
  const book = id === 'bundle';
  const guide = editions[id];
  const withBook = guide && fortuneProduct(bundleId([id]));
  const { title, year } = bookPromotion(ctx.today);
  const story = stories[id];
  const headline = book ? title : guide?.title || story.headline.join(' ');
  const promise = story.detail ?? story.copy;
  const unit = book ? '한 사람' : guide ? '24개월' : '두 사람 합계';
  const action = guide ? '내 생일로 무료 미리보기' : book ? '내 운세책 주문하기' : '두 사람 생일 넣기';
  const sample = book ? bookContents(p, ctx.today) : guide ? questionSamples(p, ctx.today) : compatibilitySamples(ctx.today);
  return `<div class="rd-page" data-cover="${id}" data-fortune-product="${id}" data-start="${ctx.todayISO}"${book ? ` data-reading-year="${year}"` : ''}>
    <nav class="rd-nav" aria-label="운세 구매 메뉴">
      <a href="/shop/#read-${id}"><span aria-hidden="true">←</span> 유료 운세 전체 보기</a>
      <a href="/shop/orders/">${uiIcon('book')} 구매 보관함</a>
    </nav>
    <header class="rd-hero">
      <div class="print-art">${cover(p, year, false)}</div>
      <div class="rd-intro">
        <div class="print-label"><strong>${esc(name)}</strong> <span${book ? ' data-book-price' : ''}>${unit} ${price}원 · 1회 결제 · PDF</span></div>
        <h1${guide ? ' data-question-title' : ''}>${esc(headline)}</h1>
        <p>${esc(promise)} ${guide ? ageQuestion(id) : ''}</p>
        <div class="rd-actions">
          <a data-head-purchase href="#report-start">${action}<span aria-hidden="true">↓</span></a>
          <a ${book ? 'class="open-edition" href="#book-contents"' : 'href="#reading-sample"'}>무료 견본</a>
        </div>
      </div>
    </header>
    <div class="rd-columns">
      <div class="rd-sample" id="reading-sample" tabindex="-1">
        ${book ? '' : `<h2>${guide ? '책 속 미리보기' : '두 사람의 궁합 미리보기'}</h2>`}
        ${sample}
        ${id === 'compatibility' ? `<section class="m-catalog-card m-compatibility"><h2>궁합 목차</h2>${chapterList(p)}</section>` : ''}
        ${guide ? `<a class="rd-extra" href="/shop/bundle/?extra=${id}#report-start">${photo('bundle')}<span>운세책과 함께 사면<b>${esc(name)} +${EDITION_EXTRA}원</b>운세책 ${fortuneProduct('bundle').price.toLocaleString('ko-KR')}원 · 두 권 합계 ${withBook.price.toLocaleString('ko-KR')}원</span><span aria-hidden="true">↗</span></a>` : ''}
      </div>
      <div class="rd-check">${checkout}
        <p class="q-fine">결제한 풀이는 이 브라우저의 <a href="/shop/orders/">구매 보관함</a>에서 다시 열 수 있어요. 쿠키를 지우기 전에 PDF를 받아 두세요.</p>
      </div>
    </div>
  </div>`;
}
