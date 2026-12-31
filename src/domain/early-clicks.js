// 버튼은 HTML과 함께 바로 보이지만 main.js는 페이지 끝에서 늦게 도착한다.
// 그사이의 클릭이 사라지지 않게 <head>에 문자열로 넣어 먼저 실행한다. 바깥 변수는 쓸 수 없다.
export function initEarlyClicks() {
  const openers = new Map();
  let pending = null;
  const close = dialog => {
    const opener = openers.get(dialog);
    openers.delete(dialog);
    dialog.close();
    if (opener) opener.focus({ preventScroll: true });
  };
  const onClick = event => {
    const target = event.target;
    if (!target.closest) return;
    pending = null;
    const trigger = target.closest('[data-dialog]');
    if (trigger) {
      const dialog = document.getElementById(trigger.dataset.dialog);
      if (dialog && !dialog.open) {
        event.preventDefault();
        openers.set(dialog, trigger);
        dialog.showModal();
        dialog.scrollTop = 0;
      } else if (!dialog) {
        // 창이 아직 도착하지 않았으면 준비된 뒤 다시 누른다.
        if ((trigger.getAttribute('href') || '#')[0] === '#') event.preventDefault();
        pending = trigger;
      }
      return;
    }
    const closer = target.closest('[data-close-dialog]');
    if (closer) { close(closer.closest('dialog')); return; }
    if (target.localName === 'dialog') {
      const box = target.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) close(target);
      return;
    }
    pending = target.closest('[data-set-theme], [data-manage-profiles]');
  };
  document.addEventListener('click', onClick);
  // main.js가 준비되면 한 번 불러 넘겨받는다. 이후의 클릭은 main.js만 처리한다.
  window.takeEarlyClicks = () => {
    document.removeEventListener('click', onClick);
    delete window.takeEarlyClicks;
    return { openers, pending };
  };
}
