import { needsNewOrder } from './checkout-status.js';

// NICEPAY 결과 코드와 v1 JS가 직접 보내는 문구만 허용한다. 원문은 저장·전송하지 않는다.
export function paymentReason(result) {
  const code = result?.errorCode ?? result?.errorCd ?? result?.resultCode;
  const message = typeof result?.errorMsg === 'string' ? result.errorMsg.trim().replace(/\.$/, '') : '';
  if (code === 'I002' || (!code && message === '사용자가 결제를 취소하였습니다')) return 'provider_cancelled';
  if (['I001', 'I006'].includes(code) || (!code && [
    '결제 시도중 에러가 발생하였습니다', 'Invalid Nicepayments Response Format',
  ].includes(message))) return 'provider_technical';
  return 'provider_unknown';
}

const messages = {
  provider_cancelled: '결제창에서 결제를 취소했어요.',
  provider_technical: '결제창에 오류가 생겼어요.',
  provider_unknown: '결제창에서 결제 결과를 확인하지 못했어요.',
};

// 시간 경과나 화면 복귀는 결제 종료 증거가 아니다. 같은 주문 조회만 허용한다.
export function requestWithRecovery(sdk, payment, lookup, report, notice) {
  return new Promise(resolve => {
    const check = document.createElement('button');
    check.type = 'button';
    check.className = 'btn ghost';
    check.hidden = true;
    const orders = document.createElement('a');
    orders.href = '/shop/orders/';
    orders.textContent = '구매 보관함';
    orders.className = 'btn ghost';
    orders.hidden = true;
    document.querySelector('[data-purchase-error]').after(check, orders);
    let reason, checking = false, finished = false, confirmClose = false;
    const overflow = document.body.style.overflow;
    const timer = setTimeout(resume, 30000);
    window.addEventListener('pageshow', resume);
    window.addEventListener('focus', resume);
    document.addEventListener('visibilitychange', resume);
    check.onclick = () => inspect(confirmClose);

    function finish(order) {
      finished = true;
      clearTimeout(timer);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('focus', resume);
      document.removeEventListener('visibilitychange', resume);
      check.remove();
      orders.remove();
      resolve(order);
    }
    function resume(event) {
      // 모바일은 새 페이지로 폼을 보낸다. BFCache가 되살린 이 주문의 빈 레이어만 정리한다.
      if (event?.type === 'pageshow' && event.persisted && sdk.orderId === payment.orderId &&
          sdk.newDivLayer?.querySelector('form') && !sdk.newDivLayer.querySelector('iframe')) {
        sdk.removeIframe?.();
        if (document.body.style.overflow === 'hidden') document.body.style.overflow = overflow;
      }
      if (!document.hidden) inspect(false);
    }
    async function inspect(confirmed) {
      if (finished || checking) return;
      const initialReason = reason;
      checking = true;
      confirmClose = false;
      check.disabled = true;
      check.textContent = '주문 상태 다시 확인';
      notice('결제 상태를 확인하고 있어요.');
      let order;
      try { order = await lookup(); } catch { /* 조회 실패 시 결제를 다시 시작하지 않는다. */ }
      checking = false;
      if (initialReason !== reason) return inspect(false);
      check.disabled = false;
      check.hidden = orders.hidden = false;
      if (!order?.id || order.id !== payment.orderId) {
        notice('주문 상태를 불러오지 못했어요. 다시 결제하지 말고 주문 상태를 확인해 주세요.');
        return;
      }
      if (order.status === 'PAID') {
        notice('결제가 완료됐어요. 구매한 운세로 이동합니다.');
        location.replace('/shop/result/?orderId=' + encodeURIComponent(order.id));
        return;
      }
      if (order.status === 'CANCELLED' || needsNewOrder(order)) {
        finish(order);
        return;
      }
      if (order.status !== 'PENDING' || order.canPay !== true) {
        notice('다시 결제하지 말고 구매 보관함에서 주문 상태를 확인해 주세요.');
        return;
      }
      if (document.getElementById('newPayIframe')) {
        notice('열려 있는 결제창을 먼저 확인해 주세요.');
        return;
      }
      if (!reason && !confirmed) {
        confirmClose = true;
        notice('아직 결제가 확인되지 않았어요. 결제창을 닫았고 결제 알림을 받지 않은 경우에만 계속해 주세요.');
        check.textContent = '결제창을 닫았어요 · 주문 다시 확인';
        return;
      }
      if (!reason) report('provider_unknown');
      notice((messages[reason] || messages.provider_unknown) + ' 결제 내역이 없다면 다시 시도해 주세요.');
      finish();
    }
    function onError(code) {
      if (finished || reason) return;
      reason = code;
      report(reason);
      inspect(false);
    }
    try { sdk.requestPay({ ...payment, fnError: result => onError(paymentReason(result)) }); }
    catch { onError('provider_technical'); }
  });
}
