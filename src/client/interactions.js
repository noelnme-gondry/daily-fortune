import { track } from './analytics.js';
// 본문은 바로 읽고, 상세한 근거와 도감은 별도 창에서 확인한다.
export function initInteractions() {
  document.addEventListener('change', (event) => {
    if (event.target.matches('[data-job-family]')) document.querySelectorAll('[data-job-panel]').forEach((panel) => { panel.hidden = panel.dataset.jobPanel !== event.target.value; });
  });
  const openers = new WeakMap();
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
        if (dialog.dataset.zodiacPeriod) {
          track('zodiac_quick_view', { tool: 'zodiac', entry_point: `zodiac_${dialog.dataset.zodiacPeriod}` });
        } else if (dialog.matches('.explanation-dialog') && trigger.closest('#result')) {
          track('reading_detail_open', { tool: trigger.closest('[data-tool]')?.dataset.tool || 'content', detail_type: trigger.closest('.daily-cat') ? 'area_detail' : trigger.closest('.chart-basis') ? 'chart_detail' : 'basis' });
        }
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
}
