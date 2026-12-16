import test from 'node:test';
import assert from 'node:assert/strict';
import { ILJU_TAG } from '../src/content/knowledge.js';
import { myodIlju } from '../src/content/myod-ilju.js';

test('60일주 한 줄 풀이와 별칭을 모두 구분하고 기존 상징과 별칭 36개를 보존한다', () => {
  const names = new Set(), lines = new Set();
  let renamed = 0;
  for (const [i, tag] of ILJU_TAG.entries()) {
    const [symbol, original] = tag.split(' — ');
    const entry = myodIlju(i);
    assert.equal(entry.symbol, symbol);
    assert.ok(entry.alias && !entry.alias.endsWith('사람'));
    assert.equal(entry.alias !== original, original.endsWith('사람'));
    if (entry.alias !== original) renamed++;
    assert.ok(entry.text && !entry.text.includes(' — '));
    if (i < 3) assert.ok(entry.intro.includes(symbol));
    names.add(entry.alias);
    lines.add(entry.text);
  }
  assert.equal(renamed, 24);
  assert.equal(names.size, 60);
  assert.equal(lines.size, 60);
});
