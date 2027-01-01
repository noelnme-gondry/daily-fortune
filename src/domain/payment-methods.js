export const NICEPAY_PAYMENT_METHODS = Object.freeze([
  // 화면에 나오는 순서. 첫 번째가 기본 선택이라 휴대폰에서 빠른 간편결제를 앞에 둔다.
  Object.freeze({ id: 'kakaopay', label: '카카오페이' }),
  Object.freeze({ id: 'naverpayCard', label: '네이버페이(카드)' }),
  Object.freeze({ id: 'card', label: '신용·체크카드' }),
  Object.freeze({ id: 'samsungpayCard', label: '삼성페이(카드)' }),
  Object.freeze({ id: 'bank', label: '계좌이체' }),
]);

export function nicepayMethods(value = 'card') {
  const requested = typeof value === 'string' ? value.split(',').map(s => s.trim().toLowerCase()) : [];
  const methods = requested.map(id => NICEPAY_PAYMENT_METHODS.find(m => m.id.toLowerCase() === id)?.id);
  return methods.length && methods.every(Boolean) ? [...new Set(methods)] : [];
}

// 빌드 단계에서 유효하지 않은 수단 하나 때문에 결제 전체가 닫히는 설정을 찾는다.
// 설정 생략은 카드 기본값을 쓰며, 빈 문자열과 알 수 없는 수단은 오류다.
export function checkPaymentMethods(value) {
  if (!nicepayMethods(value).length) {
    throw new Error('NICEPAY_METHODS에 지원하지 않는 결제수단 또는 빈 항목이 있습니다. 결제수단 목록을 확인해 주세요.');
  }
}
