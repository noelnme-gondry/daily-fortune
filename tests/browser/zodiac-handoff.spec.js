import { test, expect } from '@playwright/test';
import { completeProfile } from './helpers/profile.js';
import { ANIMAL_SLUG, fmtDate, parseISO } from '../../src/engine/index.js';
import { withLanguage } from '../../src/i18n/runtime.js';
import { createSite } from '../../src/site/render.js';

test.describe('출생연도별 연령 안내', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const prefix of ['', '/en']) test(`320px ${prefix}/tti/2027/ 월지 목록과 월별 점수, 삼재 안내`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    for (const [slug, birth, samples] of [['sheep', '1991', [[3, 63], [5, 64]]], ['rabbit', '1987', [[6, 60], [12, 63]]]]) {
      await page.goto(prefix + '/tti/2027/');
      const rule = page.locator('[data-month-relations]');
      await expect(rule).toBeVisible();
      const note = await rule.innerText();
      expect(note).toMatch(prefix ? /monthly score rankings/i : /월별 종합 점수 순위/);
      const link = page.locator(`.zodiac-year-link[href$="/${slug}/"]`);
      const row = await link.locator('xpath=ancestor::tr').locator('td small').innerText();
      await link.press('Enter');
      const select = page.locator('[data-cohort]');
      await expect(select).toHaveAttribute('data-ready', 'true');
      await expect(rule).toBeVisible();
      await expect(rule).toHaveText(note);
      const summary = page.locator('[data-month-relations] + .facts');
      await expect(summary).toBeVisible();
      const original = await summary.innerText();
      for (const [month, score] of samples) {
        await page.locator(`.sign-months button[data-month="${month}"]`).press('Enter');
        const value = await page.locator('[data-monthly-flow] article:visible .num').innerText();
        expect(parseInt(value, 10)).toBe(score);
      }
      await select.selectOption(birth);
      await expect(page.locator('[data-month-basis]')).toContainText(birth);
      await expect(page.locator('.sign-difference')).toContainText(birth);
      expect(await summary.innerText()).toBe(original);
      await expect(rule).toHaveText(note);
      for (const text of await summary.locator('tbody tr:nth-child(2) td, tbody tr:nth-child(3) td').allTextContents()) {
        expect(row).toContain(text);
      }
      const faq = await page.evaluate(() => {
        const graph = JSON.parse(document.querySelector('head script[type="application/ld+json"]').textContent)['@graph'];
        return graph.find(n => n['@type'] === 'FAQPage').mainEntity;
      });
      const questions = faq.filter(q => /월지|month branch|Samjae|삼재/i.test(q.name));
      expect(questions).toHaveLength(2);
      for (const q of questions) {
        const answer = page.locator('.faq-item').filter({ hasText: q.name }).locator('p');
        await expect(answer).toHaveText(q.acceptedAnswer.text);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
      if (process.env.FORTUNE_QA_SHOTS && slug === 'sheep') {
        await rule.evaluate(el => el.scrollIntoView({ block: 'start' }));
        await page.screenshot({ path: `${process.env.FORTUNE_QA_SHOTS}/320-month-${prefix ? 'en' : 'ko'}.png` });
      }
    }
  });

  for (const prefix of ['', '/en']) test(`320px ${prefix}/tti/2027/ 모든 띠의 연도별 본문과 월 선택`, async ({ page, baseURL }) => {
    test.setTimeout(100000);
    const site = createSite({ site: baseURL, now: Date.UTC(2026, 11, 26), assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
    await page.setViewportSize({ width: 320, height: 740 });
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin !== baseURL) return route.abort();
      if (url.pathname.endsWith('/')) return route.fulfill({ contentType: 'text/html', body: site.render(url.pathname) });
      return route.fallback();
    });
    let total = 0;
    for (const slug of ANIMAL_SLUG) {
      await page.goto(`${prefix}/tti/2027/${slug}/`);
      await expect(page.locator('[data-cohort]')).toHaveAttribute('data-ready', 'true');
      const result = await page.evaluate(() => {
        const select = document.querySelector('[data-cohort]');
        const cycle = document.querySelector('[data-cohort-cycle]');
        const data = JSON.parse(document.querySelector('#tti-cohort-data').textContent);
        const summary = document.querySelector('[data-month-relations] + .facts');
        const original = summary.textContent;
        const seen = new Set();
        let count = 0;
        for (const { value } of select.options) {
          select.value = value;
          select.dispatchEvent(new window.Event('change', { bubbles: true }));
          if (!summary.isConnected || summary.textContent !== original) throw Error('month relations ' + value);
          const c = data.cohorts[value];
          const rows = c ? c.months : data.all;
          const peer = c && [+value - 60, +value + 60].find(year => data.cohorts[year]);
          if (Boolean(peer) === cycle.hidden || (peer && !cycle.textContent.includes(String(peer)))) throw Error('cycle ' + value);
          if (c) {
            if (seen.has(c.text) || !document.querySelector('[data-cohort-text]').textContent.includes(c.text)) throw Error('cohort ' + value);
            seen.add(c.text);
          }
          const controls = document.querySelectorAll('.sign-months button[data-month]');
          for (const b of controls) {
            b.click();
            const row = rows[Number(b.dataset.month) - 1];
            const visible = document.querySelectorAll('[data-monthly-flow] article:not([hidden])');
            if (visible.length !== 1 || b.getAttribute('aria-pressed') !== 'true' ||
                visible[0].querySelector('p').textContent !== row.text ||
                parseInt(visible[0].querySelector('.num').textContent, 10) !== row.score) throw Error('month ' + value + '/' + b.dataset.month);
            count++;
          }
        }
        return { count, overflow: document.documentElement.scrollWidth - window.innerWidth };
      });
      expect(result.overflow).toBe(0);
      total += result.count;
    }
    expect(total).toBe((101 + 12) * 12);
  });
});

test.describe('띠별 자정 복귀', () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  for (const prefix of ['', '/en']) test(`띠별 복구 초점 · ${prefix}/tti/tomorrow/rat/`, async ({ page, baseURL }) => {
    const width = prefix ? 1440 : 320;
    await page.setViewportSize({ width, height: prefix ? 900 : 568 });
    const url = prefix + '/tti/tomorrow/rat/';
    const clock = day => new Date(Date.UTC(2026, 11, day, 14, 59));
    let day = 26, fail = true, release, hold;
    await page.clock.setFixedTime(clock(day));
    await page.route('**/*', async route => {
      const { origin, pathname } = new URL(route.request().url());
      if (origin !== baseURL) return route.abort();
      if (!pathname.endsWith('/')) return route.fallback();
      if (pathname === url && route.request().resourceType() === 'fetch') {
        await hold;
        if (fail) return route.fulfill({ status: 503, body: 'unavailable' });
      }
      const site = createSite({ site: baseURL, now: clock(day).getTime(), assets: { css: '/src/styles/main.css', js: '/src/client/main.js' } });
      return route.fulfill({ contentType: 'text/html', body: site.render(pathname) });
    });
    await page.goto(url);
    await page.locator('[data-zodiac-area=money]').first().press('Enter');
    const offer = page.locator('[data-reading-target=overview]');
    const warning = page.locator('[data-tti-warning]');
    const retry = warning.getByRole('button');
    const menu = page.locator(`.tti-nav a[href="${prefix}/tti/today/"]`);
    const shift = async () => {
      await expect(offer).toHaveAttribute('data-zodiac-handoff', 'money');
      await offer.focus();
      await offer.evaluate(a => a.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.clock.setFixedTime(clock(++day));
      await page.evaluate(() => window.dispatchEvent(new window.Event('focus')));
      await expect(offer).not.toHaveAttribute('href', /.+/);
    };
    await shift();
    await expect(retry).toBeFocused();
    await expect(warning).toContainText('2026-12-27');
    await expect(warning).toBeInViewport({ ratio: 1 });
    expect(await retry.evaluate(b => {
      const rect = b.getBoundingClientRect();
      return b.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 2));
    })).toBe(true);
    if (process.env.FORTUNE_QA_SHOTS) await page.screenshot({ path: process.env.FORTUNE_QA_SHOTS + '/' + width + '-retry.png' });
    fail = false;
    await page.keyboard.press('Enter');
    await expect(offer).toBeFocused();
    await expect(offer).toHaveAttribute('data-reading-date-iso', '2026-12-28');
    await expect(offer).toHaveAttribute('data-zodiac-handoff', 'money');
    fail = true;
    hold = new Promise(resolve => { release = resolve; });
    await shift();
    await menu.focus();
    release();
    await expect(retry).toBeVisible();
    await expect(menu).toBeFocused();
    fail = false;
    hold = new Promise(resolve => { release = resolve; });
    await retry.press('Enter');
    await expect(retry).toHaveCount(0);
    await menu.press('Enter');
    await expect(page).toHaveURL(prefix + '/tti/today/');
    release();
    await expect(page.locator('.tti-list')).toBeVisible();
    await expect(page.locator('[data-tti-content] h1')).toBeFocused();
    await expect(warning).toHaveCount(0);
  });
  for (const prefix of ['', '/en']) for (const period of ['today', 'tomorrow']) {
    test(`${prefix}/tti/${period}/ 목록과 상세, 실패 후 다시 시도`, async ({ page, baseURL }) => {
      test.setTimeout(60000);
      await page.setViewportSize(prefix ? { width: 1440, height: 900 } : { width: 320, height: 568 });
      const path = `${prefix}/tti/${period}/`;
      const times = [Date.UTC(2026, 11, 26, 14, 59), Date.UTC(2026, 11, 26, 15, 1), Date.UTC(2026, 11, 27, 15, 1)];
      const sites = times.map(now => createSite({ site: baseURL, assets: { css: '/src/styles/main.css', js: '/src/client/main.js' }, now }));
      let current = 0, fail = '';
      const refreshed = [];
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        window.observed = [];
        window.gtag = (type, event, data) => {
          if (event === 'zodiac_personal_offer_view') window.observed.push(data);
          if (event === 'calc_result') window.resultDate = data.reading_date;
        };
      });
      await page.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin !== baseURL) return route.abort();
        if (!url.pathname.endsWith('/')) return route.fallback();
        if (route.request().resourceType() === 'fetch') {
          refreshed.push(url.pathname);
          if (fail === '503') return route.fulfill({ status: 503, body: 'unavailable' });
        }
        return route.fulfill({ contentType: 'text/html', body: sites[fail === 'old' ? current - 1 : current].render(url.pathname) });
      });
      const resume = async index => {
        current = index;
        await page.clock.setFixedTime(new Date(times[index]));
        await page.evaluate(() => {
          window.dispatchEvent(new window.Event('pageshow'));
          document.dispatchEvent(new window.Event('visibilitychange'));
          window.dispatchEvent(new window.Event('focus'));
        });
      };
      const fresh = async url => {
        const html = sites[current].render(url);
        const expected = await page.evaluate(html => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          return { title: doc.title, lead: doc.querySelector('.m-daily .lead, .daybox-d').textContent,
            scores: [...doc.querySelectorAll('.tti-row, .tti-reading-headline')].map(el => el.textContent.trim()) };
        }, html);
        await expect(page).toHaveTitle(expected.title);
        await expect(page.locator('.m-daily .lead, .daybox-d').first()).toHaveText(expected.lead);
        await expect(page.locator('.tti-row, .tti-reading-headline')).toHaveText(expected.scores);
      };
      await page.clock.setFixedTime(new Date(times[0]));
      await page.goto(path);
      const sign = page.locator('.sign-grid a[href$="/rat/"]');
      await sign.focus();
      await resume(1);
      await fresh(path);
      await expect(sign).toBeFocused();
      expect(refreshed).toEqual([path]);
      await sign.press('Enter');
      const money = page.locator('[data-zodiac-area=money]').first();
      await money.press('Enter');
      const area = page.locator('[data-zodiac-handoff][data-reading-target=area]');
      await expect(area).toHaveAttribute('data-zodiac-handoff', 'money');
      await money.focus();
      fail = period === 'today' ? '503' : 'old';
      const oldDay = period === 'today' ? '2026-12-27' : '2026-12-28';
      const newDay = period === 'today' ? '2026-12-28' : '2026-12-29';
      await resume(2);
      await expect(page.locator('[data-tti-warning]')).toContainText(oldDay);
      await expect(area).not.toHaveAttribute('href', /./);
      await expect(money).toBeFocused();
      fail = '';
      await page.locator('[data-tti-warning] button').press('Enter');
      await fresh(path + 'rat/');
      await expect(page.locator('[data-tti-warning]')).toHaveCount(0);
      await expect(money).toBeFocused();
      for (const target of ['area', 'overview']) {
        const link = page.locator(`[data-zodiac-handoff][data-reading-target=${target}]`);
        await expect(link).toHaveAttribute('data-reading-date-iso', newDay);
        await expect(link).toHaveAttribute('data-zodiac-handoff', 'money');
        await expect(link).toHaveAttribute('href', new RegExp('zodiac_date=' + newDay + '&zodiac_area=money'));
      }
      await area.evaluate(node => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await expect.poll(() => page.evaluate(day => window.observed.filter(e => e.area === 'money' &&
        e.reading_target === 'area' && e.reading_date === day).length, newDay)).toBe(1);
      await resume(2);
      expect(refreshed).toEqual([path, path + 'rat/', path + 'rat/']);
      await area.press('Enter');
      await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
      await expect(page.locator('.reading-handoff-note')).toContainText(withLanguage(prefix ? 'en' : 'ko', () => fmtDate(parseISO(newDay))));
      await completeProfile(page);
      await page.locator('#tool-form [type=submit]').click();
      await expect(page.locator('#reading-money')).toBeFocused();
      expect(await page.evaluate(() => window.resultDate)).toBe(newDay);
      expect(errors).toEqual([]);
    });
  }
});

test('입력 중 한국 자정을 넘어도 띠별에서 선택한 날짜와 분야가 열리고 새로고침해도 유지된다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-27T14:59:00Z'));
  await page.goto('/tomorrow/?zodiac_date=2026-11-28&zodiac_area=money');
  await expect(page.locator('.reading-handoff-note')).toContainText('11월 28일');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await completeProfile(page);
  await page.clock.setFixedTime(new Date('2026-11-27T15:01:00Z'));
  await page.getByRole('button', { name: '11월 28일 내 금전운 보기' }).click();
  await expect(page.locator('#reading-money')).toBeFocused();
  await expect(page.locator('#reading-summary')).toContainText('11월 28일');
  await page.clock.setFixedTime(new Date('2026-11-29T01:00:00Z'));
  await page.evaluate(() => window.dispatchEvent(new window.Event('focus')));
  await expect(page.locator('#reading-money')).toBeFocused();
  await expect(page.locator('#reading-summary')).toContainText('11월 28일');
  await expect(page.locator('[data-period-notice]')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#reading-summary')).toContainText('11월 28일');
  await page.clock.setFixedTime(new Date('2026-11-27T15:01:00Z'));
  await page.goto('/tomorrow/?zodiac_date=2026-02-30&zodiac_area=money');
  await expect(page.locator('.reading-handoff-note')).toHaveCount(0);
  await expect(page.locator('#reading-summary')).toContainText('11월 29일');
});

test('목록에서 띠 상세를 열고 처음에는 입력, 저장한 생일은 새 탭에서도 바로 종합과 일곱 분야를 본다', async ({ context, page }) => {
  await page.goto('/tti/tomorrow/');
  await expect(page.locator('.premium-entry')).toHaveCount(0);
  await page.locator('.tti-name[href="/tti/tomorrow/horse/"]').click();
  await expect(page).toHaveURL(/\/tti\/tomorrow\/horse\/$/);
  await expect(page.locator('dialog[open], .premium-entry')).toHaveCount(0);
  await expect(page.locator('.tti-week-list li')).toHaveCount(7);
  await page.locator('[data-reading-target="overview"]').click();
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await expect(page.locator('#tool-form')).toBeVisible();
  await completeProfile(page);
  await page.locator('#save-device').check();
  await page.locator('#tool-form [type="submit"]').click();
  await expect(page.locator('#reading-summary')).toBeFocused();
  const fresh = await context.newPage();
  await fresh.goto('/tti/tomorrow/horse/');
  await fresh.locator('[data-reading-target="overview"]').click();
  await expect(fresh.locator('#reading-summary')).toBeFocused();
  await expect(fresh.locator('#tool-form')).toBeHidden();
  await expect(fresh.locator('.daily-cats article[id^="reading-"]')).toHaveCount(7);
});

for (const period of ['today', 'tomorrow']) for (const prefix of ['', '/en']) test(prefix + '/' + period + ' 띠별에서 직접 고른 분야와 날짜를 개인 풀이로 가져간다', async ({ page }) => {
  await page.goto(prefix + '/tti/' + period + '/ox/');
  const selection = page.locator('[data-zodiac-area="money"]');
  const offer = page.locator('[data-reading-target="area"]');
  const date = await offer.getAttribute('data-reading-date-iso');
  await selection.click();
  await expect(page.locator('#zodiac-ox-money')).toBeInViewport();
  await expect(offer).toHaveText((await selection.getAttribute('data-personal-label')) + (prefix ? ' · Free' : ' · 무료'));
  await expect(page.locator('.tti-personal-next a').first()).toHaveAttribute('data-reading-target', 'area');
  await expect(offer).toHaveClass(/\bbtn\b/);
  await expect(offer).toHaveAttribute('data-zodiac-handoff', 'money');
  await page.reload();
  await expect(offer).toHaveAttribute('data-zodiac-handoff', 'money');
  await offer.click();
  const dest = new URL(page.url());
  expect(dest.pathname).toBe(prefix + '/' + period + '/');
  expect(dest.searchParams.get('zodiac_date')).toBe(date);
  expect(dest.searchParams.get('zodiac_area')).toBe('money');
  expect(dest.hash).toBe('#reading-money');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await completeProfile(page);
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('#reading-money')).toBeFocused();
  if (!prefix) {
    const offer = page.locator('#reading-money + [data-reading-offer="money"]');
    await expect(offer.getByRole('link')).toHaveAttribute('href', '/shop/bundle/#sample-annual-money');
    await expect(page.locator('.daily-product-link')).toHaveCount(1);
  }
  const expected = withLanguage(prefix ? 'en' : 'ko', () => fmtDate(parseISO(date)));
  await expect(page.locator('#reading-summary')).toContainText(expected);
});

test('해설 바로 아래 링크로 같은 분야를 열고, 넘어온 입력·계산·결과 이벤트는 entry_point=zodiac으로 남는다', async ({ page }) => {
  await page.addInitScript(() => {
    window.gtag = (command, name, params) => {
      if (command !== 'event') return;
      const events = JSON.parse(sessionStorage.getItem('handoff-test-events') || '[]');
      sessionStorage.setItem('handoff-test-events', JSON.stringify([...events, { name, params }]));
    };
  });
  const events = () => page.evaluate(() => JSON.parse(sessionStorage.getItem('handoff-test-events') || '[]'));
  await page.goto('/tti/today/ox/');
  await page.setViewportSize({ width: 320, height: 780 });
  await expect(page.locator('.tti-daily-field [data-zodiac-handoff]')).toHaveCount(0);
  await page.locator('[data-zodiac-area="love"]').click();
  const love = page.locator('.tti-personal-next [data-reading-target="area"]');
  expect(await love.evaluate(el => el.offsetHeight)).toBeGreaterThanOrEqual(44);
  await expect(love).toHaveAttribute('data-zodiac-handoff', 'love');
  await love.scrollIntoViewIfNeeded();
  await expect.poll(async () => (await events()).some(e => e.name === 'zodiac_personal_offer_view' && e.params.reading_target === 'area' && e.params.area === 'love')).toBe(true);
  await love.click();
  expect(new URL(page.url()).hash).toBe('#reading-love');
  expect((await events()).filter(e => e.name === 'zodiac_personal_click')).toMatchObject([{ params: { area: 'love', reading_target: 'area', tool: 'today' } }]);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await completeProfile(page);
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('#reading-love')).toBeFocused();
  const calc = (await events()).filter(e => /^calc_(start|attempt|submit|result|complete)$/.test(e.name));
  expect(calc.map(e => e.name)).toEqual(expect.arrayContaining(['calc_start', 'calc_attempt', 'calc_submit', 'calc_result', 'calc_complete']));
  for (const e of calc) expect(e.params.entry_point).toBe('zodiac');
});

test('내일 띠별의 첫 버튼은 기존 story 노출·클릭으로 같은 날짜와 분야를 전달한다', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('https://**/*', route => route.abort());
  await page.addInitScript(() => {
    window.gtag = (command, name, params) => {
      if (command !== 'event') return;
      const events = JSON.parse(sessionStorage.getItem('story-events') || '[]');
      sessionStorage.setItem('story-events', JSON.stringify([...events, { name, params }]));
    };
  });
  const events = (name) => page.evaluate(name => JSON.parse(sessionStorage.getItem('story-events') || '[]').filter(e => e.name === name), name);
  await page.goto('/tti/tomorrow/horse/');
  const story = page.locator('.tti-personal-next [data-reading-target="area"]');
  await expect(story).toHaveAccessibleName(/^내 .+운부터 보기$/);
  const area = await story.getAttribute('data-zodiac-handoff'), date = await story.getAttribute('data-reading-date-iso');
  await story.scrollIntoViewIfNeeded();
  const params = { area, reading_date: date, reading_target: 'area', tool: 'tomorrow' };
  await expect.poll(async () => (await events('zodiac_personal_offer_view')).filter(e => e.params.reading_target === 'area')).toMatchObject([{ params }]);
  await story.click();
  expect(await events('zodiac_personal_click')).toMatchObject([{ params }]);
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await completeProfile(page);
  await page.locator('#tool-form [type=submit]').click();
  await expect(page.locator('#reading-' + area)).toBeFocused();
  await expect(page.locator('#reading-summary')).toContainText(fmtDate(parseISO(date)));
  await expect.poll(() => events('personal_area_view')).toMatchObject([
    { params: { area, reading_date: date, tool: 'tomorrow', entry_point: 'zodiac', handoff_match: true } },
  ]);
});

test('공개 예시가 없는 분야를 띠별에서 고르면 해당 해설 뒤에 운세책 구성으로 이어진다', async ({ page }) => {
  await page.goto('/tomorrow/?zodiac_date=2026-12-15&zodiac_area=health#reading-health');
  await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
  await completeProfile(page);
  await page.locator('#tool-form [type=submit]').click();
  const link = page.locator('#reading-health + [data-reading-offer="health"]').getByRole('link', { name: '내 운세책 구성 보기' });
  await link.click();
  await expect(page).toHaveURL('/shop/bundle/#book-contents');
  await expect(page.locator('#book-contents [data-book-chapter]')).toHaveCount(4);
  await expect(page.locator('[data-book-samples]')).toBeHidden();
});
