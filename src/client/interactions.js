import { track } from './analytics.js';

// 관련 운세로 떠난 방문 기록만 표시한다. 입력값이나 이동 주소는 남기지 않는다.
export function initRelatedReturn(guideLinks = []) {
  let ready = false, shown = false, interacted = false;
  const type = window.performance.getEntriesByType('navigation')[0]?.type;
  let returning = !type || type === 'back_forward';
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || link.target || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        link.origin !== location.origin || link.pathname === location.pathname) return;
    // 같은 기록을 여러 번 왕복할 수 있다. 다른 링크로 떠날 때만 표시를 교체한다.
    const index = guideLinks.indexOf(link);
    const related = index >= 0 ? { guideIndex: index } : !!link.closest('#tool-related[open]');
    if (related || history.state?.relatedReturn) {
      const state = { ...history.state };
      if (related) state.relatedReturn = related;
      else delete state.relatedReturn;
      history.replaceState(state, '');
    }
  });
  for (const type of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
    window.addEventListener(type, () => { interacted = true; }, { capture: true, passive: true });
  }
  function restore() {
    if (!ready || !shown || !returning || !history.state?.relatedReturn) return;
    requestAnimationFrame(() => {
      if (guideLinks.length) {
        const link = guideLinks[history.state.relatedReturn?.guideIndex];
        if (!link || interacted || document.querySelector('dialog[open]')) return;
        if (document.activeElement !== document.body && document.activeElement !== link) return;
        link.focus({ preventScroll: true });
        link.scrollIntoView({ block: 'center', behavior: 'instant' });
        return;
      }
      const button = document.querySelector('[data-dialog="tool-related"]');
      const dialog = document.getElementById('tool-related');
      if (!button || !dialog || interacted || document.querySelector('dialog[open]:not(#tool-related)')) return;
      const active = document.activeElement;
      if (active !== document.body && active !== button && !dialog.contains(active)) return;
      if (dialog.open) dialog.close();
      const guide = button.closest('details');
      if (guide) guide.open = true;
      button.focus({ preventScroll: true });
      button.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  }
  window.addEventListener('pagehide', () => { shown = interacted = false; });
  window.addEventListener('pageshow', event => {
    shown = true;
    if (event.persisted) returning = true;
    restore();
  });
  // 일부 도구는 비동기로 폼을 붙이고 안내 버튼을 접힌 details로 옮긴다.
  return () => { ready = true; restore(); };
}

// 본문은 바로 읽고, 상세한 근거와 도감은 별도 창에서 확인한다.
export function initInteractions() {
  const guideLinks = [...document.querySelectorAll('.glossary dt a, a[data-guide-return]')];
  if (guideLinks.length) initRelatedReturn(guideLinks)();
  // 브라우저 기본 초점 스크롤은 화면 안의 고정 메뉴에 가린 부분을 고려하지 않는다.
  document.addEventListener('focusin', event => {
    const control = event.target.closest('.glossary dt a, a[data-guide-return], .example-nav a, a.rd-extra, .rd-actions a, ' +
      '#purchase-form .ymd :is(input, select), #purchase-form:has(#purchase-quantity) [data-purchase-submit], ' +
      '[data-purchase-result] :is(.q-download summary, .q-download a, .reading-entry a), ' +
      '[data-credit-actions] :is(input, select, a, button)');
    if (!control || control.closest('dialog')) return;
    requestAnimationFrame(() => {
      if (control !== document.activeElement || !control.matches(':focus-visible')) return;
      // 체크박스는 동의 문장까지, 줄바꿈된 링크는 각 줄이 보일 때만 위치를 유지한다.
      const box = control.closest('label') || control;
      const registration = control.closest('[data-credit-actions]');
      const obscured = Array.from(box.getClientRects()).some(rect => {
        // 등록 폼은 2px 테두리와 2px 간격까지 화면 안에 둔다.
        if (registration && (rect.top < 4 || rect.bottom > window.innerHeight - 4)) return true;
        const x = rect.left + rect.width / 2;
        return [rect.top + 2, rect.bottom - 2].some(y => !box.contains(document.elementFromPoint(x, y)));
      });
      if (obscured) box.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  });
  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-job-family]')) document.querySelectorAll('[data-job-panel]').forEach((panel) => { panel.hidden = panel.dataset.jobPanel !== event.target.value; });
  });
  const openers = new WeakMap();
  const trackOpen = (dialog, trigger) => {
    if (dialog.dataset.zodiacPeriod) {
      track('zodiac_quick_view', { tool: 'zodiac', entry_point: `zodiac_${dialog.dataset.zodiacPeriod}` });
    } else if (dialog.matches('.explanation-dialog') && trigger.closest('#result')) {
      track('reading_detail_open', { tool: trigger.closest('[data-tool]')?.dataset.tool || 'content', detail_type: trigger.closest('.daily-cat') ? 'area_detail' : trigger.closest('.chart-basis') ? 'chart_detail' : 'basis' });
    }
  };
  const restoreFocus = opener => {
    const remaining = [...document.querySelectorAll('dialog[open]')];
    if (opener?.isConnected && remaining.every(open => open.contains(opener))) opener.focus({ preventScroll: true });
  };
  const closeDialog = dialog => {
    const opener = openers.get(dialog);
    openers.delete(dialog);
    dialog.close();
    // close 이벤트는 나중에 도착하므로 사용자의 다음 조작보다 먼저 복귀한다.
    restoreFocus(opener);
  };
  document.addEventListener('cancel', event => {
    if (!openers.has(event.target)) return;
    event.preventDefault();
    closeDialog(event.target);
  }, true);
  document.addEventListener('click', (event) => {
    // 모바일 홈 입력 카드의 이름·저장·계산 기준 묶음 열고 닫기(데스크톱은 늘 펼쳐 둔다)
    const more = event.target.closest('.form-more-toggle');
    if (more) {
      const open = more.getAttribute('aria-expanded') !== 'true';
      more.setAttribute('aria-expanded', String(open));
      more.closest('[data-form-more]').classList.toggle('is-open', open);
      return;
    }
    const trigger = event.target.closest('[data-dialog]');
    if (trigger) {
      const dialog = document.getElementById(trigger.dataset.dialog);
      if (dialog && !dialog.open) {
        event.preventDefault();
        openers.set(dialog, trigger);
        dialog.showModal();
        if (dialog.matches('.fortune-menu,.print-preview')) dialog.scrollTop = 0;
        trackOpen(dialog, trigger);
      }
    }
    const close = event.target.closest('[data-close-dialog]');
    if (close) closeDialog(close.closest('dialog'));
    if (event.target instanceof HTMLDialogElement) {
      const r = event.target.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeDialog(event.target);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab' && event.key !== 'Escape') return;
    const dialogs = [...document.querySelectorAll('dialog[open]')];
    const dialog = dialogs.find(el => el.contains(document.activeElement)) || dialogs.at(-1);
    if (!dialog) return;
    if (event.key === 'Escape') {
      if (openers.has(dialog)) { event.preventDefault(); closeDialog(dialog); }
      return;
    }
    const focusable = [...dialog.querySelectorAll('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])')].filter((el) => el.getClientRects().length);
    const first = focusable[0], last = focusable.at(-1);
    if (!first) return;
    if (!dialog.contains(document.activeElement) || (!event.shiftKey && document.activeElement === last)) { event.preventDefault(); first.focus(); }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  });
  document.addEventListener('close', event => {
    if (event.target.open) return;
    const opener = openers.get(event.target);
    openers.delete(event.target);
    // 외부 코드로 닫힌 경우에도 이미 이동한 초점은 빼앗지 않는다.
    if (document.activeElement === document.body || event.target.contains(document.activeElement)) restoreFocus(opener);
  }, true);
  // 이 코드가 도착하기 전에 연 창을 이어받고, 기다리던 클릭은 나머지 준비가 끝난 뒤 실행한다.
  const early = window.takeEarlyClicks?.();
  if (!early) return;
  for (const [dialog, trigger] of early.openers) if (dialog.open) { openers.set(dialog, trigger); trackOpen(dialog, trigger); }
  if (early.pending) Promise.resolve().then(() => { if (early.pending.isConnected) early.pending.click(); });
}
