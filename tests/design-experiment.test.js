import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { createSite } from '../src/site/render.js';
import { ANIMAL_SLUG } from '../src/engine/core.js';
import { JOB_BY_ID } from '../src/content/character-jobs.js';

test('저장 상태와 언어에 관계없이 GA 초기화 전에 M.Y.O.D를 적용한다', t => {
  const old = process.env.GA_MEASUREMENT_ID;
  process.env.GA_MEASUREMENT_ID = 'G-TEST123';
  t.after(() => { if (old) process.env.GA_MEASUREMENT_ID = old; else delete process.env.GA_MEASUREMENT_ID; });
  const site = createSite({site:'https://example.org', assets:{}});
  function visit(path, localStorage) {
    const html = site.render(path);
    const ctx = { document: { documentElement:{ dataset:{} } }, localStorage, location:{href:'https://example.org'+path}, URL, URLSearchParams };
    ctx.window = ctx;
    for (const [,script] of html.matchAll(/<script>(.*?)<\/script>/gs)) {
      if (script.includes('myod:design:') || script.includes('window.dataLayer')) vm.runInNewContext(script,ctx);
    }
    assert.equal(ctx.document.documentElement.dataset.design, 'B');
    assert.doesNotMatch(html, /design_experiment|design_variant|design_exposure/);
    return Array.from(ctx.dataLayer, e=>[...e]);
  }
  for (const arm of [null, 'A', 'B']) {
    const key = 'myod:design:myod_v1';
    const m = new Map([[key,arm],['profile','keep']]);
    for (const route of ['/', '/en/today/', '/shop/bundle/']) {
      const commands = visit(route, { removeItem:k=>m.delete(k) });
      assert.deepEqual(commands.map(e=>e[0]),['js','config']);
      assert.deepEqual([...m],[['profile','keep']]);
    }
  }
  visit('/', { removeItem(){ throw new Error('blocked'); } });
});
test('B 이미지가 모든 띠와 인생 캐릭터에 대응한다', () => {
  for(const [dir,ids] of [['cast',Object.keys(JOB_BY_ID)],['zodiac',ANIMAL_SLUG]]) {
    for(const id of ids) assert.ok(fs.statSync(`public/myod/${dir}/${id}.webp`).size>1000, id);
  }
});
