import test from 'node:test';
import assert from 'node:assert/strict';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { buildChart } from '../src/engine/chart.js';
import { yearBook } from '../src/engine/book.js';
import { monthPillar, solarOfLunar } from '../src/engine/calendar.js';
import { bestDays, monthDays } from '../src/domain/book-edit.js';
import { careerMonths } from '../src/domain/career-score.js';
import { stageNote } from '../src/domain/life-stage.js';
import { editionComparison } from '../src/domain/edition-comparison.js';
import { compareMonths, monthNotes, monthDecision } from '../src/domain/editions.js';
import { laterLabel } from '../src/domain/later-voice.js';
import { editions } from '../src/content/editions.js';
import { ageQuestion, editionOptions } from '../src/site/questions.js';
import { editionQuestionsFor } from '../src/client/book-review.js';
import { dailyQuestions, personalSample } from '../src/client/questions.js';

const birth = { calendar: 'solar', gender: 'F', y: 1955, m: 6, d: 7, timeMode: 'exact', time: '14:30' };
const winter = { y: 2026, m: 12, d: 31 };
const june = { y: 2027, m: 6, d: 28 };
const book = (productId, person, today = winter) => createFortuneReport({
  productId, people: [person], privacyConsent: true, targetYear: 2027, tojeongYear: 2027,
}, today).reports.book;
const clean = html => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('표지의 이름이 십신과 같아도 강화판 본문과 비교 데이터가 달라지지 않는다', () => {
  const person = { calendar: 'solar', gender: 'M', y: 1955, m: 5, d: 17, noTime: true };
  for (const id of ['career', 'study', 'money']) {
    const read = name => {
      const html = book(id, { ...person, name });
      assert.ok(html.includes('data-reader>' + name));
      return html.replace('data-reader>' + name, 'data-reader>');
    };
    assert.ok(read('정인') === read('정재'), id);
  }
});

test('운세책의 이름과 합충 근거는 보존하고 출생 시각이 없을 때만 표지에 추정임을 밝힌다', () => {
  const html = book('bundle', { ...birth, name: '선배' });
  assert.ok(html.includes('<h1>선배의 운세</h1>'));
  assert.ok(html.includes('<b>직장·부모·사회 활동 자리와 합</b>'));
  assert.ok(!html.includes('시주 제외 추정'));
  const cover = book('bundle', { ...birth, noTime: true }).split('</header>')[0];
  assert.equal(cover.match(/시주 제외 추정/g)?.length, 2);
});

test('고령층 무료 비교는 첫 판단 근거를 유료판과 공유하고 다른 조언을 잇는다', t => {
  t.mock.method(Date, 'now', () => Date.UTC(2026, 11, 31));
  const person = { ...birth, d: 1 }, chart = buildChart(person), target = {};
  personalSample({ querySelector: () => target }, 'study', person);
  const [cause, advice] = Array.from(target.innerHTML.matchAll(/<p>([^<]+)<\/p>/g), m => m[1]);
  assert.equal(cause, laterLabel('study', editionComparison('study', chart, winter).cause));
  assert.match(cause, /점수가 낮은 실습·발표/);
  assert.ok(advice && advice !== cause);
  assert.ok(book('study', person).includes(cause));
  let offer;
  dailyQuestions({ querySelector: id => id === '#reading-career' && {
    insertAdjacentHTML: (_, text) => { offer = text; },
  } }, chart, winter);
  assert.doesNotMatch(offer, /이직|회사/);
});

test('학업 강화판의 기본 두 달은 인쇄본과 재선택용 데이터가 같다', () => {
  const html = book('study', birth, june);
  const read = key => JSON.parse(html.match(new RegExp('data-' + key + '="([^"]+)"'))[1].replaceAll('&quot;', '"').replaceAll('&amp;', '&'));
  const rows = read('windows'), guidance = read('decision'), a = rows[0], b = rows[read('second')];
  assert.ok(html.includes('data-later'));
  assert.equal(guidance.pair[1], '실습·발표');
  assert.equal(rows.length, 24);
  assert.doesNotMatch(JSON.stringify([rows, guidance]), /시험|답안|모의/);
  const initial = clean(html.split('<div class="ed-comparison">')[1].split('</div>\n    <p class="ed-note">')[0]);
  const dynamic = [
    ...compareMonths(guidance, a, b),
    ...monthNotes(guidance, rows, a, b).flatMap(m => [
      m.label, '·', m.task, m.summary, m.text, m.review?.label, m.review?.reason, m.review?.action,
    ]),
    monthDecision(rows, a, b, guidance),
  ].filter(Boolean).join(' ');
  assert.equal(initial, dynamic);
});

test('강화판 직장운의 나이는 발행일로, 한 줄 조언은 첫 점수의 절기로 계산한다', () => {
  const today = { y: 2027, m: 1, d: 1 }, person = { ...birth, d: 1 };
  const chart = buildChart(person), [first] = careerMonths(chart, today, 1);
  const note = day => stageNote(chart, today, monthPillar(day), 'career', Math.max(first.move, first.rise)).text;
  assert.notEqual(note(first.mid), note({ ...today, d: 15 }));
  assert.ok(book('career', person, today).includes(note(first.mid)));
});

test('좋은 달은 60점 이상에서 고르고, 없으면 상대적으로 높은 점수와 구분한다', () => {
  const html = book('bundle', { ...birth, y: 1993, d: 1 });
  assert.ok(html.includes('60점 이상인 달이 없습니다.'));
  assert.ok(html.includes('상대적으로 나은 달은 <b>12월(56점)</b>'));
  assert.ok(html.includes('좋은 달 <b>없음</b>'));
});

test('올해 책의 추천은 발행일부터 고르고 지나간 달은 회고로만 남긴다', () => {
  const person = { ...birth, y: 1993 };
  for (const d of [28, 30]) {
    const today = { ...june, d }, html = book('bundle', person, today);
    const yb = yearBook(buildChart(person), today.y, today);
    const eligible = yb.days.filter(day => day.m > 6 || (day.m === 6 && day.d >= d));
    const march = clean(html.split('id="solar-month-3"')[1].split('</article>')[0]);
    assert.match(march, /지나온 달/);
    assert.doesNotMatch(march, /잘 맞는 날|쉬어 갈 날|3월 \d+일/);
    const current = clean(html.split('id="solar-month-6"')[1].split('</article>')[0]);
    assert.ok(current.includes(d === 30 ? '남은 하루' : '잘 맞는 날'));
    for (const match of current.matchAll(/(\d+)일/g)) assert.ok(+match[1] >= d, current);
    const areas = html.split('id="year-areas"')[1].split('</section>')[0];
    for (const [i, text] of areas.split('<article class="book-area">').slice(1).entries()) {
      const picked = bestDays(eligible, yb.cats[i].key).map(x => [x.m, x.d]);
      const shown = Array.from(text.split('년 좋은 날</b>')[1].matchAll(/(\d+)월 (\d+)일/g), m => [+m[1], +m[2]]);
      assert.deepEqual(shown, picked);
    }
    assert.ok([...yb.bestMonths, ...yb.lowMonths].every(m => m >= june.m));
  }
});

test('강화판 판매 안내와 묶음 추가 화면에 연령에 따라 달라지는 실제 질문이 나온다', () => {
  const options = editionOptions();
  for (const id of ['career', 'money', 'study']) {
    const question = laterLabel(id, editions[id].title);
    assert.notEqual(question, editions[id].title);
    assert.ok(ageQuestion(id).includes(question));
    assert.ok(options.includes(ageQuestion(id)));
    assert.ok(book(id, birth).includes(question));
  }
  assert.match(ageQuestion('health'), /만 20세 미만/);
  assert.doesNotMatch(ageQuestion('health'), /65세/);
});

test('월말의 마지막 하루는 점수로만 표시하고 두 날 이상은 일별 점수로 권한다', () => {
  const days = [36, 44, 45, 59, 60, 77].map((score, i) => ({ d: i + 1, dow: i, cats: { health: score } }));
  assert.equal(monthDays(days, 'health').text, '5일(목) · 6일(금)');
  assert.equal(monthDays(days, 'health', true).text, '1일(일) · 2일(월)');
  assert.equal(monthDays(days.slice(0, 3), 'health'), null);
  assert.equal(monthDays(days.slice(-2), 'health', true), null);
  const html = book('bundle', { ...birth, y: 1999, d: 2 }, { y: 2027, m: 3, d: 31 });
  const march = clean(html.split('id="solar-month-3"')[1].split('</article>')[0]);
  assert.match(march, /건강운 76점.*남은 하루 31일\(수\) · 36점/);
  assert.doesNotMatch(march, /잘 맞는 날|쉬어 갈 날/);
});

test('운세책 주문 확인의 강화판은 실제 생일과 음력 변환에 맞는 질문 한 개만 제시한다', () => {
  const adult = editions.money.title;
  const later = laterLabel('money', adult);
  const today = { y: 2027, m: 1, d: 15 };
  const title = person => editionQuestionsFor(person, today)('money');
  assert.equal(title({ ...birth, y: 2007, m: 1, d: 16 }), '용돈을 모을까, 필요한 곳에 쓸까?');
  assert.equal(title({ ...birth, y: 2007, m: 1, d: 15 }), adult);
  assert.equal(title({ ...birth, y: 1962, m: 1, d: 16 }), adult);
  assert.equal(title({ ...birth, y: 1962, m: 1, d: 15 }), later);
  const lunar = { ...birth, calendar: 'lunar', y: 1962, m: 1, d: 1, leap: false };
  const solar = solarOfLunar(1962, 1, 1, false);
  assert.equal(title(lunar), adult);
  assert.equal(editionQuestionsFor(lunar, { ...solar, y: solar.y + 65 })('money'), later);
});
