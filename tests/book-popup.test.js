import test from 'node:test';
import assert from 'node:assert/strict';
import { createSite } from '../src/site/render.js';
import { HIDE_MS, POPUP_SHARE, hiddenForDay, popupGroup } from '../src/domain/book-popup.js';
import { fortuneProduct } from '../src/domain/fortune-products.js';

const site = date => createSite({ site: 'https://fortune.example', assets: {}, now: Date.parse(date) });
const slot = html => html.match(/data-book-popup="(\w+)"/)?.[1];

test('신년운세 판매 기간의 한국어 홈과 띠별 화면에만 팝업을 넣는다', () => {
  const open = site('2026-12-26T00:00:00+09:00');
  assert.equal(slot(open.render('/')), 'home');
  for (const path of ['/tti/', '/tti/today/', '/tti/today/horse/', '/tti/2027/horse/']) assert.equal(slot(open.render(path)), 'zodiac', path);
  for (const path of ['/en/', '/en/tti/today/', '/today/', '/shop/', '/shop/bundle/', '/compatibility/']) assert.equal(slot(open.render(path)), undefined, path);
  assert.equal(slot(site('2027-02-28T23:59:59+09:00').render('/')), 'home');
  assert.equal(slot(site('2027-03-01T00:00:00+09:00').render('/')), undefined);
});

test('팝업 문구는 실제 상품 구성·가격과 같고 할인으로 꾸미지 않는다', () => {
  const html = site('2026-12-26T00:00:00+09:00').render('/');
  const popup = html.slice(html.indexOf('<dialog class="book-popup"')).split('</dialog>')[0];
  const { price, chapters } = fortuneProduct('bundle');
  assert.ok(popup.includes(`${price}원!`));
  for (const word of ['2027년 신년운세', '평생 사주', '토정비결', '하루 동안 보지 않기', '닫기']) assert.ok(popup.includes(word), word);
  for (const id of ['nature', 'life', 'year', 'tojeong']) assert.ok(chapters.some(c => c.id === id), id);
  assert.doesNotMatch(popup, /할인|정가|특가|마감|<del|<s>/);
  assert.ok(popup.includes('href="/shop/bundle/#report-start"'));
});

test('띠별 팝업은 본문을 읽은 자리가 있는 화면에서만 켜진다', () => {
  const s = site('2026-12-26T00:00:00+09:00');
  for (const path of ['/tti/today/', '/tti/2027/', '/tti/2027/horse/']) assert.equal(s.render(path).split('data-book-read-end').length, 2, path);
  assert.ok(s.render('/tti/today/horse/').includes('data-zodiac-read-end'));
  assert.ok(!s.render('/tti/compatibility/').includes('read-end'));
});

test('하루 숨김은 24시간 뒤 풀리고 시계가 바뀌어도 더 길어지지 않는다', () => {
  const now = 1_800_000_000_000;
  assert.equal(hiddenForDay(String(now + HIDE_MS), now), true);
  assert.equal(hiddenForDay(String(now + HIDE_MS), now + HIDE_MS), false);
  assert.equal(hiddenForDay(String(now + HIDE_MS * 3), now), false);
  for (const value of [null, '', 'x']) assert.equal(hiddenForDay(value, now), false);
});

test('비교군은 한 번 정하면 바뀌지 않는다', () => {
  assert.equal(popupGroup('control', () => 0), 'control');
  assert.equal(popupGroup('popup', () => 0.99), 'popup');
  assert.equal(popupGroup(null, () => POPUP_SHARE - 0.01), 'popup');
  assert.equal(popupGroup('broken', () => POPUP_SHARE), 'control');
});
