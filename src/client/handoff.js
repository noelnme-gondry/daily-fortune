import { wireBirthForm, readForm, check } from './birth-form.js';
import { bookBirthError } from '../domain/book-edition.js';

async function request(action, body) {
  const response = await fetch('/api/commerce/handoff/' + action, {
    method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify(body),
    signal:AbortSignal.timeout(action === 'claim' ? 120000 : 15000),
  });
  if (!response.ok) throw new Error('요청할 수 없어요. 코드와 승인 상태를 확인하세요.');
  if (action !== 'claim') return response.json();
  if (!response.headers.get('content-type')?.startsWith('application/pdf')) throw new Error('파일 오류');
  const pdf = await response.blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(pdf);
  link.download = 'myod-book.pdf';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function section(root, kind, order) {
  const gift = kind === 'gift', receiving = !order;
  const title = gift ? (receiving ? '가족 선택권으로 내 운세책 등록' : '가족이 직접 생일을 입력하도록 초대') :
    (receiving ? '내 다른 기기에서 운세책 PDF 받기' : '다른 기기에서 이 PDF 한 번 받기');
  const panel = document.createElement('details');
  panel.className = 'card box';
  panel.innerHTML = `<summary>${title}</summary>
    <p class="hint">${receiving ? '코드를 만든 뒤 구매한 기기에서 해당 주문을 열고 코드를 승인해 주세요.' :
    '받을 기기에서 구매 보관함을 열고 만든 코드를 입력하세요. 본인이 확인한 기기의 코드만 승인하세요.'}
    코드는 5분간 한 번만 쓸 수 있어요. 보관함은 옮겨지지 않아요.</p>
    <p class="hint">${gift ? '등록하면 선택권 하나를 사용해요. 구매자가 이름과 출생 정보가 담긴 내 운세책을 보고 저장할 수 있어요. 등록 후 대상 변경은 불가능해요.' :
    'PDF에는 이름과 출생 정보가 들어 있어요. 본인 기기에서만 이용하세요.'}</p>
    <p><a href="/privacy/#fortune-purchase" target="_blank" rel="noopener">처리·보관 안내</a></p>
    ${receiving ? '<button type="button" class="sbtn" data-issue>받을 기기 코드 만들기</button>' : ''}
    <div data-step ${receiving ? 'hidden' : ''}>
      <label>받을 기기 코드<input class="input" autocomplete="off" data-code maxlength="24" ${receiving ? 'readonly' : ''}></label>
      ${gift && receiving ? '<label>구매자에게 직접 받은 확인 코드<input class="input" data-reply maxlength="16" autocomplete="off"></label>' : ''}
      <label class="check"><input type="checkbox" autocomplete="off">${gift ? '선택권 1개 사용과 출생 정보의 서버 처리·구매자 보관함 저장에 동의해요.' : '이 기기 간에 개인 PDF를 한 번 전달하는 데 동의해요.'}</label>
      <button type="button" data-confirm class="sbtn">${receiving ? (gift ? '선택권 1개로 등록하고 PDF 받기' : '승인된 PDF 받기') : '이 코드 승인'}</button>
    </div>
    <p role="status" style="overflow-wrap:anywhere"></p>
    <button type="button" data-revoke class="sbtn" hidden>코드 취소</button>`;
  root.append(panel);
  root.hidden = false;
  const get = s => panel.querySelector(s);
  const status = get('[role=status]'), step = get('[data-step]'), agree = get('[type=checkbox]');
  const issue = get('[data-issue]'), confirm = get('[data-confirm]'), cancel = get('[data-revoke]');
  const code = get('[data-code]');
  let active, timer, revision = 0;
  function expire(seconds) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      reset();
      status.textContent = '코드가 만료됐어요. 등록을 요청했다면 먼저 구매 보관함을 확인해 주세요.';
    }, Math.min(seconds || 300, 300) * 1000);
  }
  window.addEventListener('pagehide', () => { reset(); status.textContent = ''; });
  function reset() {
    clearTimeout(timer);
    revision++;
    step.querySelector('.pform')?.remove();
    active = null;
    step.hidden = receiving;
    code.value = '';
    code.readOnly = receiving;
    agree.checked = false;
    if (issue) issue.hidden = false;
    confirm.hidden = receiving;
    cancel.hidden = true;
    if (get('[data-reply]')) get('[data-reply]').value = '';
  }
  let busy = false;
  function on(button, fn) {
    button?.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      status.textContent = '요청 중이에요.';
      const version = revision;
      try { await fn(version); }
      catch {
        if (version !== revision) return;
        if (button === cancel || receiving) reset();
        if (button === cancel) {
          status.textContent = '취소 여부를 확인할 수 없어요. 이미 사용했거나 만료됐을 수 있어요. 이전 승인은 처음 발급한 뒤 5분 안에 만료됩니다.';
          return;
        }
        status.textContent = receiving && gift && button === confirm ?
          '다시 등록하지 말고 먼저 구매자 보관함에서 등록 여부와 남은 수량을 확인해 주세요.' :
          '연결과 코드를 확인해 주세요. 코드를 새로 만들면 이전 코드는 사라져요.';
      } finally { busy = false; }
    });
  }
  on(issue, async version => {
    const result = await request('issue', { kind });
    if (version !== revision) return;
    if (gift) {
      agree.parentElement.before(root.querySelector('template').content.cloneNode(true));
      wireBirthForm(step.querySelector('.pform'), ['g']);
    }
    expire(result.expiresIn);
    active = code.value = result.code;
    issue.hidden = true;
    step.hidden = confirm.hidden = cancel.hidden = false;
    status.textContent = '구매한 기기에서 이 코드를 승인해 주세요.';
    code.select();
  });
  on(cancel, async () => {
    await request('cancel', { code:active });
    reset();
    status.textContent = '코드를 취소했어요.';
  });
  on(confirm, async version => {
    const value = code.value.trim();
    if (!/^[a-f0-9]{24}$/.test(value) || !agree.checked) {
      status.textContent = '받을 기기 코드와 동의란을 확인해 주세요.';
      return;
    }
    const body = { kind, code:value, consent:true };
    if (receiving) {
      if (gift) {
        body.reply = get('[data-reply]').value.trim();
        body.person = readForm(step, 'g');
        const problem = check(body.person) || bookBirthError(body.person);
        if (problem || !body.person.name || !/^[a-f0-9]{16}$/.test(body.reply)) {
          status.textContent = problem || '이름과 구매자 확인 코드를 확인하세요.';
          return;
        }
      }
      await request('claim', body);
      if (version !== revision) return;
      reset();
      if (gift) issue.hidden = true;
      status.textContent = '다운로드 목록을 확인해 주세요. 다시 필요하면 구매자의 보관함에서 받을 수 있어요.';
    } else {
      // 서버가 승인 응답을 잃어버려도 수동 취소는 가능해야 한다.
      active = value;
      cancel.hidden = false;
      expire(300);
      const reply = await request('approve', { ...body, orderId:order.id });
      if (version !== revision) return;
      expire(reply.expiresIn);
      active = code.value = value;
      code.readOnly = true;
      confirm.hidden = true;
      cancel.hidden = false;
      status.textContent = gift ? '받는 분께 직접 알려줄 확인 코드 ' + reply.reply : '받을 기기에서 PDF 받기를 누르세요.';
    }
  });
}

export function handoffPanel(order) {
  const root = document.querySelector('[data-handoff]');
  if (!root || root.querySelector('details') || (!!order !== (root.dataset.handoff === 'approve'))) return;
  if (root.hasAttribute('data-pdf') && (!order || (order.productId === 'bundle' && !order.members && !order.legacyBundle))) section(root, 'pdf', order);
  if (root.hasAttribute('data-gift') && (!order || (order.credits && order.remaining > 0))) section(root, 'gift', order);
}
