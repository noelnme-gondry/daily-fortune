// 선택권 묶음 결제 이후: 한 사람씩 입력하거나 명단 파일을 올려 선택권을 쓰고 PDF를 받는다.
import { readForm, wireBirthForm, syncTime, check, inputErrorField } from './birth-form.js';
import { duplicateMemberPositions, rosterTextRows, parseRosterRows } from '../domain/bundle-roster.js';
import { readRosterFile } from '../domain/roster-file.js';
import { setLunarOptions } from './lunar-choice.js';
import { bookOrderTerms } from './bundle-purchase.js';
import { bookBirthError } from '../domain/book-edition.js';

const $ = (s, el = document) => el.querySelector(s);
const item = (text, cls) => { const li = document.createElement('li'); li.textContent = text; if (cls) li.className = cls; return li; };

// 첨부는 안쪽 프레임에 문서를 열지 않는다. 빈 바깥 문서의 load로 하위 탐색이
// 끝난 때를 감지한다. 파일 저장 완료를 추정하거나 응답 본문을 메모리에 담지 않는다.
function requestCreditFile(root, source, failed) {
  const holder = document.createElement('iframe');
  holder.hidden = true;
  holder.title = '선택권 파일 다운로드';
  root.append(holder);
  const doc = holder.contentDocument;
  doc.open();
  const frame = doc.createElement('iframe');
  frame.setAttribute('sandbox','allow-downloads');
  frame.referrerPolicy = 'no-referrer';
  function dispose() {
    holder.onload = frame.onload = frame.onerror = null;
    holder.remove();
  }
  // 브라우저가 다운로드 이벤트를 원래 프레임에 전달할 때까지 잠시 남겨 둔다.
  holder.onload = () => setTimeout(dispose, 200);
  frame.onload = frame.onerror = () => {
    dispose();
    failed();
  };
  frame.src = source;
  doc.append(doc.createElement('html'));
  doc.documentElement.append(frame);
  doc.close();
}

// 네이티브 첨부 다운로드를 유지한다. 오류 문서가 열려도 입력 중인 명단과 출생 정보는 이 화면에 남는다.
function wireCreditDownloads(root) {
  const selector = 'a[data-member-pdf], a[data-credit-zip], a[data-credit-batch-zip]';
  const attempts = new WeakMap();
  let sequence = 0;
  root.addEventListener('keydown', event => {
    if (event.repeat && event.key === 'Enter' && event.target.closest(selector)) event.preventDefault();
  });
  root.addEventListener('click', event => {
    const link = event.target.closest(selector);
    if (!link?.href || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button) return;
    event.preventDefault();
    if (link.hasAttribute('aria-disabled') || event.detail > 1) return;
    attempts.get(link)?.remove();
    const message = document.createElement('span');
    message.id = `credit-download-${++sequence}`;
    message.className = 'credit-download-message';
    message.setAttribute('role','status');
    link.after(message);
    link.setAttribute('aria-describedby',message.id);
    link.setAttribute('aria-disabled','true');
    message.textContent = '파일을 준비하고 있어요. 브라우저 다운로드 목록을 확인해 주세요.';
    const source = link.href;
    const start = document.activeElement;
    attempts.set(link,message);
    requestCreditFile(root,source,() => {
      if (attempts.get(link) !== message || !link.isConnected || source !== link.href) return;
      link.removeAttribute('aria-disabled');
      if (!message.isConnected) {
        link.after(message);
        link.setAttribute('aria-describedby',message.id);
      }
      message.classList.add('form-error');
      const name = link.dataset.memberPdf ? `${link.dataset.memberPdf}번 PDF` : 'ZIP';
      message.textContent = `${name} 파일을 받지 못했어요. 같은 링크에서 다시 시도해 주세요. 다시 등록할 필요는 없어요.`;
      if (document.activeElement === link || (link.hasAttribute('data-credit-batch-zip') &&
          document.activeElement === start && (start === document.body || start?.matches('[data-credit-upload]')))) {
        link.focus({preventScroll:true});
        link.scrollIntoView({block:'center',behavior:'instant'});
      }
    });
    // 첨부 성공은 브라우저가 별도 이벤트로 알려 주지 않는다. 연속 입력만 제한하고 완료로 간주하지 않는다.
    setTimeout(()=>{
      if (attempts.get(link) !== message || !link.hasAttribute('aria-disabled')) return;
      link.removeAttribute('aria-disabled');
      link.removeAttribute('aria-describedby');
      message.remove();
    },4000);
  });
}

// 명단을 떠난 방문 기록에 순번만 남긴다. 저장 인물이나 다른 주문과 공유하지 않는다.
function wireMemberReturn(root, focus) {
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || link.target) return;
    const index = root.contains(link) && Number(link.dataset.memberReading);
    if (!index && !history.state?.creditReturn) return;
    const state = { ...history.state };
    if (index) state.creditReturn = index;
    else delete state.creditReturn;
    history.replaceState(state, '');
  });
  function restore(target) {
    if (!target) return;
    requestAnimationFrame(() => {
      if (target.getClientRects().length && (document.activeElement === document.body || document.activeElement === target)) focus(target);
    });
  }
  const reading = index => Number.isInteger(index) && $(`[data-member-reading="${index}"]`, root);
  const fromReport = /^#credit-reading-([1-9]\d*)$/.exec(location.hash);
  if (fromReport || location.hash === '#credit-registration') {
    history.replaceState(history.state, '', location.pathname + location.search);
    restore(fromReport ? reading(Number(fromReport[1])) : $('#credit-registration', root));
  } else if (window.performance.getEntriesByType('navigation')[0]?.type === 'back_forward') {
    restore(reading(history.state?.creditReturn));
  }
  window.addEventListener('pageshow', event => {
    if (event.persisted) restore(reading(history.state?.creditReturn));
  });
}

export function mountCredits(order, { api, error, viewing }) {
  const root = $('[data-bundle-credits]');
  wireCreditDownloads(root);
  const path = `/orders/${encodeURIComponent(order.id)}`;
  const base = '/api/commerce' + path;
  const form = $('#credit-form', root), file = $('#credit-file', root), upload = $('[data-credit-upload]', root);
  const status = $('[data-credit-status]', root);
  let state = order, parsed = null, busy = false, revision = 0;
  let rows = [];
  const choices = new Map();
  const monthFields = $('[data-credit-months]', root);
  const duplicateNotice = $('[data-credit-duplicates]', root);
  const confirmDuplicates = $('input', duplicateNotice);
  const single = $('[data-consent=person]', root), batch = $('[data-consent=file]', root);
  const consent = section => $('input', section);
  const terms = bookOrderTerms(order);
  if (terms) {
    for (const [section, button] of [[single, $('[data-credit-submit]', root)], [batch, upload]]) {
      const line = document.createElement('p');
      line.id = `credit-${section.dataset.consent}-terms`;
      line.className = 'order-reference';
      line.textContent = terms;
      section.querySelector('label').before(line);
      for (const field of [consent(section),button]) {
        const ids = field.getAttribute('aria-describedby') || '';
        field.setAttribute('aria-describedby', `${line.id} ${ids}`.trim());
      }
    }
  }
  let uncertain = null, inputIssue = null;
  function clearFieldIssue() {
    if (!inputIssue) return;
    const { field, prior, alert } = inputIssue;
    field.removeAttribute('aria-invalid');
    if (prior) field.setAttribute('aria-describedby', prior);
    else field.removeAttribute('aria-describedby');
    alert.remove();
    inputIssue = null;
  }
  // 기존 등록과 겹친 명단의 재확인은 입력·순번을 바꾸거나 페이지를 떠나면 폐기한다.
  const repeats = new Map();
  function needsRepeat(section) {
    const repeat = repeats.get(section);
    return repeat && !repeat.input.checked;
  }
  function confirmRepeat(section, people, notice) {
    const { positions, confirmation } = notice;
    if (!Array.isArray(positions) || !positions.length || !positions.every(n => Number.isInteger(n) && n > 0 && n <= people.length) ||
        !/^[0-9a-f]{64}$/.test(confirmation)) return false;
    repeats.get(section)?.label.remove();
    const rows = positions.map(n => section === batch ? `${parsed.sourceLines[n - 1]}행` : people[n - 1].name);
    const label = document.createElement('label'), input = document.createElement('input');
    input.type = 'checkbox';
    input.autocomplete = 'off';
    input.dataset.creditRepeat = '';
    const text = document.createElement('span');
    const reason = notice.withinBatch ? '명단 안에서 중복되거나 이미 등록한 사람이 있어요' : '같은 연도의 선택권에 이미 등록한 사람과 일치해요';
    text.textContent = `${reason} (${rows.join(', ')}). 다시 등록하고 이번에 선택권 총 ${people.length}개를 사용하겠습니다.`;
    label.append(input, text);
    section.append(label);
    repeats.set(section, { label, input, confirmation });
    input.addEventListener('change', () => setBusy(false));
    status.textContent = '';
    setBusy(false);
    focus(input);
    return true;
  }
  function resetConsent(section) {
    repeats.get(section)?.label.remove();
    repeats.delete(section);
    if (section === single) $('[data-credit-submit]', root).disabled = busy || !!uncertain;
    consent(section).checked = false;
    if (!uncertain) {
      const alert = $('.form-error', section);
      alert.hidden = true;
      alert.textContent = '';
    }
  }
  function clearPageConsents() {
    confirmDuplicates.checked = false;
    resetConsent(single);
    resetConsent(batch);
    renderUpload();
  }
  window.addEventListener('pagehide', clearPageConsents);
  window.addEventListener('pageshow', event => {
    if (event.persisted) clearPageConsents();
  });
  function focus(el) {
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
  function warn(section, message, field) {
    const alert = field ? document.createElement('p') : $('.form-error', section);
    alert.textContent = message;
    alert.hidden = false;
    if (field) {
      alert.id = 'credit-input-error';
      alert.className = 'form-error';
      alert.setAttribute('role', 'alert');
      field.setAttribute('aria-invalid', 'true');
      const prior = field.getAttribute('aria-describedby') || '';
      field.setAttribute('aria-describedby', (prior + ' ' + alert.id).trim());
      const group = field.closest('.field');
      group.append(alert);
      inputIssue = { field, prior, alert, group };
    }
    focus(field || alert);
  }
  confirmDuplicates.addEventListener('change', () => { resetConsent(batch); renderUpload(); });
  consent(batch).addEventListener('change', renderUpload);
  function onPersonChange(event) {
    if (inputIssue?.group.contains(event.target)) clearFieldIssue();
    if (!single.contains(event.target)) resetConsent(single);
  }
  form.addEventListener('input', onPersonChange);
  form.addEventListener('change', onPersonChange);

  function showMonthChoices() {
    monthFields.replaceChildren();
    monthFields.hidden = parsed.ambiguous.length === 0;
    for (const { line, name, options } of parsed.ambiguous) {
      const label = document.createElement('label');
      label.textContent = `${line}행 · ${name}님의 생일을 골라 주세요.`;
      const select = document.createElement('select');
      select.className = 'input';
      setLunarOptions(select, options);
      select.addEventListener('change', () => {
        if (select.value) choices.set(line, select.value === 'true');
        else choices.delete(line);
        confirmDuplicates.checked = false;
        resetConsent(batch);
        parsed = parseRosterRows(rows, choices);
        renderUpload();
      });
      label.append(select);
      monthFields.append(label);
    }
  }

  function render() {
    const remaining = state.remaining ?? 0, members = state.members || [];
    $('[data-credit-agree]', single).textContent = `정보 처리에 동의하고 선택권 1개를 사용해 등록합니다. (잔여 ${remaining}개)`;
    $('[data-credits-remaining]', root).textContent = String(remaining);
    $('[data-credits-used]', root).textContent = state.credits ? `선택권 ${state.usableQuantity ?? state.quantity}개 중 ${members.length}개 사용` : `명단 ${members.length}명`;
    // 다른 사람의 풀이를 보는 중에는 등록 화면을 접고 목록만 남긴다.
    $('.credit-summary', root).hidden = Boolean(viewing);
    $('[data-credit-actions]', root).hidden = Boolean(viewing) || remaining < 1;
    $('[data-credit-members-section]', root).hidden = Boolean(viewing) || members.length === 0;
    $('[data-credit-members]', root).replaceChildren(...members.map(m => {
      const li = document.createElement('li');
      const name = document.createElement('span'); name.textContent = `${m.index}. ${m.name}`;
      const read = document.createElement('a'); read.href = `?orderId=${encodeURIComponent(state.id)}&member=${m.index}`; read.textContent = '풀이 보기';
      if (remaining === 0) read.dataset.memberReading = String(m.index);
      if (viewing === m.index) read.setAttribute('aria-current', 'page');
      const pdf = document.createElement('a'); pdf.href = `${base}/members/${m.index}/pdf`; pdf.textContent = 'PDF';
      pdf.dataset.memberPdf = String(m.index);
      read.setAttribute('aria-label', `풀이 보기 · ${m.index}번 ${m.name}`);
      pdf.setAttribute('aria-label', `PDF 다운로드 · ${m.index}번 ${m.name}`);
      li.append(name, read, pdf);
      return li;
    }));
    $('[data-credit-zip]', root).href = `${base}/pdf-zip`;
    $('[data-credit-zip]', root).textContent = `전체 ${members.length}명 PDF 다운로드 (ZIP)`;
    if (!viewing && remaining < 1 && state.credits && !status.textContent) status.textContent = '선택권을 모두 사용했습니다. 아래 목록에서 풀이를 보거나 PDF를 받으세요.';
    renderUpload();
  }
  function renderUpload() {
    const remaining = state.remaining ?? 0;
    const count = parsed?.people.length || 0;
    $('[data-credit-agree]', batch).textContent = count
      ? `정보 처리에 동의하고 ${count}명을 등록해 선택권 ${count}개를 사용합니다.`
      : '명단을 확인한 뒤 정보 처리에 동의해 주세요.';
    consent(batch).disabled = true;
    const errors = $('[data-credit-file-errors]', root), preview = $('[data-credit-preview]', root);
    duplicateNotice.hidden = !parsed?.duplicates?.length;
    if (duplicateNotice.hidden) confirmDuplicates.checked = false;
    if (!parsed) { errors.replaceChildren(); preview.replaceChildren(); preview.hidden = true; upload.disabled = true; upload.textContent = '명단 등록하고 PDF 만들기'; return; }
    const { people, errors: issues, examples, duplicates = [] } = parsed;
    const pending = (parsed.ambiguous || []).filter(row => !choices.has(row.line)).length;
    const over = people.length > remaining;
    $('[data-credit-file-status]', root).textContent = `등록할 사람 ${people.length}명 · 오류 ${issues.length}줄${pending ? ` · 생일 선택 필요 ${pending}명` : ''}${examples ? ` · 예시 ${examples}줄 제외` : ''} · 남은 선택권 ${remaining}개`;
    errors.replaceChildren(...issues.map(text => item(text)), ...(over ? [item(`남은 선택권보다 ${people.length - remaining}명 많습니다. 명단을 ${remaining}명 이하로 줄여 주세요.`)] : []), ...(!people.length && !issues.length && !pending ? [item('등록할 사람이 없습니다. 예시 줄 아래에 한 줄에 한 사람씩 적어 주세요.')] : []));
    preview.replaceChildren(...people.map((p, index) => {
      const calendar = p.calendar === 'lunar' ? (p.leap ? '음력 윤달' : '음력 평달') : '양력';
      const row = item(`${p.name} · ${calendar} ${p.y}.${p.m}.${p.d} · ${p.gender === 'M' ? '남' : '여'} · ${parsed.timeLabels[index]}`);
      row.value = parsed.sourceLines[index];
      return row;
    }));
    preview.hidden = people.length === 0;
    const blocked = busy || !!uncertain || issues.length > 0 || people.length === 0 || over || pending > 0;
    if (duplicates.length) {
      $('#credit-duplicate-lines', root).replaceChildren(...duplicates.map(lines =>
        item(`${lines.map(line => line + '행').join(', ')} · 선택권 ${lines.length}개 사용`)));
      $('span', duplicateNotice).textContent = `중복된 행도 각각 등록하고 선택권 총 ${people.length}개를 사용하겠습니다.`;
      confirmDuplicates.disabled = blocked;
      $('[data-credit-file-status]', root).textContent += ` · 중복된 정보 ${duplicates.length}건 ${confirmDuplicates.checked ? '확인함' : '확인 필요'}`;
    }
    consent(batch).disabled = blocked || (duplicates.length > 0 && !confirmDuplicates.checked);
    upload.disabled = consent(batch).disabled || !consent(batch).checked || !!needsRepeat(batch);
    upload.textContent = !blocked ? `${people.length}명 등록하고 PDF 만들기 (선택권 ${people.length}개 사용)` : '명단 등록하고 PDF 만들기';
  }
  function setBusy(value) {
    busy = value;
    form.inert = value;
    consent(single).disabled = value || !!uncertain;
    $('[data-credit-submit]', root).disabled = consent(single).disabled || !!needsRepeat(single);
    for (const { input } of repeats.values()) input.disabled = value || !!uncertain;
    file.disabled = value;
    monthFields.disabled = value;
    renderUpload();
  }
  async function latestOrder() {
    const latest = await api(path, undefined, AbortSignal.timeout(10000));
    if (latest?.id !== order.id || latest.status !== 'PAID' || !latest.credits ||
        latest.quantity !== order.quantity || bookOrderTerms(latest) !== terms || !Array.isArray(latest.members) ||
        latest.members.some((m, i) => m.index !== i + 1 || !m.name) ||
        latest.members.length < state.members.length || latest.remaining < 0 ||
        (latest.partialRefund && (!Number.isInteger(latest.usableQuantity) || latest.usableQuantity >= latest.quantity)) ||
        latest.remaining !== (latest.usableQuantity ?? latest.quantity) - latest.members.length) throw new Error('Invalid roster');
    return latest;
  }
  function reviewLatest(section, latest, submitted) {
    const start = state.members.length;
    const added = latest.members.slice(start);
    state = latest;
    uncertain = null;
    setBusy(false);
    resetConsent(batch);
    resetConsent(single);
    confirmDuplicates.checked = false;
    $('[data-credit-refresh]', section).hidden = true;
    render();
    const message = added.length
      ? `등록 내역이 바뀌었어요. ${start + 1}번부터 ${added.length}명이 추가됐고 선택권 ${state.remaining}개가 남았어요. 등록한 사람 목록을 확인하고 이미 등록한 사람은 다시 보내지 마세요.`
      : `${submitted ? '등록 응답을 확인하지 못했어요. 현재 새로 등록된 사람이 없습니다.' : '현재 등록 내역을 확인했어요.'} 남은 선택권은 ${state.remaining}개입니다. 명단을 다시 확인한 뒤 등록해 주세요.`;
    if (!state.remaining) {
      status.textContent = message;
      status.tabIndex = -1;
      focus(status);
    } else {
      status.textContent = '';
      warn(section, message);
    }
  }
  async function recover(section, submitted) {
    // 응답이 없었다고 등록이 안 된 것은 아니다. 재조회로 확인하기 전에는 두 경로 모두 잠근다.
    uncertain = { section, submitted };
    resetConsent(single);
    resetConsent(batch);
    const refresh = $('[data-credit-refresh]', section);
    refresh.disabled = true;
    try {
      reviewLatest(section, await latestOrder(), submitted);
    } catch {
      status.textContent = '';
      setBusy(false);
      refresh.hidden = false;
      refresh.disabled = false;
      warn(section, '등록 내역과 남은 선택권을 확인하지 못했어요. 다시 등록하지 말고 먼저 내역을 확인해 주세요.');
    }
  }
  for (const section of [single, batch]) {
    $('[data-credit-refresh]', section).addEventListener('click', () => {
      if (busy || uncertain?.section !== section) return;
      setBusy(true);
      recover(section, uncertain.submitted);
    });
  }
  async function register(section, people) {
    const privacyConsent = consent(section).checked;
    if (!privacyConsent) {
      warn(section, '등록할 정보와 사용할 선택권 수를 확인하고 정보 처리에 동의해 주세요.');
      focus(consent(section));
      return null;
    }
    if (needsRepeat(section)) {
      focus(repeats.get(section).input);
      return null;
    }
    const repeatConfirmation = repeats.get(section)?.confirmation;
    const confirmedDuplicates = section === batch && confirmDuplicates.checked ? duplicateMemberPositions(people) : undefined;
    const firstIndex = state.members.length + 1;
    let submitted = false;
    setBusy(true);
    status.textContent = '등록 내역을 확인하는 중입니다.';
    try {
      const latest = await latestOrder();
      if (latest.members.length !== firstIndex - 1 || latest.remaining !== state.remaining || latest.remaining < people.length) {
        reviewLatest(section, latest, false);
        return null;
      }
      submitted = true;
      status.textContent = `${people.length}명의 운세를 만드는 중입니다.`;
      const result = await api(path + '/members', { people, privacyConsent, firstIndex, repeatConfirmation, confirmedDuplicates }, AbortSignal.timeout(120000));
      if (result.added?.length !== people.length || result.added.some((m,i) => m.index !== firstIndex + i || !m.name) ||
          result.remaining !== latest.remaining - people.length) throw new Error('Registration not confirmed');
      state = { ...latest, remaining: result.remaining, members: [...latest.members, ...result.added] };
      resetConsent(batch);
      resetConsent(single);
      setBusy(false);
      return result;
    } catch (e) {
      if (submitted && e.repeatMembers && confirmRepeat(section, people, e.repeatMembers)) return null;
      if (submitted && [400, 402].includes(e.status)) {
        status.textContent = '';
        resetConsent(section);
        setBusy(false);
        warn(section, e.message);
        return null;
      }
      await recover(section, submitted);
      return null;
    }
  }

  wireBirthForm(form, ['r']);
  syncTime(form, 'r');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || uncertain) return;
    clearFieldIssue();
    error('');
    const p = readForm(form, 'r');
    const issue = !p.name ? '이름을 입력해 주세요. PDF 파일 이름과 풀이 제목에 들어갑니다.' : check(p) || bookBirthError(p);
    if (issue) {
      const target = { birth_date: p.leap === null ? '#r-leap' : '#r-y', gender: '[name="r-gender"]', birth_time: '#r-time' };
      warn(single, issue, $(!p.name ? '#r-name' : target[inputErrorField(p)], form));
      return;
    }
    const result = await register(single, [p]);
    if (result) location.assign(`?orderId=${encodeURIComponent(state.id)}&member=${result.added[0].index}`);
  });

  file.addEventListener('change', async () => {
    const current = ++revision, selected = file.files[0];
    resetConsent(batch);
    confirmDuplicates.checked = false;
    rows = []; choices.clear(); monthFields.replaceChildren(); monthFields.hidden = true;
    parsed = null; error('');
    if (!selected) { $('[data-credit-file-status]', root).textContent = ''; renderUpload(); return; }
    $('[data-credit-file-status]', root).textContent = '명단을 읽고 있습니다.';
    renderUpload();
    try {
      const content = readRosterFile(new Uint8Array(await selected.arrayBuffer()));
      if (current !== revision) return;
      rows = content.rows ?? rosterTextRows(content.text);
      parsed = parseRosterRows(rows);
      showMonthChoices();
    } catch {
      if (current !== revision) return;
      parsed = { people: [], errors: ['파일을 읽을 수 없습니다. 템플릿을 엑셀(.xlsx) 또는 CSV로 저장해 올려 주세요.'], examples: 0 };
    }
    renderUpload();
  });
  upload.addEventListener('click', async () => {
    if (busy || uncertain || upload.disabled || !parsed?.people.length || (parsed.duplicates?.length && !confirmDuplicates.checked)) return;
    error('');
    const result = await register(batch, parsed.people);
    if (result) {
      const { added } = result;
      parsed = null; file.value = ''; $('[data-credit-file-status]', root).textContent = '';
      rows = []; choices.clear(); monthFields.replaceChildren(); monthFields.hidden = true;
      const from = added[0].index, to = added.at(-1).index;
      // 구간마다 새 링크를 쓴다. 이전 구간의 연속 입력 제한과 늦은 응답을 이어받지 않는다.
      const box = $('[data-credit-batch]', root);
      const zip = document.createElement('a');
      zip.className = 'btn';
      zip.dataset.creditBatchZip = '';
      zip.href = `${base}/pdf-zip?from=${from}&to=${to}`;
      const range = from === to ? `${from}번` : `${from}~${to}번`;
      zip.textContent = `방금 등록한 ${added.length}명 PDF 다운로드 (ZIP) · ${range}`;
      box.replaceChildren(zip);
      box.hidden = false;
      status.textContent = `${added.length}명을 등록했습니다. ${range} PDF를 ZIP으로 요청했어요. 인원이 많으면 1~2분 걸릴 수 있어요. 다운로드가 시작되지 않으면 아래 링크에서 다시 받을 수 있어요.`;
      render();
      focus(zip);
      zip.click();
    }
  });

  root.hidden = false;
  render();
  if (!viewing) wireMemberReturn(root, focus);
}
