import test from 'node:test';
import assert from 'node:assert/strict';
import { createSite } from '../src/site/render.js';
import { fortuneProduct } from '../src/domain/fortune-products.js';

for (const [date, topic, title, year] of [
  ['2026-12-31T23:59:59+09:00', '신년운세', '2027 신년운세', 2027],
  ['2027-01-01T00:00:00+09:00', '신년운세', '2027 신년운세', 2027],
  ['2027-02-28T14:59:59.999Z', '신년운세', '2027 신년운세', 2027],
  ['2027-02-28T15:00:00Z', '2027년 운세', '2027년 운세', 2027],
  ['2027-06-30T14:59:59.999Z', '2027년 운세', '2027년 운세', 2027],
  ['2027-06-30T15:00:00Z', '2028년 운세', '2028년 운세', 2028],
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
  assert.ok(html('/').includes('href="/shop/bundle/" data-premium-menu'));
  assert.ok(detail.includes('>'+year+'년 운세</strong>'));
  const reading = topic === '신년운세' ? '2027년 신년운세' : title;
  for(const path of ['/','/shop/','/shop/bundle/']) {
    assert.ok(!html(path).includes('평생운세 & 내 운세책'));
    assert.ok(html(path).includes('내 사주로 풀어보는 '+reading+'<br>평생 사주부터 토정비결까지 PDF 한 권에'));
  }
  assert.ok(detail.includes('주문서 작성하기 · 990원'));
  assert.equal(site.page('/shop/bundle/').title,name+' 990원');
  assert.equal(fortuneProduct('bundle').name,'내 운세책');
  assert.ok(!html('/en/').includes(name));
});
