// 두 기능은 각각 별도 승인을 거친 단일 인스턴스에서만 켠다.
export function handoffOptions(env) {
  return {
    pdf: env.FORTUNE_PDF_HANDOFF === '1',
    gift: env.FORTUNE_FAMILY_INVITE === '1',
  };
}
