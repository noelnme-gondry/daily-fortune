import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyPurpose, authoredRows } from '../src/domain/daily-purpose.js';
import { buildChart, day } from '../src/engine/index.js';
import { publishedDay } from '../src/domain/published-day.js';
import { dayExample, homeReadingPreview, EXAMPLE_INPUT } from '../src/site/public-examples.js';
import { dailyStories } from '../src/content/myod-daily.js';
import { pairStories } from '../src/content/myod-pairs.js';
import { driverImpact } from '../src/content/driver-impact.js';
import { esc } from '../src/site/util.js';
import { interpretation } from '../src/domain/interpretation.js';
import { monthPractices } from '../src/domain/premium-reading.js';
import { READINGS } from '../src/content/tojeong-readings.js';

const unrelated = /장\s*보기|(?:^|\s)장을 (?:보|봐)|장바구니|식사|식비|끼니|음식|한 끼|함께 먹|같이 먹|간식|메뉴|외식|식당|산책하기 좋은 길/;

test('띠 궁합 78쌍과 일간 후보, 연간 연애운의 식신 원고는 생활 과제를 부여하지 않는다', () => {
  assert.equal(Object.keys(pairStories).length, 78);
  for (const pair of Object.values(pairStories)) assert.doesNotMatch(pair.join(' '), unrelated);
  for (const rows of Object.values(dailyStories)) {
    for (const row of rows) assert.doesNotMatch(row.slice(3).join(' '), unrelated);
  }
  for (const secondary of [true, false]) {
    const sentence = driverImpact('love', '식신', 1, secondary);
    assert.match(sentence, /호감|다정/);
    assert.doesNotMatch(sentence, unrelated);
  }
});

test('연애운 식신은 즐거움과 만남에 관한 단어가 겹쳐도 호감 표현만 고른다', () => {
  const plan = interpretation('love', '식신', 1);
  assert.equal(plan.id, 'joy');
  assert.ok(plan.rows.length);
  assert.match(plan.title, /호감/);
  for (const row of plan.rows) assert.match(row.action, /호감|표현|마음|반가|대화|애정/);
  const choice = dailyPurpose('love', '즐거운 시간과 의견이 갈리는 대화가 이어집니다.');
  assert.equal(choice.id, 'joy');
  assert.deepEqual(choice.rows, authoredRows('love', 'joy'));
});

test('홈과 오늘·내일 공개 화면에 개인 결과와 같은 원고만 연결한다', () => {
  const c = buildChart(EXAMPLE_INPUT);
  for (const date of [{y:2026,m:12,d:21}, {y:2027,m:1,d:1}]) {
    const home = homeReadingPreview(date);
    for (const when of ['today', 'tomorrow']) {
      const raw = day(c, date, when);
      const html = dayExample(date, when);
      const stories = publishedDay(c, raw, when);
      assert.equal(stories.length, 7);
      for (const [i, story] of stories.entries()) {
        const key = raw.cats[i].key;
        const part = html.split(`data-day-reading="${key}"`)[1].split('</section>')[0];
        for (const value of Object.values(story).filter(Boolean)) assert.ok(part.includes(esc(value)), key);
        assert.doesNotMatch(part, unrelated);
        if (when === 'today') assert.ok(home.includes('<dd>' + esc(story.headline) + '</dd>'));
      }
    }
  }
});

test('토정 월별 해설은 괘 번호에 따라 다른 생활 과제를 끼우지 않는다', () => {
  for (const [code, reading] of Object.entries(READINGS)) {
    const choices = monthPractices(reading, code);
    assert.deepEqual(choices, monthPractices(reading, 'other'));
    for (const choice of choices) if (choice) assert.doesNotMatch(choice.action, unrelated);
  }
});
