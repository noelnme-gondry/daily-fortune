import { createSite } from '../../src/site/render.js';

// 실제 배포 설정이나 오늘 날짜와 무관하게 정월·판 전환일을 재현한다.
export function januarySite({ site = 'https://fortune.example', paid = true, questions = true, at = '2027-01-15T12:00:00+09:00' } = {}) {
  const env = { FORTUNE_PAID_READINGS: paid ? '1' : '0', FORTUNE_QUESTION_PRODUCTS: questions ? '1' : '0', ADSENSE_CLIENT: 'off' };
  const previous = { ...process.env };
  try {
    Object.assign(process.env, env);
    return createSite({ site, now: Date.parse(at), assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
  } finally {
    for (const key of Object.keys(env)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}
