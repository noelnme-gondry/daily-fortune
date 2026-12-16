import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_JOBS } from '../src/content/character-jobs.js';
import { ADJ } from '../src/content/story.js';
import { myodCharacterTitle } from '../src/content/myod-character-names.js';
import { withLanguage } from '../src/i18n/runtime.js';
import { buildChart, lifeStory } from '../src/engine/index.js';

test('8개 수식어의 320개 이름은 조사·이름 중복이 없고 영어는 유지한다', () => {
  const names = new Set();
  let changed = 0;
  for (const job of ALL_JOBS) {
    for (const band of job.setback ? ['low'] : ['high', 'good', 'mid']) {
      ADJ[band].forEach((adj,i) => {
        const original = adj + ' ' + job.name;
        const name = myodCharacterTitle(original);
        if (name !== original) changed++;
        assert.ok(name.length > 3 && name.length <= 18, name);
        assert.doesNotMatch(name, /의 .*의 |기다리는 .*기다리는|undefined| {2}/);
        assert.ok(!names.has(name), name);
        names.add(name);
        withLanguage('en', () => {
          const en = ADJ[band][i] + ' ' + job.name;
          assert.equal(myodCharacterTitle(en), en);
        });
      });
    }
  }
  assert.equal(names.size, 320);
  assert.equal(changed, 316);
});

test('어린 시절과 10대의 승인된 이름만 바꾼다', () => {
  for (const [start, count] of [[0, 10], [10, 5], [20, 0], [80, 0]]) {
    const titles = new Set();
    let changed = 0;
    for (const job of ALL_JOBS) {
      for (const prefix of job.setback ? ADJ.low : [...ADJ.high, ...ADJ.good, ...ADJ.mid]) {
        const original = prefix + ' ' + job.name;
        const name = myodCharacterTitle(original, start);
        if (name !== myodCharacterTitle(original)) changed++;
        assert.ok(name.length <= 18 && !titles.has(name), name);
        assert.doesNotMatch(name, /의 .*의 |undefined| {2}/);
        titles.add(name);
      }
    }
    assert.equal(changed, count);
    assert.equal(titles.size, 320);
  }
  assert.equal(myodCharacterTitle('수련 중인 태엽의 발명가', 0), '태엽을 감는 꼬마 발명가');
  assert.equal(myodCharacterTitle('수련 중인 고을의 판관', 10), '두 친구의 사연을 듣는 판관');
  assert.equal(myodCharacterTitle('수련 중인 고을의 판관', 0), '양쪽 사연을 듣는 판관');
});

test('표시 이름과 장면 본문만 바뀌며 직업, 스킬, 점수와 이미지 ID는 유지한다', () => {
  for (const [y,m,d,gender,time,expected] of [
    [1990,5,14,'F','14:30','길손을 웃기는 이야기꾼'],
    [1993,6,21,'M','06:30','비단길을 누비는 대상인'],
  ]) {
    const chart = buildChart({ y,m,d,gender,time,calendar:'solar' });
    const date = { y:2026, m:12, d:16 };
    const before = lifeStory(chart, date);
    const after = lifeStory(chart, date, myodCharacterTitle);
    assert.equal(after.stages[1].character.full, expected);
    for (const stage of before.stages) {
      const title = myodCharacterTitle(stage.character.full, stage.range[0]);
      stage.story = stage.story.replace(stage.character.full, title);
      stage.character.full = title;
    }
    assert.deepEqual(after,before);
  }
});
