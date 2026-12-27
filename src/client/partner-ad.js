import { bundleYear } from '../domain/book-edition.js';
import { tr } from '../i18n/runtime.js';
import { localizeClientLinks } from './language.js';
import { adExperimentParams } from './ad-experiment.js';
import { observeView } from './view-tracking.js';
import { initCommerceLists } from './purchase-analytics.js';
import { todayKST } from '../engine/core.js';

const selector = '[data-partner-ad-slot="common"]';
const viewedPaths = new Set();
const luckyViewedPaths = new Set();
const resultViewedPaths = new Set();
let stopTracking;
let stopLuckyTracking;
let stopResultTracking;
let stopSectionTracking = [];
const sectionViewedPaths = new Set();
let resultReady = false;
let partnerSdk;

// 재계산으로 결과 HTML을 교체해도 기존 광고 지면을 한 개만 유지한다.
export function clearResultWithPartnerAd(out, { keepPosition = false } = {}) {
  stopSectionTracking.forEach(stop => stop?.());
  stopSectionTracking = [];
  stopResultTracking?.();
  stopTracking?.();
  stopLuckyTracking?.();
  resultReady = false;
  const ad = document.querySelector('.partner-ad');
  // 재계산 중에는 이전 풀이와 계측만 비운다. DOM에서 옮기면 실행 중인 iframe이 다시 로드된다.
  const main = document.querySelector('main');
  if (!keepPosition && ad && main.nextElementSibling !== ad) main.after(ad);
  ad?.removeAttribute('data-ad-context');
  out.replaceChildren();
  initCommerceLists();
}

export function renderResultWithPartnerAd(out, html, resultParams = {}, offerArea, customizeOffer) {
  stopSectionTracking.forEach(stop => stop?.());
  stopSectionTracking = [];
  stopResultTracking?.();
  stopTracking?.();
  stopLuckyTracking?.();
  resultReady = false;
  const ad = document.querySelector('.partner-ad');
  const next = out.cloneNode(false);
  next.innerHTML = html;
  const summary = next.querySelector(':scope > [data-result-summary], :scope > .report-head, :scope > .tojeong-summary, :scope > .chart-card, :scope > .life > .wide') || next.firstElementChild;
  const share = next.querySelector('.result-share');
  out.replaceChildren(...next.childNodes);
  const premium = document.querySelector('template[data-premium-result]');
  if (premium?.hasAttribute('data-daily-premium')) {
    const areas = [...out.querySelectorAll('.daily-cats > .daily-cat')];
    const area = areas.find(article => article.id === 'reading-' + offerArea) || areas[0];
    if (area) {
      const key = area.id.slice('reading-'.length);
      const currentEdition = Number(premium.dataset.dailyPremium) === bundleYear(todayKST());
      const variant = (currentEdition && premium.content.querySelector(`[data-daily-offer="${key}"]`))
        || premium.content.querySelector('[data-daily-offer="contents"]');
      const offer = variant.content.firstElementChild.cloneNode(true);
      offer.dataset.readingOffer = key;
      const atEnd = resultParams.tool === 'today' && !!customizeOffer;
      if (currentEdition) customizeOffer?.(offer);
      if (atEnd && !offer.dataset.readingEnd) offer.dataset.readingEnd = 'fallback';
      const anchor = atEnd ? areas.at(-1) : area;
      const cards = area.closest('.seven-readings');
      if (cards) cards.after(offer);
      else anchor.after(offer);
    }
  } else if (premium) out.append(premium.content.cloneNode(true));
  // 계산기 밖에 두어 고정 입력 폼이 배너를 가리지 않게 한다. 재계산에는 iframe을 이동하지 않는다.
  const tool = out.parentElement;
  if (ad && share && tool.nextElementSibling !== ad) tool.after(ad);
  localizeClientLinks(out);
  initCommerceLists();
  if (ad) initPartnerAd();
  summary?.setAttribute('data-result-summary', '');
  const start = summary?.querySelector('[data-result-heading], h2, h3');
  if (start) stopResultTracking = observeView(start, 'result_view', resultViewedPaths, resultParams, `${location.pathname}:${resultParams.reading_date || ''}`);
  for (const [section, selector] of [['summary', '[data-result-heading], .report-head h2, .tojeong-summary h2'], ['sharing', '.result-share'], ['areas', '.daily-intro'], ['chart', '.chart-disclosure > summary'], ['characters', '.story-board .sec-head']]) {
    const target = out.querySelector(selector);
    if (target) stopSectionTracking.push(observeView(target, 'result_section_view', sectionViewedPaths, { ...resultParams, section }, `${location.pathname}:${resultParams.reading_date || ''}:${section}`));
  }
  if (!ad) return;
  if (share) {
    resultReady = true;
    ad.dataset.adContext = 'result_footer';
  } else {
    document.querySelector('main').after(ad);
    ad.removeAttribute('data-ad-context');
  }
  initAdSlotTracking();
}

export function initPartnerAd() {
  const slots = [...document.querySelectorAll('[data-partner-ad-config]')].filter(slot => !slot.dataset.adState);
  if (!slots.length) return;
  slots.forEach(slot => { slot.dataset.adState = 'loading'; });
  const mount = () => slots.filter(slot => slot.isConnected).forEach(slot => {
    try {
      // 공식 g.js의 container 옵션으로 비동기 로드 후에도 지정한 지면에 삽입한다.
      new window.PartnersCoupang.G({ ...JSON.parse(slot.dataset.partnerAdConfig), tsource: `myod_${slot.dataset.partnerAdSlot || 'lucky'}_${adExperimentParams().tool || 'content'}`, container: slot });
      slot.querySelector('iframe')?.setAttribute('title', tr("쿠팡 파트너스 상품 광고", "Coupang Partners product advertisement"));
      slot.dataset.adState = 'initialized';
    } catch (error) { slot.dataset.adState = 'unavailable'; }
  });
  if (window.PartnersCoupang?.G) return mount();
  partnerSdk ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://ads-partners.coupang.com/g.js';
    script.async = true;
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  });
  partnerSdk.then(mount, () => slots.forEach(slot => { slot.dataset.adState = 'unavailable'; }));
}

// 실제 송출·구매가 아닌 슬롯 도달. 같은 문서의 pathname마다 common/lucky를 각각 한 번 측정한다.
export function initAdSlotTracking() {
  stopTracking?.();
  stopLuckyTracking?.();
  // 계산 전 푸터 도달을 결과 하단 도달로 섞지 않는다. 일반 콘텐츠 페이지는 기존대로 측정한다.
  if (adExperimentParams().tool && !resultReady) return;
  const params = { ad_provider: 'coupang', ad_context: resultReady ? 'result' : 'content', ad_measurement_version: '1' };
  const slot = document.querySelector(selector);
  if (slot) stopTracking = observeView(slot, 'ad_slot_view', viewedPaths, {
    ...params, ad_slot: 'common', ad_context: resultReady ? 'result_footer' : 'content',
  });
  const luckySlot = resultReady && document.querySelector('[data-lucky-banner-slot]');
  // 오행별 dataset 값은 배너 선택 전용이며 분석 이벤트에는 넣지 않는다.
  if (luckySlot) stopLuckyTracking = observeView(luckySlot, 'ad_slot_view', luckyViewedPaths, {
    ...params, ad_slot: 'lucky',
  });
}
