import { bundleYear, tojeongBookYears } from '../domain/book-edition.js';
import { isoDate, todayKST } from '../engine/core.js';
import { fortuneProduct, hasBook, isQuestionProduct, purchasePrice } from '../domain/fortune-products.js';
import { PurchaseError } from './fortune-report.js';

export const isSameShop = (order, config) => order.mode === config.mode && order.clientId === config.clientId;
const retiredAnnual = (order, time) => order.productId === 'annual' && order.targetYear <= todayKST(time).y;

// 대기 주문의 결제 준비와 보관함 안내가 같은 기준을 쓴다. 거래번호가 있으면 만료보다 조회가 먼저다.
export function paymentHold(order, time, config) {
  if (!isSameShop(order, config)) return 'shop_changed';
  if (order.status === 'REVIEW' && (order.settlement?.refundReview ||
      (order.settlement?.balance > 0 && order.settlement.balance < order.amount))) return 'refund_review';
  if (order.status === 'REVIEW' || (order.status === 'PENDING' && order.tid)) return 'payment_review';
  if (order.status !== 'PENDING') return;
  if (!config.enabled || (isQuestionProduct(order.productId) && !config.questions)) return 'sale_paused';
  const today = todayKST(time);
  if (isQuestionProduct(order.productId) && isoDate(todayKST(order.createdAt)) !== isoDate(today)) return 'date_changed';
  if (retiredAnnual(order, time)) return 'retired_annual';
  if (hasBook(order.productId) && (order.targetYear !== bundleYear(today) ||
      (Number.isInteger(order.tojeongYear) && !tojeongBookYears(today).includes(order.tojeongYear)))) return 'year_changed';
  if (time - order.createdAt >= 86400000) return 'expired';
}

const messages = {
  shop_changed: '이 주문의 결제 상점 설정을 확인해야 합니다. 다시 결제하지 말고 운영자에게 문의해 주세요.',
  refund_review: '부분 취소한 금액과 이용 내역을 확인해야 해요. 다시 결제하지 말고 운영자에게 문의해 주세요.',
  payment_review: '결제를 확인하고 있어요. 다시 결제하지 말고 구매 보관함에서 주문 상태를 확인해 주세요.',
  sale_paused: '판매 상태가 바뀌었습니다. 상품에서 다시 확인해 주세요.',
  date_changed: '기준일이 바뀌었습니다. 상품에서 다시 확인해 주세요.',
  retired_annual: '해당 연도의 총운과 점수는 무료입니다.',
  year_changed: '신년운세 또는 토정비결 연도가 바뀌었습니다. 새 묶음을 선택해 주세요.',
  expired: '주문한 지 24시간이 지났어요. 상품에서 다시 확인해 주세요.',
};

export function holdError(reason, status = 409) {
  const error = new PurchaseError(messages[reason], status);
  error.reason = reason;
  if (['date_changed', 'year_changed', 'expired'].includes(reason)) error.refreshReading = true;
  return error;
}

// 선택권은 원주문 단가를 기준으로 계산한다. 할인 기준을 다시 적용하거나 불완전한 수량을 반올림하지 않는다.
export function usableQuantity(order) {
  const amount = order.settlement?.balance;
  if (!order.settlement || amount === order.amount) return order.quantity;
  const quote = order.productId === 'bundle' && order.credits && purchasePrice(fortuneProduct('bundle'), order.quantity);
  if (!quote || quote.total !== order.amount || !Number.isSafeInteger(amount) || amount <= 0 ||
      amount >= order.amount || amount % quote.unit !== 0) return 0;
  return amount / quote.unit;
}

// 주문 생성일이나 브라우저 열람일로 매출을 추정하지 않는다. 서명 대조를 거친 승인과 잔액 감소만
// 서버가 관찰한 한국 날짜에 합산한다. 같은 거래를 다시 조회할 때는 금액을 더하지 않는다.
export function recordBalance(order, balance, time) {
  // 구판 기승인이나 취소(부분 취소 포함)의 최초 조회는 오늘의 신규 승인으로 세지 않는다.
  const previous = order.settlement?.balance ?? (order.status === 'PAID' ? order.amount :
    order.status === 'CANCELLED' ? balance : null);
  if (!Number.isSafeInteger(balance) || balance < 0 || balance > order.amount || (previous != null && balance > previous)) return false;
  const days = order.settlement?.days ?? {};
  if (previous !== balance && (previous != null || balance > 0)) {
    const day = isoDate(todayKST(time));
    const totals = days[day] ?? { approved: 0, refunded: 0 };
    if (previous == null) totals.approved = order.amount;
    totals.refunded += (previous ?? order.amount) - balance;
    days[day] = totals;
  }
  order.settlement = { balance, days };
  return true;
}
