import { addStageNotes, laterMonths } from '../domain/life-stage.js';
import { bundleYear } from '../domain/book-edition.js';
// 계산기 페이지: 폼 ↔ 저장된 입력값 ↔ 결과 렌더링 ↔ 결과 공유
import {
  buildChart, ChartInputError, day, week, month, year, yearMonths,
  todayKST, addDays, isoDate, iljuSlug, pillarKo, pillarLabel, pillarH, josa,
} from '../engine/index.js';
import { tr, isEnglish } from '../i18n/runtime.js';
import { languagePath } from '../site/locale.js';
import { myodIlju } from '../content/myod-ilju.js';
import { ILJU_TAG } from '../content/knowledge.js';
import { load, save, removeSaved, sessionLoad, sessionSave, takeLegacy, toEngine, listPeople, profileLabel, withProfileReference,
  sameProfile, removedProfile, revisedProfile, syncProfileChanges, pendingProfileChanges } from './profile.js';
import { showProfileGuide, refreshReader } from './profile-navigation.js';
import { readingControls, applyReadingPreferences, wireReadingPreferences } from './reading-preferences.js';
import { chartCard, dayView, weekView, monthView, yearView, manseOverview, manseView } from './views.js';
import { resultShareHtml, wireShare } from './share.js';
import { shareUrl, characterCode, periodShareTitle, cleanName } from '../site/share-codec.js';
import { rememberChannel } from './campaign.js';
import { track, trackInputStart } from './analytics.js';
import { syncTime, fillForm, readForm, check, inputErrorField, wireBirthForm } from './birth-form.js';
import { renderResultWithPartnerAd, clearResultWithPartnerAd } from './partner-ad.js';
import { readingNavigation, nextToolsHtml } from '../site/tool-navigation.js';
import { wireReadingNavigation, syncReadingNavigation, recentArea, rememberArea } from './reading-navigation.js';
import { returnMonth, wireAnnualReturn, dailyMonthReturn, rememberDailyMonth, focusDailyReturn } from './month-visit.js';
import { esc } from '../site/util.js';
import { refreshPeriodContext } from './period-context.js';
import { zodiacHandoff } from './zodiac-handoff.js';
import { observeView } from './view-tracking.js';
import { wireReadingExplorer } from './reading-explorer.js';
import { watchHomeScreenReading } from './home-screen.js';
import { myodEnabled } from '../domain/design-experiment.js';
import { initCommerceLists } from './purchase-analytics.js';
import { comparisonDraft, mountFreeComparison, watchComparison } from './timing-reader.js';
import { dailyQuestions } from './questions.js';
import { arrangeReadingForm, personalizeOffer, showMonthOffer } from './myod-reading.js';

import { arrangeLetter } from './letter.js';

const $ = (s, el = document) => el.querySelector(s);
const scrollBehavior = event => event.detail === 0 || window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
const sexIdx = (p) => [...Array(60).keys()].find((n) => n % 10 === p.s && n % 12 === p.b);

const who = (name) => cleanName(name) ? tr(`${cleanName(name)}님`, cleanName(name)) : tr('나', 'Me');
const owner = (name) => isEnglish() ? (cleanName(name) ? `${cleanName(name)}’s` : 'My') : `${who(name)}의`;
const points = (score) => tr(`${score}점`, `${score} pts`);

// 결과 → 공유 카드 주소 + 이미지 카드 데이터
function shareFor(mode, res, ca, cb, today, yr) {
  const n = cleanName(ca.name);
  const o = location.origin;
  if (mode === 'today' || mode === 'tomorrow') {
    const r = res; const k = mode;
    return { kind: k, url: shareUrl(o, { k, n, s: r.overall.score, h: r.overall.headline, d: isoDate(r.date) }), title: tr(`${who(n)}의 ${r.date.m}월 ${r.date.d}일 운세 ${r.overall.score}점`, `${owner(n)} fortune for ${isoDate(r.date)}: ${r.overall.score} pts`), text: r.overall.headline,
      card: { kicker: tr(`${who(n)}의 ${r.date.m}월 ${r.date.d}일 운세`, `${owner(n)} fortune · ${isoDate(r.date)}`), big: points(r.overall.score), title: r.overall.headline, lines: r.cats.slice().sort((a, b) => b.score - a.score).slice(0, 3).map((c) => [c.name, points(c.score)]) } };
  }
  if (mode === 'week' || mode === 'month' || mode === 'year') {
    const r = res.report || res; const k = mode;
    const d = mode === 'year' ? '' : isoDate(r.days[0].date);
    const kicker = d ? periodShareTitle(k, n, d) : `${owner(n)} ${tr(`${yr}년 운세`, `${yr} fortune`)}`;
    return { kind: k, url: shareUrl(o, { k, n, s: r.overall.score, h: r.overall.headline, d, y: mode === 'year' ? yr : '' }), title: `${kicker} ${points(r.overall.score)}`, text: r.overall.headline,
      card: { kicker, big: points(r.overall.score), title: r.overall.headline, lines: r.cats.slice().sort((a, b) => b.score - a.score).slice(0, 3).map((c) => [c.name, points(c.score)]) } };
  }
  if (mode === 'lifetime' || mode === 'manseryeok') {
    const p = ca.pillars.day; const k = mode === 'lifetime' ? 'life' : 'manse';
    const index = sexIdx(p);
    const reading = myodEnabled() && !isEnglish() ? myodIlju(index) : null;
    const tag = ILJU_TAG[index];
    return { kind: k, url: shareUrl(o, { k, n, i: iljuSlug(p) }), title: tr(`${josa(who(n), '은/는')} ${pillarKo(p)}일주 — ${reading?.alias ?? tag.split(' — ')[0]}`, `${owner(n)} day pillar: ${pillarLabel(p)} — ${tag.split(' — ')[0]}`), text: reading?.text ?? tag,
      card: { kicker: tr(`${who(n)}의 사주`, `${owner(n)} saju`), big: tr(`${pillarKo(p)}일주 ${pillarH(p)}`, pillarLabel(p)), title: reading?.alias ?? tag, subtitle: reading?.text } };
  }
  if (mode === 'compatibility') {
    const r = res; const n2 = cleanName(cb.name);
    return { kind: 'compat', url: shareUrl(o, { k: 'compat', n, n2, s: r.total, h: r.headline }), title: tr(`${n || '나'} × ${n2 || '상대'} 궁합 ${r.total}점`, `${n || 'Me'} × ${n2 || 'Partner'} compatibility: ${r.total} pts`), text: r.headline, image: '/og-compat.png',
      card: { kicker: tr(`${n || '나'} × ${n2 || '상대'} 사주 궁합`, `${n || 'Me'} × ${n2 || 'Partner'} saju compatibility`), big: points(r.total), title: r.headline, lines: r.cats.slice(0, 4).map((c) => [`${c.name}`, points(c.score)]) } };
  }
  if (mode === 'story') {
    const st = res;
    const codes = st.stages.map((s) => characterCode(s.character.adj, s.character.portrait));
    return { kind: 'story', url: shareUrl(o, { k: 'story', n, a: st.arc.key, c: codes.join(',') }), title: tr(`사주로 본 ${who(n)}의 인생: ${st.arc.name}`, `${owner(n)} saju life story: ${st.arc.name}`), text: st.stages.map((s) => `${s.label} ${s.character.full}`).join(' → '), image: '/og-story.png',
      card: { kicker: tr(`사주로 본 ${who(n)}의 인생은`, `${owner(n)} saju life story`), big: st.arc.name, title: st.arc.desc.split('. ')[0] + '.', lines: st.stages.filter((_, i) => [0, 4, 8].includes(i)).map((s) => [s.ages, s.character.full]) } };
  }
  if (mode === 'rank') {
    const r = res;
    return { kind: 'rank', url: shareUrl(o, { k: 'rank', n, s: r.total, r: r.rank, w: r.withHour ? 1 : 0, t: r.tier.code }), title: tr(`${who(n)}의 사주는 ${r.of.toLocaleString('ko-KR')}가지 중 ${r.rank.toLocaleString('ko-KR')}위 (상위 ${r.pct}%)`, `${owner(n)} saju ranks #${r.rank.toLocaleString('en-US')} of ${r.of.toLocaleString('en-US')} (top ${r.pct}%)`), text: r.tier.name, image: '/og-rank.png',
      card: { kicker: tr(`${who(n)}의 사주 랭킹`, `${owner(n)} saju ranking`), big: tr(`${r.rank.toLocaleString('ko-KR')}위`, `#${r.rank.toLocaleString('en-US')}`), title: tr(`${r.tier.name} · 상위 ${r.pct}%`, `${r.tier.name} · top ${r.pct}%`), lines: [[tr('사주 점수', 'Saju score'), tr(`${r.total}점 (평균 ${r.avgTotal}점)`, `${r.total} pts (average ${r.avgTotal})`)], [tr('전체', 'Total'), tr(`${r.of.toLocaleString('ko-KR')}가지 사주 중`, `${r.of.toLocaleString('en-US')} chart combinations`)], ...r.cats.slice().sort((a, b) => a.pct - b.pct).slice(0, 2).map((k) => [k.name, tr(`상위 ${k.pct}%`, `Top ${k.pct}%`)])] } };
  }
  return null;
}

export async function mount(root) {
  const entryPoint = root.dataset.tool;
  let originEntry = entryPoint;
  const mode = entryPoint === 'home' ? 'today' : entryPoint;
  const rankTool = mode === 'rank' ? await import('./rank-tool.js') : null;
  const storyTool = mode === 'story' ? await import('./story-tool.js') : null;
  const compatTool = mode === 'compatibility' ? await import('./compat-tool.js') : null;
  const lifeTool = mode === 'lifetime' ? await import('./life-tool.js') : null;
  const form = $('#tool-form', root);
  const daily = mode === 'today' || mode === 'tomorrow';
  const compact = myodEnabled() && ['today', 'tomorrow', 'week', 'month', 'year'].includes(mode);
  const refreshSaveButton = compact ? arrangeReadingForm(form) : null;
  const publicReading = compact ? root.parentElement.querySelector('.m-public-reading') : null;
  const handoff = daily ? zodiacHandoff(location.search, location.hash) : null;
  // 띠별 상세에서 넘어온 입력·계산·결과는 entry_point=zodiac으로 묶어 집계한다(주소 쿼리는 GA로 보내지 않는다).
  if (handoff) { originEntry = 'zodiac'; if (document.body.hasAttribute('data-paid-readings')) rememberChannel('zodiac'); }
  trackInputStart(form, mode, originEntry);
  const out = $('#result', root);
  const dailyComparison = compact && daily && !isEnglish() && document.body.hasAttribute('data-questions');
  const hasComparison = mode === 'month' && !isEnglish() && document.body.hasAttribute('data-questions');
  const wantsComparison = () => hasComparison && location.hash === '#compare';
  if (hasComparison) watchComparison(out);
  if (compact && mode === 'year') wireAnnualReturn(out);
  // 결과 DOM이 새로 생성되는 경우에도 뒤로 가기에서 예시를 열었던 링크로 돌아간다.
  const navigationType = window.performance.getEntriesByType('navigation')[0]?.type;
  const returning = navigationType === 'back_forward';
  const offerReturnArea = returning && history.state?.monthVisit?.kind !== 'daily'
    ? history.state?.readingOfferArea : null;
  let dailyReturn;
  out.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const monthOffer = event.target.closest('#month-offer');
    if (monthOffer && event.target.closest('a')) {
      rememberDailyMonth(event, monthOffer, isoDate(today), bundleYear(today));
      return;
    }
    const offer = event.target.closest('[data-reading-offer] [data-commerce-select]')?.closest('[data-reading-offer]');
    if (offer) history.replaceState({ ...history.state, readingOfferArea: offer.dataset.readingOffer, fromContents: !!event.target.closest('[data-all-chapters]') }, '');
  });
  wireReadingExplorer(out);
  wireReadingPreferences(out);
  let updateMonthOffer;
  wireReadingNavigation(out, (key, explicit) => {
    if (explicit && dailyComparison) rememberArea(key, currentInputs?.a);
    if (key !== 'summary' && updateMonthOffer?.(key)) initCommerceLists();
  });
  rankTool?.wireRankReveal(out);
  if (handoff) {
    const notice = document.createElement('p');
    notice.className = 'reading-handoff-note';
    notice.textContent = handoff.notice;
    form.before(notice);
    form.querySelector('[type="submit"]').textContent = handoff.buttonLabel;
  }
  const seenHandoffs = new Set();
  let stopHandoffView;
  let today = todayKST();
  const pair = mode === 'compatibility';
  const yr = +(root.dataset.year || today.y);
  const tabMode = mode === 'year' ? `year${yr}` : mode;
  let stopMatches;
  let currentInputs;
  let currentChart;
  let selectedDateButton;
  let submitting = false;
  let editing = false;
  function syncFormVisibility() {
    if (!root.classList.contains('has-result')) return;
    form.hidden = !editing;
    if (compact) out.hidden = editing;
    root.querySelectorAll('[data-edit-profile]').forEach(button => button.setAttribute('aria-expanded', String(!form.hidden)));
  }

  wireBirthForm(form, pair ? ['a', 'b'] : ['a']);

  function focusComparison(target) {
    target.focus({ preventScroll: true });
    const align = () => {
      if (document.activeElement === target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
    };
    align();
    document.fonts.ready.then(align);
  }
  function focusResult() {
    const comparison = wantsComparison() && $('#compare[open] summary', out);
    if (comparison) return focusComparison(comparison);
    const area = handoff && /^#reading-[a-z]+$/.test(location.hash) && out.querySelector(location.hash);
    const summary = area || (handoff && out.querySelector('#reading-' + handoff.key)) || $('#reading-summary', out) || out;
    summary.tabIndex = -1;
    summary.focus({ preventScroll: true });
    // 페이지 이동 직후에는 스타일과 글꼴이 적용되면서 결과의 위치가 바뀐다.
    const scroll = () => document.fonts.ready.then(() => {
      if (document.activeElement === summary) (compact && !area && !handoff ? out : summary).scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    });
    if (document.readyState === 'complete') scroll();
    else window.addEventListener('load', scroll, { once: true });
  }

  function showError(msg, person = 'a') {
    let el = $('.form-error', form);
    form.querySelectorAll('[aria-invalid]').forEach(input => { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-errormessage'); });
    if (!msg) {
      if (el) { el.hidden = true; el.textContent = ''; }
      return;
    }
    if (!el) {
      el = document.createElement('p');
      el.id = 'tool-form-error';
      el.className = 'form-error';
      el.setAttribute('role', 'alert');
    }
    form.hidden = false;
    root.querySelectorAll('[data-edit-profile]').forEach(button => button.setAttribute('aria-expanded', 'true'));
    stopMatches?.();
    clearResultWithPartnerAd(out);
    if (daily) watchHomeScreenReading('personal_daily', null);
    root.classList.remove('has-result');
    if (publicReading) publicReading.open = true;
    currentInputs = null;
    const dateInputs = ['y', 'm', 'd'].map(id => $(`#${person}-${id}`, form));
    const emptyInputs = dateInputs.filter(input => !input.value);
    const input = readForm(form, person);
    const errorField = inputErrorField(input);
    const invalid = input.leap === null ? [$(`#${person}-leap`, form)] : errorField === 'gender' ? [...form.querySelectorAll(`[name="${person}-gender"]`)] : errorField === 'birth_time' ? [$(`#${person}-time`, form)] : dateInputs[0].validity.patternMismatch ? [dateInputs[0]] : emptyInputs.length ? emptyInputs : dateInputs;
    const target = errorField === 'gender' ? invalid[0] : invalid.find(input => !input.value) || invalid.at(-1);
    const field = target.closest('.field');
    field.querySelector('legend').after(el);
    el.hidden = false;
    el.textContent = msg;
    for (const input of invalid) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-errormessage', el.id); }
    target.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'nearest' });
    track('form_error', { tool: mode, entry_point: originEntry, error_field: errorField });
  }

  function render(a, b, source) {
    const refreshing = source === 'date_refresh' || source === 'profile_edit';
    const comparison = hasComparison && refreshing ? comparisonDraft(out) : null;
    const hideNames = refreshing && $('.share-anonymous input', out)?.checked;
    // 궁합에서 저장된 상대는 개인 풀이의 검증·요약·재계산에 포함하지 않는다.
    b = pair ? b : null;
    const fresh = todayKST();
    const changed = isoDate(fresh) !== root.dataset.date;
    today = fresh;
    root.dataset.date = isoDate(today);
    if (changed) refreshPeriodContext(root, mode, today, { personal: !handoff?.date });
    const errA = check(a), errB = b && check(b);
    if (errA || errB) { showError(errA || errB, errA ? 'a' : 'b'); return false; }
    let ca, cb;
    let calculatingPerson = 'a';
    try {
      ca = buildChart(toEngine(a));
      if (pair) { calculatingPerson = 'b'; cb = buildChart(toEngine(b)); }
    } catch (e) {
      showError(e instanceof ChartInputError ? e.message : tr("입력한 날짜를 확인해 주세요.", "Please check the date you entered."), calculatingPerson);
      return false;
    }
    showError('');
    const details = p => `${p.name ? `${profileLabel(p)} · ` : ''}${p.calendar === 'lunar' ? tr('음력', 'Lunar') : tr('양력', 'Solar')}${p.leap ? tr(' 윤달', ' leap month') : ''} ${p.y}.${p.m}.${p.d} · ${p.gender === 'F' ? tr('여성', 'Female') : tr('남성', 'Male')} · ${p.noTime ? tr('시간 모름', 'Time unknown') : p.timeMode === 'branch' ? tr('시진 입력', 'Hour-period input') : p.time || tr('시간 모름', 'Time unknown')}`;
    const profileActions = `<button type="button" class="sbtn result-edit-top" data-edit-profile aria-controls="tool-form" aria-expanded="false">${tr('출생 정보 수정', 'Edit birth details')}</button>`;
    const switchPerson = `<button type="button" class="sbtn" data-manage-profiles aria-controls="profile-manager" aria-haspopup="dialog">${tr('다른 사람 선택', 'Choose a person')}</button>`;
    let html = `<section class="applied-profile" aria-label="${tr('이 풀이에 적용한 출생 정보', 'Birth details used for this reading')}"><div><strong>${tr('이 풀이의 출생 정보', 'Details used for this reading')}</strong><p>${esc(details(a))}${b ? `<br>${esc(details(b))}` : ''}</p></div>${compact ? `<div class="m-profile-actions">${profileActions}${switchPerson}</div>` : profileActions}</section>` + readingNavigation(tabMode, today, compact) + (compact ? '' : readingControls());
    let res;
    let leaderRank;
    if (daily) {
      const tomorrow = addDays(today, 1);
      const target = handoff?.date || (mode === 'today' ? today : tomorrow);
      const dayType = isoDate(target) === isoDate(tomorrow) ? 'tomorrow' : isoDate(target) === isoDate(today) ? 'today' : 'dated';
      res = day(ca, target, dayType);
      addStageNotes(ca, target, res);
      html += dayView(res, { scope: 'reading', chart: ca, dayType });
    }
    else if (mode === 'week') {
      res = week(ca, today, { published:true, today });
      addStageNotes(ca, today, res);
      html += weekView(res, today);
    }
    else if (mode === 'month') { res = month(ca, today.y, today.m, { published:true, today }); addStageNotes(ca, today, res); html += monthView(res, today); }
    else if (mode === 'year') { res = year(ca, yr, 'this', { today }); addStageNotes(ca, today, res); html += yearView(res, laterMonths(ca, today, yearMonths(ca, yr)), today, { detailed: ['full', 'locked'].includes(root.dataset.annualTier), locked: root.dataset.annualTier === 'locked' }); }
    else if (mode === 'lifetime') { res = lifeTool.lifetime(ca, today); html += lifeTool.lifeView(res, ca, today, { preview: root.dataset.preview === '1' }); }
    else if (mode === 'compatibility') { res = compatTool.compat(ca, cb, today); html += compatTool.compatView(res, ca, cb, today); }
    else if (mode === 'manseryeok') { html += manseOverview(ca, a, today) + manseView(ca, today); }
    else if (mode === 'story') { res = storyTool.lifeStory(ca, today); html += storyTool.storyView(res, ca); }
    else if (mode === 'rank') {
      res = rankTool.sajuRank(ca, rankTool.RANK_TABLE);
      // 밤 자시·절기 경계도 시간 제외 입력과 일치하도록 생년월일에서 다시 계산한다.
      leaderRank = rankTool.sajuRank(buildChart(toEngine({ ...a, noTime: true })), rankTool.RANK_TABLE);
      html += rankTool.rankView(res, ca, leaderRank);
    }
    if (!pair && mode !== 'manseryeok') html += `<section class="chart-disclosure">${chartCard(ca, a, today, { compact })}</section>`;
    html += '<div class="result-action-group">';
    const share = shareFor(mode, res, ca, cb, today, yr);
    if (share) {
      const shareHtml = resultShareHtml();
      html += rankTool ? `<div class="rank-share" id="rank-share" data-rank-locked hidden>${shareHtml}</div>` : shareHtml;
    }
    html += nextToolsHtml(mode, today);
    if (compact) html += '<span class="hint" data-result-storage role="status"></span>';
    else html += `<div class="result-actions"><button type="button" class="sbtn" data-save-result>${tr('다음에 바로 보기: 이 기기에 저장', 'Save on this device for next time')}</button><span class="hint" data-result-storage role="status"></span></div>`;
    if (a.noTime || b?.noTime) html += `<p class="hint">${tr('시간 모름으로 시주를 제외했습니다. 시간을 알면 입력 정보에서 추가할 수 있어요.', 'The unknown birth time omits the hour pillar. Add the time in your details when available.')}</p>`;
    html += '</div>';
    if (pair) html += compatTool.compatMatchesShell(ca, cb);
    stopMatches?.();
    const readingDate = isoDate(res?.date || today);
    const resume = dailyComparison && source === 'session_restore' && !handoff && !location.hash &&
      !offerReturnArea && !returning ? recentArea(a) : undefined;
    const offerArea = offerReturnArea || (handoff?.overview ? undefined : handoff?.key) || resume;
    updateMonthOffer = null;
    const renderOffer = compact && daily && !isEnglish() ? offer => {
      const edition = bundleYear(today);
      if (mode !== 'today') return personalizeOffer(offer, ca, edition);
      const hashArea = location.hash.match(/^#reading-([a-z]+)$/)?.[1];
      // 일부 브라우저는 navigation 항목을 제공하지 않는다. 이 기록에 직접 남긴 표시와 세션이 모두 일치해야 한다.
      dailyReturn = (returning || !navigationType) && source === 'session_restore' && dailyMonthReturn(isoDate(today),edition);
      updateMonthOffer = showMonthOffer(offer, ca, edition, res.cats, dailyReturn?.area || hashArea || offerArea,
        out.querySelector('.daily-cats'), dailyReturn?.month);
    } : null;
    renderResultWithPartnerAd(out, html, { tool: mode, calc_origin: source, reading_date: readingDate }, offerArea, renderOffer);
    // 저장 버튼은 결과를 다 읽기 전에도 보이게 요약 바로 아래에 둔다.
    const saveRow = out.querySelector('.result-actions'), summaryBox = out.querySelector('[data-result-summary]');
    if (saveRow && summaryBox && summaryBox.parentElement === out) { saveRow.classList.add('is-top'); summaryBox.after(saveRow); }
    const banner = out.querySelector('.lucky-banner');
    if (banner) {
      out.append(banner);
    }
    if (myodEnabled()) arrangeLetter(out, mode, ca, res, source.endsWith('_restore') && annualReturn);
    if (hasComparison) mountFreeComparison(out, ca, today, comparison, a);
    if (dailyComparison && (!handoff?.date || readingDate === isoDate(today) || readingDate === isoDate(addDays(today, 1)))) {
      dailyQuestions(out, ca, today, a);
      initCommerceLists();
    }
    if (!compact) applyReadingPreferences(out);
    if (handoff) {
      stopHandoffView?.();
      const body = out.querySelector('#reading-' + handoff.key + ' .daily-outlook');
      if (body) stopHandoffView = observeView(body, 'personal_area_view', seenHandoffs, {
        area: handoff.key, reading_date: readingDate, tool: mode, entry_point: 'zodiac', handoff_match: true,
      }, readingDate + ':' + handoff.key);
    }
    syncReadingNavigation(out, resume ? '#reading-' + resume : location.hash);
    currentInputs = { a, b };
    currentChart = ca;
    if (mode === 'rank') rankTool.mountRankLeaders($('.rank-leaders', out), leaderRank);
    if (pair) stopMatches = compatTool.mountCompatMatches($('.compat-matches', out), { a: toEngine(a), b: toEngine(b) }, { a: ca, b: cb }, today);
    root.classList.add('has-result');
    if (publicReading && !refreshing) publicReading.open = publicReading.contains(document.getElementById(location.hash.slice(1)));
    // 계산에 적용한 정보만 요약하고, 편집은 모든 화면에서 명시적으로 연다.
    editing = false;
    syncFormVisibility();
    if (daily) {
      const area = handoff && out.querySelector('#reading-' + handoff.key);
      watchHomeScreenReading('personal_daily', (area || out.querySelector('.daily-cats'))?.querySelector('[data-daily-outlook]'));
    }
    const savedEntry = $('[data-saved-entry]', root);
    if (savedEntry) savedEntry.hidden = true;
    if (share) {
      const anonymous = cleanName(ca.name) || cleanName(cb?.name)
        ? shareFor(mode, res, { ...ca, name: '' }, cb && { ...cb, name: '' }, today, yr) : null;
      const bar = $('.result-share', out);
      if (hideNames && anonymous) $('.share-anonymous input', bar).checked = true;
      wireShare(bar, share, anonymous);
    }
    if (dailyComparison) {
      import('./comparison-save.js').then(m => m.resumeComparison(out, a)).catch(() => {});
    }
    const ev = { tool: mode, calc_origin: source, entry_point: originEntry, reading_date: readingDate };
    track('calc_result', ev);
    if (originEntry === 'zodiac') {
      const route = source === 'form' ? 'manual' : source === 'device_restore' ? 'device' :
        source === 'session_restore' ? 'session' : 'other';
      track('zodiac_personal_result', { result_route: route, tool: mode });
    }
    if (source === 'form') track('calc_complete', ev);
    // 기존 이벤트 이름은 유지하되 개인 결과·등급은 분석 도구로 보내지 않는다.
    if (mode === 'story') track('story_result');
    if (mode === 'rank') track('rank_result');
    if (mode === 'compatibility') track('compat_result');
    return true;
  }

  const storageStatus = $('[data-storage-status]', form);
  const persist = $('#save-device', form);
  form.inert = true;
  let savedA, savedB;
  try { await syncProfileChanges(); await listPeople(); [savedA, savedB] = await Promise.all([load('a'), load('b')]); }
  catch { storageStatus.textContent = tr("저장소를 불러오지 못했습니다. 저장 없이 계산할 수 있습니다.", "Could not load saved details. You can still calculate without saving."); }
  finally { form.inert = false; }
  persist.checked = !!savedA;
  try { const preference = sessionStorage.getItem('ohaeng:save-device'); if (preference !== null) persist.checked = preference === 'true'; } catch { /* 접근 제한 */ }
  refreshSaveButton?.();
  persist.addEventListener('change', () => { track('profile_save_toggle', { tool: mode, save_enabled: persist.checked }); try { sessionStorage.setItem('ohaeng:save-device', String(persist.checked)); } catch { /* 접근 제한 */ } });
  const legacy = ['a', 'b'].map(takeLegacy);
  if (legacy.some(Boolean)) storageStatus.textContent = tr("이전 버전에서 자동 저장된 입력을 불러왔습니다. 다음 방문에도 쓰려면 ‘이 기기에 저장’을 선택하세요.", "Loaded details saved by an earlier version. Select “Save on this device” to keep them for future visits.");
  let a0 = sessionLoad('a') || savedA || legacy[0];
  let b0 = sessionLoad('b') || savedB || legacy[1];
  fillForm(form, 'a', a0);
  if (pair) fillForm(form, 'b', b0);
  for (const p of pair ? ['a', 'b'] : ['a']) syncTime(form, p);
  let restoreOrigin = sessionLoad('a') ? 'session_restore' : savedA ? 'device_restore' : 'legacy_restore';
  try {
    const handoff = JSON.parse(sessionStorage.getItem('myod:calc-handoff'));
    sessionStorage.removeItem('myod:calc-handoff');
    if (handoff?.path === location.pathname && Date.now() - handoff.at >= 0 && Date.now() - handoff.at < 60000) { restoreOrigin = 'form'; originEntry = 'home'; }
  } catch { /* 분석용 출처 전달 실패는 계산을 막지 않는다. */ }
  const annualReturn = compact && mode === 'year' && returnMonth('annual');
  const restoredResult = (entryPoint !== 'home' || compact) && a0 && (!pair || b0) && render(a0, b0, restoreOrigin);
  const savedEntry = $('[data-saved-entry]', root);
  if (restoredResult && entryPoint === 'home') document.querySelector('.m-home')?.prepend(root);
  if (!restoredResult && savedEntry && a0 && !check(a0)) {
    const restored = readForm(form, 'a');
    if (compact) $('[data-edit-profile]', savedEntry).textContent = tr('정보 수정', 'Edit details');
    savedEntry.hidden = false;
    form.hidden = true;
    const calendar = a0.calendar === 'lunar' ? tr('음력', 'Lunar') : tr('양력', 'Solar');
    const gender = a0.gender === 'F' ? tr('여성', 'Female') : tr('남성', 'Male');
    const time = a0.noTime ? tr('시간 모름', 'Time unknown') : a0.timeMode === 'branch' ? tr('시진 입력', 'Hour-period input') : a0.time;
    $('[data-saved-summary]', savedEntry).textContent = `${compact && a0.name ? a0.name + ' · ' : ''}${calendar} ${a0.y}.${a0.m}.${a0.d} · ${gender} · ${time}`;
    $('[data-saved-result]', savedEntry).addEventListener('click', () => {
      track('saved_result_open', { tool: mode });
      if (render(restored, null, restoreOrigin)) focusResult();
    });
  }
  const slots = pair ? ['a', 'b'] : ['a'];
  const picker = slot => $(`[data-profile-picker="${slot}"]`, form);
  async function refreshPeople(change = {}) {
    const people = await listPeople();
    for (const slot of slots) {
      const select = picker(slot), selected = select.value || (slot === 'a' ? a0 : b0)?.profileId;
      const recent = compact && sessionLoad(slot);
      const temporary = recent && !recent.profileId && !check(recent);
      select.closest('.profile-picker').hidden = people.length === 0 && !temporary;
      select.innerHTML = `<option value="">${tr('직접 입력 · 새 사람', 'Enter details · new person')}</option>${people.map(person => `<option value="${esc(person.id)}">${esc(profileLabel(person.profile))} · ${person.profile.y}.${person.profile.m}.${person.profile.d}</option>`).join('')}`;
      if (temporary) {
        const label = tr('최근 입력', 'Last entry') + ' · ' + profileLabel(recent);
        select.add(new window.Option(label, 'recent'), 0);
      }
      select.value = temporary && (!selected || selected === 'recent') ? 'recent' : people.some(person => person.id === selected) ? selected : '';
      if (selected && change.deleted === selected) {
        if (slot === 'a') a0 = null; else b0 = null;
      }
      if (change.deleted && currentInputs?.[slot]?.profileId === change.deleted) {
        currentInputs = null; currentChart = null; stopMatches?.();
        clearResultWithPartnerAd(out); root.classList.remove('has-result');
        if (publicReading) publicReading.open = true;
        if (daily) watchHomeScreenReading('personal_daily', null);
        if (savedEntry) savedEntry.hidden = true;
        form.hidden = false;
        storageStatus.textContent = tr('저장 정보가 삭제되었습니다. 화면의 입력은 직접 바꾸거나 새로 저장할 수 있습니다.', 'Saved person deleted. You can change the current form or save it again.');
      }
      if (selected && change.edited === selected) {
        const person = people.find(person => person.id === selected);
        const original = slot === 'a' ? a0 : b0;
        if (myodEnabled() && editing && !sameProfile(readForm(form, slot), original)) {
          // 저장본과 달라진 초안은 직접 입력으로 남긴다.
          select.value = '';
          if (slot === 'a') a0 = null; else b0 = null;
          continue;
        }
        if (person) applyPerson({ ...person.profile, profileId: selected }, slot);
      }
    }
  }
  function applyPerson(profile, slot) {
    if (slot === 'a') a0 = profile; else b0 = profile;
    fillForm(form, slot, profile); picker(slot).value = profile.profileId || '';
    showError('');
    if (compact && !profile.profileId) {
      picker(slot).value = 'recent';
      storageStatus.textContent = tr('이 탭에서 마지막으로 본 정보를 불러왔어요.', 'Restored the latest details in this tab.');
      return;
    }
    storageStatus.textContent = tr('저장한 사람을 입력창에 불러왔습니다. 아래 보기 버튼을 눌러야 새 정보가 운세에 반영됩니다.', 'Loaded this person into the form. Press the reading button to apply these details.');
  }
  for (const slot of slots) picker(slot).addEventListener('change', async event => {
    if (compact && event.target.value === 'recent') {
      const recent = sessionLoad(slot);
      if (recent) applyPerson(recent, slot);
      return;
    }
    if (!event.target.value) {
      fillForm(form, slot, { gender: '', calendar: 'solar', y: 0, m: 0, d: 0 });
      $(`#${slot}-time`, form).value = '';
      if (slot === 'a') a0 = null; else b0 = null;
      showError('');
      storageStatus.textContent = tr('새 정보를 입력한 뒤 보기 버튼을 눌러 주세요. 기존 운세는 그대로 유지됩니다.', 'Enter new details and press the reading button. Your existing reading stays visible.');
      return;
    }
    try {
      const selected = event.target.value;
      const person = (await listPeople()).find(person => person.id === selected);
      if (picker(slot).value !== selected) return;
      if (!person) throw new Error('Profile no longer exists');
      applyPerson({ ...person.profile, profileId: person.id }, slot);
      track('profile_select', { tool: mode, selection_source: 'form' });
    }
    catch { storageStatus.textContent = tr('선택한 사람을 불러오지 못했습니다. 목록 관리에서 다시 확인해 주세요.', 'Could not load this person. Check Manage people and try again.'); }
  });
  document.addEventListener('profile-selected', event => {
    if (!slots.includes(event.detail.slot)) return;
    applyPerson(event.detail.profile, event.detail.slot);
    if (myodEnabled() && !pair && !editing && render(event.detail.profile, null, 'profile')) {
      // 즉시 적용한 사람을 이 탭의 다른 기간·주문서에서도 사용한다. 기기 기본값과 저장 동의는 바꾸지 않는다.
      sessionSave('a', event.detail.profile);
      if (entryPoint === 'home') document.querySelector('.m-home')?.prepend(root);
      const date = selectedDateButton?.dataset.readingDate;
      if (date) out.querySelector(`[data-reading-date="${date}"]`)?.click();
      return;
    }
    editing = true;
    form.hidden = false;
    if (savedEntry) savedEntry.hidden = true;
    syncFormVisibility();
    $('#a-y', form).focus({ preventScroll: true });
  });
  document.addEventListener('profiles-changed', ({ detail: change }) => {
    // 목록에서 현재 풀이의 사람을 고쳤다면 숨겨진 입력란과 화면을 함께 갱신한다.
    if (change.edited && myodEnabled() && !editing && slots.some(slot => currentInputs?.[slot]?.profileId === change.edited)) {
      const updated = p => p?.profileId === change.edited ? { ...change.updated, profileId: change.edited } : p;
      const date = selectedDateButton?.getAttribute('aria-pressed') === 'true' && selectedDateButton.dataset.readingDate;
      if (render(updated(currentInputs.a), updated(currentInputs.b), 'profile_edit') && date) {
        out.querySelector(`[data-reading-date="${date}"]`)?.click();
      }
    }
    if (change.remote) {
      const edited = slots.some(slot => revisedProfile(change, currentInputs?.[slot]));
      const dropResult = edited || slots.some(slot => removedProfile(change, currentInputs?.[slot]));
      let affected = dropResult, modified = edited;
      for (const slot of slots) {
        const selected = slot === 'a' ? a0 : b0;
        const next = revisedProfile(change, selected);
        if (!next && !removedProfile(change, selected)) continue;
        if (next) modified = true;
        affected = true;
        const input = readForm(form, slot);
        // 사용자가 수정 중인 초안은 저장하거나 비우지 않는다.
        const replace = sameProfile(input, selected) || (!next && sameProfile(input, currentInputs?.[slot]));
        if (replace) fillForm(form, slot, next || { calendar: 'solar' });
        const linked = replace ? next : null;
        picker(slot).value = linked?.profileId || '';
        if (slot === 'a') a0 = linked; else b0 = linked;
      }
      if (affected) {
        persist.checked = false;
        refreshSaveButton?.();
        try { sessionStorage.removeItem('ohaeng:save-device'); } catch { /* 저장 제한 */ }
        if (savedEntry) { savedEntry.hidden = true; $('[data-saved-summary]', savedEntry).textContent = ''; }
        storageStatus.textContent = modified
          ? tr('다른 탭에서 저장 정보를 수정했습니다. 입력을 확인하고 다시 봐 주세요.', 'Details changed in another tab. Check your inputs and calculate again.')
          : tr('다른 탭에서 저장 정보를 삭제했습니다. 저장하려면 다시 선택해 주세요.', 'Details were deleted in another tab. Select remember again to save.');
      }
      if (dropResult || !currentInputs) {
        currentInputs = null; currentChart = null; stopMatches?.();
        clearResultWithPartnerAd(out);
        root.classList.remove('has-result');
        if (publicReading) publicReading.open = true;
        if (daily) watchHomeScreenReading('personal_daily', null);
        form.hidden = false;
      }
    }
    refreshPeople(change).catch(() => {});
  });
  try { await refreshPeople(); } catch { /* 계산은 저장소 없이도 동작한다. */ }
  await showProfileGuide();
  root.addEventListener('click', event => {
    const saveButton = event.target.closest('[data-save-result]');
    if (saveButton && !saveButton.disabled && currentInputs) {
      saveButton.disabled = true;
      persist.checked = true;
      persist.dispatchEvent(new window.Event('change'));
      remember(currentInputs.a, currentInputs.b).then(saved => {
        const status = $('[data-result-storage]', out);
        if (status) status.textContent = storageStatus.textContent;
        saveButton.disabled = saved;
      });
    }
    if (event.target.closest('[data-edit-profile]')) {
      editing = true;
      form.hidden = false;
      if (compact) out.hidden = true;
      if (savedEntry) savedEntry.hidden = true;
      root.querySelectorAll('[data-edit-profile]').forEach(button => button.setAttribute('aria-expanded', 'true'));
      // 저장한 정보를 고치러 온 사람에게는 이름·저장·삭제 칸을 접지 않고 보여 준다.
      const more = $('[data-form-more]', form);
      if (more) { more.classList.add('is-open'); $('.form-more-toggle', more).setAttribute('aria-expanded', 'true'); }
      form.scrollIntoView({ behavior: scrollBehavior(event), block: 'start' });
      $('#a-y', form).focus({ preventScroll: true });
    }
    const dateButton = event.target.closest('[data-reading-date]');
    if (dateButton && currentChart) {
      const [y, m, d] = dateButton.dataset.readingDate.split('-').map(Number);
      const panel = $('#calendar-day-detail', out);
      selectedDateButton = dateButton;
      out.querySelectorAll('[data-reading-date]').forEach(button => button.setAttribute('aria-pressed', String(button === dateButton)));
      const date = { y, m, d };
      const detail = day(currentChart, date, 'dated');
      addStageNotes(currentChart, date, detail);
      panel.innerHTML = `<button type="button" class="link-btn" data-close-day>${tr('날짜 상세 닫기', 'Close daily detail')}</button>${dayView(detail, { banner: false, chart: currentChart, dayType: 'dated', scope: `detail-${isoDate(date)}` })}`;
      panel.hidden = false;
      panel.focus({ preventScroll: true });
      panel.scrollIntoView({ behavior: scrollBehavior(event), block: 'nearest' });
      track('calendar_day_open', { tool: mode });
    }
    if (event.target.closest('[data-close-day]')) {
      $('#calendar-day-detail', out).hidden = true;
      selectedDateButton?.setAttribute('aria-pressed', 'false');
      selectedDateButton?.focus();
      checkDate();
    }
  });
  const checkDate = () => {
    const detail = $('#calendar-day-detail', out);
    if (document.visibilityState !== 'visible' || submitting || document.querySelector('dialog[open]') || (detail && !detail.hidden)) return;
    const fresh = todayKST();
    if (isoDate(fresh) === root.dataset.date) return;
    if (!currentInputs || editing || handoff?.date) {
      if (!['today', 'tomorrow', 'week', 'month'].includes(entryPoint)) return;
      today = fresh;
      root.dataset.date = isoDate(today);
      refreshPeriodContext(root, mode, today, { personal: false });
      return;
    }
    // 결과를 교체할 때 그 안에서 읽던 위치만 복원한다. 폼과 공개 예시의 초점은 그대로 둔다.
    const active = document.activeElement || document.body;
    const restore = out.contains(active);
    const selector = active.dataset.comparisonControl ? `[data-comparison-control="${active.dataset.comparisonControl}"]`
      : active.dataset.share ? `[data-share="${active.dataset.share}"]`
      : active.dataset.readingDate ? `[data-reading-date="${active.dataset.readingDate}"]`
        : ['.share-anonymous input', '[data-manage-profiles]', '[data-edit-profile]'].find(s => active.matches(s));
    if (!render(currentInputs.a, currentInputs.b, 'date_refresh') || !restore) return;
    const control = selector && $(selector, out);
    const target = control?.getClientRects().length && !control.disabled ? control :
      (active.dataset.comparisonControl && ($('#compare select:has(option[value=""]:checked)', out) || $('#compare summary', out))) ||
      $('#reading-summary', out) || $('.report-head', out) || out;
    if (target.tabIndex < 0) target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  };
  // 원래 날짜의 상세나 인물 창을 읽는 동안 미룬 갱신은 닫자마자 다시 검사한다.
  document.addEventListener('close', event => {
    if (event.target instanceof window.HTMLDialogElement) checkDate();
  }, true);
  document.addEventListener('visibilitychange', checkDate);
  window.addEventListener('pageshow', checkDate);
  if (compact && mode === 'today') window.addEventListener('pageshow', event => {
    if (!event.persisted || history.state?.monthVisit?.kind !== 'daily') return;
    const fresh = todayKST();
    const visit = dailyMonthReturn(isoDate(fresh), bundleYear(fresh));
    if (visit) focusDailyReturn(out, visit);
    else if (history.state.monthVisit.visit) location.reload();
  });
  window.addEventListener('focus', checkDate);
  checkDate();

  $('[data-delete-profile]', form).addEventListener('click', () => { $('[data-delete-all-confirm]', form).hidden = false; $('[data-confirm-delete-all]', form).focus(); });
  $('[data-cancel-delete-all]', form).addEventListener('click', () => { $('[data-delete-all-confirm]', form).hidden = true; $('[data-delete-profile]', form).focus(); });
  $('[data-confirm-delete-all]', form).addEventListener('click', async () => {
    try { await removeSaved(); await refreshReader(); a0 = b0 = null; if (compact) await refreshPeople(); persist.checked = false; refreshSaveButton?.(); if (savedEntry) savedEntry.hidden = true; try { sessionStorage.removeItem('ohaeng:save-device'); } catch { /* 접근 제한 */ } storageStatus.textContent = tr("이 기기의 저장한 사람과 나·상대 정보를 모두 삭제했습니다. 토정비결 정보는 유지됩니다. 화면의 입력은 다음 이동까지만 남습니다.", "Deleted all saved people and both saju profiles. Your Tojeong details are unchanged. The current form remains until you leave this page."); $('[data-delete-all-confirm]', form).hidden = true; $('[data-delete-profile]', form).focus(); }
    catch { storageStatus.textContent = tr("삭제에 실패했습니다. 저장소 접근을 허용한 뒤 다시 시도해 주세요.", "Could not delete saved details. Allow browser storage and try again."); }
  });
  async function remember(a, b) {
    const temporary = sessionSave('a', a) && (!b || sessionSave('b', b));
    if (temporary) refreshReader();
    if (compact && temporary && !persist.checked) {
      a0 = a;
      picker('a').value = '';
      try { await refreshPeople(); } catch { /* Session storage still works without IndexedDB. */ }
    }
    if (!persist.checked) { storageStatus.textContent = temporary ? tr("현재 탭에만 임시로 유지됩니다. 기존 기기 저장본은 삭제 버튼으로 지울 수 있습니다.", "Kept temporarily in this tab. Use Delete to remove any existing saved profiles.") : tr("이 브라우저는 저장을 제한하고 있습니다. 현재 화면에서만 결과를 볼 수 있습니다.", "This browser restricts storage. Results are available on this page only."); return temporary; }
    try {
      a0 = await save('a', a); if (b) b0 = await save('b', b);
      if (currentInputs) {
        currentInputs.a = withProfileReference(currentInputs.a, a0);
        if (currentInputs.b) currentInputs.b = withProfileReference(currentInputs.b, b0);
      }
      await refreshPeople();
      picker('a').value = a0.profileId; if (b) picker('b').value = b0.profileId;
      storageStatus.textContent = tr("이 기기에 저장했습니다.", "Saved on this device.");
      track('profile_save', { tool: mode, save_status: 'success' });
      if (entryPoint !== 'home') await showProfileGuide();
      return true;
    } catch { track('profile_save', { tool: mode, save_status: 'failed' }); storageStatus.textContent = tr("기기 저장에 실패했습니다. 결과는 계산되었지만 새로 방문하면 입력이 사라질 수 있습니다.", "Could not save on this device. Your result is ready, but your details may be lost when you return."); return false; }
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (pendingProfileChanges()) { await syncProfileChanges(); return; }
    track('calc_attempt', { tool: mode, entry_point: originEntry });
    const a = withProfileReference(readForm(form, 'a'), a0);
    const b = pair ? withProfileReference(readForm(form, 'b'), b0) : null;
    const errA = check(a), errB = b && check(b);
    if (errA || errB) { showError(errA || errB, errA ? 'a' : 'b'); return; }
    track('calc_submit', { tool: mode, entry_point: originEntry });
    submitting = true;
    try {
    if (entryPoint === 'home') {
      try { buildChart(toEngine(a)); } catch (er) { showError(er.message || tr("입력한 날짜를 확인해 주세요.", "Please check the date you entered.")); return; }
      if (await remember(a)) {
        const path = languagePath('/today/', isEnglish() ? 'en' : 'ko');
        try { sessionStorage.setItem('myod:calc-handoff', JSON.stringify({ path, at: Date.now() })); } catch { /* 접근 제한 */ }
        location.href = path;
      } else if (render(a, null, 'form')) focusResult();
      return;
    }
    if (render(a, b, 'form')) {
      await remember(a, b);
      if (compact) {
        const status = $('[data-result-storage]', out);
        if (status && (persist.checked || !sessionLoad('a'))) status.textContent = storageStatus.textContent;
      }
      focusResult();
    }
    } finally { submitting = false; }
  });
  // 일반 제출을 막는 리스너를 연결한 뒤에만 계산을 허용한다.
  $('[data-tool-loading]', form)?.remove();
  form.querySelector('[type="submit"]').disabled = false;
  root.dataset.ready = 'true';
  const returnLink = offerReturnArea && restoredResult && out.querySelector(history.state?.fromContents
    ? '[data-reading-offer] [data-all-chapters]' : '[data-reading-offer] [data-commerce-select]');
  if (wantsComparison() && restoredResult) {
    focusResult();
  } else if (wantsComparison() && !form.hidden && !form.querySelector('[aria-invalid=true]')) {
    const notice = document.createElement('p');
    notice.id = 'compare-intro';
    notice.className = 'note';
    notice.tabIndex = -1;
    notice.textContent = '두 날짜를 비교하려면 먼저 생년월일과 성별을 입력해 주세요. 월간 운세를 확인하면 날짜 비교가 바로 열려요.';
    form.prepend(notice);
    if (document.activeElement === document.body) focusComparison(notice);
  } else if (dailyReturn && restoredResult) {
    focusDailyReturn(out, dailyReturn);
  } else if (returnLink) {
    requestAnimationFrame(() => {
      returnLink.focus({ preventScroll: true });
      returnLink.scrollIntoView({ block: 'center', behavior: 'instant' });
    });
  } else {
    const publicTarget = document.getElementById(location.hash.slice(1));
    if (restoredResult && publicReading?.contains(publicTarget)) {
      requestAnimationFrame(() => publicTarget.scrollIntoView({ block: 'start' }));
    } else if (restoredResult && entryPoint === 'today' && originEntry === 'home') focusResult();
    const entryHash = location.hash;
    if (!annualReturn && entryHash.startsWith('#reading-')) requestAnimationFrame(() => {
      // 첫 프레임 전에 키보드로 다른 곳을 선택했다면 그 위치를 유지한다.
      if (location.hash !== entryHash || (document.activeElement !== document.body && document.activeElement !== publicTarget)) return;
      syncReadingNavigation(out, entryHash, true);
    });
  }
}
