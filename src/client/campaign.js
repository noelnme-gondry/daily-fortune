import { campaignChannel, discoveryChannel, acquisitionChannel } from '../domain/campaign.js';
import { popupPreview } from '../domain/book-popup.js';
import { tr } from '../i18n/runtime.js';

const KEY = 'myod:entry-channel';
const lifetime = 7 * 86400000;
function allowed() {
  return !navigator.globalPrivacyControl && navigator.doNotTrack !== '1' && !popupPreview(location.search);
}

function read() {
  try {
    if (!allowed()) return null;
    const state = JSON.parse(sessionStorage.getItem(KEY));
    if (acquisitionChannel(state) === 'unknown') return null;
    const age = Date.now() - state.at;
    if (Number.isFinite(age) && age >= 0 && age < lifetime) return state.channel;
    sessionStorage.removeItem(KEY);
  } catch { /* 통계와 주문은 독립 */ }
  return null;
}
export function rememberChannel(channel) {
  try {
    if (!allowed() || read() || acquisitionChannel({ channel, version: 1 }) === 'unknown') return;
    sessionStorage.setItem(KEY, JSON.stringify({ channel, version: 1, at: Date.now() }));
  } catch { /* 저장이 차단되면 생략 */ }
}
export function initCampaign() {
  if (!allowed()) return;
  const source = campaignChannel(location.search) || discoveryChannel(location.search, document.referrer);
  if (source) rememberChannel(source);
  const channel = read();
  if (!channel) return;
  for (const panel of document.querySelectorAll('[data-purchase-review], [data-bundle-checkout]')) {
    const method = panel.querySelector('.purchase-method');
    if (!method || panel.querySelector('[data-channel-consent]')) continue;
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.channelConsent = channel;
    input.autocomplete = 'off';
    label.className = 'hint check';
    label.append(input, tr('선택 · 방문 경로 분류를 주문과 함께 저장해 서비스 개선에 활용하는 데 동의해요.', 'Optional · Save the referring channel with this order to improve the service.'));
    method.after(label);
  }
}
// 주문 제출 시 현재 열려 있는 주문서의 선택만 사용한다.
export function campaignFields() {
  const channel = read();
  if (!channel) return {};
  const match = [...document.querySelectorAll('[data-channel-consent]:checked')].some(input =>
    input.dataset.channelConsent === channel && !input.closest('[hidden]') && input.getClientRects().length > 0);
  return match ? { campaignConsent: true, campaignChannel: channel } : {};
}
