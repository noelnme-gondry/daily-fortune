import assert from 'node:assert/strict';
import test from 'node:test';
import { solarMonthLocks } from '../src/client/month-lock.js';
import { buildChart, yearMonths } from '../src/engine/index.js';
import { bundleBook } from '../src/server/bundle-book.js';
import { createSite } from '../src/site/render.js';

const person = { y: 1992, m: 6, d: 20, gender: 'F', calendar: 'solar', time: null };
const targetYear = 2027;

// 안내 문구를 만든 함수와 같은 공식을 복제하지 않고 실제 출간본의 월별 소제목을 대조한다.
for (const month of [1, 6]) test(`${month}월판에서 해설을 약속한 달·분야만 실제 PDF에 소제목이 있다`, t => {
  const today = { y: targetYear, m: month, d: 15 };
  t.mock.method(Date, 'now', () => Date.UTC(targetYear, month - 1, 15, 3));
  const chart = buildChart(person);
  const months = yearMonths(chart, targetYear, { areaReadings: true });
  const lock = solarMonthLocks(months, targetYear);
  const { html } = bundleBook({ chart, person, today, targetYear });
  const cards = html.split(/id="solar-month-\d+">/).slice(1).map(section => section.split('</article>')[0]);
  assert.equal(cards.length, 12);
  for (const { m, cats } of months) {
    const headings = [...cards[m - 1].matchAll(/<h5>[^<]+ · ([^<]+) \d+점<\/h5>/g)].map(match => match[1]);
    for (const { key, name, score } of cats) {
      const note = lock(m, key);
      assert.ok(note.includes(' · 990원</a>'));
      if (headings.includes(name)) {
        assert.ok(note.includes(`${m}월 ${name} 해설이 실려요.`), note);
        assert.ok(note.includes(`${m}월 ${name}과 연간 흐름 보기`), note);
      } else {
        assert.ok(note.includes(`${m}월 ${name}은 ${score}점으로, 별도 해설은 없어요.`), note);
        assert.ok(headings.length ? note.includes(`${m}월 ${headings.join(', ')} 해설이 실려요.`) : note.includes('일곱 분야 점수와 요약'), note);
        assert.ok(note.includes('월별 점수와 주요 풀이 보기'), note);
      }
    }
    assert.equal(lock(m, null, true).includes('href="#report-start"'), true);
  }
});

function januarySite(paid) {
  const previous = process.env.FORTUNE_PAID_READINGS;
  try {
    process.env.FORTUNE_PAID_READINGS = paid ? '1' : '0';
    return createSite({ site: 'https://example.org', assets: {}, now: Date.parse('2027-01-15T03:00:00Z') });
  } finally {
    if (previous === undefined) delete process.env.FORTUNE_PAID_READINGS;
    else process.env.FORTUNE_PAID_READINGS = previous;
  }
}

test('1월 홈에서 올해 개인 운세와 내년 띠 비교를 구분하고 생일 입력 전에 가격·견본을 안내한다', () => {
  const site = januarySite(true);
  const home = site.render('/');
  assert.match(home, /href="\/year\/2027\/">2027년 내 신년운세<\/a><a [^>]+href="\/year\/2028\/">2028년 12띠 비교<\/a>/);
  assert.match(home, /<p class="year-scope">올해 총운과 모든 점수[^<]+무료예요. 운세책 PDF는 990원이에요./);
  const annual = site.render('/year/2027/').split('id="tool-form"')[1].split('id="a-y"')[0];
  assert.match(annual, /최고점인 분야와 달의 풀이는 무료예요\.[\s\S]*운세책 PDF 990원 · <a href="\/shop\/bundle\/#book-contents">구성과 견본 보기/);
  assert.match(site.render('/shop/bundle/'), /id="book-contents"/);
  for (const path of ['/year/2026/', '/year/2028/', '/en/year/2027/']) {
    assert.doesNotMatch(site.render(path), /class="year-scope"/);
  }
  const free = januarySite(false);
  assert.doesNotMatch(free.render('/year/2027/') + free.render('/'), /class="year-scope"/);
});

test('예전 궁합 공유 카드도 한국어·영어에서 가격과 서버 처리 여부를 실제 판매 설정에 맞게 알린다', () => {
  const query = new URLSearchParams({ k: 'compat', s: '80', h: '서로를 키워 주는 좋은 인연' });
  for (const paid of [false, true]) {
    const site = januarySite(paid);
    for (const en of [false, true]) {
      const html = site.renderShare(query, en ? 'en' : 'ko');
      const cta = html.split('<div class="share-cta">')[1].split('<div class="cards">')[0];
      assert.ok(cta.includes(`href="${en ? '/en' : ''}/compatibility/" data-ga-cta="share_landing"`));
      const localOnly = /서버로 전송되지 않습니다|not sent to the server/;
      if (paid) {
        assert.doesNotMatch(cta, localOnly);
        assert.match(cta, en ? /PDF in Korean · KRW 990 total for both people/ : /한국어 궁합 PDF · 두 사람 합계 990원/);
        assert.match(cta, en ? /link contains no birth dates/ : /공유 링크에는 생년월일이 없어요/);
        assert.match(cta, en ? /consent, the server processes.*preview and order/ : /미리보기와 주문 시에는 동의를 받아.*서버에서 처리/);
      } else {
        assert.match(cta, localOnly);
        assert.doesNotMatch(cta, /990/);
      }
    }
  }
});
