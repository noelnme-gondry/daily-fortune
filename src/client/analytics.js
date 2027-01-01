// GA4 이벤트. GA_MEASUREMENT_ID가 없으면 아무것도 하지 않는다. 이름·생년월일 같은 개인정보는 보내지 않는다.
import { adExperimentParams } from './ad-experiment.js';
import { todayKST, isoDate } from '../engine/core.js';

const entryKey = 'myod:share-entry';
const recent = at => Number.isFinite(at) && Date.now() >= at && Date.now() - at < 1800000;
const mayRemember = () => typeof window.gtag === 'function' && !window.navigator?.globalPrivacyControl && window.navigator?.doNotTrack !== '1';
const sharedKind = kind => ['year', 'zodiac'].includes(kind);
const sentKey = kind => 'myod:share-sent:' + kind;
function shareContext() {
  const kind = document.querySelector('[data-shared-kind]')?.dataset.sharedKind;
  if (!sharedKind(kind)) return {};
  // 같은 탭에서 같은 종류를 방금 공유한 경우만 표시한다. 그 외 방문자의 신원은 추정하지 않는다.
  let sender = false;
  try { sender = mayRemember() && recent(Number(sessionStorage.getItem(sentKey(kind)))); } catch { /* 저장 제한 */ }
  return { share_kind: kind, share_origin: sender ? 'recent_sender' : 'unknown' };
}

export function track(name, params = {}) {
  try {
    // 내부 계산 동작 이름이 GA 획득 source를 덮어쓰지 않게 한다.
    const safeParams = { ...params };
    if (['form', 'saved', 'sample', 'shared_result'].includes(safeParams.source)) {
      safeParams.calc_origin ??= safeParams.source;
      delete safeParams.source;
    }
    if (typeof window.gtag !== 'function') return false;
    if ((name.startsWith('calc_') || name === 'zodiac_pair_result') && mayRemember()) {
      try {
        const entry = JSON.parse(sessionStorage.getItem(entryKey));
        if (entry?.path === location.pathname && recent(entry.at)) {
          safeParams.entry_source = ['home_annual', 'zodiac_annual'].includes(entry.source) ? entry.source : 'shared_result';
          if (sharedKind(entry.share_kind)) {
            safeParams.share_kind = entry.share_kind;
            safeParams.share_origin = entry.share_origin === 'recent_sender' ? 'recent_sender' : 'unknown';
          }
        }
      } catch { /* 저장 차단 */ }
    }
    if (sharedKind(params.content_type) && mayRemember() && ['share_complete', 'share_handoff'].includes(name) &&
        ['clipboard', 'native_api', 'kakao_sdk', 'external_window'].includes(params.completion_type)) {
      try { sessionStorage.setItem(sentKey(params.content_type), String(Date.now())); } catch { /* 저장 제한 */ }
    }
    window.gtag('event', name, {
      ...adExperimentParams(), measurement_version: '4', usage_date: isoDate(todayKST()), ...safeParams,
    });
    return true;
  } catch (e) { return false; /* 분석 실패는 구매·계산을 막지 않는다. */ }
}

// 첫 입력 변경 또는 제출만 기록하며 입력값은 읽지 않는다.
export function trackInputStart(form, tool, entryPoint = tool) {
  let started = false;
  const start = (event) => {
    if (started || event.target.matches('#save-device, #tj-save')) return;
    started = true;
    track('calc_start', { tool, entry_point: entryPoint });
  };
  for (const event of ['input', 'change', 'submit']) form.addEventListener(event, start);
}

// 페이지 공통 클릭 이벤트: 카드·CTA·탭·FAQ
export function initAutoEvents() {
  if (document.querySelector('.share-cta')) track('share_landing_view', { content_type: 'shared_result', ...shareContext() });
  document.addEventListener('click', (e) => {
    const summary = e.target.closest('#result details > summary');
    if (summary && !summary.parentElement.open && !summary.parentElement.classList.contains('month-duo')) {
      const kind = summary.parentElement.classList.contains('reading-basis') ? 'basis' : summary.parentElement.classList.contains('daily-cat') ? 'area_detail' : 'chart_detail';
      track('reading_detail_open', { detail_type: kind, tool: summary.closest('[data-tool]')?.dataset.tool });
    }
    if (e.target.closest('#result .chapter-card')) track('story_card_open', { tool: 'story' });
    const faq = e.target.closest('.faq-button, .m-questions summary');
    if (faq && (faq.matches('summary') ? !faq.parentElement.open : faq.getAttribute('aria-expanded') === 'false')) {
      track('faq_open', { question: faq.textContent.slice(0, 90) });
    }
    const a = e.target.closest('a');
    if (a?.hasAttribute('data-zodiac-handoff')) {
      track('zodiac_personal_click', { area: a.dataset.zodiacHandoff, reading_date: a.dataset.readingDateIso, reading_target: a.dataset.readingTarget, tool: a.dataset.readingPeriod });
    }
    if (a) {
      // 공유 링크 등에 포함된 이름·결과 쿼리와 fragment를 보내지 않는다.
      const href = (a.getAttribute('href') || '').split(/[?#]/)[0];
      if (a.dataset.gaCta) {
        const source = a.dataset.gaCta;
        const shared = source === 'share_landing' ? shareContext() : {};
        track('select_content', { content_type: source, item_id: href, ...shared });
        if (['share_landing', 'home_annual', 'zodiac_annual'].includes(source) && mayRemember() &&
            !e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && a.target !== '_blank') {
          try { sessionStorage.setItem(entryKey, JSON.stringify({ path: href, source, at: Date.now(), ...shared })); } catch { /* 저장 제한 */ }
        }
      }
      else if (a.closest('.tabs')) track('select_content', { content_type: 'result_tab', item_id: href });
      else if (a.classList.contains('home-feature')) track('select_content', { content_type: 'fun_card', item_id: href });
      else if (a.classList.contains('link-card')) track('select_content', { content_type: a.classList.contains('fun-card') ? 'fun_card' : 'card', item_id: href });
      else if (a.closest('.cta')) track('select_content', { content_type: 'cta', item_id: href });
    }
  });
}
