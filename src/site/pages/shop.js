import { BOOK_BIRTH_HINT, bundleYear, tojeongBookYears } from '../../domain/book-edition.js';
import { bookPromotion } from '../book-promotion.js';
import { BUNDLE_DISCOUNT_FROM, BUNDLE_DISCOUNT_PERCENT, BUNDLE_MAX_QUANTITY, FORTUNE_PRODUCTS, EDITION_EXTRA, fortuneProduct, productEdition, purchasePrice } from '../../domain/fortune-products.js';
import { personFields } from '../birth-form.js';
import { defaultTojeongYear } from '../../domain/tojeong.js';
import { esc } from '../util.js';
import { isEnglish } from '../../i18n/runtime.js';
import { bookContents, compatibilitySamples } from '../product-samples.js';
import { catalogTemplate, chapterList } from '../myod-shop.js';
import { editionIds, isEdition } from '../../content/editions.js';
import { questionCatalog } from '../reading-catalog.js';
import { editionOptions } from '../questions.js';
import { orderHeader, receipt, readingDetail } from '../reading-detail.js';
import { productPath } from '../product-path.js';
import { portrait, stories } from '../reading-presentation.js';
import { purchasePrivacy } from '../purchase-privacy.js';


function contentsBoard(product, compact = false) {
  return `<div class="reading-contents${product.id === 'bundle' ? ' is-bundle' : ''}${compact ? ' is-compact' : ''}" aria-label="${product.name} 제공 내용">${product.chapters.map(c => `<div class="reading-contents-cell${c.id === 'closing' ? ' reading-contents-closing' : ''}"><strong>${c.title}</strong>${compact ? '' : `<span>${c.detail}</span>`}</div>`).join('')}<div class="reading-contents-file"><span>${product.id === 'bundle' ? '표지와 목차가 있는 한 권' : '전체 상세 풀이'}</span><span>PDF 파일</span></div></div>`;
}
function productPortrait(id) {
  return `<img src="/myod/${portrait(id)}.webp" alt="" width="68" height="68">`;
}

function twoBookPrice() {
  return purchasePrice(fortuneProduct('bundle'), 2).total.toLocaleString('ko-KR');
}
function twoPersonGuide() {
  return `<details class="catalog-two"><summary>Which report covers two people?</summary>
    <p>One compatibility report covers both people for KRW ${fortuneProduct('compatibility').price}. Two separate personal books cost KRW ${twoBookPrice()} in total. For separate books, the buyer registers each person after payment. Both PDFs stay in the buyer’s browser library.</p>
  </details>`;
}

function englishShop(path, title, product, year, tojeongYears) {
  if (product?.id === 'compatibility') {
    const description = `A one-time purchase of KRW ${product.price} covers both people and includes a detailed compatibility reading and a downloadable PDF in Korean.`;
    return { path, title, description, section: '/shop/', noAds: true, crumbs: [['Fortune reports', '/shop/'], [title, path]],
      body: `<section class="shop-guide" id="report-start" data-sale-product="${product.id}">
        <h1>Compatibility for two people</h1><p class="lead">${description}</p>
        <p>Compare personality, affection, communication, money and family life using both birth dates and any known birth times.</p>
        <p><a class="btn" data-set-language="ko" href="${path}">Continue in Korean</a></p>
        <p><a href="/compatibility/#public-example">View a free example in English</a></p>
        <p>Checkout is in Korean. NICEPAY handles the payment. There is no subscription or automatic renewal.</p>
        <p>Purchased reports are linked to this browser. Download the PDF before clearing cookies or changing devices.</p>
      </section>` };
  }
  const bookPrice = fortuneProduct('bundle').price;
  return { path, title, description: `${title}: Korean fortune reports at KRW ${bookPrice} each, including a detailed reading and a PDF download.`, section: '/shop/', noAds: true, crumbs: [['Fortune reports', '/shop/'], ...(path === '/shop/' ? [] : [[title, path]])], body: `<section class="shop-guide" id="report-start"${product ? ` data-sale-product="${product.id}"` : ''}${year ? ` data-reading-year="${year}" data-tojeong-years="${tojeongYears.join(',')}"` : ''}>
      <h1>${title}</h1>
      <p class="lead">Fortune products are currently provided in Korean. Each reading includes a PDF download.</p>
      <dl class="report-options">
        <div><dt>One book · KRW ${bookPrice}</dt><dd>A personal book with a cover and contents, your natal chart, ten-year life cycles, an annual reading and Tojeong.</dd></div>
        <div><dt>Books for a group</dt><dd>Choose the number of people at checkout. Orders of ${BUNDLE_DISCOUNT_FROM} or more receive ${BUNDLE_DISCOUNT_PERCENT}% off the entire order.</dd></div>
        <div><dt>Compatibility · KRW ${fortuneProduct('compatibility').price}</dt><dd>A separate reading for two people.</dd></div>
      </dl>
      ${twoPersonGuide()}
      <p><a class="btn" data-set-language="ko" href="${path}"${year ? ' inert data-wait-language' : ''}>Continue in Korean</a></p>
      <p>Payments are handled by NICEPAY. There is no subscription or automatic renewal.</p>
      <p>Purchased reports are linked to this browser. Save a copy before clearing cookies or changing devices.</p>
    </section>` };
}

export function productCards(ctx, listId = 'home_reports') {
  const year = bundleYear(ctx.today);
  const products = FORTUNE_PRODUCTS.map(product => productEdition(product, year));
  if (isEnglish()) return `<div class="fortune-products">${products.map(p => `<article class="fortune-product" data-commerce-list="${listId}" data-commerce-item="${p.id}"><h3>${p.nameEn}</h3><p>Detailed Korean reading with a PDF download.</p><div class="fortune-product-bottom"><p><strong>KRW ${p.price}</strong><small>One-time payment</small></p><a class="btn" data-commerce-select href="${productPath(p.id, ctx.cfg.paidReadings, year)}">View report</a></div></article>`).join('')}</div>`;
  const promotion = bookPromotion(ctx.today);
  return `<div class="fortune-products">${products.map(p => `<article class="fortune-product" data-commerce-list="${listId}" data-commerce-item="${p.id}">${listId === 'shop_catalog' ? catalogTemplate(p, promotion) : ''}<h3>${esc(p.id === 'bundle' ? promotion.title : p.name)}</h3><p>${p.id === 'bundle' ? promotion.description : p.description}</p>${contentsBoard(p, true)}<div class="fortune-product-bottom"><p><strong>${p.price}<span>원</span></strong><small>1회 결제</small></p><a class="btn" data-commerce-select href="${productPath(p.id, ctx.cfg.paidReadings, year)}">${p.name} 선택</a></div></article>`).join('')}</div>`;
}
const shopNav = '<nav class="shop-nav" aria-label="운세 구매 메뉴"><a href="/shop/">프리미엄 운세</a><a href="/shop/orders/">구매 보관함</a></nav>';
const shell = (path, title, body, bottomNav = false, nav = shopNav) => ({ path, title, description: `${title}. 990원 한 번 결제로 표지와 목차가 있는 PDF 운세를 바로 받습니다.`, section: '/shop/', noAds: true, share: !['/shop/orders/', '/shop/result/'].includes(path), crumbs: [['프리미엄 운세', '/shop/'], ...(path === '/shop/' ? [] : [[title, path]])], body: `<div class="fortune-shop" lang="ko">${bottomNav ? body + nav : nav + body}</div>` });

export function shopPage(ctx) {
  if (isEnglish() && ctx.cfg.questions) return { ...englishShop('/shop/', 'Fortune readings'),
    description: 'Korean fortune readings, including seven 24-month guides, compatibility and the yearly book.',
    body: `<section class="report-directory"><h1>Fortune readings</h1><p>One-time purchase. Reports are in Korean.</p>
      ${twoPersonGuide()}
      <ul>${[...editionIds,'compatibility','bundle'].map(id => {
        const product = fortuneProduct(id);
        return `<li><a href="/en${productPath(id,true)}">${productPortrait(id)}<span>${esc(product.nameEn)}<b>KRW ${product.price}</b></span></a></li>`;
      }).join('')}</ul></section>` };
  if (isEnglish()) return englishShop('/shop/', 'Fortune bundle and compatibility');
  if (ctx.cfg.questions) return { ...shell('/shop/', '유료 운세', questionCatalog(ctx.today), false, ''), description: '일곱 가지 고민별 강화판부터 궁합과 한 해 운세까지. 단건 결제 전 견본을 무료로 읽어 보세요.' };
  return shell('/shop/', '프리미엄 운세', `<header class="shop-hero"><h1>프리미엄 운세</h1><div><p class="lead">내 사주와 평생의 흐름을 운세책 한 권으로 받거나, 두 사람의 궁합을 따로 볼 수 있어요.</p><p class="shop-promise">각 990원 · 한 번 결제 · PDF로 받기</p></div></header>${productCards(ctx, 'shop_catalog')}<section class="shop-guide"><h2>구매는 이렇게 이어져요</h2><ol><li>상품을 고르고 출생 정보를 입력해요. 무료 미리보기도 볼 수 있어요.</li><li>구매 수량과 총액을 확인하고 나이스페이에서 결제해요.</li><li>상세 풀이를 읽고 PDF로 받아요.</li></ol><p>여러 사람의 운세책은 인원수만큼 먼저 결제하고, 결제 후 한 사람씩 입력하거나 엑셀 명단을 올려 사람마다 PDF로 받을 수 있어요.</p><p>구독이나 자동 갱신은 없습니다. 운세책 한 권은 한 사람의 타고난 나·인생 흐름·연간 운세·토정비결을 모두 담습니다. 궁합 한 건은 두 사람 합계 ${fortuneProduct('compatibility').price}원입니다. 각자 운세책 한 권씩 사면 두 권 합계 ${twoBookPrice()}원이고, 두 권 모두 구매한 브라우저의 보관함에 남습니다.</p><p>구매한 풀이는 PDF 파일로 받습니다. 여러 사람을 구매했다면 사람별 PDF와 전체 ZIP 파일로 받을 수 있습니다.</p></section>`);
}
export function productPage(id, ctx, year) {
  const p = productEdition(fortuneProduct(id), year);
  const bundle = id === 'bundle';
  const question = isEdition(id);
  const annualYear = bundleYear(ctx.today);
  const tojeongYear = year ?? defaultTojeongYear(ctx.today);
  const pagePath = `/shop/${id}/`;
  if (isEnglish() && question) {
    const detail = stories[id].detailEn;
    const text = p.nameEn + ' · ' + detail;
    return { ...englishShop(pagePath, p.nameEn, p), description: text,
      body: `<section class="shop-guide" data-sale-product="${id}"><h1 class="report-topic">${productPortrait(id)}${esc(p.nameEn)}</h1><p>${esc(detail)}</p><p>24-month reading and PDF in Korean · KRW ${p.price} once. The sample is free.</p><a class="btn" data-set-language="ko" href="${pagePath}">Continue in Korean</a></section>` };
  }
  if (isEnglish()) return englishShop(pagePath, bundle ? `${p.nameEn} · ${annualYear}` : p.nameEn, p, bundle ? annualYear : null, tojeongBookYears(ctx.today));
  const yearField = bundle ? `<details class="order-group" data-year-options><summary>토정비결 볼 해 · <span data-year-label>${tojeongYear}년</span></summary><div class="field"><label for="purchase-year">토정비결을 볼 해</label><select class="input" id="purchase-year">${tojeongBookYears(ctx.today).map(y => `<option value="${y}"${y === tojeongYear ? ' selected' : ''}>${y}년</option>`).join('')}</select></div><p class="hint">토정비결은 고른 해의 음력 열두 달을 풀이하고, 3부 연간 운세는 ${annualYear}년을 봅니다.</p></details>` : '';
  const quantityField = bundle ? `<div class="field"><label for="purchase-quantity">구매 수량 (명)</label>
    <div class="purchase-quantity"><button type="button" class="sbtn" data-quantity-decrease aria-label="수량 줄이기" disabled>−</button><input class="input" type="number" id="purchase-quantity" min="1" max="${BUNDLE_MAX_QUANTITY}" step="1" value="1" autocomplete="off" inputmode="numeric" aria-describedby="purchase-discount purchase-quantity-total"><button type="button" class="sbtn" data-quantity-increase aria-label="수량 늘리기">+</button></div>
    <p class="hint" id="purchase-discount">2명 이상은 먼저 결제하고, 결제 후에 한 사람씩 입력하거나 명단 파일로 등록해요. ${BUNDLE_DISCOUNT_FROM}명 이상이면 전체 수량에 ${BUNDLE_DISCOUNT_PERCENT}% 할인이 적용됩니다.</p><strong data-quantity-price id="purchase-quantity-total" aria-live="polite">1명 × ${p.price}원 = ${p.price}원</strong>
    <button class="sbtn" type="button" data-family-quote>가족 2명 견적 보기 · ${(2 * p.price).toLocaleString('ko-KR')}원</button>
    <p class="quantity-saving" data-quantity-saving role="status" hidden></p></div>` : '';
  // 2명 이상: 대상 입력 없이 선택권을 결제한다. 결제 후 구매 보관함에서 사람을 등록한다.
  const privacyLink = '<a href="/privacy/#fortune-purchase" data-dialog="purchase-privacy" aria-controls="purchase-privacy" aria-haspopup="dialog">개인정보 처리 안내</a>';
  const termsLink = '<a href="/contact/#order-terms" target="_blank" rel="noopener" aria-label="취소·환불과 보관 안내 (새 탭)">취소·환불과 보관 안내</a>';
  const bulkCheckout = bundle ? `<div class="bundle-checkout" data-bundle-checkout hidden>
    <p data-bundle-credits-note>결제하면 선택권이 생겨요. 한 사람을 등록할 때마다 선택권이 1개씩 줄어듭니다.</p>
    <p class="hint">${esc(BOOK_BIRTH_HINT)}</p>
    <ul class="bundle-checkout-steps"><li>한 사람씩 출생 정보를 입력하면 바로 그 사람의 운세책이 열려요.</li><li>엑셀 명단 템플릿을 채워 올리면 사람마다 PDF를 만들어 한 번에 내려받아요.</li></ul>
    <div class="field purchase-method"><label for="bundle-method">결제수단</label><select class="input" id="bundle-method" disabled></select></div>
    <p class="hint">결제에 동의하면 주문을 보관합니다. 출생 정보는 결제 후 사람을 등록할 때 서버에서 처리합니다. 사용하지 않은 선택권은 구매 보관함에 남아 있습니다. ${privacyLink} · ${termsLink}</p>
  </div>` : '';
  const people = Array.from({ length: p.people }, (_, i) => {
    const slot = i ? 'b' : 'a';
    const label = p.people === 2 ? (i ? '상대' : '나') : '운세 볼 사람';
    return `<details open data-purchase-person="${slot}"><summary><strong>${label}</strong> <span data-person-caption></span></summary>
      ${personFields(slot, p.people === 2 ? label : null)}</details>`;
  }).join('');
  const checkout = `<div class="shop-purchase-grid" id="report-start" tabindex="-1"><section>
    ${ctx.cfg.questions ? `<form class="card box" data-purchase-reload method="get" action="#report-start">
      <p role="status">주문서를 준비하고 있어요. 입력란이 열리지 않으면 연결을 확인하고 다시 불러와 주세요.</p>
      <button class="sbtn" type="submit">주문서 다시 불러오기</button>
    </form>` : ''}
    <form class="pform card" id="purchase-form" novalidate inert${ctx.cfg.questions ? ' hidden' : ''}>
      ${ctx.cfg.questions ? orderHeader(p) : ''}
      <h2>누구의 운세를 볼까요?</h2>${quantityField}${people}${yearField}${bulkCheckout}
      ${bundle && ctx.cfg.questions ? `<p class="hint q-extra-note">다음 단계에서 강화판을 선택할 수 있어요. 한 권에 ${EDITION_EXTRA}원이 추가돼요.</p>` : ''}
      ${question ? '<p class="hint score-privacy">두 기간의 점수를 이 브라우저에서 무료로 비교해요.</p>' : ''}
      <button class="btn" type="submit" data-purchase-submit>${question ? '내 풀이 미리보기 · 무료' : p.price + '원 · 주문 내용 확인'}</button>
    </form>
    <section class="card box purchase-review" data-purchase-review hidden tabindex="-1" aria-labelledby="purchase-title">
      ${ctx.cfg.questions ? orderHeader(p, true) : ''}
      <h2 id="purchase-title">${p.name}</h2>
      ${bundle ? '<p class="book-delivery">결제 후 바로 읽을 수 있어요. PDF는 이 브라우저의 구매 보관함에서 다시 받으세요.</p>' : ''}
      <dl class="purchase-details" data-purchase-details></dl>
      ${id === 'compatibility' ? `<div class="review-edit">
        <p class="pair-match" id="pair-match" data-pair-match role="status" hidden>
          <b aria-hidden="true">!</b><span>두 사람의 정보가 같아요.<span class="pair-instruction"> 잘못 입력했다면 대상 수정을 눌러 주세요.</span></span>
        </p>` : ''}
      <button class="sbtn" type="button" data-purchase-edit>대상 수정</button>
      ${id === 'compatibility' ? '</div>' : ''}
      ${question ? '<div class="q-personal" data-question-preview></div>' : ''}
      ${bundle && ctx.cfg.questions ? editionOptions() : ''}
      ${ctx.cfg.questions ? receipt(p) : ''}
      <div class="field purchase-method"><label for="purchase-method">결제수단</label><select class="input" id="purchase-method" disabled></select></div>
      <p class="hint" id="purchase-consent">결제에 동의하면 위 대상의 출생 정보를 서버에서 처리하고 주문과 운세를 보관합니다.${bundle ? '' : ' 상세 풀이와 PDF 파일을 제공하는 1회 결제입니다.'} ${privacyLink}</p>
      <p class="pay-promise"><span>결제 후 바로 열람</span><span>정기결제 아님</span>${termsLink}</p>
      <div class="form-actions"><button class="btn" type="button" data-purchase-pay aria-describedby="purchase-consent" disabled>동의하고 ${p.price}원 결제하기</button></div>
      <details data-preview-options${question ? ' hidden' : ''}><summary>무료로 한 줄 미리보기</summary>
        <p class="hint">미리보기에도 출생 정보의 서버 처리가 필요합니다.</p>
        <button class="sbtn" type="button" data-preview-request>정보 처리에 동의하고 미리보기</button>
        <button class="sbtn" type="button" data-preview-stop hidden>기다리기 중단</button>
        <p class="hint" data-preview-progress role="status" hidden></p>
        <p class="purchase-preview" data-preview-summary aria-live="polite" hidden></p>
      </details>
    </section>
    ${purchasePrivacy(true)}
    <p role="status" class="purchase-status" data-purchase-status></p><p role="alert" id="purchase-issue" class="form-error" data-purchase-error hidden></p></section>`;
  const orderSummary = `<aside class="shop-order-summary card box"><h2>${bundle ? '운세책 이용 안내' : '이 상품에 담긴 이야기'}</h2>
    ${bundle ? '' : `<ul>${p.includes.map(s => `<li>${esc(s)}</li>`).join('')}</ul>`}
    <p><b>${p.price}원</b> / ${bundle ? '한 사람 · 4부 구성 운세책' : '두 사람 한 쌍'}</p>
    <p>결제하면 바로 PDF ${bundle ? '운세책을' : '궁합 풀이를'} 받습니다. 한 번 결제로 끝나고 구독은 없습니다.${bundle ? ' 상담 없이 계산과 풀이를 자동으로 만들기 때문에 이 가격에 드려요.' : ''}</p>
    <p class="hint">구매한 운세는 이 브라우저의 구매 보관함에 남습니다. 다른 기기에서 보려면 PDF를 받아 두세요.</p></aside>`;
  if (ctx.cfg.questions) {
    const title = bundle ? bookPromotion(ctx.today).title : p.name;
    const detail = readingDetail(p, ctx, checkout);
    const page = shell(pagePath, `${title} ${p.price}원`, detail, false, '');
    if (question) page.description = p.description + ` ${p.price}원 단건 결제로 웹과 PDF에서 읽어요.`;
    return page;
  }
  if (bundle) {
    const promotion = bookPromotion(ctx.today);
    return shell(pagePath, `${promotion.title} ${p.price}원`, `<div data-fortune-product="bundle" data-start="${ctx.todayISO}" data-reading-year="${annualYear}">
      <header class="book-product-head"><div><small class="myod-only m-edition">M.Y.O.D / ${annualYear}</small><div class="book-product-title"><h1>${esc(promotion.title)}</h1><p class="book-product-price">${p.price}원</p></div><p class="book-product-format">${promotion.description}</p></div><img src="/characters/384/book.webp" width="96" height="96" alt=""><span class="myod-only m-cover" data-edition="${annualYear}">${annualYear}</span><div class="book-head-actions"><a class="btn book-head-buy" data-head-purchase href="#report-start">${p.price}원에 받기</a><a class="open-edition" href="#book-contents" inert>펼쳐 보기</a></div></header>
      ${bookContents(p, ctx.today)}${checkout}${orderSummary}</div></div>`, true);
  }
  return shell(pagePath, `${p.name} ${p.price}원`, `<div data-fortune-product="${p.id}"><header class="shop-product-head"><div><h1>${p.name}</h1><p class="lead">두 사람의 사주를 성격·애정·소통·경제·가정의 다섯 분야에서 함께 읽어보세요.</p></div></header>
    ${checkout}${orderSummary}</div><div class="shop-more">${compatibilitySamples(ctx.today)}<template data-compatibility-chapters>${chapterList(p)}</template><details class="shop-contents"><summary>전체 풀이 목차 보기</summary>${contentsBoard(p)}</details></div></div>`);
}
export function ordersPage(ctx = {}) {
  if (isEnglish()) return {
    path: '/shop/orders/', section: '/shop/', noAds: true, share: false, title: 'Purchased reports',
    description: 'Find and download Korean reports purchased in this browser.',
    crumbs: [['Fortune reports', '/shop/'], ['Purchased reports', '/shop/orders/']],
    body: `<section class="shop-guide" id="report-start">
      <h1>Purchased reports</h1>
      <aside class="payment-check" data-payment-check role="alert" tabindex="-1" hidden>
        <strong>Check the payment before trying again.</strong>
        <p>Do not pay again for the same order. Open your orders in Korean and check the status first. If it is still unclear, <a href="/contact/#order-help">contact us</a> with the payment time and amount.</p>
      </aside>
      <p class="lead">Use the same device and browser you used to pay. Your reports and PDFs are in Korean.</p>
      <p><a class="btn" data-set-language="ko" href="/shop/orders/">Open my reports in Korean</a></p>
      <p><a href="/contact/#order-help">Order and payment help</a> · <a href="/privacy/#fortune-purchase">Purchase privacy</a></p>
      <aside class="card box">
        <h2>Can’t find a report?</h2>
        <p>If you switched devices, try your original browser. If you cleared its cookies, <a href="/contact/">contact us</a> with the payment time and amount.</p>
      </aside>
    </section>`,
  };
  return shell('/shop/orders/', '구매 보관함', `<header class="shop-product-head archive-head"><div><h1>구매 보관함</h1>
    <aside class="payment-check" data-payment-check role="alert" tabindex="-1" hidden>
      <strong>결제 상태를 먼저 확인해 주세요.</strong>
      <p>같은 주문으로 결제를 반복하지 마세요. 아래 목록에서 주문 상태를 확인하고, 내역이 없거나 확인이 어렵다면 결제 시각과 금액을 준비해 <a href="/contact/#order-help">문의해 주세요</a>.</p>
    </aside>
    <p class="lead">이 브라우저에서 구매한 운세를 다시 읽거나 PDF로 받으세요.</p></div></header>
    <div class="archive-help"><p>쿠키를 지우거나 기기를 바꾸면 내역을 불러올 수 없어요.</p>
      <div><a href="/contact/#order-help">주문·결제 문의</a><a href="/privacy/#fortune-purchase">구매 정보 보관 안내</a></div>
    </div>
    ${handoffPanel(ctx.cfg?.handoff, true)}
    <div data-purchase-orders aria-live="polite"><p>주문을 불러오는 중입니다.</p></div><p role="alert" class="form-error" data-purchase-error hidden></p>`);
}
// 선택권 묶음: 결제 후 사람을 한 명씩 또는 명단 파일로 등록하고 PDF를 받는다.
function creditConsent(kind) {
  return `<div class="credit-consent" data-consent="${kind}">
    <p>운세책과 PDF를 만들기 위해 이름과 출생 정보를 서버에 보냅니다. 등록한 정보는 수정할 수 없어요. <a href="/privacy/#fortune-purchase" target="_blank" rel="noopener">개인정보 처리 안내 (새 탭)</a></p>
    <p>PDF에는 출생 정보가 들어 있어요. 공용 기기에 파일을 남기지 마세요.</p>
    <label><input type="checkbox" autocomplete="off" aria-describedby="credit-${kind}-error"><span data-credit-agree></span></label>
    <p class="form-error" id="credit-${kind}-error" role="alert" tabindex="-1" hidden></p>
    <button class="sbtn" type="button" data-credit-refresh hidden>등록 내역 다시 확인</button>
  </div>`;
}
const creditSection = () => `<section class="bundle-credits" data-bundle-credits hidden>
  <div class="card box credit-summary"><p class="credit-count"><span>남은 선택권</span><strong data-credits-remaining>0</strong><span>개</span></p><p data-credits-used></p></div>
  <div class="credit-actions" data-credit-actions>
    <form class="pform card" id="credit-form" novalidate>
      <h2 id="credit-registration" tabindex="-1" aria-describedby="credit-registration-help">한 사람씩 입력하기</h2>
      <p class="hint" id="credit-registration-help">등록하면 선택권 1개를 쓰고 그 사람의 운세책(타고난 나·인생 흐름·연간 운세·토정비결)이 바로 열립니다. 등록한 정보는 바꿀 수 없으니 확인해 주세요.</p>
      ${personFields('r', null, { requiredName: true })}
      ${creditConsent('person')}
      <button class="btn" type="submit" data-credit-submit aria-describedby="credit-person-error">선택권 1개 쓰고 운세 열기</button>
    </form>
    <section class="card box credit-upload" aria-labelledby="credit-upload-title">
      <h2 id="credit-upload-title">명단 파일로 한 번에 받기</h2>
      <ol><li>예시 템플릿을 내려받아 한 줄에 한 사람씩 적어요. 예시 줄은 지우지 않아도 등록되지 않아요.</li><li>출생 시각은 초를 버리고 분까지만 읽어요. 파일을 올린 뒤 이름과 시각을 확인해 주세요.</li><li>등록하면 사람마다 PDF를 만들어 ZIP 파일로 내려받아요.</li></ol>
      <p class="credit-templates"><a class="sbtn" href="/api/commerce/roster-template.xlsx" download>엑셀 템플릿 받기</a><a class="sbtn" href="/api/commerce/roster-template.csv" download>CSV 템플릿 받기</a></p>
      <div class="field"><label for="credit-file">작성한 명단 파일 (.xlsx, .csv)</label><input type="file" id="credit-file" accept=".xlsx,.csv,.tsv,.txt"></div>
      <p role="status" data-credit-file-status></p>
      <ul class="credit-errors" data-credit-file-errors></ul>
      <fieldset class="field" aria-label="평달과 윤달이 겹치는 생일" data-credit-months hidden></fieldset>
      <ol class="credit-preview" data-credit-preview hidden></ol>
      <div class="credit-duplicates" data-credit-duplicates hidden>
        <strong>이름과 출생 정보가 같은 행이 있어요.</strong>
        <ul id="credit-duplicate-lines"></ul>
        <p>한 부만 필요하면 중복된 행을 지우고 파일을 다시 올려 주세요.</p>
        <label><input type="checkbox" aria-describedby="credit-duplicate-lines" autocomplete="off"><span></span></label>
      </div>
      ${creditConsent('file')}
      <button class="btn" type="button" data-credit-upload aria-describedby="credit-file-error" disabled>명단 등록하고 PDF 만들기</button>
    </section>
  </div>
  <p role="status" class="purchase-status" data-credit-status></p>
  <p class="credit-batch" data-credit-batch hidden><a class="btn" data-credit-batch-zip>방금 등록한 사람 PDF 다운로드 (ZIP)</a></p>
  <section class="card box credit-members" data-credit-members-section hidden>
    <h2>등록한 사람</h2>
    <ol data-credit-members></ol>
    <a class="btn ghost" data-credit-zip>전체 PDF 다운로드 (ZIP)</a>
  </section>
</section>`;
// 결제를 마친 화면의 다음 상품. 승인된 주문에서만 보인다.
const nextBooks = `<aside class="after-purchase card box" data-after-purchase hidden aria-labelledby="after-purchase-title">
  <h2 id="after-purchase-title">이어서 볼까요?</h2>
  <a class="btn ghost" data-after="compatibility" href="/compatibility/#report-start">그 사람과의 궁합 보기 · ${fortuneProduct('compatibility').price}원</a>
  <a class="btn ghost" data-after="bundle" href="/shop/bundle/#family">가족 운세책 만들기 · 한 사람 ${fortuneProduct('bundle').price}원</a></aside>`;
export function resultPage(ctx = {}) {
  if (isEnglish()) return {
    path: '/shop/result/', section: '/shop/', noAds: true, share: false, title: 'Order status and report',
    description: 'Check this order in Korean and open the report and PDF once payment is confirmed.',
    crumbs: [['Purchased reports', '/shop/orders/'], ['Order status', '/shop/result/']],
    body: `<section class="shop-guide">
      <h1>Order status and report</h1>
      <p>Use the same device and browser you used at checkout. If you may have been charged, do not pay again. Once payment is confirmed, you can read the report and download its PDF in Korean.</p>
      <p data-order-missing hidden>No order number in this link. Look for the order in your purchase history or contact us even if you no longer have the number.</p>
      <p><a class="btn" data-order-language data-set-language="ko" href="/shop/result/">Check this order in Korean</a></p>
      <p><a href="/shop/orders/">Find an order in this browser</a></p>
      <p>If the status is unclear or your order is missing, <a href="/contact/">contact us about your order</a> with the payment time and amount. Do not send the full result URL, birth details or card details.</p>
    </section>`,
  };
  return shell('/shop/result/', '구매한 운세', `<section data-purchase-result><header class="shop-product-head"><div><p data-purchase-result-status>결제 상태를 확인하는 중입니다.</p><h1 data-purchase-result-title>구매한 운세</h1></div><a class="btn" data-purchase-download hidden>PDF 받기</a></header><p data-purchase-result-note>승인이 확인되면 상세 풀이와 다운로드가 열립니다.</p><p role="alert" class="form-error" data-purchase-error hidden></p>${handoffPanel(ctx.cfg?.handoff, false)}${creditSection()}<iframe class="purchase-report" title="구매한 상세 운세" data-purchase-report sandbox="allow-same-origin" hidden></iframe>${nextBooks}</section>`);
}


function handoffPanel(options, receiving) {
  if (!options?.pdf && !options?.gift) return '';
  return `<div data-handoff="${receiving ? 'receive' : 'approve'}"${options.pdf ? ' data-pdf' : ''}${options.gift ? ' data-gift' : ''} hidden>
    ${receiving && options.gift ? `<template><div class="pform">${personFields('g', null, { requiredName: true })}</div></template>` : ''}</div>`;
}
