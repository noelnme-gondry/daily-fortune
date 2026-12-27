import test from 'node:test';
import assert from 'node:assert/strict';
import { trackedShareUrl } from '../src/domain/share-tracking.js';
import { createSite } from '../src/site/render.js';
import { fortuneProduct } from '../src/domain/fortune-products.js';

const ranking = {k:'rank',s:'67.1',r:'95445',w:'1',t:'B'};
const shareSite = () => createSite({site:'http://127.0.0.1:4176',assets:{js:'/app.js',css:'/app.css'},now:Date.UTC(2026,11,26)});

test('공유 수신 · 랭킹과 다른 결과, 복구 카드의 무료 범위가 토정비결 도착 화면과 같다', () => {
  const previous = process.env.FORTUNE_PAID_READINGS;
  try {
    for (const paid of [true,false]) {
      process.env.FORTUNE_PAID_READINGS = paid ? '1':'0';
      const site = shareSite();
      for (const lang of ['ko','en']) {
        const path = lang==='ko'?'/tojeong/':'/en/tojeong/';
        const arrival = site.render(path);
        for (const params of [ranking,{k:'life',i:'gapja'},{k:'rank',r:'0'},null]) {
          const html = site.renderShare(params && new URLSearchParams(params),lang);
          const card = html.split('class="share-cta"')[1].split(`class="card link-card" href="${path}">`)[1].split('</a>')[0];
          const [,label,scope] = card.match(/<b>(.*?)<\/b><span>(.*?)<\/span>/);
          assert.match(label,/무료|free/i);
          assert.doesNotMatch(label,/원|KRW/);
          assert.ok(arrival.includes(scope),scope);
          if (paid) {
            assert.match(scope,/음력 1월|lunar month 1/);
            assert.match(scope,/2~12월|months 2–12/);
            assert.ok(scope.includes(String(fortuneProduct('bundle').price)));
          } else {
            assert.match(scope,/1~12월|12 lunar months/);
            assert.doesNotMatch(scope,/KRW|\d{3}원/);
          }
        }
      }
    }
  } finally {
    if (previous===undefined) delete process.env.FORTUNE_PAID_READINGS;
    else process.env.FORTUNE_PAID_READINGS = previous;
  }
});

test('공유 수신 · 익명과 이름의 소유격이 카드와 탭 및 OG 제목에 일치한다', () => {
  const site = shareSite();
  for (const [params,label] of [[ranking,'Saju Ranking'],[{k:'life',i:'gapja'},'Day Pillar'],[{k:'manse',i:'gapja'},'Day Pillar'],
    [{k:'story',a:'wave',c1:'7-4',c2:'0-1',c3:'3-9'},'Saju Life Story'],[{k:'tojeong',y:'2027',g:'161'},'2027 Tojeong']]) {
    for (const n of ['', 'Gina']) {
      const q = new URLSearchParams({...params,n});
      const title = (n?'Gina’s ':'My ')+label;
      const en = site.renderShare(q,'en');
      assert.equal(en.match(/class="sc-kicker">([^<]*)/)[1],title);
      assert.ok(en.includes('<title>'+title+' — '));
      assert.ok(en.includes('property="og:title" content="'+title+' — '));
      const ko = site.renderShare(q,'ko');
      assert.ok(ko.match(/class="sc-kicker">([^<]*)/)[1].includes(n?'Gina님의':'나의'));
      if (params.k==='rank') for (const value of ['95,445','518,400','67.1']) assert.ok(en.includes(value));
    }
  }
});

test('공유 채널별 UTM은 공유 카드·언어·날짜·분야를 보존하며 기존 UTM을 갱신한다', () => {
  for (const method of ['kakao', 'copy', 'x', 'facebook', 'native']) {
    const url = new URL(trackedShareUrl('https://fortune.example/en/share/?k=today&s=64&d=2026-11-14&utm_source=old#reading', method, 'today'));
    assert.equal(url.pathname, '/en/share/');
    assert.equal(url.searchParams.get('s'), '64');
    assert.equal(url.searchParams.get('d'), '2026-11-14');
    assert.equal(url.searchParams.get('utm_source'), method);
    assert.equal(url.searchParams.get('utm_medium'), 'share');
    assert.equal(url.searchParams.get('utm_campaign'), 'today');
    assert.equal(url.hash, '#reading');
    assert.equal(url.searchParams.getAll('utm_source').length, 1);
  }
  assert.equal(new URL(trackedShareUrl('https://fortune.example/', 'copy')).searchParams.get('utm_campaign'), 'page');
});
