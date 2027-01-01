// 외부 캠페인은 매체만 보존한다. 주소·자유 입력·검색어·상품·개인 정보는 주문에 복사하지 않는다.
const channels = ['naver', 'kakao', 'instagram', 'youtube', 'partner', 'share', 'zodiac'];
export function campaignChannel(search) {
  const query = new URLSearchParams(search);
  if (query.get('utm_medium') === 'share' && ['friend', 'zodiac', 'year'].includes(query.get('utm_campaign'))) return 'share';
  if (query.get('utm_campaign') !== 'jan27') return null;
  const source = query.get('utm_source');
  return channels.slice(0, 5).includes(source) ? source : null;
}
export function orderAttribution(input) {
  const channel = input?.campaignChannel;
  return input?.campaignConsent === true && channels.includes(channel)
    ? { acquisition: { channel, version: 1 } } : {};
}
export function acquisitionChannel(value) {
  return value?.version === 1 && channels.includes(value.channel) ? value.channel : 'unknown';
}
