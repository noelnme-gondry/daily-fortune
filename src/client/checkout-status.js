// 결제창을 열기 전의 요청만 제한한다. 응답 유실은 취소나 승인 실패가 아니다.
export class UnconfirmedOrder extends Error {
  constructor(id) {
    super('응답을 받지 못했어요. 다시 결제하지 말고 먼저 주문 상태를 확인해 주세요.');
    this.orderId = id;
  }
}

export async function checkoutPost(api, input, orderId) {
  const path = orderId ? `/orders/${encodeURIComponent(orderId)}/payment` : '/orders';
  const signal = AbortSignal.timeout(20000);
  try {
    return await api(path, input, signal);
  } catch (err) {
    if (signal.aborted || err instanceof TypeError) throw new UnconfirmedOrder(orderId);
    throw err;
  }
}

export function actionLink(href, title) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = title;
  return a;
}

export function requestOrderCheck(target, issue) {
  const id = issue.orderId;
  const link = id ? actionLink(`/shop/result/?orderId=${encodeURIComponent(id)}`, '이 주문 상태 확인') :
    actionLink('/shop/orders/', '구매 보관함에서 주문 확인');
  target.replaceChildren(issue.message, ' ', link);
  target.hidden = false;
  link.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'center', behavior: 'instant' });
}

const refreshReasons = {
  date_changed: '자정이 지나 강화판의 기준일이 바뀌었어요.',
  year_changed: '주문할 수 있는 운세 연도가 바뀌었어요.',
  expired: '주문한 지 24시간이 지나 결제 기한이 끝났어요.',
};

export const needsNewOrder = order => order.status === 'PENDING' && order.canPay === false &&
  Object.hasOwn(refreshReasons, order.reason);

const heldLabels = {
  date_changed: '기준일 변경', year_changed: '연도 변경', expired: '결제 기한 만료',
  sale_paused: '판매 점검 중', retired_annual: '무료 범위 확인', payment_review: '결제 확인 필요',
  refund_review: '부분 취소 확인 중', shop_changed: '결제 상점 확인 필요',
};

export function orderStatus(order) {
  if (Object.hasOwn(heldLabels, order.reason)) return heldLabels[order.reason];
  return { PAID: '결제 완료', CANCELLED: '취소됨', PENDING: '결제 대기' }[order.status] || '결제 확인 필요';
}

export function restartNotice(container, order, href) {
  const cancelled = order.status === 'CANCELLED';
  const message = cancelled ? '취소된 주문입니다.' : refreshReasons[order.reason];
  container.replaceChildren(message, ' 대상과 금액을 다시 확인해 주세요. ',
    actionLink(href, cancelled ? '새 주문 시작' : '오늘 기준으로 다시 보기'));
  container.hidden = false;
}

export function reviewNotice(reason) {
  if (reason === 'shop_changed') return '결제 상점이 바뀌어 기존 거래를 확인해야 해요. 다시 결제하지 말고 주문 시각과 금액으로 문의해 주세요.';
  if (reason === 'refund_review') return '부분 취소 후 남은 금액과 이용 권한을 확인해야 해요. 다시 결제하지 말고 구매 문의를 이용해 주세요.';
}

// 확인된 주문 화면에서만 표시하며 주문번호와 복사 결과는 분석 이벤트에 담지 않는다.
export function receiptHelp(reference, order) {
  if (reference.querySelector('[data-copy-order]')) return;
  const box = document.createElement('span');
  box.className = 'receipt-help';
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'sbtn';
  copy.dataset.copyOrder = '';
  copy.textContent = '주문번호 복사';
  const feedback = document.createElement('span');
  feedback.setAttribute('role', 'status');
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(order.id);
      feedback.textContent = '복사했어요. 문의할 때는 끝 8자리만 알려주세요.';
    } catch {
      const value = document.createElement('input');
      value.readOnly = true;
      value.value = order.id;
      value.setAttribute('aria-label', '직접 복사할 주문번호');
      feedback.replaceChildren('직접 복사해 주세요. 문의할 때는 끝 8자리만 알려주세요. ', value);
      value.focus();
      value.select();
    }
  });
  const hint = document.createElement('span');
  hint.textContent = '브라우저를 바꾸기 전에 PDF와 주문번호를 저장해 주세요. 주문번호만으로는 열 수 없어요.';
  box.append(copy, actionLink('/contact/#order-help', '구매 문의'), feedback, hint);
  reference.append(box);
}
