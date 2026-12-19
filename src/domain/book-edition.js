// 한국 날짜 기준. 2027년판만 6월 말까지 판매하고 이후 기존 연도 규칙으로 복귀한다.
export function bundleYear(today) {
  return today.y === 2027 && today.m <= 6 ? today.y : today.y + 1;
}
