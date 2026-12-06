import { expect, test, devices } from '@playwright/test';
import { completeProfile } from './helpers/profile.js';

const zodiac = '/tti/today/tiger/';
const marker = '[data-zodiac-read-end]';
const reading = '#result .daily-cats [data-daily-outlook]';
const offer = '[data-home-screen-offer]';
const help = '#home-screen-help';
const ios = devices['iPhone 13'].userAgent;

async function measure(page) {
  await page.addInitScript(() => {
    window.addEventListener('beforeinstallprompt', event => {
      if (event.isTrusted) event.stopImmediatePropagation();
    }, true);
    window.homeScreenEvents = [];
    window.gtag = (type, name, params) => {
      if (type === 'event' && name.startsWith('web_app_')) window.homeScreenEvents.push({ name, ...params });
    };
  });
}

async function center(page, selector) {
  await page.locator(selector).first().evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
}

async function promptAvailable(page, outcome) {
  await page.evaluate(outcome => {
    const event = new window.Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => ({ outcome });
    window.dispatchEvent(event);
  }, outcome);
}

test('띠별 7일 흐름 이후 Chrome 설치 버튼만 네이티브 설치를 호출하고 확인 이벤트를 구분한다', async ({ page }) => {
  await measure(page);
  await page.goto(zodiac + '?qa=internal');
  await expect(page.locator(offer)).toBeHidden();
  await center(page, marker);
  await expect(page.locator(offer)).toBeHidden();
  await promptAvailable(page, 'accepted');
  await expect(page.locator(offer)).toBeInViewport({ ratio: 1 });
  await expect(page.locator(offer)).toContainText('홈 화면에 사이트를 추가해두고 내일도 찾아보세요');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.homeScreenEvents)).toMatchObject([
    { name: 'web_app_offer_view', install_surface: 'zodiac_daily', install_method: 'native_prompt', page_path: '/tti/today/tiger/' },
  ]);
  await page.getByRole('button', { name: '앱으로 추가', exact: true }).click();
  await expect(page.locator(offer)).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.homeScreenEvents.map(e => e.name))).toEqual([
    'web_app_offer_view', 'web_app_offer_action', 'web_app_prompt_response',
  ]);
  await page.evaluate(() => {
    window.dispatchEvent(new window.Event('appinstalled'));
    window.dispatchEvent(new window.Event('appinstalled'));
  });
  const events = await page.evaluate(() => window.homeScreenEvents);
  expect(events).toMatchObject([
    { name: 'web_app_offer_view', install_surface: 'zodiac_daily' },
    { name: 'web_app_offer_action', install_action: 'install_click' },
    { name: 'web_app_prompt_response', install_outcome: 'accepted' },
    { name: 'web_app_install_confirmed', install_surface: 'zodiac_daily', install_method: 'native_prompt' },
  ]);
  expect(events.every(event => !event.page_location.includes('?'))).toBe(true);
});

test('Android Chrome의 설치 취소는 응답으로만 기록하고 메뉴 안내를 남긴다', async ({ page }) => {
  await measure(page);
  await page.addInitScript(ua => Object.defineProperty(navigator, 'userAgent', { get: () => ua }), devices['Pixel 7'].userAgent);
  await page.goto(zodiac);
  await promptAvailable(page, 'dismissed');
  await center(page, marker);
  await expect(page.locator(offer)).toBeVisible();
  await page.locator(offer).getByRole('button', { name: '홈 화면에 추가' }).click();
  await expect(page.locator(offer)).toBeHidden();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await page.getByRole('button', { name: '전체 메뉴' }).click();
  await page.locator('[data-home-screen-menu]').click();
  await expect(page.locator(help)).toContainText('Chrome의 ⋮ 메뉴에서 홈 화면에 추가를 선택하세요.');
  expect(await page.evaluate(() => window.homeScreenEvents)).toMatchObject([
    { name: 'web_app_offer_view', install_method: 'native_prompt' },
    { name: 'web_app_offer_action', install_action: 'install_click' },
    { name: 'web_app_prompt_response', install_outcome: 'dismissed' },
    { name: 'web_app_offer_action', install_surface: 'menu', install_method: 'browser_menu', install_action: 'instructions_click' },
  ]);
});

test.describe('iPhone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, userAgent: ios });

  test('영문 상세와 iOS 공유 안내가 동작하고 다른 페이지를 열어도 14일 노출 제한을 공유한다', async ({ page }) => {
    await measure(page);
    const start = new Date('2026-12-06T03:00:00Z');
    await page.clock.setFixedTime(start);
    await page.goto('/en' + zodiac);
    await expect(page.locator(offer)).toBeHidden();
    await center(page, marker);
    await expect(page.locator(offer)).toBeInViewport({ ratio: 1 });
    const cta = page.getByRole('button', { name: 'See how to add' });
    await cta.click();
    await expect(page.locator(help)).toContainText('Tap Share in your browser.');
    await expect(page.locator(help).getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator(help)).toBeHidden();
    await expect(cta).toBeFocused();
    await page.getByRole('button', { name: 'Later' }).click();
    await expect(page.locator(offer)).toBeHidden();
    expect(await page.evaluate(() => window.homeScreenEvents)).toMatchObject([
      { name: 'web_app_offer_view', install_method: 'manual_ios' },
      { name: 'web_app_offer_action', install_action: 'instructions_click' },
      { name: 'web_app_offer_action', install_action: 'dismiss' },
    ]);
    await page.goto('/en/tti/tomorrow/horse/');
    await center(page, marker);
    await expect(page.locator(offer)).toBeHidden();
    await page.getByRole('button', { name: 'All menus' }).click();
    await page.locator('[data-home-screen-menu]').click();
    await expect(page.locator(help)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-home-screen-menu]')).toBeFocused();

    await page.clock.setFixedTime(new Date(start.getTime() + 14 * 24 * 60 * 60 * 1000));
    await page.goto(zodiac);
    await center(page, marker);
    await expect(page.locator(offer)).toBeVisible();
  });

  test('개인 입력 화면에서는 감추고 계산하거나 복원한 결과에서 첫 분야를 읽으면 표시한다', async ({ context, page }) => {
    await measure(page);
    await page.goto('/tomorrow/');
    await expect(page.locator('#tool')).toHaveAttribute('data-ready', 'true');
    await expect(page.locator(reading)).toHaveCount(0);
    await expect(page.locator(offer)).toBeHidden();
    await completeProfile(page);
    await page.locator('#save-device').check();
    await page.locator('#tool-form [type="submit"]').click();
    await expect(page.locator(reading).first()).toBeVisible();
    await center(page, reading);
    await expect(page.locator('[data-profile-coach]')).toBeVisible();
    await expect(page.locator(offer)).toBeHidden();
    await page.locator('[data-dismiss-profile-guide]').click();
    await expect(page.locator(offer)).toBeVisible();
    await expect.poll(() => page.evaluate(() => window.homeScreenEvents)).toMatchObject([
      { name: 'web_app_offer_view', install_surface: 'personal_daily', install_method: 'manual_ios' },
    ]);
    const restored = await context.newPage();
    await restored.goto('/tomorrow/');
    await expect(restored.locator('#tool-form')).toBeHidden();
    await center(restored, reading);
    await expect(restored.locator(offer)).toBeHidden();
    await restored.evaluate(() => localStorage.removeItem('myod:home-screen-offer-at'));
    await restored.reload();
    await expect(restored.locator('#tool-form')).toBeHidden();
    await center(restored, reading);
    await expect(restored.locator(offer)).toBeVisible();
  });
});

test('저장이 막힌 iPhone은 공용 메뉴에서만 수동 안내를 연다', async ({ page }) => {
  await page.addInitScript(ios => {
    Object.defineProperty(navigator, 'userAgent', { get: () => ios });
    window.Storage.prototype.setItem = () => { throw new window.DOMException('Blocked', 'SecurityError'); };
  }, ios);
  await page.goto(zodiac);
  await center(page, marker);
  await expect(page.locator(offer)).toBeHidden();
  await page.getByRole('button', { name: '전체 메뉴' }).click();
  await page.locator('[data-home-screen-menu]').click();
  await expect(page.locator(help)).toBeVisible();
});

test('인앱에서 자동 안내를 건너뛰고 단독 실행은 문서당 한 번만 기록한다', async ({ page }) => {
  await page.addInitScript(ios => {
    Object.defineProperty(navigator, 'userAgent', { get: () => ios + ' NAVER(inapp)' });
    Object.defineProperty(navigator, 'standalone', { get: () => location.search === '?installed' });
  }, ios);
  await measure(page);
  await page.goto(zodiac);
  await center(page, marker);
  await promptAvailable(page, 'dismissed');
  await expect(page.locator(offer)).toBeHidden();
  await expect(page.locator('[data-home-screen-menu]')).toHaveAttribute('hidden', '');
  await page.goto(zodiac + '?installed');
  await center(page, marker);
  await page.evaluate(() => document.dispatchEvent(new window.Event('visibilitychange')));
  expect(await page.evaluate(() => window.homeScreenEvents)).toMatchObject([
    { name: 'web_app_open', web_app_display_mode: 'standalone' },
  ]);
  await expect(page.locator(offer)).toBeHidden();
});
