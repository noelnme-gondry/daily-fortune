import { calculateTojeong, TojeongInputError } from '../domain/tojeong.js';
import { tojeongView } from './tojeong-view.js';
import { tojeongHeadline } from '../content/tojeong.js';
import { resultShareHtml, wireShare } from './share.js';
import { shareUrl, cleanName } from '../site/share-codec.js';
import { load, save, removeSaved, sessionLoad, sessionSave, listPeople, profileLabel, tojeongRevision } from './profile.js';
import { esc } from '../site/util.js';
import { readingControls, applyReadingPreferences, wireReadingPreferences } from './reading-preferences.js';
import { track, trackInputStart } from './analytics.js';
import { renderResultWithPartnerAd, clearResultWithPartnerAd } from './partner-ad.js';
import { isEnglish, tr } from '../i18n/runtime.js';
import { todayKST, isoDate } from '../engine/core.js';
import { birthDateError } from '../domain/birth-input.js';
import { syncBirthDate, wireBirthDate } from './lunar-choice.js';

const inputError = (message) => tr(message, ({
  '간지를 확인할 수 없습니다.': 'The stem–branch designation could not be identified.',
  '달력 종류와 생년월일을 확인해 주세요.': 'Check the calendar type and your birth date.',
  '존재하지 않는 날짜입니다. 양력·음력과 윤달 여부를 확인해 주세요.': 'This date does not exist. Check the solar/lunar calendar and leap-month setting.',
  '괘를 계산할 수 있는 날짜와 수가 아닙니다.': 'The date or values are not valid for a Tojeong calculation.',
  '태어난 음력 연도보다 앞선 해의 운세는 계산할 수 없습니다.': 'The target year cannot be earlier than your lunar birth year.',
  '이 해의 음력 날짜를 확인할 수 없습니다.': 'Lunar dates for this year could not be identified.',
  '음력 한 해의 범위를 확인할 수 없습니다.': 'The date range of this lunar year could not be identified.',
})[message] || (/현재 음력 자료로 계산할 수 있는 해는 (\d+)~(\d+)년입니다\./.test(message)
  ? message.replace(/현재 음력 자료로 계산할 수 있는 해는 (\d+)~(\d+)년입니다\./, 'Available lunar calendar data supports years $1–$2.')
  : 'The Tojeong reading could not be calculated. Check your entries.'));

export async function mountTojeong(root) {
  const form = root.querySelector('form'), out = root.querySelector('#tojeong-result');
  wireReadingPreferences(out);
  trackInputStart(form, 'tojeong');
  const field = (id) => form.querySelector(`#tj-${id}`);
  const persist = field('save'), status = field('storage-status');
  const activity = field('reading-status'), submit = form.querySelector('[type=submit]');
  const submitLabel = submit.textContent, storageHint = status.textContent;
  const offer = document.querySelector('[data-tojeong-offer]');
  function announce(message = '') {
    activity.textContent = message;
    activity.hidden = !message;
  }
  const targetYear = Number(root.dataset.year);
  wireBirthDate(form, 'tj');
  function fill(p) {
    if (!p) return;
    field('name').value = p.name || '';
    for (const k of ['y', 'm', 'd']) field(k).value = [...field(k).options].some((o) => +o.value === p[k]) ? p[k] : '';
    form.querySelector(`input[name="tj-calendar"][value="${p.calendar === 'lunar' ? 'lunar' : 'solar'}"]`).checked = true;
    syncBirthDate(form, 'tj', p);
  }
  function read() {
    return { name: field('name').value.trim().slice(0, 12), ...syncBirthDate(form, 'tj') };
  }
  const sameBirth = (a, b) => a && b && a.y === b.y && a.m === b.m && a.d === b.d &&
    a.calendar === b.calendar && !!a.leap === !!b.leap && (a.name || '') === (b.name || '');
  // 해설은 자기 괘 하나만 받는다(vite.config.js의 tojeongData). 같은 괘는 다시 받지 않는다.
  const readings = new Map();
  const reading = (code) => {
    const key = `${isEnglish() ? 'en/' : ''}${code}`;
    if (!readings.has(key)) {
      readings.set(key, fetch(`/data/tojeong/${key}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
        .catch((e) => { readings.delete(key); throw e; }));
    }
    return readings.get(key);
  };
  const showError = (message, inputError = false) => {
    clearResultWithPartnerAd(out);
    announce();
    field('error').textContent = message; field('error').hidden = false;
    if (!inputError) submit.textContent = tr('풀이 다시 불러오기', 'Retry loading my reading');
    if (inputError) {
      const inputs = ['y', 'm', 'd'].map(field);
      for (const input of inputs) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-errormessage', 'tj-error'); }
      (!field('leap').disabled && !field('leap').value ? field('leap') : inputs.find(input => !input.value) || inputs[2]).focus();
    }
    track('form_error', { tool: 'tojeong', entry_point: 'tojeong', error_field: inputError ? 'birth_date' : 'reading_load' });
  };
  let latest = 0, deleting = false, savingChoice = 0;
  let submitted = null, anonymous = false;
  let people = [], selectedId = '';
  const picker = field('saved-person');
  function invalidate({ recalculating = false } = {}) {
    latest++;
    submitted = null;
    announce();
    submit.textContent = submitLabel;
    if (offer) offer.hidden = true;
    out.removeAttribute('aria-busy');
    if (out.childElementCount || !recalculating) clearResultWithPartnerAd(out, { keepPosition: recalculating });
    field('error').hidden = true;
    for (const input of form.querySelectorAll('[aria-invalid]')) { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-errormessage'); }
  }
  out.addEventListener('change', event => {
    if (event.target.matches('.share-anonymous input')) anonymous = event.target.checked;
  });
  function edit(event) {
    if (!submitted || event.target === persist || event.target === picker) return;
    const draft = read();
    if (Object.keys(draft).every(key => draft[key] === submitted[key])) return;
    selectedId = picker.value = '';
    invalidate({ recalculating: true });
    status.textContent = storageHint;
    announce(tr('입력이 바뀌었습니다. 위 버튼을 다시 눌러 새 풀이를 확인하세요.', 'Your details changed. Press the button above again to see your new reading.'));
  }
  form.addEventListener('input', edit);
  form.addEventListener('change', edit);
  document.addEventListener('tojeong-cleared', () => {
    invalidate();
    persist.checked = false;
    selectedId = picker.value = '';
    fill({});
    status.textContent = tr('저장된 토정비결 정보를 삭제했습니다.', 'Your saved Tojeong information has been deleted.');
  });
  async function render(p, source) {
    const revision = tojeongRevision();
    invalidate({ recalculating: true });
    submitted = p;
    const token = latest;
    const current = () => revision === tojeongRevision() && token === latest;
    let result;
    if (!p.y || !p.m || !p.d) { showError(tr('생년월일을 모두 선택해 주세요.', 'Select your birth year, month and day.'), true); return false; }
    if (p.leap === null) { showError(birthDateError(p), true); return false; }
    try { result = calculateTojeong(p, targetYear); }
    catch (e) { showError(e instanceof TojeongInputError ? inputError(e.message) : tr('토정비결을 계산하지 못했습니다. 입력을 확인해 주세요.', 'The Tojeong reading could not be calculated. Check your entries.'), true); return false; }
    const dateError = birthDateError(p);
    if (dateError) { showError(dateError, true); return false; }
    if (source === 'form') {
      status.textContent = storageHint;
      track('calc_submit', { tool: 'tojeong', entry_point: 'tojeong' });
    }
    out.setAttribute('aria-busy', 'true');
    announce(tr('토정비결 풀이를 불러오고 있습니다.', 'Loading your Tojeong reading…'));
    try {
      const r = await reading(result.code);
      if (!current()) return false;
      renderResultWithPartnerAd(out, readingControls({ chart: false }) + tojeongView(result, r, p.name, { preview: root.dataset.preview === '1' }) + resultShareHtml(), { tool: 'tojeong', calc_origin: source, reading_date: isoDate(todayKST()) });
      applyReadingPreferences(out);
      const share = out.querySelector('.result-share');
      share.querySelector('.share-anonymous input').checked = anonymous;
      wireShare(share, shareFor(result, r, p.name), cleanName(p.name) ? shareFor(result, r, '') : null);
      announce();
      if (offer) offer.hidden = false;
      track('calc_result', { tool: 'tojeong', calc_origin: source, entry_point: 'tojeong', reading_date: isoDate(todayKST()) });
      if (source === 'form') track('calc_complete', { tool: 'tojeong', calc_origin: source, entry_point: 'tojeong', reading_date: isoDate(todayKST()) });
      return true;
    } catch {
      if (current()) {
        showError(tr('토정비결 해설을 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.', 'The Tojeong reading could not be loaded. Check your network connection and try again.'));
      }
      return false;
    } finally {
      if (token === latest) out.removeAttribute('aria-busy');
    }
  }
  form.addEventListener('change', (e) => {
    if (e.target === persist) {
      savingChoice++;
      tojeongRevision();
      try { sessionStorage.setItem('ohaeng:tojeong-save', String(persist.checked)); } catch { /* 저장이 제한되어도 계산 가능 */ }
    }
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (deleting) return;
    const before = latest, revision = tojeongRevision();
    if (before !== latest) return;
    const choice = savingChoice, remember = persist.checked;
    const p = read();
    track('calc_attempt', { tool: 'tojeong', entry_point: 'tojeong' });
    const pending = render(p, 'form');
    const token = latest;
    const current = () => revision === tojeongRevision() && token === latest;
    if (!(await pending) || !current()) return;
    // 직접 입력으로 바꾸지 않고 다시 조회한 사람은 새로고침 후에도 목록의 수정 사항을 따른다.
    const selected = people.find(person => person.id === selectedId);
    const linked = sameBirth(p, selected?.profile) ? { ...p, profileId: selected.id } : p;
    const temporary = sessionSave('tojeong', linked);
    if (remember && persist.checked && choice === savingChoice) {
      try {
        if (!await save('tojeong', linked, revision) || !current()) return;
        status.textContent = tr('토정비결 생일을 이 기기에 저장했습니다.', 'Your Tojeong birth date has been saved on this device.');
      } catch {
        if (!current()) return;
        status.textContent = tr('기기 저장에 실패했습니다. 결과는 계산되었지만 다음 방문에 복원되지 않을 수 있습니다.', 'The result was calculated, but could not be saved on this device. It may not be restored on your next visit.');
      }
    } else status.textContent = temporary ? tr('현재 탭에만 임시로 유지됩니다. 기존 기기 저장본은 삭제 버튼으로 지울 수 있습니다.', 'Kept temporarily in this tab only. Use the delete button to remove an older copy saved on this device.') : tr('이 브라우저에서는 저장할 수 없습니다. 현재 화면에서 결과를 확인하세요.', 'This browser cannot save your information. You can still read your result on this screen.');
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  form.querySelector('[data-tojeong-delete]').addEventListener('click', async () => {
    if (deleting) return;
    deleting = true;
    invalidate();
    persist.checked = false;
    try { await removeSaved('tojeong'); }
    catch { status.textContent = tr('삭제에 실패했습니다. 저장소 접근을 허용한 뒤 다시 시도해 주세요.', 'Deletion failed. Allow storage access and try again.'); }
    finally { deleting = false; }
  });
  out.addEventListener('click', (e) => {
    const button = e.target.closest('[data-tojeong-month][aria-controls]');
    if (!button) return;
    for (const b of out.querySelectorAll('[data-tojeong-month][aria-controls]')) {
      const selected = b === button;
      b.setAttribute('aria-pressed', String(selected));
      out.querySelector(`#${b.getAttribute('aria-controls')}`).hidden = !selected;
    }
  });
  form.inert = true;
  const initial = tojeongRevision();
  let stored, shared;
  try { stored = await load('tojeong'); shared = await load('a'); }
  catch { status.textContent = tr('저장소를 불러오지 못했습니다. 저장 없이 계산할 수 있습니다.', 'Saved information could not be loaded. You can calculate a reading without saving.'); }
  finally { form.inert = false; }
  if (initial !== tojeongRevision()) stored = null;
  persist.checked = !!stored;
  try { const preference = sessionStorage.getItem('ohaeng:tojeong-save'); if (preference !== null) persist.checked = preference === 'true'; } catch { /* 접근 제한 */ }
  const own = sessionLoad('tojeong') || stored;
  const p = own || sessionLoad('a') || shared;
  selectedId = p?.profileId || '';
  async function refreshPeople() {
    const revision = tojeongRevision();
    people = await listPeople();
    picker.closest('.profile-picker').hidden = people.length === 0;
    picker.innerHTML = `<option value="">${tr('직접 입력 · 새 사람', 'Enter details · new person')}</option>${people.map(person => `<option value="${esc(person.id)}">${esc(profileLabel(person.profile))} · ${person.profile.y}.${person.profile.m}.${person.profile.d}</option>`).join('')}`;
    picker.value = selectedId;
    if (revision !== tojeongRevision() || deleting) return;
    if (!selectedId) return;
    // 다른 탭에서는 수정된 ID 대신 남은 사람 목록을 알린다. 직접 고쳐 쓰는 중인 초안은 덮어쓰지 않는다.
    const selected = people.find(person => person.id === selectedId);
    if (!selected) {
      selectedId = picker.value = '';
      const previous = sessionLoad('tojeong');
      if (previous?.profileId) {
        const birth = { ...previous };
        delete birth.profileId;
        sessionSave('tojeong', birth);
      }
      return;
    }
    if (!sameBirth(selected.profile, submitted || p)) {
      await choose({ ...selected.profile, profileId: selected.id });
    }
  }
  async function choose(profile) {
    if (deleting) return;
    tojeongRevision();
    selectedId = profile.profileId || ''; picker.value = selectedId;
    fill(profile); sessionSave('tojeong', { ...read(), profileId: selectedId });
    await render(read(), 'device_restore');
  }
  picker.addEventListener('change', () => {
    const person = people.find(person => person.id === picker.value);
    if (person) choose({ ...person.profile, profileId: person.id });
    else { selectedId = ''; fill({}); invalidate(); }
  });
  document.addEventListener('profile-selected', event => { choose(event.detail.profile); });
  document.addEventListener('profiles-changed', () => { refreshPeople().catch(() => {}); });
  try { await refreshPeople(); } catch { /* The calculator works without saved people. */ }
  root.dataset.ready = 'true';
  if (initial !== tojeongRevision() || latest) return;
  if (p && !own) status.textContent += tr(' 저장된 사주 생일을 불러왔으며, 토정비결 정보는 별도로 저장합니다.', ' Your saved Saju birth date was loaded. Tojeong information is saved separately.');
  if (p) { fill(p); await render(read(), sessionLoad('tojeong') || sessionLoad('a') ? 'session_restore' : 'device_restore'); }
}

const ymd = (d) => `${d.y}.${d.m}.${d.d}`;
function shareFor(result, reading, name) {
  const n = cleanName(name), who = n ? tr(`${n}님`, n) : tr('나', 'My');
  const headline = tojeongHeadline(reading);
  return {
    kind: 'tojeong', url: shareUrl(location.origin, { k: 'tojeong', n, y: result.targetYear, g: result.code }),
    title: tr(`${who}의 ${result.targetYear}년 토정비결 ${result.code}괘`, `${n ? `${who}’s` : who} ${result.targetYear} Tojeong reading ${result.code}`), text: headline,
    card: { kicker: tr(`${who}의 ${result.targetYear}년 토정비결`, `${n ? `${who}’s` : who} ${result.targetYear} Tojeong reading`), big: tr(`${result.code}괘`, result.code), title: headline,
      lines: [[tr('상괘 · 중괘 · 하괘', 'Upper · Middle · Lower'), `${result.upper} · ${result.middle} · ${result.lower}`], [tr('풀이 기간', 'Reading period'), `${ymd(result.period.start)}~${ymd(result.period.end)}`]] },
  };
}
