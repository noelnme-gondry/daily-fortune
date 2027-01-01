import { editorialIndex } from '../editorial-index.js';
import { bundleYear } from '../../domain/book-edition.js';
import { fortuneProduct } from '../../domain/fortune-products.js';
import { tojeongAccess } from '../../content/tojeong-access.js';
import { lifetimeAccess } from '../../content/lifetime-access.js';
import { bookPromotion } from '../book-promotion.js';
import { groupedLinks } from '../purpose-navigation.js';
import { myodHome } from '../myod.js';
import { productCards } from './shop.js';
import { elementName, animalName } from '../../i18n/terms.js';
import { tr } from '../../i18n/runtime.js';
import { siteText, siteValue } from '../copy.js';
// 계산기(도구) 페이지와 홈. 폼과 설명·FAQ는 서버에서 그리고, 결과는 브라우저에서 계산한다.
import { HOME, HOME_ACCESS, TOOLS, SITE, FREE_ACCESS, FREE_FAQ, yearTool } from '../../content/pages.js';
import {
  EL_H, STEM_EL, BR_EL, addDays, dow, fmtDate, fmtShort, pillarLabel,
  yearPillar, samjaeYear, solarTerms,
} from '../../engine/index.js';
import { ttiDay, ttiYear } from '../../engine/tti.js';
import { BR_H, ANIMAL_SLUG } from '../../engine/core.js';
import { esc, faqBlock, faqLd, disclosure } from '../util.js';
import { adSlot } from '../layout.js';
import { birthTimeHint, displayNameField, personFields } from '../birth-form.js';
import { dayExample, periodExample, manseExample, yearExample, lifetimeExample, compatibilityExample, homeReadingPreview } from '../public-examples.js';
import { playExample, homeStoryPreview } from '../play-examples.js';
import { bookYearOpen, yearGuide } from '../year-guide.js';
import { nextTools } from '../tool-navigation.js';
import { dayBox, weekBox, monthBox, monthCalendarLink } from '../period-boxes.js';
import { PERIOD_SCORE_LIMITS } from '../../engine/fortune.js';
import { guideLinks } from './guides.js';
import { zodiacScoreComparison } from '../zodiac-comparison.js';
import { dailyEvidence, newYearEvidence } from '../forecast-evidence.js';

const BAND = (s) => (s >= 75 ? ['high', siteText('대길')] : s >= 60 ? ['good', siteText('길')] : s >= 45 ? ['mid', siteText('평')] : ['low', siteText('주의')]);
export const bandChip = (s) => { const [k, n] = BAND(s); return `<span class="band band-${k}">${siteValue(n)}</span>`; };

/* ── 입력 폼 ───────────────────────────── */
const HINT = () => `<div class="storage-options"><label class="check"><input type="checkbox" id="save-device"> ${tr('이 기기에 저장', 'Save on this device')}</label><button class="link-btn" type="button" data-delete-profile>${tr('저장된 정보 모두 삭제', 'Delete all saved people')}</button><p class="hint" data-storage-status role="status">${tr('저장을 선택하고 계산하면 이름별로 보관합니다. 저장하지 않으면 현재 탭에서만 유지됩니다.', 'Choose Save on this device, then calculate to save by name. Otherwise details remain only in this tab.')}</p><div data-delete-all-confirm hidden><p>${tr('저장한 사람과 나·상대 정보를 모두 삭제할까요? 토정비결은 유지됩니다.', 'Delete all saved people and both saju profiles? Tojeong details will be kept.')}</p><button type="button" class="sbtn" data-confirm-delete-all>${tr('모두 삭제', 'Delete everyone')}</button><button type="button" class="link-btn" data-cancel-delete-all>${tr('취소', 'Cancel')}</button></div></div><p class="hint">${tr('입력한 생년월일은 서버로 전송되지 않습니다.', 'Birth details are not sent to the server.')}</p>`;

export function toolBlock(mode, ctx, extra = {}) {
  const pair = mode === 'compatibility';
  const home = mode === 'home';
  const data = `data-tool="${mode}" data-date="${ctx.todayISO}"${extra.preview ? ' data-preview="1"' : ''}${extra.year ? ` data-year="${extra.year}" data-annual-tier="${extra.year > ctx.today.y ? 'preview' : bookYearOpen(extra.year, ctx) ? 'locked' : 'full'}"` : ''}`;
  const label = { today: siteText('오늘의 운세 보기'), tomorrow: siteText('내일의 운세 보기'), week: siteText('이번 주 운세 보기'), month: siteText('이달의 운세 보기'), year: `${extra.year}${siteText("년 운세 보기")}`, lifetime: siteText('평생 운세 보기'), compatibility: siteText('궁합 보기'), manseryeok: siteText('사주 원국 계산'), story: siteText('내 인생 캐릭터 보기'), rank: siteText('내 사주 순위 보기'), home: siteText('오늘의 운세 보기') }[mode];
  // 모듈이 도착하기 전에도 Enter로 출생 정보가 일반 GET 양식으로 제출되지 않게 한다.
  const actions = `<div class="form-actions">
    <button class="btn" type="submit" disabled>${label}</button>
    <span class="hint" data-tool-loading role="status">${tr('계산기를 준비하고 있어요.', 'Loading the calculator…')}</span>
  </div>`;
  const yearScope = mode === 'year' && bookYearOpen(extra.year, ctx)
    ? `<p class="year-scope">총운과 모든 점수, 최고점인 분야와 달의 풀이는 무료예요.<br>
      운세책 PDF ${fortuneProduct('bundle').price}원 · <a href="/shop/bundle/#book-contents">구성과 견본 보기</a></p>`
    : '';
  const form = pair
    ? `<form class="pform card pair-form" id="tool-form" novalidate><h2 class="form-title">${siteText("두 사람의 사주 입력")}</h2><div class="pair-grid">${personFields('a', siteText('나'))}${personFields('b', siteText('상대'))}</div>${actions}${HINT()}</form>`
    : `<form class="pform card" id="tool-form" novalidate><h2 class="form-title">${home ? tr('출생 정보 입력', 'Enter your birth details') : siteText("내 사주 입력")}</h2>${yearScope}${personFields('a', null, { deferDetails: true })}${actions}${home ? `<div class="form-more" data-form-more><button type="button" class="form-more-toggle" aria-expanded="false" aria-controls="home-form-more">${tr('이름 붙여 저장 · 시간 계산 기준', 'Name, saving & time rules')}</button><div class="form-more-body" id="home-form-more">` : ''}${birthTimeHint('a')}${displayNameField('a', home)}${HINT()}${home ? `<a class="note" href="/today/#public-example">${tr('오늘 운세 결과 예시 보기', 'See an example of today’s reading')}</a></div></div>` : ''}</form>`;
  const result = `<div class="result" id="result" aria-live="polite">${home ? '' : siteText('<div class="result-empty card"><p><b>생년월일시를 입력하면 결과가 여기에 나타납니다.</b></p><p class="muted">이 기기에 저장을 선택하면 다음 방문에도 입력 정보를 불러올 수 있습니다.</p><noscript><p>운세 계산은 브라우저에서 이루어지므로 자바스크립트를 켜 주세요.</p></noscript></div>')}</div>`;
  const saved = home ? `<section class="saved-entry card" data-saved-entry hidden><div><h2>${tr('불러온 출생 정보', 'Restored birth details')}</h2><p class="hint" data-saved-summary></p></div><button class="btn" type="button" data-saved-result>${tr('이 정보로 오늘 운세 보기', 'See today’s fortune with these details')}</button><button class="link-btn" type="button" data-edit-profile aria-controls="tool-form" aria-expanded="false">${tr('정보 수정·저장 관리', 'Edit details & storage')}</button></section>` : '';
  return `<section class="tool ${pair ? 'tool-pair' : ''} ${home ? 'tool-home' : ''}" id="tool" ${data} aria-label="${siteText("운세 계산기")}">${saved}${form}${result}</section>`;
}

/* ── 공통 조각 ───────────────────────────── */
function readingPeriod(mode, today, year) {
  if (mode === 'today' || mode === 'tomorrow') return fmtDate(addDays(today, mode === 'today' ? 0 : 1));
  if (mode === 'week') {
    const start = addDays(today, -((dow(today) + 6) % 7));
    const end = addDays(start, 6);
    return start.y === end.y ? `${fmtShort(start)} – ${fmtShort(end)}` : `${start.y}/${fmtShort(start)} – ${end.y}/${fmtShort(end)}`;
  }
  if (mode === 'month') return tr(`${today.y}년 ${today.m}월`, `${today.y}-${String(today.m).padStart(2, '0')}`);
  if (mode === 'year') {
    const pillar = yearPillar(year);
    return tr(`${pillarLabel(pillar)}년 · ${animalName(pillar.b)}띠 해`, `Year of the ${animalName(pillar.b)}`);
  }
  if (mode === 'story') return tr('인생의 아홉 장면', 'Nine stages of life');
  if (mode === 'rank') return tr('사주 조합별 비교', 'Birth chart comparison');
  if (mode === 'manseryeok') return tr('사주팔자 · 오행', 'Four pillars · Five elements');
  return '';
}

function hero(h1, lead, eyebrow, period) {
  return `<header class="page-hero">${period ? `<p class="eyebrow myod-only reading-period">${esc(period)}</p>` : ''}${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h1>${esc(h1)}</h1><p class="lead">${esc(lead)}</p></header>`;
}
const HOW = {
  get today() {
    return [
      siteText('오늘의 일진 천간·지지가 일간에게 어떤 십신인지 계산합니다.'),
      siteText('일진 지지가 원국의 년지·월지·일지·시지와 합·충·형·원진을 이루는지 봅니다.'),
      siteText('일진 오행이 용신·희신인지 기신인지에 따라 전체 흐름을 가감합니다.'),
      tr(`일진 50% · 전날 일진 20% · 월운 20% · 세운 10%를 합산해 점수로 환산하고, 표시 점수는 ${PERIOD_SCORE_LIMITS.join('~')}점으로 제한합니다.`, `Combine the day cycle (50%), previous day (20%), month cycle (20%) and year cycle (10%), then convert and limit the displayed score to ${PERIOD_SCORE_LIMITS.join('–')}.`),
    ];
  },
  tomorrow: [siteText('내일 날짜의 일진으로 오늘의 운세와 같은 규칙을 적용합니다.'), siteText('십신·합충형·12운성·신살·용신 여부를 분야별 가중치로 더합니다.'), siteText('일진 50% · 전날 일진 20% · 월운 20% · 세운 10% 비중으로 점수를 냅니다.')],
  week: [siteText('월요일부터 일요일까지 날마다 일진 점수를 계산합니다.'), siteText('일곱 날의 요인을 평균해 주간 분야별 점수를 냅니다.'), siteText('분야마다 점수가 가장 높은 요일을 골라 보여 줍니다.')],
  get month() { return [siteText('그 달 15일의 절기 월주를 대표 월운으로 씁니다.'), siteText('월운 65% · 세운 35%로 합칩니다. 연간 화면의 같은 달과 점수가 같습니다.'), tr('오늘부터 월말까지 7일 이상 남으면 그 기간의 일별 종합 점수를 비교합니다. 7일 미만이면 한 달 전체를 비교하고 남은 날은 따로 보여 줍니다.', 'We compare the daily scores for the entire month. When fewer than seven days remain, we also show those days separately.')]; },
  get year() { return [siteText('그 해의 년주(세운)를 원국에 대입합니다.'), tr('해당 연도에 대운이 있으면 세운 68%, 대운 32%를 반영합니다. 첫 대운 전에는 세운만 씁니다.', 'The annual cycle contributes 68% and the ten-year cycle 32%. Before the first ten-year cycle, only the annual cycle counts.'), siteText('각 달 15일의 절기 월주 65% · 년주 35%로 월별 점수를 냅니다.')]; },
  lifetime: [siteText('일간의 성질과 오행 분포로 타고난 기질을 읽습니다.'), siteText('월지·일지 가중치와 지장간으로 신강·신약과 용신을 정합니다.'), siteText('대운을 10년 단위로 점수화해 첫 대운부터 최소 아홉 구간의 흐름을 보여 줍니다.'), siteText('앞으로 15년의 세운에서 결혼·자녀·재물·이사 신호를 찾습니다.')],
  compatibility: [siteText('일간끼리의 천간합·상생·상극을 봅니다.'), siteText('배우자궁인 일지, 띠(년지), 월지의 합·충·원진을 비교합니다.'), siteText('서로에게 필요한 용신 오행을 상대 사주가 얼마나 채워 주는지 계산합니다.'), siteText('앞으로 10년 세운에서 두 사람의 결혼·자녀·재물 신호를 합쳐 시기를 고릅니다.')],
  get story() { return [tr('0~89세를 10년씩 아홉 장으로 읽습니다. 30세 전은 년주와 월주, 30~59세는 일주, 60세부터는 시주가 바탕입니다. 출생 시각을 모르면 마지막 세 장은 일주를 기준으로 읽습니다.', 'The nine chapters cover ages 0–89. They use the year and month pillars before 30, the day pillar from 30 to 59, and the hour pillar from 60. If the birth time is unknown, the last three chapters use the day pillar.'), siteText('각 시기를 지나는 대운을 겹치는 햇수만큼 반영해 시기 점수(대운 70%·원국 30%)를 냅니다.'), siteText('시기에 가장 강한 십신이 캐릭터 직업, 점수가 수식어, 그 기둥의 신살이 스킬이 됩니다.'), siteText('게임 능력치는 분야 점수의 차이를 확대하고 직업 보정을 더합니다. 운세 점수와 실제 능력은 구분합니다.')]; },
  rank: [siteText('여덟 글자를 오행 균형·일간 강약·용신의 힘·길신·합·충형·특수 신살 7개 항목으로 점수화합니다.'), siteText('가능한 모든 사주 518,400가지(시간 모름 43,200가지)를 같은 규칙으로 미리 계산해 두었습니다.'), siteText('내 점수보다 높은 사주 수 + 1이 내 순위이며, 항목별 점수는 전체 평균과 비교해 근거로 보여 줍니다.'), siteText('재물·명예·매력·건강·지혜 분야 점수도 같은 방식으로 백분위를 냅니다.')],
  manseryeok: [siteText('년주: 입춘 절입 시각 기준'), siteText('월주: 매달 절입 시각 기준'), siteText('일주: 60일 주기 일진'), siteText('시주: 동경 127.5° 평균태양시. 현행 한국 표준시·서머타임 미적용 기준으로 30분 보정, 밤 11시 30분부터 다음 날 자시'), siteText('시진 선택: 출생일의 표준시·서머타임에 맞춘 시계 기준 구간의 가운데 시각으로 계산')],
};
function howBlock(mode, steps = HOW[mode]) {
  return `<section class="prose how"><h2>${siteText("이렇게 계산합니다")}</h2><ol>${steps.map((t) => `<li>${esc(siteText(t))}</li>`).join('')}</ol><p><a href="/about/">${siteText("계산 규칙 전체 보기")}</a></p></section>`;
}
function lifetimeHeader(title) {
  const { freeLabel, bookLabel, freeScope, bookScope } = lifetimeAccess();
  return `<header class="page-hero lifetime-intro"><h1>${esc(title)}</h1>
    <p class="lead"><span><strong>${esc(freeLabel)}</strong> · ${esc(freeScope)}.</span> <span><strong>${esc(bookLabel)}</strong> · ${esc(bookScope)}.</span></p></header>`;
}

function lifetimeTool(ctx) {
  const base = TOOLS.lifetime;
  const question = tr('평생 운세는 어디까지 무료인가요?', 'What can I read for free?');
  if (!ctx.cfg.paidReadings) {
    const intro = tr('기질과 오행, 일과 재물, 인연과 건강, 10년 단위 대운과 앞으로 15년의 흐름을 무료로 살펴보세요.',
      'Explore your traits, elements, work, money, relationships, well-being, ten-year cycles and the next fifteen years for free.');
    return { ...base, intro, desc: tr(base.desc, intro), lead: `${intro} ${base.lead}`, faq: [{ q: question, a: intro }, ...base.faq] };
  }
  const { description } = lifetimeAccess();
  return {
    ...base,
    h1: tr('평생 운세 무료 맛보기', 'Free lifetime saju preview'),
    title: tr('평생 사주 무료 보기 — 타고난 기질과 지금의 대운', 'Free lifetime saju preview — Traits, elements and your current cycle'),
    intro: description, desc: description, lead: description,
    faq: [{ q: question, a: description }, ...base.faq.filter(item => !item.fullOnly)],
    how: [...HOW.lifetime.slice(0, 2), tr('첫 대운의 시작 연도부터 10년씩 나눠 올해가 속한 구간을 보여 드립니다.',
      'We count ten-year cycles from the first cycle’s start year and show the one that includes this year.')],
  };
}
function related(items) {
  return `<div class="cards">${items.map((tool) => `<a class="card link-card" href="${tool.path}"><b>${esc(tool.nav)}</b><span>${esc(tool.desc)}</span></a>`).join('')}</div>`;
}
function relatedFor(path, ctx) {
  const mode = path.startsWith('/year/') ? 'year' : Object.keys(TOOLS).find(key => TOOLS[key].path === path);
  const items = nextTools(mode, ctx.today).map(tool => {
    if (tool.key === 'lifetime') return lifetimeTool(ctx);
    if (tool.key === `year${ctx.today.y}` && bookYearOpen(ctx.today.y, ctx)) return yearTool(ctx.today.y, '', true);
    return tool;
  });
  const pair = items.find(tool => tool.key === 'compatibility');
  if (!pair || !ctx.cfg.paidReadings) return related(items);
  const { price } = fortuneProduct('compatibility');
  pair.nav = tr('두 사람의 사주 궁합', 'Saju compatibility for two');
  pair.desc = tr(
    `두 사람의 성격·애정·소통·경제·가정을 비교해요. 한국어 풀이와 PDF를 두 사람 합계 ${price}원에 볼 수 있어요.`,
    `Compare personality, affection, communication, money and family. KRW ${price} covers both people and includes the reading and PDF in Korean.`,
  );
  return related(items) + `<p class="related-free"><a href="/tti/compatibility/">${tr('무료 띠 궁합 보기', 'Free zodiac compatibility')}</a>
    <a href="/compatibility/#public-example">${tr('무료 궁합 예시 보기', 'Free compatibility example')}</a></p>`;
}

function webApp(tool, ctx) {
  return { '@type': 'WebApplication', name: `${SITE.name} ${tool.h1}`, url: `${ctx.site}${tool.path}`, description: tool.desc, applicationCategory: 'LifestyleApplication', operatingSystem: 'Web', inLanguage: siteText('ko-KR'), isAccessibleForFree: true, offers: { '@type': 'Offer', price: FREE_ACCESS.price, priceCurrency: FREE_ACCESS.currency }, publisher: { '@id': `${ctx.site}/#org` } };
}
function toolPage(key, ctx, opts = {}) {
  const mode = opts.mode || key;
  const period = readingPeriod(mode, ctx.today, opts.year);
  const tool = opts.tool || TOOLS[key];
  const t = ['today', 'tomorrow', 'week', 'month'].includes(mode)
    ? { ...tool, desc: `${period} · ${tool.desc}` }
    : tool;
  const top = opts.top || '';
  const extraAfter = opts.after || '';
  const faq = ctx.cfg.paidReadings ? [...t.faq, FREE_FAQ] : t.faq;
  const intro = {
    today: tr('내 사주와 오늘의 일진으로 총운과 일곱 분야의 점수를 봐요.', 'See how today’s day pillar affects your overall reading and seven scores.'),
    tomorrow: tr('내 사주로 내일의 총운을 보고, 띠별로 오늘과 내일의 점수를 비교해요.', 'Read tomorrow’s outlook for your chart or compare zodiac scores for both days.'),
    week: tr('월요일부터 일요일까지, 일과 연애 등 분야별로 점수가 높은 요일을 찾아요.', 'Compare Monday through Sunday to find your highest-scoring day for work, love and more.'),
    month: tr('내 사주로 이달의 총운을 보고, 날짜별 점수를 달력에서 비교해요.', 'See your monthly saju reading and compare daily scores on the calendar.'),
    year: tr(`내 사주로 ${opts.year}년 총운과 열두 달의 점수를 비교해요.`, `Use your birth chart to compare your ${opts.year} outlook with all twelve monthly scores.`),
    lifetime: t.intro,
    compatibility: tr('두 사람의 사주로 성격, 애정, 소통, 경제, 가정의 궁합을 봐요.', 'Compare two charts across personality, affection, communication, money and family.'),
    story: tr('내 사주를 바탕으로 0세부터 89세까지 10년마다 캐릭터가 바뀌어요.', 'Meet a character inspired by your chart for each decade from birth to age 89.'),
    rank: tr('생시를 알면 사주 518,400가지, 모르면 43,200가지와 비교해요.', 'Compare your chart with 518,400 combinations, or 43,200 without a birth time.'),
    manseryeok: tr('양력이나 음력 생일로 사주와 오행을 봐요. 생시를 모르면 시주는 제외해요.', 'Enter a solar or lunar birth date. If the time is unknown, we omit the hour pillar.'),
  }[mode] || t.lead.split(/(?<=[.!?])\s+/)[0];
  return {
    path: t.path, title: t.title, description: t.desc, crumbs: opts.crumbs || [[t.nav, t.path]], section: t.path,
    tool: true, share: false, ld: [webApp(t, ctx), faqLd(faq)],
    supplement: `${opts.example || ''}${opts.guide || ''}${guideLinks()}${adSlot(ctx, 'inline')}`,
    body: `<div class="calculator-intro">${mode === 'lifetime' && ctx.cfg.paidReadings ? lifetimeHeader(t.h1) : hero(t.h1, intro, null, period)}${opts.beforeForm || ''}</div>${toolBlock(mode, ctx, opts)}${top}${opts.example ? `<p class="note"><a href="#public-example">${tr('결과 예시와 읽는 법', 'See a worked example and reading guide')}</a></p>` : ''}<div class="info-panels">${disclosure('tool-method', siteText('계산 방법과 점수 기준'), `<p>${esc(t.lead)}</p>${howBlock(mode, t.how)}`)}${extraAfter ? disclosure('tool-more', siteText('관련 운세와 더 알아보기'), extraAfter) : ''}${disclosure('tool-faq', siteText('자주 묻는 질문'), faqBlock(faq, null), 'help')}${disclosure('tool-related', siteText('다른 운세 둘러보기'), relatedFor(t.path, ctx))}</div>`,
  };
}

/* ── 페이지 ───────────────────────────── */
export function today(ctx) {
  const o = ctx.today;
  return toolPage('today', ctx, {
    beforeForm: `<p class="note"><a href="#today-birth-time-comparison">${tr('출생 시간에 따른 오늘 운세 차이 보기', 'See how birth time changes today’s reading')}</a></p>`,
    top: dayBox(o, siteText('오늘')) + `<div class="box-sec" data-daily-evidence>${dailyEvidence('today', o)}</div>`,
    example: dayExample(o, 'today'),
  });
}
export function tomorrow(ctx) {
  const date = addDays(ctx.today, 1);
  return toolPage('tomorrow', ctx, {
    beforeForm: `<p class="note"><a href="#tomorrow-zodiac-comparison">${tr('생년월일 입력 없이 내일 띠별 운세 보기', 'See tomorrow by zodiac sign without a birth date')}</a></p>`,
    top: dayBox(date, siteText('내일')) + `<div class="box-sec" data-daily-evidence>${dailyEvidence('tomorrow', ctx.today)}</div>`,
    example: dayExample(date, 'tomorrow'),
  });
}
export const week = (ctx) => toolPage('week', ctx, { top: weekBox(ctx.today), example: periodExample('week', ctx.today) });
export const month = (ctx) => toolPage('month', ctx, { top: monthBox(ctx.today), example: periodExample('month', ctx.today) });
export const lifetime = (ctx) => toolPage('lifetime', ctx, {
  example: lifetimeExample(ctx.today), preview: ctx.cfg.paidReadings, tool: lifetimeTool(ctx),
});
export const compatibility = (ctx) => toolPage('compatibility', ctx, {
  example: compatibilityExample(ctx.today),
  after: `<section class="prose"><h2>${siteText("띠 궁합만 빠르게 보고 싶다면")}</h2><p>${tr('태어난 해의 지지만 비교하는', 'For a comparison of birth-year branches, see the')} <a href="/tti/compatibility/">${siteText("띠 궁합표")}</a>. ${tr('전체 사주 궁합과 비교 범위가 다르며, 어느 쪽도 관계의 성공률을 뜻하지 않습니다.', 'Its scope differs from a full-chart comparison. Neither measures relationship success rates.')}</p></section>`,
});
export const story = (ctx) => toolPage('story', ctx, {
  example: playExample('story', ctx.today),
  after: `<section class="prose"><h2>${siteText("캐릭터 도감")}</h2><p>${siteText("사주의 십신 열 가지가 캐릭터 직업이 됩니다. 비견은 독립 전사, 겁재는 승부사 검객, 식신은 풍요의 음유시인, 상관은 재치의 이야기꾼, 편재는 대륙의 모험 상인, 정재는 성실한 재무관, 편관은 불굴의 장군, 정관은 명예의 기사, 편인은 은둔의 연금술사, 정인은 지혜의 현자입니다. ")}<a href="/saju/sipsin/">${siteText("십신 뜻 자세히 보기")}</a></p></section>`,
});
export const rank = (ctx) => toolPage('rank', ctx, {
  example: playExample('rank', ctx.today),
  after: `<section class="prose"><h2>${siteText("60일주 중 가장 점수가 높은 일주는?")}</h2><p>${tr('서비스가 정한 조합 집합에서 일주별 평균 점수를 비교한', 'Compare average scores within this service’s defined set of combinations in the')} <a href="/saju/ilju-ranking/">${siteText("60일주 랭킹")}</a>. ${tr('실제 사람을 조사한 통계나 개인의 능력 순위가 아닙니다.', 'These are not population statistics or rankings of personal ability.')}</p></section>`,
});
export const manseryeok = (ctx) => toolPage('manseryeok', ctx, {
  example: manseExample(),
  beforeForm: `<p class="note"><a href="/manseryeok/${ctx.today.y}/${ctx.today.m}/">${tr(`${ctx.today.y}년 ${ctx.today.m}월 만세력 바로 보기`, `Open the current monthly calendar (${ctx.today.y}-${String(ctx.today.m).padStart(2, '0')})`)}</a></p>`,
  after: `<section class="box-sec"><div class="sec-head"><h2>${siteText("연도별 만세력 표")}</h2></div><div class="cards">${[ctx.today.y, ctx.today.y + 1, ...ctx.years.filter(y => y < ctx.today.y).reverse()].map((y) => `<a class="card link-card" href="/manseryeok/${y}/"><b>${y}${siteText("년 만세력")}</b><span>${pillarLabel(yearPillar(y))}${siteText("년 · 월별 일진과 24절기")}</span></a>`).join('')}</div></section>`,
});

export function yearPage(y, ctx) {
  const rel = y === ctx.today.y ? siteText('올해') : '';
  const t = yearTool(y, rel, bookYearOpen(y, ctx));
  const yp = yearPillar(y);
  const sj = samjaeYear(y);
  const top = `<section class="daybox card" aria-label="${y}${siteText("년 세운")}"><div class="daybox-main"><span class="daybox-k">${y}${siteText("년")}${rel ? ` · ${rel}` : ''}</span><b class="daybox-d">${pillarLabel(yp)}${siteText("년")}</b><span class="muted">${STEM_EL[yp.s] === BR_EL[yp.b] ? `${siteText("천간과 지지가 모두 ")}${elementName(STEM_EL[yp.s])}(${EL_H[STEM_EL[yp.s]]})` : `${siteText("천간 ")}${elementName(STEM_EL[yp.s])}(${EL_H[STEM_EL[yp.s]]}${siteText(") · 지지 ")}${elementName(BR_EL[yp.b])}(${EL_H[BR_EL[yp.b]]})`}${siteText("의 해, ")}${animalName(yp.b)}${siteText("띠 해")}</span></div>
    <dl class="daybox-grid"><div><dt>${siteText("삼재")}</dt><dd>${sj.map((s) => `${animalName(s.tti)}${siteText("띠 ")}${siteValue(s.name)}`).join(', ')}</dd></div><div><dt>${siteText("띠별 운세")}</dt><dd><a href="/tti/${y}/">${y}${siteText("년 12띠 운세")}</a></dd></div><div><dt>${siteText("만세력")}</dt><dd><a href="/manseryeok/${y}/">${y}${siteText("년 만세력")}</a></dd></div></dl></section>`;
  const ipchun = solarTerms(y).find(term => term.name === '입춘');
  const boundary = ipchun ? `<p class="note">${tr(`${y}년 세운의 경계는 ${fmtDate(ipchun.date)} ${ipchun.time} 입춘(한국 시각)입니다. 1월부터 입춘 전까지의 절기와 달별 간지는 `, `The ${y} annual cycle starts at Ipchun on ${fmtDate(ipchun.date)} at ${ipchun.time} in Korea. To check the calendar before this boundary, `)}<a href="/manseryeok/${y}/">${tr('연도별 만세력에서 확인하세요.', 'open the annual calendar.')}</a></p>` : '';
  const next = y === ctx.today.y ? `<p><a href="/year/${y + 1}/">${tr(`${y + 1}년 무료 신년운세 · 12띠 비교`, `Free ${y + 1} reading · Compare the 12 signs`)}</a></p>` : '';
  return toolPage('year', ctx, { tool: t, mode: 'year', year: y, top: top + boundary + next, example: yearExample(y, ctx), guide: yearBookCard(y, ctx) + yearGuide(y, ctx, t.path), crumbs: [[siteText('신년운세'), '/year/'], [`${y}${siteText("년 운세")}`, t.path]] });
}
// 신년운세를 찾아온 사람에게 그 해의 개인 운세책을 먼저 보여 준다.
function yearBookCard(y, ctx) {
  if (!bookYearOpen(y, ctx)) return '';
  const { price } = fortuneProduct('bundle');
  return `<aside class="year-book" aria-labelledby="year-book-title"><img src="/myod/${y === 2027 ? 'cover' : 'chart'}.webp" width="320" height="480" alt="">
    <div><p>띠 말고 내 생일로 보는</p><h2 id="year-book-title">${bookPromotion(ctx.today).title}</h2><p>열두 달의 일곱 분야 점수와 월별 주요 해설, 평생 사주와 토정비결까지 PDF 한 권</p></div>
    <a href="/shop/bundle/#report-start">${price}원에 내 운세책 받기 <span aria-hidden="true">↗</span></a></aside>`;
}
export function nextYearPage(y, ctx) {
  const bookYear = bundleYear(ctx.today);
  const { price } = fortuneProduct('bundle');
  const previous = y - 1;
  const title = tr(`${y}년 무료 신년운세 · 12띠와 올해·내년 비교`, `Free ${y} New Year Fortune · Compare the 12 Signs`);
  const description = tr(`${y}년 무료 신년운세. 생년월일 입력 없이 12띠 점수와 월별 풀이를 보고, 입춘·설날과 가상 원국의 열두 달 계산 예시를 확인하세요.`, `Explore free ${y} readings for all 12 signs, find the dates of Ipchun and Lunar New Year, and see a worked example covering all 12 months.`);
  const comparison = zodiacScoreComparison({
    id: 'new-year-zodiac-comparison',
    heading: tr(`${previous}년과 ${y}년 띠별 운세 점수 비교`, `${previous} vs. ${y} by zodiac sign`),
    before: tr(`${previous}년`, String(previous)), after: tr(`${y}년`, String(y)),
    beforeScore: sign => ttiYear(sign, previous).score,
    afterScore: sign => ttiYear(sign, y).score,
    detail: slug => `/tti/${y}/${slug}/`,
  });
  return {
    path: `/year/${y}/`, title, description, section: '/year/',
    supplement: yearGuide(y, ctx, `/year/${y}/`),
    crumbs: [[siteText('신년운세'), '/year/'], [tr(`${y}년 운세`, `${y} fortune`), `/year/${y}/`]],
    body: `<section class="personal-edition" data-personal-year="${y}" hidden></section>${hero(tr(`${y}년 무료 신년운세`, `Free ${y} New Year Fortune`), tr('띠별 점수를 올해와 비교하고, 내 띠를 눌러 출생 연도별 점수와 월별 흐름을 확인하세요.', 'Compare both years, then choose a sign for birth-year scores and monthly readings.'))}
      ${yearBookCard(y, ctx)}
      <p>${tr(`${previous}년을 내 사주로 보려면 `, 'For a reading based on your own full chart this year, ')}<a href="/year/${previous}/">${tr(`${previous}년 개인 신년운세`, `open the personal ${previous} reading`)}</a>${tr('를 이용하세요.', '.')}</p>
      <p><a href="#next-year-personal-example">${tr(`${y}년 입춘·설날과 개인 사주 계산 예시 보기`, `See ${y} dates and a personal reading example`)}</a></p>
      ${comparison}
      <p class="note">${tr('점수는 해당 연도의 간지와 띠의 관계를 서비스 기준으로 계산한 값입니다. 성과나 사건의 확률을 뜻하지 않습니다.', 'Scores apply this site’s interpretation rules to each sign and the year’s pillars. They do not measure the chance of real outcomes.')}</p>
      ${newYearEvidence(y)}
      <p><a href="/tti/${y}/">${tr(`${y}년 12띠 총운 모아 보기`, `View all ${y} zodiac readings`)}</a></p>
      <p><a href="/manseryeok/${y}/">${tr(`${y}년 절기·음력 달력 보기`, `View the ${y} calendar and solar terms`)}</a></p>
      ${ctx.cfg.paidReadings ? `<p><a href="/shop/bundle/">${tr(`내 사주로 보는 ${bookYear}년 운세책 PDF · ${price}원`, `Personal ${bookYear} book in Korean · KRW ${price}`)}</a></p>` : ''}`,
  };
}

export function yearHub(ctx) {
  const ys = ctx.years.filter(y => y <= ctx.today.y).reverse();
  const next = ctx.today.y + 1;
  const tojeong = tojeongAccess(ctx.cfg.paidReadings);
  const cards = [
    [ctx.today.y, tr(`${ctx.today.y}년 내 신년운세`, `My ${ctx.today.y} New Year fortune`),
      tr('내 생일로 총운과 월별 점수 무료로 보기', 'Free personal outlook and monthly scores by birth date')],
    [next, tr(`${next}년 무료 신년운세`, `Free ${next} New Year Fortune`),
      tr('올해와 내년의 12띠 점수 비교', 'Compare each sign’s scores across the two years')],
    ...ys.filter(y => y < ctx.today.y).map(y => [y, `${y}${siteText("년 운세")}`,
      `${pillarLabel(yearPillar(y))}${siteText("년 · ")}${animalName(yearPillar(y).b)}${siteText("띠 해")}`]),
  ];
  return {
    ...editorialIndex(ctx, siteText('무료 신년운세'), cards.map(([year, title]) => [`/year/${year}/`, title])),
    path: '/year/', title: tr('무료 신년운세 — 올해 사주 총운과 내년 띠별 운세', 'Free annual saju reading and next year’s zodiac comparison'),
    description: tr(`생년월일로 ${ctx.today.y}년 사주 총운과 1~12월 점수를 무료로 확인하세요. ${next}년은 생일 입력 없이 올해와 내년의 12띠 점수를 비교할 수 있습니다.`,
      `See your free ${ctx.today.y} saju outlook and twelve monthly scores by birth date. Compare ${ctx.today.y} and ${next} scores for all twelve signs without entering a birthday.`),
    crumbs: [[siteText('신년운세'), '/year/']], section: '/year/',
    body: `${hero(siteText('무료 신년운세'), tr('올해는 내 사주로 총운과 월별 점수를 봐요. 내년은 생일을 입력하지 않고 띠별로 비교해요.', 'Use your birth chart for this year’s reading. For next year, compare signs without a birth date.'), FREE_ACCESS.summary)}
      <div class="cards">${cards.map(([y, title, detail]) => `<a class="card link-card" href="/year/${y}/"><img class="myod-only" src="/myod/zodiac/${ANIMAL_SLUG[yearPillar(y).b]}.webp" width="60" height="60" alt=""><b>${title}</b><span>${detail}</span></a>`).join('')}</div>
      <p class="note"><a href="/tojeong/">${tojeong.label}</a> · ${tojeong.scope}
        <a href="/about/#tojeong">${tr('신년운세와 토정비결의 차이', 'How these two readings differ')}</a></p>`,
  };
}

export function home(ctx) {
  const o = ctx.today;
  const y = o.y;
  const tojeong = tojeongAccess(ctx.cfg.paidReadings);
  const cards = [
    [TOOLS.today.path, TOOLS.today.nav, siteText('일진이 내 사주와 만나는 오늘의 7개 분야 점수')],
    [yearTool(y).path, yearTool(y).nav, siteText('올해 총운과 1~12월 월별 운세')],
    [`/year/${y + 1}/`, tr(`${y + 1}년 무료 신년운세`, `Free ${y + 1} New Year Fortune`), tr('생년월일 없이 보는 12띠 비교', 'Compare all 12 signs without entering a birth date')],
    [TOOLS.lifetime.path, TOOLS.lifetime.nav, ctx.cfg.paidReadings ? lifetimeAccess().free : siteText('타고난 기질, 대운 흐름, 결혼·재물 시기')],
    [TOOLS.compatibility.path, TOOLS.compatibility.h1, siteText('평생 궁합, 조심할 점, 결혼 길일')],
    [TOOLS.tomorrow.path, TOOLS.tomorrow.nav, siteText('내일의 일진으로 미리 보는 하루')],
    [TOOLS.week.path, TOOLS.week.nav, siteText('요일별 점수와 분야별 최고의 요일')],
    [TOOLS.month.path, TOOLS.month.nav, siteText('월운과 날짜별 길일 달력')],
    ['/tojeong/', tojeong.label, tojeong.scope],
    [TOOLS.manseryeok.path, TOOLS.manseryeok.nav, siteText('사주팔자 원국과 대운 바로 계산')],
  ];
  const fun = [
    ['/life-story/', siteText('사주로 본 내 인생은?'), siteText('0~89세를 아홉 캐릭터로 — 나는 어떤 주인공일까?')],
    ['/saju-ranking/', siteText('내 사주 랭킹'), siteText('518,400가지 사주 중 내 사주는 몇 위?')],
    ['/saju/ilju-ranking/', siteText('60일주 랭킹'), siteText('평균 점수가 가장 높은 일주는?')],
  ];
  const features = `<div class="home-features">${fun.slice(0, 2).map(([h, t, d], i) => `<a class="card home-feature${i === 0 ? ' home-story-feature' : ''}" href="${h}"><span><small>${i === 0 ? tr('나의 아홉 장면', 'Nine chapters of your life') : tr('순위보다 흥미로운 이유', 'The reasons behind your rank')}</small><b>${siteValue(t)}</b><span>${d}</span><strong>${tr('살펴보기', 'Explore')} ↗</strong></span>${i === 0 ? `${homeStoryPreview(o)}<small class="home-story-note">${tr('위 가상 사례의 아홉 장면 중 세 장면입니다.', 'Three of nine chapters for the fictional chart above.')}</small>` : '<img src="/characters/384/stargazer.webp" width="160" height="160" loading="lazy" alt="">'}</a>`).join('')}</div><a data-ga-cta="fun_card" class="home-ilju-link" href="/saju/ilju-ranking/">${tr('60일주끼리 비교한 랭킹도 있어요', 'Compare the 60 day pillars too')} ↗</a>`;
  // 모바일에서 입력 아래 바로 보이는 둘러보기: 입력 없이 누를 수 있는 띠별 오늘 점수와 무료 도구.
  const ttiScores = BR_H.map((h, t) => ({ t, h, ...ttiDay(t, o) }));
  const topScore = Math.max(...ttiScores.map(r => r.score));
  const exploreTti = `<section class="home-explore-block" aria-labelledby="explore-tti-title"><div class="explore-head"><h2 id="explore-tti-title"><span>01</span>${tr('오늘의 띠별 운세', 'Today by zodiac sign')}</h2><a href="/tti/today/" data-ga-cta="home_zodiac_entry">${tr('입력 없이 보기', 'No birth date needed')} →</a></div><div class="explore-tti">${ttiScores.map(r => `<a href="/tti/today/${ANIMAL_SLUG[r.t]}/"${r.score === topScore ? ' class="is-top"' : ''}><i lang="zh-Hant">${r.h}</i><span>${tr(`${animalName(r.t)}띠`, animalName(r.t))}</span><b>${r.score}</b></a>`).join('')}</div></section>`;
  const exploreTools = `<section class="home-explore-block" aria-labelledby="explore-tools-title"><div class="explore-head"><h2 id="explore-tools-title"><span>02</span>${tr('무료로 더 보기', 'More free readings')}</h2><a href="#site-menu" data-dialog="site-menu">${tr('전체 메뉴', 'All menus')} →</a></div><ul class="explore-tools">${[
    ctx.cfg.paidReadings
      ? ['/tti/compatibility/', tr('띠 궁합', 'Zodiac match'), tr('두 사람의 띠', 'Two birth signs')]
      : [TOOLS.compatibility.path, tr('궁합', 'Compatibility'), tr('두 사람 생년월일', 'Two birth dates')],
    ['/tojeong/', tr('토정비결', 'Tojeong'), ctx.cfg.paidReadings ? tr('총운·음력 1월 무료', 'Free annual outlook and lunar month 1') : tr('열두 달 풀이', 'Twelve lunar months')],
    [TOOLS.lifetime.path, tr('평생 사주', 'Lifetime'), ctx.cfg.paidReadings ? tr('지금 대운 맛보기', 'Current-cycle preview') : tr('대운 흐름', 'Ten-year cycles')],
    [TOOLS.manseryeok.path, tr('만세력', 'Manseryeok'), tr('내 사주 여덟 글자', 'Your eight characters')],
    ['/life-story/', tr('인생 캐릭터', 'Life story'), tr('재미로 보는 사주', 'Saju for fun')],
    ['/saju/guide/', tr('사주 읽는 법', 'How to read saju'), tr('처음 보는 사람용', 'For first-timers')],
  ].map(([h, t, d]) => `<li><a href="${h}"><b>${t}</b><span>${d}</span></a></li>`).join('')}</ul></section>`;
  const periods = [[TOOLS.today.path, tr('오늘', 'Today')], [TOOLS.tomorrow.path, tr('내일', 'Tomorrow')], [TOOLS.week.path, tr('이번 주', 'This week')], [TOOLS.month.path, tr('이달', 'This month')], [yearTool(y).path, tr(`${y}년`, `${y}`)], ['/tti/today/', tr('띠별', 'Zodiac')]];
  const periodTabs = `<nav class="home-periods" aria-label="${tr('기간별 운세', 'Readings by period')}">${periods.map(([h, t], i) => `<a href="${h}"${i === 0 ? ' class="is-on"' : ''}>${t}</a>`).join('')}</nav>`;
  const body = `
    ${myodHome(ctx)}
    ${periodTabs}
    <section class="home-hero">
      <div class="home-intro"><h1>${esc(HOME.h1)}</h1><p class="lead">${esc(HOME.lead)} <a href="/manseryeok/">${tr('무료 사주팔자 보기', 'Open the free birth chart')}</a></p><a href="/tti/" data-ga-cta="home_zodiac_entry">${tr('생년월일 입력 없이 띠별 운세 보기', 'Zodiac readings · No birth date needed')}</a><p class="note"><a href="/year/${y + 1}/">${tr(`${y + 1}년 무료 신년운세 · 12띠 비교`, `Free ${y + 1} New Year Fortune · Compare the 12 signs`)}</a></p></div>
      ${toolBlock('home', ctx)}
      <div class="home-explore">${exploreTti}</div>
      ${homeReadingPreview(o)}
      <div class="home-explore">${exploreTools}</div>
    </section>
    ${ctx.lang === 'en' ? '<section class="box-sec home-purchases"><div class="sec-head"><h2>Premium fortune reports</h2><a href="/shop/">View all reports</a></div><p>Get your natal chart, life cycles, a ' + bundleYear(o) + ' annual reading and Tojeong in one fortune book for KRW 990. Two-person compatibility is a separate KRW 990 purchase.</p>' + productCards(ctx) + '</section>' : `<section class="box-sec home-purchases" aria-labelledby="home-purchases-title" lang="ko"><div class="sec-head"><h2 id="home-purchases-title">프리미엄 운세</h2><a href="/shop/">상품 전체 보기</a></div><p>타고난 사주·평생의 인생 흐름·${bundleYear(o)}년 신년운세·토정비결을 PDF 한 권으로 받는 내 운세책은 990원입니다. 두 사람의 궁합도 990원에 따로 볼 수 있습니다.</p>${productCards(ctx)}</section>`}
    <section class="home-discovery box-sec" aria-labelledby="home-discovery-title"><h2 id="home-discovery-title">${siteText('재미로 보는 사주')}</h2>${features}<p class="note">${tr('사주는 전통 해석을 참고하는 도구입니다. 점수는 사건의 확률이나 사람의 가치를 뜻하지 않습니다.', 'Saju offers traditional interpretations for reflection. Scores are not event probabilities or a measure of anyone’s worth.')}</p></section>
    <section class="box-sec home-services" aria-labelledby="home-services-title"><div class="sec-head"><h2 id="home-services-title">${tr('지금, 무엇이 궁금한가요?', 'What are you curious about?')}</h2></div><p class="note">${esc(HOME_ACCESS.a)}</p>${groupedLinks(o, '', 'purpose-groups home-purpose-groups', ctx.cfg.paidReadings, ctx.cfg.questions)}<p>${monthCalendarLink(o)}</p></section>
    <nav class="reading-guides" aria-label="${tr('처음 읽는 분을 위한 안내', 'Guides for your first reading')}"><a href="/saju/guide/"><b>${tr('처음 보는 사주, 어디부터 읽을까요?', 'New to saju? Start here.')}</b><span>${tr('일간·오행·대운을 쉬운 말로 알아보세요.', 'Learn about Day Masters, elements and cycles.')}</span></a><a href="/about/"><b>${tr('결과는 어떻게 계산하나요?', 'How is a reading calculated?')}</b><span>${tr('계산 기준과 해석의 범위를 확인하세요.', 'Explore the method and its limits.')}</span></a></nav>
    ${guideLinks()}
    ${faqBlock(HOME.faq)}`;
  return {
    path: '/', title: HOME.title, description: HOME.description.replace('{year}', y), section: '/', tool: true, crumbs: [], almanac: true,
    ld: [faqLd(HOME.faq), { '@type': 'ItemList', name: `${SITE.name}${siteText(" 운세 종류")}`, itemListElement: cards.map(([h, t], i) => ({ '@type': 'ListItem', position: i + 1, name: t, url: `${ctx.site}${h}` })) }],
    body,
  };
}
export { hero, related, dayBox };
