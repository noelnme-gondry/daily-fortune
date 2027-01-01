import { isoDate, todayKST, parseReadingDate } from '../engine/core.js';
import { compareDates, topDates, timingDays } from '../domain/timing.js';
import { canCompareDay, TIMING_DAYS } from '../domain/timing-window.js';
import { esc } from '../site/util.js';
import T from '../content/text.js';
import { isEdition, editions } from '../content/editions.js';
import { studentEdition } from '../content/student-editions.js';
import { lifeStage } from '../domain/life-stage.js';
import { laterLabel } from '../domain/later-voice.js';
import { requestComparison } from './comparison-request.js';
import { productPath } from '../site/product-path.js';
import { bindBookmarkAction, bookmarkState, readBookmark, sameBookmark, saveBookmark, watchBookmark } from './timing-bookmark.js';

// 월간 결과는 다시 계산할 때 교체된다. 현재 표시 중인 버튼에만 변경을 알린다.
export function watchComparison(out) {
  watchBookmark(() => out.querySelector('[data-pin-days]')?.dispatchEvent(new window.Event('bookmarkchange')));
}

// 무료 월간 운세와 동일한 차트로 앞으로 30일을 비교한다. 이전에 고른 날은 같은 차트로 다시 계산한다.
export function comparisonDraft(out) {
  const box = out.querySelector('#compare');
  if (!box) return;
  const [area, filter, first, second] = box.querySelectorAll('select');
  return { open: box.open, choice: area && {
    area: area.value, filter: filter.value, first: first.value, second: second.value,
    upcoming: box.querySelector('input').checked,
  } };
}

export function mountFreeComparison(out,chart,today,draft,person) {
  const detail = out.querySelector('#calendar-day-detail');
  if (!detail) return;
  const wrapper = document.createElement('details');
  wrapper.className = 'timing card';
  wrapper.id = 'compare';
  wrapper.innerHTML = '<summary data-comparison-control="summary">가능한 두 날짜 비교하기 · 무료</summary><div data-timing-compare></div>';
  detail.after(wrapper);
  function populate() {
    if (!wrapper.open || wrapper.querySelector('select')) return;
    const days = timingDays(chart,today);
    const stamp = isoDate(today);
    const state = bookmarkState(stamp);
    const choice = draft?.choice || state.value;
    for (const date of [choice?.first,choice?.second]) {
      if (!date || date >= stamp || !canCompareDay(date,stamp) || days.some(day=>day.date===date)) continue;
      days.push(timingDays(chart,parseReadingDate(date),1)[0]);
    }
    days.sort((a,b)=>a.date.localeCompare(b.date));
    mountTimingReader(wrapper,days,stamp,true,draft?.choice,state,{ person, stage: lifeStage(chart.birth, today) });
  }
  wrapper.addEventListener('toggle', populate);
  if (draft ? draft.open : location.hash === '#compare') {
    wrapper.open = true;
    populate();
  }
}

export function mountTimingReader(doc, days, today = isoDate(todayKST()), canPin = true, draft, state, context) {
  const root = doc.querySelector('[data-timing-compare]');
  if (!root || !days.length) return;
  const keys = Object.keys(days[0].areas);
  const remaining = days.filter((d) => d.date >= today);
  root.innerHTML = `<p>오늘부터 ${TIMING_DAYS}일 안에서 날짜를 골라 보세요. 일곱 분야의 점수와 이유를 무료로 비교할 수 있어요.</p>
    <p data-compare-notice role="status" hidden></p>
    <label>궁금한 분야<select>${keys.map((k) => `<option value="${k}">${T.catName[k]}</option>`).join('')}</select></label>
    <label>일정이 가능한 날<select>
      <option value="all">모든 요일</option>
      <option value="weekday">월요일부터 금요일</option>
      <option value="weekend">토요일과 일요일</option>
    </select></label>
    <label class="q-remaining"${remaining.length < 2 || remaining.length === days.length ? ' hidden' : ''}><input type="checkbox"${remaining.length >= 2 && remaining.length < days.length ? ' checked' : ''}>오늘 이후만 보기</label>
    <div class="pair"><label>첫 번째 날<select></select></label><label>두 번째 날<select></select></label></div>
    <button type="button" data-best>점수가 높은 두 날 고르기</button>
    <div class="answer" aria-live="polite"></div>`;
  const [area, filter, a, b] = root.querySelectorAll('select');
  const upcoming = root.querySelector('input');
  let eligible;
  const answer = root.querySelector('.answer');
  const notice = root.querySelector('[data-compare-notice]');
  const saved = canPin && (state || bookmarkState(today)).value;
  const clearNotice = () => { notice.hidden = true; notice.textContent = ''; };
  root.addEventListener('change', clearNotice);
  root.querySelector('[data-best]').addEventListener('click', clearNotice);
  let pin, status, shown;
  if (canPin) {
    answer.insertAdjacentHTML('afterend', `<div class="timing-bookmark">
      <button type="button" data-pin-days aria-describedby="compare-save-info"></button>
      <p id="compare-save-info"></p>
      <span role="status"></span></div>`);
    pin = root.querySelector('[data-pin-days]');
    status = root.querySelector('.timing-bookmark span');
    pin.addEventListener('bookmarkchange', () => {
      const current = readBookmark();
      if (sameBookmark(shown, current)) return;
      updatePin(current);
      status.textContent = current ? '홈에 저장된 비교가 바뀌었어요.' : '홈에 저장된 비교가 지워졌어요.';
    });
    bindBookmarkAction(pin, () => shown, expected => {
      if (pin.disabled || !a.value || !b.value || a.value === b.value) return;
      const removing = matches(expected);
      const pair = { area: area.value, first: a.value, second: b.value };
      const result = saveBookmark(removing ? null : pair, expected);
      updatePin(readBookmark());
      status.textContent = result === 'expired' ? '비교할 수 있는 기간이 지났어요. 날짜를 다시 골라 주세요.' :
        result === 'changed' ? '홈의 비교가 바뀌어 요청을 멈췄어요. 저장 상태를 다시 확인해 주세요.' :
        result === 'blocked' ? '저장소를 사용할 수 없어요. 브라우저 설정을 확인해 주세요.' :
        removing ? '홈에서 지웠어요.' : '저장했어요. 다음에 홈에서 두 날을 바로 열 수 있어요.';
    });
  }
  function matches(value) {
    return value?.area === area.value && value.first === a.value && value.second === b.value;
  }
  function updatePin(current) {
    shown = current;
    pin.disabled = eligible.length < 2 || !a.value || !b.value || a.value === b.value;
    pin.textContent = matches(current) ? '홈에서 이 비교 지우기' : current ? '홈의 두 날을 이 비교로 바꾸기' : '이 두 날을 홈에 저장하기';
    const description = current && keys.includes(current.area)
      ? `홈에 저장된 비교는 ${T.catName[current.area]} ${current.first}, ${current.second}입니다. ${current.through}까지 열 수 있어요.`
      : '분야와 두 날짜를 이 브라우저에 저장하면 홈에서 바로 열 수 있어요.';
    root.querySelector('#compare-save-info').textContent = description + ' 다시 열면 그때 선택한 사람 기준으로 계산해요.';
    status.textContent = '';
  }
  function show() {
    if (canPin) updatePin(readBookmark(today));
    const key = area.value;
    if (eligible.length < 2) {
      answer.textContent = '비교할 날짜가 부족해요. 요일이나 기간을 바꿔 보세요.';
      return;
    }
    if (!a.value || !b.value) {
      answer.textContent = '비교 범위를 벗어난 날이 있어요. 빈칸에서 날짜를 다시 골라 주세요.';
      return;
    }
    const chosen = [a,b].map(field=>eligible.find(day=>day.date===field.value));
    if (chosen[0] === chosen[1]) {
      answer.textContent = '같은 날을 고르셨어요. 다른 날짜를 하나 골라 주세요.';
      return;
    }
    answer.innerHTML = `<strong>${esc(compareDates(...chosen, key))}</strong>
      ${chosen
        .map((d) => {
          const item = d.areas[key];
          return `<h3>${esc(d.label)} · ${item.score}점</h3><p>${esc(item.outlook)} ${esc(item.reason)}</p>`;
        })
        .join('')}`;
    if (!context || !isEdition(key)) return;
    const { stage, person } = context;
    const spec = stage === 'student' ? studentEdition(key) : editions[key];
    const title = key === 'career' && !stage ? '지원할 때와 평가받을 때' : spec.pair.join(' · ');
    const next = document.createElement('a');
    next.href = productPath(key, true) + '#report-start';
    next.dataset.questionLink = key;
    next.textContent = (stage === 'later' ? laterLabel(key, title) : title) + (key === 'career' ? ', 두 절기 무료 비교 →' : ', 두 달 무료 비교 →');
    requestComparison(next, key, person);
    answer.append(next);
  }
  function bestPair(choice) {
    eligible = (upcoming.checked ? remaining : days).filter((d) => {
      const weekend = [0, 6].includes(new Date(d.date).getUTCDay());
      return filter.value === 'all' || (filter.value === 'weekend') === weekend;
    });
    const options = eligible.map((d) => `<option value="${d.date}">${esc(d.label)}</option>`).join('');
    a.innerHTML = b.innerHTML = options;
    a.disabled = b.disabled = eligible.length < 2;
    if (choice) {
      for (const [field, date] of [[a,choice.first],[b,choice.second]]) {
        if (!eligible.some(day=>day.date===date)) {
          field.insertAdjacentHTML('afterbegin','<option value="" disabled>날짜 다시 선택</option>');
          field.value = '';
        } else field.value = date;
      }
    } else if (eligible.length >= 2) {
      const pair = topDates(eligible, area.value);
      a.value = pair[0].date;
      b.value = pair[1].date;
    }
    show();
  }
  const recommend = () => bestPair();
  root.querySelector('[data-best]').addEventListener('click', recommend);
  filter.addEventListener('change', recommend);
  upcoming.addEventListener('change', recommend);
  area.addEventListener('change', show);
  a.addEventListener('change', show);
  b.addEventListener('change', show);
  root.hidden = false;
  const controls = {area,filter,upcoming,first:a,second:b,best:root.querySelector('[data-best]'),pin};
  for (const [key,field] of Object.entries(controls)) if (field) field.dataset.comparisonControl = key;
  const choice = draft || saved;
  if (choice && keys.includes(choice.area)) {
    area.value = choice.area;
    if (draft) filter.value = draft.filter;
    if (choice.first < today || choice.second < today || (draft && !draft.upcoming)) upcoming.checked = false;
    bestPair(choice);
    if (!draft) status.textContent = '홈에 저장한 두 날을 열었어요.';
  } else {
    bestPair();
    if (canPin) {
      notice.hidden = false;
      notice.textContent = state?.expired ? '저장한 두 날의 비교 기간이 끝났어요. 지금 보이는 두 날은 새 추천이에요.' :
        '지금 보이는 두 날은 점수가 높은 추천 날짜예요. 원하는 날짜로 바꿀 수 있어요.';
    }
  }
}
