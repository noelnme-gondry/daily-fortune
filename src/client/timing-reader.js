import { isoDate, todayKST, addDays } from '../engine/core.js';
import { compareDates, topDates, timingDays } from '../domain/timing.js';
import { esc } from '../site/util.js';
import T from '../content/text.js';
import { readBookmark, saveBookmark } from './timing-bookmark.js';

// 무료 월간 운세와 동일한 차트로 앞으로 30일을 비교한다. 이전에 고른 날은 같은 차트로 다시 계산한다.
export function mountFreeComparison(out,chart,today) {
  const detail = out.querySelector('#calendar-day-detail');
  if (!detail) return;
  const wrapper = document.createElement('details');
  wrapper.className = 'timing card';
  wrapper.id = 'compare';
  wrapper.innerHTML = '<summary>가능한 두 날짜 비교하기 · 무료</summary><div data-timing-compare></div>';
  detail.after(wrapper);
  wrapper.addEventListener('toggle', () => {
    if (!wrapper.open || wrapper.querySelector('select')) return;
    const days = timingDays(chart,today);
    const saved = readBookmark(isoDate(today));
    if (saved) {
      for (const value of [saved.first,saved.second]) {
        if (value >= days[0].date || value < isoDate(addDays(today,-29))) continue;
        const [y,m,d] = value.split('-').map(Number);
        if (!days.some(day=>day.date===value)) days.push(timingDays(chart,{y,m,d},1)[0]);
      }
      days.sort((a,b)=>a.date.localeCompare(b.date));
    }
    mountTimingReader(wrapper,days,isoDate(today));
  });
  if (location.hash === '#compare') {
    wrapper.open = true;
    requestAnimationFrame(()=>wrapper.scrollIntoView({block:'start'}));
  }
}

export function mountTimingReader(doc, days, today = isoDate(todayKST()), canPin = true) {
  const root = doc.querySelector('[data-timing-compare]');
  if (!root || !days.length) return;
  const keys = Object.keys(days[0].areas);
  const remaining = days.filter((d) => d.date >= today);
  root.innerHTML = `<p>오늘부터 30일 안에서 날짜를 골라 보세요. 일곱 분야의 점수와 이유를 무료로 비교할 수 있어요.</p>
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
  const saved = canPin && readBookmark(today);
  let pin, status;
  if (canPin) {
    answer.insertAdjacentHTML('afterend', `<div class="timing-bookmark">
      <button type="button" data-pin-days></button>
      <p>홈에서 바로 열도록 분야와 두 날짜를 이 브라우저에 저장해요. 다시 열면 현재 선택한 사람 기준으로 계산해요.</p>
      <span role="status"></span></div>`);
    pin = root.querySelector('[data-pin-days]');
    status = root.querySelector('.timing-bookmark span');
    pin.addEventListener('click', () => {
      const removing = matches(readBookmark(today));
      const pair = { area: area.value, first: a.value, second: b.value, through: days.at(-1).date };
      const done = saveBookmark(removing ? null : pair);
      show();
      status.textContent = !done ? '저장소를 사용할 수 없어요. 브라우저 설정을 확인해 주세요.' :
        removing ? '홈에서 지웠어요.' : '저장했어요. 다음에 홈에서 두 날을 바로 열 수 있어요.';
    });
  }
  function matches(value) {
    return value?.area === area.value && value.first === a.value && value.second === b.value;
  }
  function show() {
    if (canPin) {
      const current = readBookmark(today);
      pin.disabled = eligible.length < 2 || a.value === b.value;
      pin.textContent = matches(current) ? '홈에서 이 비교 지우기' : current ? '홈의 두 날을 이 비교로 바꾸기' : '이 두 날을 홈에 저장하기';
      status.textContent = '';
    }
    const key = area.value;
    if (eligible.length < 2) {
      answer.textContent = '비교할 날짜가 부족해요. 요일이나 기간을 바꿔 보세요.';
      return;
    }
    const chosen = [eligible[a.selectedIndex], eligible[b.selectedIndex]];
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
  }
  function bestPair() {
    eligible = (upcoming.checked ? remaining : days).filter((d) => {
      const weekend = [0, 6].includes(new Date(d.date).getUTCDay());
      return filter.value === 'all' || (filter.value === 'weekend') === weekend;
    });
    const options = eligible.map((d) => `<option value="${d.date}">${esc(d.label)}</option>`).join('');
    a.innerHTML = b.innerHTML = options;
    a.disabled = b.disabled = eligible.length < 2;
    const pair = topDates(eligible, area.value);
    if (pair.length >= 2) {
      a.value = pair[0].date;
      b.value = pair[1].date;
    }
    show();
  }
  root.querySelector('[data-best]').addEventListener('click', bestPair);
  filter.addEventListener('change', bestPair);
  upcoming.addEventListener('change', bestPair);
  area.addEventListener('change', show);
  a.addEventListener('change', show);
  b.addEventListener('change', show);
  root.hidden = false;
  if (saved && keys.includes(saved.area) &&
      [saved.first, saved.second].every(date => days.some(d => d.date === date))) {
    area.value = saved.area;
    if (saved.first < today || saved.second < today) upcoming.checked = false;
    bestPair();
    a.value = saved.first;
    b.value = saved.second;
    show();
    status.textContent = '홈에 저장한 두 날을 열었어요.';
  } else bestPair();
}
