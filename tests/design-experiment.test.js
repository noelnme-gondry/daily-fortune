import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import { createSite } from '../src/site/render.js';
import { DESIGN_KEY, DESIGN_ID } from '../src/domain/design-experiment.js';
import { ANIMAL_SLUG } from '../src/engine/core.js';
import { JOB_BY_ID } from '../src/content/character-jobs.js';

test('디자인 배정은 페이지뷰보다 먼저 실행하고, 재방문 및 언어 전환에 보존한다', t => {
  const old = process.env.GA_MEASUREMENT_ID;
  process.env.GA_MEASUREMENT_ID = 'G-TEST123';
  t.after(() => { if (old) process.env.GA_MEASUREMENT_ID = old; else delete process.env.GA_MEASUREMENT_ID; });
  const site = createSite({site:'https://example.org', assets:{}});
  function visit(path, localStorage, seed) {
    const html = site.render(path);
    const ctx = { document: { documentElement:{ dataset:{} } }, crypto:{getRandomValues: () => [seed]}, localStorage, location:{href:'https://example.org'+path}, URL, URLSearchParams };
    ctx.window = ctx;
    for (const [,script] of html.matchAll(/<script>(.*?)<\/script>/gs)) {
      if (script.includes(DESIGN_KEY) || script.includes('window.dataLayer')) vm.runInNewContext(script,ctx);
    }
    assert.ok(ctx.dataLayer.some(e=>e[0]==='config'));
    return Array.from(ctx.dataLayer, e=>[...e]);
  }
  for (const [seed,variant] of [[0,'A'],[4294967295,'B']]) {
    const m = new Map();
    const storage = { getItem:k=>m.get(k), setItem:(k,v)=>m.set(k,v) };
    for (const [route,n] of [['/',seed],['/en/today/',seed+1],['/shop/bundle/',seed+1]]) {
      const commands = visit(route, storage, n);
      assert.deepEqual(commands.map(e=>e[0]),['js','config']);
      const config = commands[1][2];
      assert.equal(config.design_experiment, DESIGN_ID);
      assert.equal(config.design_variant, variant);
      assert.deepEqual([...m],[[DESIGN_KEY,variant]]);
    }
  }
  const blocked = visit('/', { getItem(){ throw new Error('blocked'); } }, 3);
  assert.deepEqual(blocked.map(e=>e[0]),['js','config']);
  assert.ok(!('design_variant' in blocked[1][2]) && !('design_experiment' in blocked[1][2]));
});
test('B 이미지가 모든 띠와 인생 캐릭터에 대응한다', () => {
  for(const [dir,ids] of [['cast',Object.keys(JOB_BY_ID)],['zodiac',ANIMAL_SLUG]]) {
    for(const id of ids) assert.ok(fs.statSync(`public/myod/${dir}/${id}.webp`).size>1000, id);
  }
});
