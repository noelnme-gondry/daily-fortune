import { tr } from '../i18n/runtime.js';

// 공급 시점과 운영자가 확인할 내용만 안내한다. 쿠키 만료를 주문 삭제일로 보지 않는다.
export function purchaseTerms() {
  return `<section id="order-terms" tabindex="-1"><h3>${tr('상품 제공과 취소·환불', 'Delivery, cancellations and refunds')}</h3>
    <p>${tr('Gondry Workshop은 결제 승인 후 바로 풀이와 PDF를 제공합니다. 여러 명의 선택권을 구매하면 한 사람씩 등록할 때 그 사람의 책이 만들어집니다. 미사용 선택권은 같은 주문에 남으며, 등록한 사람은 변경할 수 없습니다.', 'Gondry Workshop provides readings and PDFs upon payment approval. For orders with multiple credits, each book is created on registration. Unused credits stay with that order. A registered person cannot be changed.')}</p>
    <p>${tr('결제창을 닫은 뒤에는 구매 보관함에서 승인 여부를 먼저 확인하세요. 승인 후 취소·환불을 원하시면 결제 시각과 금액, 미사용 선택권 수를 알려 주세요. 운영자가 상품 제공 여부와 등록·취소 내역을 확인해 환불 가능 여부와 금액을 안내합니다.', 'After closing the payment window, check your purchase history for approval. To request a cancellation or refund after approval, send the payment time, amount and number of unused credits. The operator will check delivery, registrations and cancellations to confirm eligibility and the amount.')}</p>
    <p>${tr('주문 기록과 운세 파일에는 현재 자동 삭제 기한이 설정되어 있지 않습니다. 구매자 쿠키가 만료돼도 서버에 남습니다. 보관 기간과 삭제는 운영자에게 문의해 주세요.', 'Order records and report files currently have no automatic deletion date. They remain on the server after the buyer cookie expires. Contact the operator about retention or deletion.')}</p>
  </section>`;
}

// 주문 확인 창과 개인정보처리방침은 같은 구매 안내를 사용한다.
export function purchasePrivacy(inCheckout = false) {
  const title = tr('운세 상품 미리보기와 구매', 'Paid report previews and purchases');
  const body = `<div class="purchase-notes">
    <section><h3>${tr('풀이에 사용하는 정보', 'Details used for readings')}</h3><p>${tr('강화판의 첫 점수는 브라우저에서 계산합니다. 한 쪽 미리보기나 구매 운세 생성에 동의하면 표시 이름·생년월일·달력·윤달 여부를 서버에서 처리합니다. 토정비결 단품을 제외한 사주 상품은 성별과 알고 있는 출생 시각도 사용합니다.', 'The first add-on scores run in your browser. With your consent, page previews and purchased readings process your display name, birth date, calendar and leap-month choice on our server. All readings except standalone Tojeong also use gender and birth time when known.')}</p></section>
    <section><h3>${tr('이 기기에 저장한 비교', 'Saved date comparisons')}</h3><p>${tr('달력 비교를 홈에 저장하면 분야·비교 날짜·비교 기간 종료일이 이 브라우저에 보관됩니다. 홈에서 지울 수 있습니다.', 'Saving a date comparison stores its category, dates and end date in this browser. You can remove it on the home page.')}</p></section>
    <section><h3>${tr('결제와 주문 기록', 'Payments and orders')}</h3><p>${tr('구매 시 주문번호·상품·금액·승인 거래번호와 운세 파일을 보관하고 다시 읽기와 다운로드에 사용합니다. 카드 정보는 나이스페이가 처리하며 사이트에는 보관하지 않습니다. 구매 통계에는 주문번호를 변환한 분석용 식별자와 상품·수량·금액을 사용합니다.', 'Purchased reports, order numbers, products, amounts and payment transaction IDs are retained for access and downloads. NICEPAY handles card details; this site does not store them. Purchase analytics use a separate identifier derived from the order number, the product, quantity and amount.')}</p></section>
    <section><h3>${tr('쿠키와 구매 보관함', 'Cookies and report access')}</h3><p>${tr('구매 보관함은 임의의 구매자 식별자를 담은 HttpOnly 쿠키(fortune_buyer, 최대 1년)로 구분합니다. 쿠키를 삭제하면 주문 접근이 끊어지지만 서버 주문 기록은 삭제되지 않습니다.', 'The purchase library uses a random buyer identifier in an HttpOnly cookie (fortune_buyer, up to one year). Clearing cookies removes browser access but does not delete server orders.')}</p><p>${tr('문의할 때는 주문번호 끝 8자리만 알려주세요. 다운로드 파일에는 출생 정보가 포함됩니다.', 'Share only the last eight characters of the order number when contacting support. Downloaded reports contain birth details.')}</p></section>
    <section><h3>${tr('선택 기능과 방문 경로', 'Optional tools and referral channels')}</h3>
      <p>${tr('저장한 사람의 강화판 비교를 이어 보려면 직접 저장하세요. 이 기기의 인물 목록에 분야와 시각만 추가하고 7일 뒤부터 사용하지 않습니다. 이어보기 지우기나 인물 삭제로 지울 수 있습니다. 달력 파일에는 다음 달 날짜와 무료 도구 주소만 담깁니다.',
        'You can opt to save a comparison with a saved profile. The category and time stay on this device for up to seven days of use. Remove the shortcut or delete the profile to clear it. Calendar files include only the date and a public link.')}</p>
      <p>${tr('검색·AI 답변 서비스 등 알려진 유입 경로는 현재 탭에서 최대 7일 동안 분류만 사용합니다. 방문 경로 집계에 검색어, 질문 내용, 이전 페이지 주소를 저장하지 않습니다. 주문서에서 별도로 동의할 때만 그 분류를 주문과 함께 보관해 구매 경로를 집계합니다. 동의하지 않아도 결제할 수 있습니다. 선택 설문은 고른 항목으로만 집계하며 이름이나 생년월일을 보내지 않습니다.',
        'This tab may keep a channel label such as search or AI referral for up to seven days. Channel reporting does not store search terms, prompts or the referring URL. Only if you opt in at checkout will it be stored with your order for aggregated reporting. You can pay without opting in. The optional survey records your choice without a name or date of birth.')}</p>
      <p>${tr('기기 간 PDF 전송이나 가족 초대가 제공되는 경우 코드는 서버 메모리에서 최대 5분간 한 번만 유효합니다. 승인한 한 권만 전달됩니다. 초대받아 직접 등록하면 구매자 보관함에도 이름과 출생 정보가 담긴 운세책이 남습니다.',
        'Where available, one-time transfer or family invitation codes last up to five minutes in server memory. Only one approved book is delivered. When you accept an invitation, the purchaser also keeps access to the book containing your name and birth details.')}</p>
    </section>
    ${purchaseTerms()}
  </div>`;
  if (inCheckout) return `<dialog id="purchase-privacy" class="explanation-dialog" aria-labelledby="purchase-privacy-title">
    <div class="dialog-bar"><h2 id="purchase-privacy-title">${title}</h2><button class="sbtn" type="button" data-close-dialog autofocus>닫기</button></div>
    <div class="prose box">${body}
      <p><a href="/privacy/#fortune-purchase" target="_blank" rel="noopener">개인정보처리방침 전체 보기 (새 탭)</a> · <a href="/contact/#order-help" target="_blank" rel="noopener">주문·결제 문의 (새 탭)</a></p>
    </div></dialog>`;
  return `<section class="prose" id="fortune-purchase" tabindex="-1"><h2>${title}</h2>${body}
    <p><a href="/shop/orders/">${tr('구매 보관함', 'Purchased reports')}</a> · <a href="/contact/#order-help">${tr('주문·결제 문의 방법', 'Help with an order or payment')}</a></p></section>`;
}
