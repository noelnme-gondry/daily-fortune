// 외부 캠페인은 매체만 보존한다. 주소·자유 입력·검색어·상품·개인 정보는 주문에 복사하지 않는다.
const campaigns = ['naver', 'kakao', 'instagram', 'youtube', 'partner'];
const channels = [...campaigns, 'share', 'zodiac', 'search_referral', 'ai_referral'];
const answers = new Set(['chatgpt.com', 'chat.openai.com', 'claude.ai', 'perplexity.ai', 'www.perplexity.ai',
  'gemini.google.com', 'copilot.microsoft.com']);
const engines = new Set(['google.com', 'www.google.com', 'google.co.kr', 'www.google.co.kr', 'search.naver.com',
  'm.search.naver.com', 'search.daum.net', 'm.search.daum.net', 'www.bing.com', 'bing.com', 'duckduckgo.com']);

// 방문 경로의 대분류만 남긴다. 광고·캠페인은 검색 추천으로 추정하지 않는다.
export function discoveryChannel(search, referrer) {
  const query = new URLSearchParams(search);
  if (['gclid', 'gbraid', 'wbraid', 'msclkid', 'n_media', 'n_ad', 'utm_campaign'].some(k => query.has(k))) return null;
  if (query.has('utm_medium') && !['organic', 'referral'].includes(query.get('utm_medium'))) return null;
  const source = query.get('utm_source');
  if (source) return answers.has(source) ? 'ai_referral' : null;
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol !== 'https:' || url.port) return null;
    if (answers.has(url.hostname)) return 'ai_referral';
    if (engines.has(url.hostname)) return 'search_referral';
  } catch { /* 주소가 없는 앱이나 잘못된 경로는 분류하지 않는다. */ }
  return null;
}

export function campaignChannel(search) {
  const query = new URLSearchParams(search);
  if (query.get('utm_medium') === 'share' && ['friend', 'zodiac', 'year'].includes(query.get('utm_campaign'))) return 'share';
  if (query.get('utm_campaign') !== 'jan27') return null;
  const source = query.get('utm_source');
  return campaigns.includes(source) ? source : null;
}
export function orderAttribution(input) {
  const channel = input?.campaignChannel;
  return input?.campaignConsent === true && channels.includes(channel)
    ? { acquisition: { channel, version: 1 } } : {};
}
export function acquisitionChannel(value) {
  return value?.version === 1 && channels.includes(value.channel) ? value.channel : 'unknown';
}
