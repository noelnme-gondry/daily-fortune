import { tr } from '../../i18n/runtime.js';
import { siteText, displayPillar, siteValue } from '../copy.js';
import { isEnglish, withLanguage } from '../../i18n/runtime.js';
// 공유 카드 착지 페이지 (/share/?k=…). 허용된 값만 받아 카드로 보여 주고 "나도 해 보기"로 연결한다.
// 생년월일시는 받지 않으며, 검색 색인에서 제외한다.
import T from '../../content/text.js';
import { BRAND } from '../../content/brand.js';
import { ILJU_TAG } from '../../content/knowledge.js';
import { CLASSES, ARCS } from '../../content/story.js';
import { storyNameAttribute } from '../story-name.js';
import { JOB_BY_ID } from '../../content/character-jobs.js';
import { tojeongReadings } from '../../content/tojeong-readings.js';
import { tojeongPath } from './tojeong.js';
import { tojeongHeadline } from '../../content/tojeong.js';
import { TITLE, weekPrefix } from '../../content/plain-reading.js';
import { fortuneProduct } from '../../domain/fortune-products.js';
import { TOJEONG_RANGE } from '../../domain/tojeong.js';
import { TOOLS } from '../../content/pages.js';
import { tojeongAccess } from '../../content/tojeong-access.js';
import { compatibilityShareTitles } from '../../engine/compat.js';
import { READING_HEADLINES } from '../../content/reading-headlines.js';
import { READING_ACTIONS } from '../../content/reading-actions.js';
import { readingHeadlines } from '../../domain/reading.js';
import { publishedWeekHeadlines } from '../../domain/published-reading.js';
import { animalName } from '../../i18n/terms.js';
import { pairStories } from '../../content/myod-pairs.js';
import { ANIMAL_SLUG, ttiCompat, TG, sexagenary, iljuSlug, pillarH, TIERS, parseISO } from '../../engine/index.js';
import { SHARE_KINDS, cleanName, ADJ_FLAT, periodShareTitle, shareOwner } from '../share-codec.js';
import { esc } from '../util.js';

const UNITS = { today: '날', tomorrow: '날', week: '한 주', month: '한 달', year: '한 해' };
const EN_UNITS = { today: 'Day', tomorrow: 'Day', week: 'Week', month: 'Month', year: 'Year' };
// 한국어 일간·주간 제목(분야·점수대별 쉬운 제목)은 영어 화면에서 분야와 점수대 이름으로 보여 준다.
const PLAIN_UNIT = { today: '날', tomorrow: '날', week: '한 주', month: '달', year: '해' };
const EN_CAT = { career: 'Career', money: 'Money', love: 'Love', move: 'Travel', health: 'Health', social: 'Relationships', study: 'Study' };
const EN_BAND = { high: 'excellent', good: 'good', mid: 'steady', low: 'take care' };
const prefixes = (kind, band) => kind === 'week' ? ['', 'rising', 'falling'].map(k => k && weekPrefix(band, k)) : [''];
function plainTitles(kind, lang) {
  const out = [];
  for (const [cat, bands] of Object.entries(TITLE)) for (const [band, list] of Object.entries(bands)) {
    for (const pre of prefixes(kind, band)) for (const t of list) out.push(lang === 'en' ? `${EN_UNITS[kind]}: ${EN_CAT[cat]} – ${EN_BAND[band]}` : pre + t.replaceAll('{U}', PLAIN_UNIT[kind]));
  }
  return out;
}
// 예전 공유 URL은 새 제목으로 해석한 뒤 동일한 한영 허용 목록에서 검사한다.
const previousTitles = [
  [["함께 먹는 한 끼가 특별해질 때", "A shared meal may feel special"], READING_HEADLINES['love-invitation'][0][2]],
  [["작은 산책이 다정한 기억으로", "A short walk becomes a tender memory"], READING_HEADLINES['love-space'][0][5]],
  [["나를 위한 한 끼가 주는 즐거움", "The pleasure of a meal just for you"], READING_HEADLINES['health-meal'][0][0]],
  [["좋아하는 맛을 천천히 누릴 때", "Taking time to enjoy a favorite flavor"], READING_HEADLINES['health-meal'][0][1]],
  [["바쁜 틈에도 반가운 식사 시간", "A welcome meal in a busy schedule"], READING_HEADLINES['health-meal'][0][2]],
  [["익숙한 음식에서 찾는 작은 위안", "A little comfort in familiar food"], READING_HEADLINES['health-meal'][0][3]],
  [["서두르지 않고 맛보는 여유", "Room to enjoy food without rushing"], READING_HEADLINES['health-meal'][0][4]],
  [["한 끼를 소중히 챙기는 나의 시간", "Making a meal a little time for yourself"], READING_HEADLINES['health-meal'][0][5]],
  [["내 식사를 늘 마지막으로 미루지 않기", "Your meal need not always come last"], READING_HEADLINES['health-meal'][1][0]],
  [["편히 먹을 시간은 나에게도 필요합니다", "You deserve time to eat comfortably too"], READING_HEADLINES['health-meal'][1][1]],
  [["바쁜 틈에서 잠시 자리를 벗어나도", "It is fine to step away from the rush"], READING_HEADLINES['health-meal'][1][2]],
  [["먹는 동안만큼은 서두르지 않기", "Let mealtime be free of rushing"], READING_HEADLINES['health-meal'][1][3]],
  [["다 끝낸 뒤가 아니어도 괜찮은 식사", "A meal does not have to wait for everything to finish"], READING_HEADLINES['health-meal'][1][4]],
  [["한 끼를 챙기는 일도 소중한 일정", "Making room for a meal matters too"], READING_HEADLINES['health-meal'][1][5]],
  [['한 끼에서 찾는 작은 즐거움', 'A little pleasure in a meal'], READING_ACTIONS.health.find(([id]) => id === 'meal')[2]],
];
function updatedTitle(value) {
  if (!value) return value;
  if (value.includes('입맛이 도는 ')) return value.replace('입맛이 도는 ', TITLE.health.good[4].replace('{U}', ''));
  const separator = value.lastIndexOf(' · ');
  const prefix = separator < 0 ? '' : value.slice(0, separator + 3);
  const title = value.slice(prefix.length);
  for (const [old, current] of previousTitles) {
    const i = old.indexOf(title);
    if (i >= 0) return prefix + current[i];
  }
  return value;
}
const headlinesFor = (kind, lang) => withLanguage(lang, () => [
  ...[...Object.values(T.headTop), ...Object.values(T.headLow)].map((h) => lang === 'en' ? `${EN_UNITS[kind]}: ${h}` : `${h} ${UNITS[kind]}`),
  ...readingHeadlines(kind),
  ...plainTitles(kind, lang),
  ...(kind === 'week' ? publishedWeekHeadlines.map(({ key, band, title }) =>
    lang === 'en' ? `${EN_UNITS.week}: ${EN_CAT[key]} – ${EN_BAND[band]}` : title) : []),
]);
// Validate both languages, then display the corresponding approved headline.
function localizedHeadline(value, valuesFor) {
  const ko = valuesFor('ko'), en = valuesFor('en');
  const index = Math.max(ko.indexOf(value), en.indexOf(value));
  return index < 0 ? null : (isEnglish() ? en : ko)[index];
}
const ILJU = new Map([...Array(60).keys()].map((n) => { const p = sexagenary(n); return [iljuSlug(p), { n, p }]; }));
const int = (v, lo, hi) => { const x = v?.trim() ? Number(v) : NaN; return Number.isFinite(x) && x >= lo && x <= hi ? x : null; };

function storyChar(code) {
  const current = /^v2\.(\d)\.([a-z]+)$/.exec(code || '');
  if (current) {
    const job = JOB_BY_ID[current[2]], adj = ADJ_FLAT[+current[1]];
    return job && adj ? `${adj} ${job.name}` : null;
  }
  const m = /^(\d)-(\d)$/.exec(code || '');
  if (!m || !ADJ_FLAT[+m[1]] || !TG[+m[2]]) return null;
  return `${ADJ_FLAT[+m[1]]} ${CLASSES[TG[+m[2]]].name}`;
}

export function parseShare(q) {
  const k = q.get('k');
  const kind = SHARE_KINDS[k];
  if (!Object.hasOwn(SHARE_KINDS, k)) return null;
  const name = cleanName(q.get('n'));
  const owner = shareOwner(name);
  const card = { kind: k, tool: kind.tool, label: kind.label, name, lines: [] };
  if (UNITS[k]) {
    const s = int(q.get('s'), 0, 100), h = q.get('h');
    const headline = localizedHeadline(updatedTitle(h), (lang) => headlinesFor(k, lang));
    if (s === null || headline === null) return null;
    const d = q.get('d') && /^\d{4}-\d{2}-\d{2}$/.test(q.get('d')) ? parseISO(q.get('d')) : null;
    const y = int(q.get('y'), 1950, 2100);
    if (k === 'year' && y) card.tool = `/year/${y}/`;
    if (k === 'week' || k === 'month') {
      card.kicker = periodShareTitle(k, name, q.get('d'));
      if (!card.kicker) return null;
    } else {
      const label = k === 'year' && y ? tr(`${y}년 운세`, `${y} fortune`)
        : d && k !== 'year' ? tr(`${d.m}월 ${d.d}일 운세`, `fortune · ${q.get('d')}`) : kind.label;
      card.kicker = `${owner} ${label}`;
    }
    card.big = `${s}${siteText("점")}`; card.title = headline;
  } else if (k === 'life' || k === 'manse') {
    const il = ILJU.get(q.get('i'));
    if (!il) return null;
    card.kicker = `${owner} ${tr('일주', 'Day Pillar')}`; card.big = `${displayPillar(il.p)}${siteText("일주")}`; card.title = ILJU_TAG[il.n]; card.iljuIndex = il.n; card.hz = pillarH(il.p);
    card.more = [`/saju/ilju/${iljuSlug(il.p)}/`, `${displayPillar(il.p)}${siteText("일주 풀이 보기")}`];
  } else if (k === 'zodiac') {
    const a = ANIMAL_SLUG.indexOf(q.get('a')), b = ANIMAL_SLUG.indexOf(q.get('b'));
    if (a < 0 || b < 0 || q.getAll('a').length !== 1 || q.getAll('b').length !== 1) return null;
    const lo = Math.min(a,b), hi = Math.max(a,b);
    const pair = ttiCompat(lo, hi);
    const sign = i => tr(`${animalName(i)}띠`, animalName(i));
    // 점수와 풀이를 공유 주소에서 받지 않고 공개 표와 똑같이 계산한다.
    card.name = '';
    card.kicker = `${sign(a)} × ${sign(b)}`;
    card.big = tr(`${pair.score}점`, `${pair.score} pts`);
    card.title = tr('두 띠로 보는 우리 궁합', 'Our zodiac match');
    card.foot = tr(pairStories[`${ANIMAL_SLUG[lo]}-${ANIMAL_SLUG[hi]}`][0], pair.reading);
    card.action = tr('우리 띠로 다시 보기', 'Try our signs');
  } else if (k === 'compat') {
    const s = int(q.get('s'), 0, 100), h = q.get('h'), n2 = cleanName(q.get('n2'));
    const headline = localizedHeadline(h, (lang) => withLanguage(lang, compatibilityShareTitles));
    if (s === null || headline === null) return null;
    card.kicker = `${name || siteText('나')} × ${n2 || siteText('상대')}${siteText(" 궁합")}`; card.big = `${s}${siteText("점")}`; card.title = headline;
  } else if (k === 'story') {
    const arc = ARCS[q.get('a')];
    const modern = q.has('c');
    const chars = modern ? q.get('c').split(',').map(storyChar) : ['c1', 'c2', 'c3'].map((x) => storyChar(q.get(x)));
    if (modern && chars.length !== 9) return null;
    if (!arc || chars.some((c) => !c)) return null;
    card.kicker = tr(`사주로 본 ${owner} 인생은`, `${owner} Saju Life Story`); card.big = arc.name; card.title = arc.desc.split('. ')[0] + '.';
    card.lines = modern ? chars.map((c, i) => [`${i * 10}~${i * 10 + 9}${siteText("세")}`, c]) : [[siteText('초반'), chars[0]], [siteText('중반'), chars[1]], [siteText('후반'), chars[2]]];
  } else if (k === 'rank') {
    const s = int(q.get('s'), 0, 100), r = int(q.get('r'), 1, 518400), w = q.get('w') === '0' ? 0 : 1;
    const tier = TIERS.find((t) => t[1] === q.get('t'));
    if (s === null || r === null || !tier) return null;
    const of = w ? 518400 : 43200;
    if (r > of) return null;
    const pct = Math.max(0.01, Math.round((r / of) * 10000) / 100);
    card.kicker = `${owner} ${tr('사주 랭킹', 'Saju Ranking')}`; card.big = `${r.toLocaleString(siteText('ko-KR'))}${siteText("위")}`; card.title = `${tier[2]}${siteText(" · 상위 ")}${pct}%`;
    card.lines = [[siteText('사주 점수'), `${s}${siteText("점")}`], [siteText('전체'), `${of.toLocaleString(siteText('ko-KR'))}${siteText("가지 사주 중")}`]];
  } else if (k === 'tojeong') {
    const y = int(q.get('y'), TOJEONG_RANGE.min, TOJEONG_RANGE.max), g = q.get('g');
    if (y === null || !/^[1-8][1-6][1-3]$/.test(g || '')) return null;
    const reading = tojeongReadings(isEnglish() ? 'en' : 'ko')[g];
    if (!reading) return null;
    card.targetYear = y;
    card.kicker = `${owner} ${y}${siteText("년 토정비결")}`; card.big = `${g}${siteText("괘")}`; card.title = tojeongHeadline(reading);
    card.lines = [[siteText('상괘 · 중괘 · 하괘'), g.split('').join(' · ')]];
    card.foot = tr(`같은 생년월일로 ${y}년을 보면 같은 괘가 나옵니다. 태어난 시각은 필요하지 않습니다.`,
      `The same birth date gives the same reading code for ${y}. No birth time is needed.`);
  }
  return card;
}

const OG = { zodiac: '/og-compat.png', story: '/og-story.png', rank: '/og-rank.png', compat: '/og-compat.png' };

function tojeongDestination(card, ctx) {
  const y = card.targetYear, current = ctx.today.y;
  const path = tojeongPath(ctx, y);
  const registered = ctx.paths.has(path);
  const archive = registered && ctx.cfg.paidReadings && y < current;
  const calculatorYear = registered ? y : current;
  const calculate = year => tr(`나의 ${year}년 토정비결 보기`, `Get my ${year} Tojeong reading`);
  card.tool = registered ? path : tojeongPath(ctx, current);
  card.action = calculate(calculatorYear);
  if (!registered) {
    card.notice = tr(`${y}년 계산기는 현재 제공하지 않습니다. 아래에서 ${current}년으로 새로 계산하면 괘가 달라질 수 있습니다.`,
      `The ${y} calculator is unavailable. The link below calculates a new reading for ${current}, so the code may differ.`);
  } else if (archive) {
    card.action = tr(`${y}년 토정비결 계산 자료 보기`, `View the ${y} Tojeong reference`);
    card.notice = tr(`${y}년은 계산 자료만 남아 있습니다. ${current}년으로 새로 계산하면 괘가 달라질 수 있습니다.`,
      `Only the calculation reference remains for ${y}. A new reading for ${current} may give a different code.`);
    card.more = [tojeongPath(ctx, current), calculate(current)];
  }
}

export function sharePage(q, ctx) {
  const card = q ? parseShare(q) : null;
  if (card?.kind === 'year') {
    if (!ctx.paths.has(card.tool)) card.tool = '/year/';
    else if (card.tool === `/year/${ctx.today.y + 1}/`) card.action = tr('열두 띠 무료로 비교하기', 'Compare all 12 signs for free');
    else if (card.tool !== '/year/') card.action = tr('내 생일로 가장 좋은 달 찾기', 'Find my best month by birth date');
  }
  if (card?.kind === 'tojeong') tojeongDestination(card, ctx);
  const generic = !card;
  const c = card || { kind: 'today', tool: '/', label: BRAND.name, kicker: tr('공유 결과를 불러올 수 없어요', 'This shared result is unavailable'), big: BRAND.name, lines: [] };
  const title = generic ? siteText('공유된 운세 결과') : `${c.kicker} — ${c.big}`;
  const paidMatch = c.kind === 'compat' && ctx.cfg?.paidReadings;
  if (paidMatch) {
    const { price } = fortuneProduct('compatibility');
    c.notice = tr(`한국어 궁합 PDF · 두 사람 합계 ${price}원`, `Compatibility PDF in Korean · KRW ${price} total for both people`);
  }
  const noticeId = paidMatch ? 'share-compat-notice' : 'share-year-notice';
  const zodiac = c.kind === 'zodiac';
  const desc = zodiac ? c.foot : paidMatch ? `${c.title} · ${c.notice}` : generic ? tr('링크에 유효한 결과가 없습니다. 보낸 분에게 원래 링크를 다시 받거나 내 운세를 열어보세요.', 'This link has no valid result. Ask the sender for the original link or open your own reading.') : `${c.title}${siteText(" · 나의 결과도 확인해 보세요. 생년월일시로 보는 무료 사주 운세, ")}${BRAND.name}.`;
  const tojeong = tojeongAccess(ctx.cfg?.paidReadings);
  const primary = card ? SHARE_KINDS[card.kind].tool : c.tool;
  const others = [['/life-story/', siteText('사주로 본 내 인생은?')], ['/saju-ranking/', siteText('내 사주 랭킹')], ['/today/', siteText('오늘의 운세')], ['/tojeong/', tojeong.label], ['/compatibility/', siteText('사주 궁합')]].filter(([h]) => h !== primary).slice(0, 4);
  const descriptions = new Map(Object.values(TOOLS).map(t => [t.path, t.lead.split(/(?<=[.!?])\s+/)[0]]));
  descriptions.set('/tojeong/', tojeong.scope);
  return {
    // 띠 조합 링크는 검증한 두 띠 외에 수신 URL에 덧붙은 값들을 다시 공개하지 않는다.
    ogPath: zodiac ? `/share/?k=zodiac&a=${q.get('a')}&b=${q.get('b')}` : generic ? '/share/' : undefined,
    path: '/share/', canonicalPath: c.tool, title, ogTitle: title, description: desc, noindex: true, noAds: true, crumbs: [], share: false,
    gaTitle: `${siteText("공유 카드 — ")}${SHARE_KINDS[c.kind] ? SHARE_KINDS[c.kind].label : siteText('일반')}`, ogImage: OG[c.kind] || '/og-default.png',
    body: `<section class="share-land" data-shared-kind="${generic ? 'unknown' : c.kind}">
      <article class="share-card card" aria-label="${siteText("공유된 결과")}">
        <img class="brand-logo" src="${BRAND.logo}" alt="" width="48" height="48">
        ${generic ? '' : `<p class="sc-kicker">${esc(c.kicker)}</p>`}
        <p class="sc-big">${esc(c.big)}${c.hz ? ` <span class="hz">${esc(c.hz)}</span>` : ''}</p>
        <h1 class="sc-title"${c.iljuIndex == null ? '' : ` data-myod-ilju="${c.iljuIndex}"`}>${esc(generic ? c.kicker : c.title)}</h1>
        ${c.lines.length ? `<dl class="sc-lines">${c.lines.map(([k, v], i) => `<div><dt>${esc(k)}</dt><dd${c.kind === 'story' ? storyNameAttribute(v, c.lines.length === 9 ? i * 10 : undefined) : ''}>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        <p class="sc-foot">${esc(generic ? desc : c.foot || `${BRAND.name}${siteText(" · 같은 생년월일시면 언제나 같은 결과")}`)}</p>
      </article>
      <div class="share-cta">
        ${c.notice ? `<p id="${noticeId}">${esc(c.notice)}</p>` : ''}
        <a class="btn" href="${c.tool}" data-ga-cta="share_landing"${c.notice ? ` aria-describedby="${noticeId}"` : ''}>${c.action ? esc(c.action) : generic ? siteText('내 운세 보기') : `${siteText("나의 ")}${esc(c.label)}${siteText(" 보기")}`}</a>
        ${c.more ? `<a class="btn ghost" href="${c.more[0]}">${esc(c.more[1])}</a>` : ''}
        <p class="muted">${zodiac ? tr('생일을 입력하지 않고 두 띠만 골라 무료로 비교해요.', 'Choose two signs for a free comparison without birth dates.') : paidMatch ? tr('공유 링크에는 생년월일이 없어요. 궁합 미리보기와 주문 시에는 동의를 받아 두 사람의 출생 정보를 서버에서 처리해요.', 'The shared link contains no birth dates. With your consent, the server processes both people’s birth details for the preview and order.') : c.kind === 'tojeong' ? tr('생년월일과 달력 종류로 계산합니다. 생년월일은 공유 링크에 담기지 않습니다.', 'Use your birth date and calendar type. Your birth date is not included in the shared link.') : siteText("생년월일시만 넣으면 바로 계산됩니다. 입력한 정보는 서버로 전송되지 않습니다.")}</p>
        <h2>${tr('함께 볼 수 있는 운세', 'More readings')}</h2><div class="cards">${others.map(([h, t]) => `<a class="card link-card" href="${h}"><b>${siteValue(t)}</b><span>${esc(descriptions.get(h))}</span></a>`).join('')}</div>
      </div>
    </section>`,
  };
}
