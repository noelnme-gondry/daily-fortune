import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { ttiDay, addDays, CATS } from '../src/engine/index.js';
import { myodZodiacDetail } from '../src/domain/myod-zodiac.js';
import { zodiacDayDetail } from '../src/domain/zodiac-day-detail.js';
import { ZODIAC_DAY_SCENES } from '../src/content/zodiac-day-scenes.js';
import { ZODIAC_DAY_STORIES } from '../src/content/zodiac-day-stories.js';
import { withLanguage } from '../src/i18n/runtime.js';
import { practiceFamily } from '../src/domain/practice-calendar.js';
import { animalDay, dailyList } from '../src/site/pages/tti.js';

test('모든 띠별 일간 장면에 독립 원고가 있고 60일 동안 일곱 분야와 두 언어가 이어진다', () => {
  const actions = Object.values(ZODIAC_DAY_SCENES).flat().flatMap(scene => scene.readings.map(reading => reading.id));
  assert.deepEqual(actions.sort(), Object.keys(ZODIAC_DAY_STORIES).sort());
  for (const background of Object.values(ZODIAC_DAY_STORIES)) assert.equal(background.length, 2);
  for (let day = 0; day < 60; day++) {
    const date = addDays({ y: 2026, m: 11, d: 27 }, day);
    for (const lang of ['ko', 'en']) withLanguage(lang, () => {
      const stories = new Set();
      const editions = new Set();
      for (let sign = 0; sign < 12; sign++) {
        const reading = ttiDay(sign, date);
        const { story, areas } = zodiacDayDetail(reading);
        stories.add(story);
        editions.add(areas.map(a => a.text).join(' '));
        const next = zodiacDayDetail(ttiDay(sign, addDays(date, 1)));
        assert.notEqual(story, next.story);
        areas.forEach((area, i) => assert.notEqual(area.text, next.areas[i].text));
        assert.deepEqual(areas.map(a => a.key).sort(), [...CATS].sort());
        const texts = [story, ...areas.map(a => a.text)];
        assert.equal(new Set(texts).size, texts.length);
        for (const text of texts) {
          assert.ok(!reading.text.includes(text));
          assert.equal(/[가-힣]/.test(text), lang === 'ko');
          assert.ok(text.split(/[.!?](?:\s|$)/u).filter(Boolean).length >= 4);
        }
      }
      assert.equal(stories.size, 12);
      assert.equal(editions.size, 12);
    });
  }
});

test('띠별 일간은 전날 12띠의 제목·전망·조언·주의와 같은 행동을 다시 배정하지 않는다', () => {
  for (const lang of ['ko', 'en']) withLanguage(lang, () => {
    let previous;
    const sampleScores = [];
    for (let i = 0; i < 366; i++) {
      const date = addDays({ y: 2026, m: 11, d: 23 }, i);
      const today = Array.from({ length: 12 }, (_, sign) => ttiDay(sign, date));
      if (i < 14) sampleScores.push(today.map(row => row.score));
      if (previous) {
        const families = new Set(previous.map(row => practiceFamily(row.behavior)));
        const fieldReadings = new Set(previous.flatMap(row => zodiacDayDetail(row).areas.map(area => area.text)));
        const sentences = new Set(previous.flatMap(row => [row.headline, row.outlookBody, row.advice, row.caution])
          .flatMap(text => text.split(/(?<=[.!?])\s+/u)));
        for (const row of today) {
          assert.ok(!families.has(practiceFamily(row.behavior)), row.behavior);
          for (const area of zodiacDayDetail(row).areas) assert.ok(!fieldReadings.has(area.text), area.text);
          for (const field of [row.headline, row.outlookBody, row.advice, row.caution]) {
            for (const sentence of field.split(/(?<=[.!?])\s+/u)) assert.ok(!sentences.has(sentence), sentence);
          }
        }
      }
      previous = today;
    }
    assert.equal(createHash('sha256').update(JSON.stringify(sampleScores)).digest('hex'),
      'c680f57436889fa40887b0f098f03da12c6a2d078d05db165ede1a27adaae7f5');
  });
});

test('서로 다른 행동에 같은 원문을 붙이지 않는다', () => {
  // The calendar excludes adjacent action families. Check the entire catalog
  // so a new sentence copied under a different ID cannot bypass that check.
  for (const language of [0, 1]) {
    const owner = new Map();
    for (const scene of Object.values(ZODIAC_DAY_SCENES).flat()) for (const row of scene.readings) {
      const content = [row.headline, row.favorable, row.careful, row.advice, row.caution, ZODIAC_DAY_STORIES[row.id]];
      for (const pair of content) for (const sentence of pair[language].split(/(?<=[.!?])\s+/u)) {
        assert.equal(owner.get(sentence) ?? row.id, row.id, sentence);
        owner.set(sentence, row.id);
      }
    }
  }
});

test('뱀·용·토끼의 다른 조언이 같은 날짜의 오늘·내일 목록과 상세에 이어진다', () => {
  const start = { y: 2026, m: 11, d: 30 };
  for (const [offset, sign, behavior] of [[0, 5, 'clarify-personal-meaning'], [1, 4, 'separate-quote-from-inference'], [2, 3, 'switch-to-voice']]) {
    const date = addDays(start, offset);
    const row = ttiDay(sign, date);
    assert.equal(row.behavior, behavior);
    for (const period of ['today', 'tomorrow']) {
      const ctx = { today: period === 'today' ? date : addDays(date, -1) };
      const list = dailyList(ctx, period).body;
      const body = animalDay(sign, ctx, period === 'tomorrow').body;
      const copy = myodZodiacDetail(row,date,period);
      for (const text of [copy.title,copy.outlook]) assert.ok(list.includes(text), text);
      for (const text of [copy.title,copy.story,copy.context,...Object.values(copy.areas)]) assert.ok(body.includes(text), text);
    }
  }
});
