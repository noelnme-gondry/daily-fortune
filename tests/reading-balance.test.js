import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../src/engine/chart.js';
import { CATS, month, week, yearMonths } from '../src/engine/fortune.js';
import { calibration } from '../src/engine/calibration.js';
import { hourCertainty, hourNotes } from '../src/engine/hour-check.js';
import { birthTimeOptions } from '../src/domain/birth-time.js';
import { JEOL, solarTerms, utcOffset } from '../src/engine/calendar.js';
import { withoutEcho } from '../src/domain/plain-reading.js';
import { calendarMonthReading } from '../src/domain/published-reading.js';
import { classify } from '../src/domain/judgment.js';
import { adviceTags } from '../src/content/advice-tags.js';
import { AdviceLedger, spokenIn } from '../src/domain/edition-actions.js';
import { laterEdition } from '../src/domain/later-edition.js';
import { laterEditions, laterPlaces, laterSlots } from '../src/content/later-editions.js';
import { laterLabels } from '../src/content/later-edition-labels.js';
import { lifeStage } from '../src/domain/life-stage.js';
import { laterLabel, laterHtml, laterText, workWorded, workWords } from '../src/domain/later-voice.js';
import { laterDay, laterSpare } from '../src/content/later-day.js';
import { counterGuards, guardFor } from '../src/content/counter-guards.js';
import { basisText } from '../src/content/book-text.js';
import { createFortuneReport, renderReading } from '../src/server/fortune-report.js';
import { sampleCharts, calibrate } from '../scripts/gen-calibration.mjs';

const person = { calendar: 'solar', y: 1993, m: 6, d: 7, gender: 'F' };

test('분야별 점수 기준은 새 표본에서도 평균 60점 안팎으로 고르고 분야끼리 차이가 작다', () => {
  const sums = CATS.map(() => 0);
  let n = 0;
  for (const c of sampleCharts(150, 501)) for (const m of yearMonths(c, 2027)) { n++; m.cats.forEach((x, i) => { sums[i] += x.score; }); }
  const means = sums.map(x => x / n);
  for (const [i, mean] of means.entries()) assert.ok(Math.abs(mean - 60) < 2.5, `${CATS[i]} ${mean}`);
  assert.deepEqual(Object.keys(calibrate(sampleCharts(4))).sort(), Object.keys(calibration).sort());
});

test('태어난 시간을 모르면 자시·절기 경계까지 같은 경우에만 단정한다', () => {
  assert.equal(hourCertainty(buildChart({ ...person, time: '14:30' })), null);
  assert.deepEqual(hourNotes(buildChart({ ...person, time: '14:30' })), []);
  for (let i = 0; i < 20; i++) {
    const c = buildChart({ ...person, y: 1970 + i, time: null });
    const sure = Object.values(hourCertainty(c)), notes = hourNotes(c);
    for (const [j, item] of sure.entries()) {
      const slots = birthTimeOptions(utcOffset(c.birth).off);
      const total = item.options.reduce((sum, [, count]) => sum + count, 0);
      assert.ok(total === slots.length || total === slots.length + 1);
      assert.equal(item.stable, item.options.length === 1);
      assert.match(notes[j], item.stable ? /태어난 시간과 상관없이/ : /시간에 따라 갈립니다/);
    }
  }
});

test('나이는 생일을 지났는지까지 따져 학생·노년의 한 줄을 붙인다', () => {
  const today = { y: 2027, m: 1, d: 1 };
  assert.equal(lifeStage({ y: 2007, m: 1, d: 2 }, today), 'student');
  assert.equal(lifeStage({ y: 2007, m: 1, d: 1 }, today), null);
  assert.equal(lifeStage({ y: 1962, m: 1, d: 1 }, today), 'later');
  assert.equal(lifeStage({ y: 1962, m: 1, d: 2 }, today), null);
});

test('조언 분류는 붙여 둔 표지를 먼저 따르고 표지끼리 서로를 가리지 않는다', () => {
  assert.equal(new Set(adviceTags.map(t => t.phrase)).size, adviceTags.length);
  for (const { phrase, stance, topics } of adviceTags) {
    const read = classify(phrase);
    assert.deepEqual([read.stance, read.topics, read.sure], [stance, topics, true], phrase);
  }
  assert.equal(classify('새 일을 시작해 보세요.').stance, 'build');
  assert.equal(classify('이달에는 지출을 줄여 보세요.').stance, 'limit');
});

test('먼저 산 책에서 읽은 문장은 다음 강화판에서 이미 말한 것으로 본다', () => {
  assert.equal(spokenIn([]), undefined);
  const said = spokenIn(['<style>.a{}</style><p>함께 쓸 돈의 한도를 먼저 정해 두세요.</p>']);
  assert.ok(said.has('함께 쓸 돈의 한도를 먼저 정해 두세요.'));
  assert.ok(!said.has('혼자 쓸 돈의 한도를 먼저 정해 두세요.'));
});

test('월간 절기 안내는 정오 이후에도 한국 시각의 절입일을 쓴다', () => {
  const c = buildChart({ ...person, time: '14:30' });
  for (const y of [2026, 2027]) for (const { name, date, time } of solarTerms(y).filter(t => JEOL.includes(t.name))) {
    const { termDay, termTime } = month(c, y, date.m);
    assert.equal(termDay, date.d, name);
    assert.equal(termTime, time);
  }
});

test('늦은 자시와 입춘 전후, 과거 표준시의 실제 네 기둥 판정이 시간 미상 결과에 포함된다', () => {
  for (const birth of [{y:1993,m:1,d:4}, {y:1988,m:6,d:7}, {y:1955,m:6,d:7}, {y:1955,m:1,d:4}, solarTerms(1993).find(t => t.name==='입춘').date]) {
    const c = buildChart({ ...person, ...birth });
    const sure = hourCertainty(c);
    for (let minute=0;minute<1440;minute+=15) {
      const time = Math.floor(minute / 60) + ':' + String(minute % 60).padStart(2, '0');
      const actual = buildChart({ ...person, ...birth, time });
      assert.ok(sure.yong.options.some(([value]) => value === actual.roles.yong), time);
      assert.ok(sure.strength.options.some(([value]) => value === actual.strengthLabel), time);
    }
  }
  assert.equal(hourCertainty(buildChart({...person,m:1,d:4})).yong.stable, false);
});

test('강약의 세 근거는 돕는지 여부와 그 자리의 기운을 함께 맞춘다', () => {
  for (const c of sampleCharts(60, 88)) {
    const b = c.structure?.basis ?? c.basis;
    const text = basisText(b);
    assert.equal(/힘을 얻었습니다/.test(text.month), b.deukryeong);
    assert.equal(/나를 돕지 않습니다/.test(text.month), !b.deukryeong);
    assert.equal(/나를 받쳐 줍니다/.test(text.day), b.deukji);
    assert.ok(text.others.length > 20);
    if (!b.deukse) assert.doesNotMatch(text.others, /절반을 넘|넉넉/);
  }
});

test('올해 책은 지난 달을 권하지 않고 좋은 달로 60점 미만을 꼽지 않는다', () => {
  for (const time of ['14:30', '05:10', '22:40']) {
    const { normalized } = createFortuneReport({ productId: 'bundle', people: [{ ...person, time, timeMode: 'exact', noTime: false, name: '' }],
      privacyConsent: true, targetYear: 2027, tojeongYear: 2027 }, { y: 2027, m: 1, d: 1 });
    const { reports } = renderReading(normalized, { y: 2027, m: 8, d: 20 });
    const [good, low] = reports.book.split('class="book-remember"')[1].split('</li>').map(x => x.replace(/^[^]*?<li>/, '').replace(/<[^>]+>/g, ''));
    const chart = buildChart({ ...person, time }), score = m => yearMonths(chart, 2027)[m - 1].score;
    const named = line => [...line.matchAll(/(\d+)월/g)].map(m => +m[1]);
    assert.ok([...named(good), ...named(low)].every(m => m >= 8), good + low);
    if (!/없습니다/.test(good)) assert.ok(named(good).every(m => score(m) >= 60), good);
    if (!/없습니다/.test(low)) assert.ok(named(low).every(m => score(m) < 60), low);
  }
});

test('주간 점수 줄의 요일과 점수는 실제 그 요일의 점수다', () => {
  const label = '월화수목금토일';
  for (const c of sampleCharts(40, 77)) for (const today of [{ y: 2026, m: 12, d: 28 }, { y: 2026, m: 12, d: 31 }, { y: 2027, m: 1, d: 3 }]) {
    const r = week(c, today, { published: true, today });
    r.cats.forEach((cat, i) => {
      const scores = r.days.map(d => d.cats[i]);
      const pairs = [...cat.dates.matchAll(/((?:[월화수목금토일]요일·?)+)[ (](\d+)점/g)];
      assert.ok(pairs.length || new Set(scores).size === 1, cat.dates);
      for (const [, days, score] of pairs) for (const [d] of days.matchAll(/[월화수목금토일](?=요일)/g))
        assert.equal(scores[label.indexOf(d)], +score, cat.dates);
      if (/최저/.test(cat.dates)) for (const n of [Math.min(...scores), Math.max(...scores)]) assert.ok(cat.dates.includes(n + '점'), cat.dates);
    });
  }
});

test('한 문단의 두 근거가 같은 결론이면 결론을 한 번만 말한다', () => {
  const text = withoutEcho('들어온 기운이 집안 자리와 부딪혀(충) 떠나고 옮기는 일이 시원하게 풀립니다. 또 직장 자리에 힘을 더하는 충이 있어 떠나고 옮기는 일이 시원하게 풀립니다.');
  assert.equal(text.split('시원하게 풀립니다').length, 2);
  assert.match(text, /직장 자리에 힘을 더하는 충이 있어 그 힘이 한 번 더 실립니다/);
  const apart = '재물의 기운이 들어와 돈이 모입니다. 다만 충이 있어 약속이 어긋나기 쉽습니다.';
  assert.equal(withoutEcho(apart), apart);
});

test('이달의 남은 날이 하루뿐이면 남은 날끼리 견주지 않는다', () => {
  const copy = { conclusion: '', reason: '', action: '' };
  assert.doesNotMatch(calendarMonthReading([80, 50, 60], copy, 2).dates, /남은 날/);
  assert.match(calendarMonthReading([80, 50, 60], copy, 1).dates, /남은 날 중에는 3일이 60점/);
});

test('강화판을 먼저 산 사람의 책은 거기서 읽은 조언을 다시 싣지 않는다', () => {
  const ledger = new AdviceLedger(['이미 고른 일'], spokenIn(['<p>함께 쓸 돈의 한도를 먼저 정해 두세요.</p>', '<p>상대에게 짧게 먼저 연락해 보세요.</p>']));
  assert.ok(ledger.has('이미 고른 일'));
  assert.ok(ledger.has('함께 쓸 돈의 한도를 먼저 정해 두세요.'));
  // 표현이 달라도 하는 일이 같으면 이미 읽은 것으로 본다.
  assert.ok(ledger.has('늦기 전에 먼저 소식을 전하세요.'));
  assert.ok(!ledger.has('창문을 열고 방을 정리하세요.'));
  assert.ok(!new AdviceLedger().has('이미 고른 일'));
});

test('만 65세부터는 본문도 직장과 시험을 전제하지 않는다', () => {
  const text = laterText('일이 늘어나는 달입니다. 12일(직장운 74점) — 회의에서 맡을 업무를 정하세요. 상사와 다시 확인하세요.', { key: 'career', tg: '정관', up: true });
  assert.match(text, /^일이 늘어나는 달입니다\. 12일\(직장운 74점\) — /);
  assert.ok(!workWorded(text), text);
  assert.equal(laterText('윗사람과 선배의 도움을 받습니다.', { key: 'career', tg: '정인', up: true }), '먼저 겪어 본 사람의 도움을 받습니다.');
  assert.equal(laterText('비견(동료)의 기운이 들어와 동료가 돕습니다.', { key: 'career', tg: '비견', up: true }), '비견(동료)의 기운이 들어와 곁의 사람이 돕습니다.');
  assert.equal(laterText('몸을 가볍게 풀어 보세요.', { key: 'health', up: true }), '몸을 가볍게 풀어 보세요.');
  for (const bank of Object.values(laterDay)) for (const rows of bank.flat()) for (const row of rows) for (const line of row) assert.ok(!workWords(line), line);
  for (const bank of Object.values(laterSpare)) for (const line of bank.flat()) assert.ok(!workWords(line), line);
});

test('만 65세부터의 책은 구매 전 미리보기와 같은 글을 싣는다', () => {
  let changed = 0;
  for (const c of sampleCharts(120, 5).filter(chart => lifeStage(chart.birth, { y: 2027, m: 12, d: 31 }) === 'later')) {
    for (const month of yearMonths(c, 2027, { areaReadings: true })) for (const cat of month.cats) {
      const page = `<main><p>${cat.text}</p></main>`;
      assert.ok(cat.text.length > 10);
      assert.equal(laterHtml(page, '정관', cat.key), page);
      changed++;
    }
  }
  assert.ok(changed > 500);
});

test('둘째 근거가 다르면 덧붙이는 조언도 다르다', () => {
  for (const field of Object.keys(counterGuards)) {
    const all = ['비견', '식신', '정재', '정관', '정인', '월지충', '운성'].flatMap(id => [guardFor(field, [id, 1]), guardFor(field, [id, -1])]);
    assert.equal(new Set(all).size, 14, field);
    assert.ok(all.every(line => /[.]$/.test(line)));
  }
  assert.equal(guardFor('career', null), '');
});

test('만 65세부터는 강화판의 제목·단계·할 일도 구직·납품·시험을 전제하지 않는다', () => {
  const ids = ['career', 'money', 'study', 'move'], today = { y: 2027, m: 1, d: 1 };
  const make = y => createFortuneReport({ productId: 'bundle_' + ids.join('_'), people: [{ ...person, y, time: '14:30', timeMode: 'exact', noTime: false, name: '' }],
    privacyConsent: true, targetYear: 2027, tojeongYear: 2027, start: '2027-01-01' }, today).reports;
  const text = html => html.replace(/<style[^]*?<\/style>/g, '').replace(/<[^>]+>/g, '\n');
  const words = /이력서|면접|지원서|퇴사|입사|단가|거래처|납품|의뢰|시험|답안|모의|출근|퇴근|통근|undefined/;
  const older = make(1955), younger = make(1990);
  for (const id of ids) {
    assert.doesNotMatch(text(older[id]), words, id);
    assert.match(text(younger[id]), words, id);
    // 점수와 날짜, 문서 구조는 그대로 둔다.
    const tags = html => html.replace(/>[^<]*</g, '><');
    assert.equal(tags(laterEdition(younger[id], id, 'k')), tags(younger[id]), id);
    const numbers = html => text(html).match(/\d+점|\d{4}-\d{2}-\d{2}/g);
    assert.deepEqual(numbers(laterEdition(younger[id], id, 'k')), numbers(younger[id]), id);
  }
  // 확률이 아니라는 고지와 계산 기준은 조언으로 바꾸지 않는다.
  for (const id of ['money', 'study']) assert.match(text(older[id]), /확률은 아니에요/), assert.match(text(older[id]), /등을 반영해요/);
  assert.match(text(older.career), /날짜 순위는 각 단계의 평일 기준/);
  assert.match(text(older.career), /보장하지 않습니다/);
  assert.equal(laterLabel('study', '시험·발표'), '실습·발표');
});

test('65세 이상 강화판 원고는 문장마다 다르고 직장·시험을 전제하지 않는다', () => {
  const rows = [laterEditions, laterPlaces, laterSlots].flatMap(bank => Object.values(bank).flat(5)).filter(line => /[.]$/.test(line));
  assert.ok(rows.length > 280);
  assert.equal(new Set(rows).size, rows.length);
  for (const line of rows) {
    assert.match(line, /(?:세요|니다)[.]$/, line);
    assert.doesNotMatch(line, /업무|회사|상사|부서|이직|면접|시험|납품|거래처|퇴근|출근|메뉴|골라 보세요|산책/, line);
  }
  for (const pairs of Object.values(laterLabels)) for (const [, to] of pairs) assert.doesNotMatch(to, /시험|이직|면접|출근|통근|단가/, to);
});
