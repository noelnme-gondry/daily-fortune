// 로컬 서버의 문서에서만 로드한다. 결제사 SDK나 카드 정보를 사용하지 않는다.
if (location.hostname === '127.0.0.1') {
  document.addEventListener('DOMContentLoaded', () => {
    const banner = document.createElement('div');
    banner.style.cssText = 'padding:7px 12px;text-align:center;font-size:13px;font-weight:700;background:#212c46;color:white;';
    banner.textContent = '로컬 체험 · 실제 청구 없음 · 서버 종료 시 주문 삭제';
    document.body.prepend(banner);
    const button = document.querySelector('[data-purchase-pay]');
    if (button) {
      const tip = document.createElement('p');
      tip.className = 'hint';
      tip.textContent = '테스트 결제예요. 카드 입력이나 실제 청구는 없어요.';
      button.parentElement.before(tip);
    }
  });
  window.AUTHNICE = {
    requestPay({ orderId, goodsName, amount, returnUrl, fnError }) {
      if (new URL(returnUrl).origin !== location.origin) throw new Error('로컬 주문만 가능합니다.');
      const dialog = document.createElement('dialog');
      dialog.setAttribute('aria-labelledby', 'preview-title');
      dialog.style.cssText = 'box-sizing:border-box;margin:auto;padding:26px;border:0;border-radius:20px;background:var(--paper);color:var(--ink);width:min(390px,92vw);box-shadow:0 8px 60px #101a3b44;';
      dialog.innerHTML = `<style>dialog::backdrop{background:#101a3b88}</style>
        <h2 id="preview-title" style="font-size:22px">테스트 결제</h2>
        <p style="margin:16px 0 8px;font-weight:bold"></p>
        <p style="margin-bottom:20px;line-height:1.6">실제로 청구되지 않아요. 이 브라우저에서 결과를 읽고 PDF를 받을 수 있어요.</p>
        <button type="button" class="btn" style="width:100%">${amount.toLocaleString('ko-KR')}원 테스트 결제 완료</button>
        <button type="button" class="sbtn" style="display:block;margin:8px auto 0">취소</button>`;
      dialog.querySelector('p').textContent = goodsName;
      const [pay, cancel] = dialog.querySelectorAll('button');
      const close = code => { dialog.close(); dialog.remove(); fnError({ errorCode: code }); };
      cancel.onclick = () => close('I002');
      dialog.oncancel = e => { e.preventDefault(); if (!pay.disabled) close('I002'); };
      pay.onclick = async () => {
        pay.disabled = cancel.disabled = true;
        try {
          const response = await fetch('/__local/confirm', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orderId, amount }),
          });
          if (!response.ok) return close('I001');
          const form = document.createElement('form');
          form.method = 'POST';
          form.action = returnUrl;
          for (const [name, value] of Object.entries(await response.json())) {
            const input = document.createElement('input');
            Object.assign(input, { name, value, type: 'hidden' });
            form.append(input);
          }
          document.body.append(form);
          form.submit();
        } catch { close('I001'); }
      };
      document.body.append(dialog);
      dialog.showModal();
    },
  };
}
