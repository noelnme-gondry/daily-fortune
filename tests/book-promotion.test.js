import test from 'node:test';
import assert from 'node:assert/strict';
import { createSite } from '../src/site/render.js';
import { fortuneProduct } from '../src/domain/fortune-products.js';

for (const [date, topic, title, year] of [
  ['2026-12-31T23:59:59+09:00', '신년운세', '2027 신년운세', 2027],
  ['2027-01-01T00:00:00+09:00', '평생운세', '평생운세', 2028],
]) test('운세책 안내와 실제 판매 연도 '+date,()=>{
  const site=createSite({site:'https://fortune.example',assets:{},now:Date.parse(date)});
  const name=title+' & 내 운세책';
  const html=path=>site.render(path).replaceAll('&amp;','&');
  assert.ok(html('/').includes(topic+' & 내 운세책'));
  assert.ok(html('/').includes(name));
  assert.ok(html('/shop/').includes(name));
  const detail=html('/shop/bundle/');
  assert.ok(detail.includes('<h1>'+name+'</h1>'));
  assert.ok(detail.includes('data-reading-year="'+year+'"'));
  assert.ok(detail.includes('내 운세책 받기 · 990원'));
  assert.equal(site.page('/shop/bundle/').title,name+' 990원');
  assert.equal(fortuneProduct('bundle').name,'내 운세책');
  assert.ok(!html('/en/').includes(name));
});
