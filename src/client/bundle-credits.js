// 선택권 묶음 결제 이후: 한 사람씩 입력하거나 명단 파일을 올려 선택권을 쓰고 PDF를 받는다.
import { readForm, wireBirthForm, syncTime, check } from './birth-form.js';
import { birthDateError } from '../domain/birth-input.js';
import { rosterTextRows, parseRosterRows } from '../domain/bundle-roster.js';
import { readRosterFile } from '../domain/roster-file.js';
import { setLunarOptions } from './lunar-choice.js';

const $ = (s, el = document) => el.querySelector(s);
const item = (text, cls) => { const li = document.createElement('li'); li.textContent = text; if (cls) li.className = cls; return li; };

export function mountCredits(order, { api, error, viewing }) {
  const root = $('[data-bundle-credits]');
  const base = `/api/commerce/orders/${encodeURIComponent(order.id)}`;
  const form = $('#credit-form', root), file = $('#credit-file', root), upload = $('[data-credit-upload]', root);
  const status = $('[data-credit-status]', root);
  let state = order, parsed = null, busy = false, revision = 0;
  let rows = [];
  const choices = new Map();
  const monthFields = $('[data-credit-months]', root);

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
        parsed = parseRosterRows(rows, choices);
        renderUpload();
      });
      label.append(select);
      monthFields.append(label);
    }
  }

  function render() {
    const remaining = state.remaining ?? 0, members = state.members || [];
    $('[data-credits-remaining]', root).textContent = String(remaining);
    $('[data-credits-used]', root).textContent = state.credits ? `선택권 ${state.quantity}개 중 ${members.length}개 사용` : `명단 ${members.length}명`;
    // 다른 사람의 풀이를 보는 중에는 등록 화면을 접고 목록만 남긴다.
    $('.credit-summary', root).hidden = Boolean(viewing);
    $('[data-credit-actions]', root).hidden = Boolean(viewing) || remaining < 1;
    $('[data-credit-members-section]', root).hidden = Boolean(viewing) || members.length === 0;
    $('[data-credit-members]', root).replaceChildren(...members.map(m => {
      const li = document.createElement('li');
      const name = document.createElement('span'); name.textContent = `${m.index}. ${m.name}`;
      const read = document.createElement('a'); read.href = `?orderId=${encodeURIComponent(state.id)}&member=${m.index}`; read.textContent = '풀이 보기';
      if (viewing === m.index) read.setAttribute('aria-current', 'page');
      const pdf = document.createElement('a'); pdf.href = `${base}/members/${m.index}/pdf`; pdf.textContent = 'PDF';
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
    const errors = $('[data-credit-file-errors]', root), preview = $('[data-credit-preview]', root);
    if (!parsed) { errors.replaceChildren(); preview.hidden = true; upload.disabled = true; upload.textContent = '명단 등록하고 PDF 만들기'; return; }
    const { people, errors: issues, examples } = parsed;
    const pending = (parsed.ambiguous || []).filter(row => !choices.has(row.line)).length;
    const over = people.length > remaining;
    $('[data-credit-file-status]', root).textContent = `등록할 사람 ${people.length}명 · 오류 ${issues.length}줄${pending ? ` · 생일 선택 필요 ${pending}명` : ''}${examples ? ` · 예시 ${examples}줄 제외` : ''} · 남은 선택권 ${remaining}개`;
    errors.replaceChildren(...issues.map(text => item(text)), ...(over ? [item(`남은 선택권보다 ${people.length - remaining}명 많습니다. 명단을 ${remaining}명 이하로 줄여 주세요.`)] : []), ...(!people.length && !issues.length && !pending ? [item('등록할 사람이 없습니다. 예시 줄 아래에 한 줄에 한 사람씩 적어 주세요.')] : []));
    preview.replaceChildren(...people.map(p => item(`${p.name} · ${p.calendar === 'lunar' ? (p.leap ? '음력 윤달' : '음력') : '양력'} ${p.y}.${p.m}.${p.d} · ${p.gender === 'M' ? '남' : '여'} · ${p.noTime ? '시간 모름' : p.time || '시진'}`)));
    preview.hidden = people.length === 0;
    upload.disabled = busy || issues.length > 0 || people.length === 0 || over || pending > 0;
    upload.textContent = !upload.disabled ? `${people.length}명 등록하고 PDF 만들기 (선택권 ${people.length}개 사용)` : '명단 등록하고 PDF 만들기';
  }
  function setBusy(value) {
    busy = value;
    $('[data-credit-submit]', root).disabled = value;
    file.disabled = value;
    monthFields.disabled = value;
    renderUpload();
  }
  async function register(people) {
    const result = await api(`/orders/${encodeURIComponent(state.id)}/members`, { people, privacyConsent: true });
    state = { ...state, remaining: result.remaining, members: [...(state.members || []), ...result.added] };
    return result;
  }

  wireBirthForm(form, ['r']);
  syncTime(form, 'r');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    error('');
    const p = readForm(form, 'r');
    const issue = !p.name ? '이름을 입력해 주세요. PDF 파일 이름과 풀이 제목에 들어갑니다.' : check(p);
    if (issue) {
      error(issue);
      (!p.name ? $('#r-name', form) : p.leap === null ? $('#r-leap', form) : birthDateError(p) ? $('#r-y', form) : form.querySelector('[name="r-gender"]')).focus();
      return;
    }
    setBusy(true);
    status.textContent = `${p.name}님의 운세를 만드는 중입니다.`;
    try {
      const { added } = await register([p]);
      location.assign(`?orderId=${encodeURIComponent(state.id)}&member=${added[0].index}`);
    } catch (e) { status.textContent = ''; error(e.message); setBusy(false); }
  });

  file.addEventListener('change', async () => {
    const current = ++revision, selected = file.files[0];
    rows = []; choices.clear(); monthFields.replaceChildren(); monthFields.hidden = true;
    parsed = null; error(''); $('[data-credit-batch]', root).hidden = true;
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
    if (busy || !parsed?.people.length) return;
    error('');
    const people = parsed.people;
    setBusy(true);
    status.textContent = `${people.length}명의 운세를 만드는 중입니다.`;
    try {
      const { added } = await register(people);
      parsed = null; file.value = ''; $('[data-credit-file-status]', root).textContent = '';
      rows = []; choices.clear(); monthFields.replaceChildren(); monthFields.hidden = true;
      const from = added[0].index, to = added.at(-1).index;
      const zip = $('[data-credit-batch-zip]', root);
      zip.href = `${base}/pdf-zip?from=${from}&to=${to}`;
      zip.textContent = `방금 등록한 ${added.length}명 PDF 다운로드 (ZIP)`;
      $('[data-credit-batch]', root).hidden = false;
      status.textContent = `${added.length}명을 등록했습니다. PDF ${added.length}개를 만들어 ZIP으로 내려받습니다. 인원이 많으면 1~2분 걸릴 수 있어요. 다운로드가 시작되지 않으면 아래 버튼을 눌러 주세요.`;
      render();
      zip.click();
    } catch (e) { status.textContent = ''; error(e.message); }
    finally { setBusy(false); }
  });

  root.hidden = false;
  render();
}
