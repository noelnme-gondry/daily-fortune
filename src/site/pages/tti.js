import { editorialIndex } from '../editorial-index.js';
import { bundleYear } from '../../domain/book-edition.js';
import { bookReadEnd } from '../book-popup.js';
import { isEnglish, tr } from '../../i18n/runtime.js';
import { isoDate } from '../../engine/core.js';
import { fortuneProduct } from '../../domain/fortune-products.js';
import { myodZodiacSummary } from '../../domain/myod-zodiac.js';
import { pairStories } from '../../content/myod-pairs.js';
import { animalName, branchName, weekdayName, term } from '../../i18n/terms.js';
import { siteText, siteValue } from '../copy.js';
// 띠별 운세: 허브, 연도별 12띠, 띠별 상세(출생 연도별), 삼재, 띠 궁합표, 띠별 오늘의 운세
import { TTI_COPY } from '../../content/pages.js';
import TT from '../../content/tti.js';
import T from '../../content/text.js';
import { ANIMAL, ANIMAL_SLUG, BR_H, pillarLabel, yearPillar, ttiYear, ttiDay, ttiDayDetails, ttiCompat, ttiMatches, samjaeYear, samjaeBranches, fmtDate, fmtShort, dow, ttiMonths, addDays, solarTerms, toUTC } from '../../engine/index.js';
import { esc, faqBlock, faqLd, factTable } from '../util.js';
import { hero, bandChip, dayBox } from './tools.js';
import { animalIcon, uiIcon } from '../icons.js';
import { ttiDailyDetail } from '../tti-detail.js';
import { ttiMonthCards } from '../tti-months.js';
import { yearGuide } from '../year-guide.js';
import { zodiacBirthEvidence } from '../forecast-evidence.js';
import { ZODIAC_BIRTH_GUIDES } from '../../content/guides-zodiac-birth.js';

const birthGuideLink = g => `<a href="/guides/${g.slug}/">${esc(g.copy.shortTitle)}</a>`;

const article = (ctx, page) => ({ '@type': 'Article', headline: page.h1 || page.title, description: page.description, inLanguage: siteText('ko-KR'), datePublished: ctx.published, dateModified: ctx.buildDate, author: { '@id': `${ctx.site}/#org` }, publisher: { '@id': `${ctx.site}/#org` }, mainEntityOfPage: { '@id': `${ctx.site}${page.path}#webpage` }, image: `${ctx.site}/og-default.png` });

export function hub(ctx) {
  const y = ctx.today.y;
  const choices = [
    ['/tti/today/', tr('띠별 오늘의 운세', 'Today’s twelve zodiac readings'), tr('오늘 점수와 해석을 비교하고 내 띠의 7일 흐름으로 이동합니다.', 'Compare today’s readings and open the seven-day view for your sign.')],
    ['/tti/tomorrow/', tr('띠별 내일의 운세', 'Tomorrow’s zodiac readings'), tr('내 띠의 내일 점수와 풀이를 확인합니다.', 'Find tomorrow’s score and reading for your sign.')],
    [`/tti/${y}/`, tr(`${y}년 띠별 운세`, `${y} zodiac readings`), tr('출생 연도를 선택해 월별 흐름을 확인합니다. 띠 공통 해석과 연생별 표시를 구분하세요.', 'Choose a birth year to inspect monthly readings, distinguishing sign-wide text from birth-year details.')],
    [`/tti/${y + 1}/`, tr(`${y + 1}년 띠별 운세`, `${y + 1} zodiac readings`), tr('다음 해의 간지와 월별 해석을 봅니다. 미래 사건의 예측 확률은 아닙니다.', 'Explore next year’s calendar relationships and monthly readings, not probabilities of future events.')],
    ['/tti/samjae/', tr('삼재 연도 확인', 'Check Samjae years'), tr('띠 그룹별 들삼재·눌삼재·날삼재를 표로 확인합니다.', 'Look up the traditional three-year Samjae cycle by zodiac group.')],
    ['/tti/compatibility/', tr('띠 궁합 관계표', 'Zodiac relationship table'), tr('합·충 등 전통적인 지지 관계를 비교합니다. 실제 관계의 성공 여부를 판정하지 않습니다.', 'Compare traditional branch relationships, not the success of a real relationship.')],
  ];
  return {
    path: '/tti/', section: '/tti/',
    title: tr('띠별 운세 안내 — 오늘·내일·신년·삼재·궁합 고르기', 'Zodiac reading guide — daily, annual, Samjae and compatibility'),
    description: tr('띠별 오늘·내일 운세, 연간 운세, 삼재와 궁합의 차이를 확인하고 필요한 자료를 고르세요. 출생 연도와 입춘 기준, 개인 사주와 띠별 해석의 차이도 설명합니다.', 'Choose between daily and annual zodiac readings, Samjae and compatibility. Learn about birth-year boundaries, Ipchun and the difference from a full birth chart.'),
    crumbs: [[siteText('띠별 운세'), '/tti/']],
    ...editorialIndex(ctx, siteText('띠별 운세'), choices),
    body: `<article class="article" data-zodiac-guide>${hero(tr('어떤 띠별 운세를 찾으세요?', 'Which zodiac reading do you need?'), tr('하루의 해석, 한 해의 월별 흐름, 삼재 연도와 궁합 관계표는 서로 다른 질문에 답합니다. 필요한 자료를 고른 뒤 해석이 적용되는 범위를 함께 확인하세요.', 'Daily readings, annual monthly views, Samjae years and compatibility answer different questions. Choose a resource and check what its interpretation covers.'))}
      <div class="cards">${choices.map(([href, title, text]) => `<a class="card link-card" href="${href}"><b>${esc(title)}</b><span>${esc(text)}</span></a>`).join('')}</div>
      <section class="prose"><h2>${tr('1월·2월 초 출생이라면 띠의 경계를 확인하세요', 'Check the year boundary for January and early-February births')}</h2><p>${tr('이 서비스의 띠는 명리의 입춘 경계를 사용합니다. 양력 1월 1일이나 음력 설날 기준의 띠와 다를 수 있으므로, 경계 무렵 출생자는 날짜와 시각을 확인하세요. 출생 연도 숫자만 보고 정하지 않습니다.', 'This service uses the Ipchun boundary. It can differ from January 1 or Lunar New Year conventions. If you were born near the boundary, check the date and time rather than choosing by the year number alone.')} <a href="/manseryeok/">${tr('만세력에서 내 띠 확인하기', 'Check my sign in the birth chart')}</a> · <a href="/guides/ipchun-boundary/">${tr('입춘 경계 읽는 법', 'Read the Ipchun boundary guide')}</a></p><p>${Object.values(ZODIAC_BIRTH_GUIDES).map(birthGuideLink).join(' · ')}</p></section>
      <section class="prose"><h2>${tr('띠별 해석과 개인 사주는 범위가 다릅니다', 'Zodiac and personal birth-chart readings have different scope')}</h2><p>${tr('같은 띠는 같은 기본 해석을 봅니다. 생년월일시 전체를 반영하지 않으며 개인의 성격·건강·미래 사건을 측정하지 않습니다. 내 네 기둥의 관계가 궁금하면 개인 사주 계산으로 이동하세요.', 'People with the same sign share the base reading. It does not use the full birth date and time or measure personality, health or future events. Use a personal chart when you need to inspect all four pillars.')} <a href="/today/">${tr('내 사주로 오늘의 운세 보기', 'Read today with my full chart')}</a> · <a href="/guides/zodiac-samjae/">${tr('띠·삼재 해석의 이용 기준', 'How to use zodiac and Samjae readings')}</a></p></section>
      <section class="prose"><h2>${tr('오늘에서 내일로 이어서 보려면', 'Continue from today to tomorrow')}</h2><p>${tr('오늘의 12띠 목록에서 내 띠를 고르면 날짜별 점수 근거와 7일 흐름을 볼 수 있습니다. 날짜가 바뀐 해석과 현재 날짜를 구분하고, 점수를 일의 성공 확률로 읽지 마세요.', 'Choose your sign in today’s list to see the score basis and seven-day view. Check the date of each reading; scores are not probabilities of success.')} <a href="/tti/today/">${tr('오늘의 띠별 목록 열기', 'Open today’s zodiac list')}</a></p></section></article>`,
  };
}

function monthList(months) {
  return months.map(m => tr(`${m}월`, `Month ${m}`)).join(' · ') || '—';
}

function monthRelationRows(r) {
  return [
    [tr('합·삼합', 'Combination or trine'), monthList(r.goodMonths)],
    [tr('충·형·원진', 'Clash, penalty or friction'), monthList(r.cautionMonths)],
  ];
}

function monthRelationRule() {
  return tr(
    '양력 각 달 15일의 절기 기준 월지와 띠를 비교해 합·충 등의 관계로 달을 묶었습니다. 오행과 연간 점수도 반영하는 월별 종합 점수 순위와는 다를 수 있어요. 출생 연도를 바꿔도 같은 띠의 목록은 그대로입니다.',
    'We group months by how the solar-term month branch on the 15th relates to your sign. Monthly score rankings can differ because they also reflect the Five Elements and the annual score. The groups stay the same across birth years for your sign.',
  );
}

function samjaeFaq(r) {
  const { animal, year, samjae } = r;
  const q = tr(`${animal}띠는 ${year}년에 삼재인가요?`, `Is ${year} a Samjae year for the ${animal}?`);
  if (samjae) {
    const stage = ['첫해', '둘째 해', '마지막 해'][samjae.idx];
    const ordinal = ['first', 'second', 'final'][samjae.idx];
    return { q, a: tr(
      `네. ${year}년은 ${animal}띠의 삼재 기간 중 ${stage}인 ${samjae.name}입니다.`,
      `Yes. For the ${animal}, ${year} is the ${ordinal} year of the three-year Samjae cycle.`,
    ) };
  }
  const years = [];
  const branches = samjaeBranches(r.tti);
  for (let y = year + 1; y <= year + 12 && years.length < 3; y++) {
    if (branches.includes(yearPillar(y).b)) years.push(y);
  }
  return { q, a: tr(
    `아니요. ${animal}띠의 다음 삼재는 ${years.join('·')}년입니다.`,
    `No. The next Samjae cycle for the ${animal} covers ${years[0]}, ${years[1]} and ${years[2]}.`,
  ) };
}

function extremeMonths(months, extreme) {
  const score = extreme(...months.map(m => m.score));
  return `${monthList(months.filter(m => m.score === score).map(m => m.m))} (${score})`;
}

export function yearIndex(y, ctx) {
  const rows = [...Array(12).keys()].map((t) => ttiYear(t, y));
  const yp = yearPillar(y);
  const best = rows.slice().sort((a, b) => b.score - a.score).slice(0, 3);
  const lead = tr(`${y}년 종합 점수는 ${best.map((r) => `${r.animal}띠(${r.score}점)`).join(', ')} 순으로 높습니다. 내 띠를 고르면 직장·금전·연애·이동·건강 가운데 어떤 운을 활용하고 무엇을 챙기면 좋을지 볼 수 있습니다.`, `The highest overall scores for ${y} are ${best.map((r) => `${r.animal} (${r.score})`).join(', ')}. Choose your sign to explore strengths and areas needing care in work, money, love, travel and wellbeing.`);
  const page = {
    path: `/tti/${y}/`, title: `${y}${siteText("년 띠별 운세 — ")}${pillarLabel(yp)}${siteText("년 12띠 신년운세")}`, h1: `${y}${siteText("년 띠별 운세")}`,
    description: tr(`${y}년 ${pillarLabel(yp)}년 12띠의 연간 점수와 총운, 삼재 여부를 확인하세요. 월지와 띠의 관계로 묶은 달과 출생 연도별 월간 점수를 비교해 보세요.`, `Explore annual scores, themes and Samjae for all twelve signs in ${y}. Compare month branch relationships with monthly scores by birth year.`),
    crumbs: [[siteText('띠별 운세'), '/tti/'], [`${y}${siteText("년")}`, `/tti/${y}/`]], section: '/tti/', ogType: 'article',
    supplement: yearGuide(y, ctx, `/tti/${y}/`),
  };
  page.ld = [article(ctx, page), { '@type': 'ItemList', name: `${y}${siteText("년 띠별 운세")}`, itemListElement: rows.map((r, i) => ({ '@type': 'ListItem', position: i + 1, name: `${y}${siteText("년 ")}${siteValue(r.animal)}${siteText("띠 운세")}`, url: `${ctx.site}/tti/${y}/${ANIMAL_SLUG[r.tti]}/` })) }];
  page.body = `<article class="article">${hero(page.h1, lead, `${pillarLabel(yp)}${siteText("년")}`)}
    <p class="hint" data-month-relations>${monthRelationRule()}</p>
    <div class="table-wrap zodiac-year-wrap"><table class="grid-table zodiac-year-table"><thead><tr><th scope="col">${siteText("띠")}</th><th scope="col">${siteText("점수")}</th><th scope="col">${tr("요약 · 월별 관계", "Summary and month branches")}</th><th scope="col">${siteText("출생 연도")}</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><th scope="row"><a class="zodiac-year-link" href="/tti/${y}/${ANIMAL_SLUG[r.tti]}/">${animalIcon(r.tti)}<span><b>${siteValue(r.animal)}${siteText("띠")}</b><small>${siteText("자세히 보기")}</small></span>${uiIcon('arrow')}</a></th><td><span class="zodiac-year-score"><b class="num">${r.score}</b>${bandChip(r.score)}</span></td><td>${esc(r.headline)}${r.samjae ? ` · ${siteValue(r.samjae.name)}` : ''}<br><small>${monthRelationRows(r).map(row => row.join(' ')).join('<br>')}</small></td><td class="zodiac-birth-years">${r.cohorts.filter((c) => c.age >= 10 && c.age <= 86).map((c) => `<span>${c.birthYear}${siteText("년생")}</span>`).join(' ')}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="note">${tr('같은 띠라도 출생 연도에 따라 상세 화면의 점수가 달라질 수 있습니다.', 'Scores on the detail page can vary by birth year within the same sign.')} <a href="/tti/samjae/">${tr('삼재가 바뀌는 입춘 시각 보기', 'See when Samjae changes at Ipchun')}</a></p>
    ${bookReadEnd}
    <p class="updated">${siteText("최종 업데이트 ")}${ctx.buildDate} · <a href="/about/">${siteText("계산 방법")}</a></p></article>`;
  return page;
}

// 출생 연도별 월간 흐름은 서버에서 미리 계산해 넣는다. 브라우저가 사주 엔진을 받지 않아도 된다.
function cohortData(t, y, r) {
  return { all: ttiMonths(t, y), cohorts: Object.fromEntries(r.cohorts.map((c) => [c.birthYear, { score: c.score, text: c.text, months: ttiMonths(t, y, c.birthYear) }])) };
}

export function animalYear(t, y, ctx) {
  const r = ttiYear(t, y);
  const m = ttiMatches(t);
  const relations = monthRelationRows(r);
  const [combined, challenged] = relations.map(([, months]) => months);
  const name = tr(`${y}년 ${r.animal}띠 운세`, `${y} ${siteValue(r.animal)} Fortune`);
  const cohorts = r.cohorts.slice().reverse();
  const exampleYears = cohorts.filter(c => c.age >= 18 && c.age <= 85).slice(0, 5).map(c => c.birthYear);
  const data = cohortData(t, y, r);
  const birthGuide = ZODIAC_BIRTH_GUIDES[ANIMAL_SLUG[t]];
  const birthYears = y === 2027 ? { horse: [1990, 2002], dragon: [1988, 2000] }[ANIMAL_SLUG[t]] : null;
  const personal = y <= ctx.today.y;
  const saleYear = bundleYear(ctx.today);
  const { price } = fortuneProduct('bundle');
  const personalOffer = personal ? `<p hidden data-cohort-personal>
    ${tr('같은 띠라도 생일에 따라 달라요.', 'Your birth date adds detail beyond your sign.')}
    <a data-ga-cta="zodiac_annual" href="/year/${y}/">${tr(`내 ${y}년 무료로 보기`, `Get my free ${y} reading`)} <span aria-hidden="true">↗</span></a>
  </p>` : '';
  const annualLink = personal
    ? `<a class="btn" data-ga-cta="zodiac_annual" href="/year/${y}/">${tr(`내 생일로 ${y}년 운세 무료로 보기`, `Get my free ${y} reading`)}</a>`
    : `<a class="btn" href="/year/${y}/">${tr(`${y}년 띠별 비교 무료로 보기`, `Compare the 12 signs for ${y} for free`)}</a>`;
  const bookLink = !personal && ctx.cfg.paidReadings
    ? `<a class="sbtn" href="/shop/bundle/">${tr(`${saleYear}년 내 운세책 PDF · ${price}원`, `${saleYear} fortune book in Korean · KRW ${price}`)}</a>` : '';
  const cohortTitle = tr('출생 연도별 점수와 월별 흐름 비교', 'Compare scores and monthly peaks by birth year');
  const cohortTable = `<details open><summary>${cohortTitle}</summary><div class="table-wrap" tabindex="0" role="region" aria-label="${cohortTitle}"><table class="grid-table"><caption>${tr(`${name} · 출생 연도별 비교`, `${name} by birth year`)}</caption><thead><tr><th scope="col">${siteText('출생 연도')}</th><th scope="col">${siteText('간지')}</th><th scope="col">${tr('연간 점수', 'Annual score')}</th><th scope="col">${tr('월별 최고점', 'Highest monthly score')}</th><th scope="col">${tr('월별 최저점', 'Lowest monthly score')}</th></tr></thead><tbody>${cohorts.map(c => {
    const { months } = data.cohorts[c.birthYear];
    return `<tr><th scope="row">${c.birthYear}</th><td>${c.pillarText}</td><td>${c.score}</td><td>${extremeMonths(months, Math.max)}</td><td>${extremeMonths(months, Math.min)}</td></tr>`;
  }).join('')}</tbody></table></div></details>`;
  const monthlyData = `<script type="application/json" id="tti-cohort-data">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
  const faq = [
    { q: tr('출생 연도를 고르면 어떤 내용이 달라지나요?', 'What changes when I choose my birth year?'), a: tr('같은 띠는 태어난 해의 지지가 같습니다. 12년 뒤에는 지지는 같아도 천간이 달라져요. 출생 연도 선택에서 두 세대의 연간 점수와 열두 달의 흐름을 비교할 수 있습니다. 위의 분야별 풀이는 같은 띠가 함께 읽는 내용입니다.', 'People born twelve years apart share a year branch but have different year stems. Change the birth year to compare the annual score and the twelve monthly scores for two generations. The area readings above apply to the whole sign.') },
    { q: tr(`${y}년 ${r.animal}띠의 월지 관계와 월별 점수는 어떻게 다른가요?`, `How do month branch relationships differ from monthly scores for the ${r.animal} in ${y}?`),
      a: tr(`합·삼합에 해당하는 달은 ${combined}, 충·형·원진에 해당하는 달은 ${challenged}입니다. `, `A combination or trine occurs in ${combined}. A clash, penalty or friction occurs in ${challenged}. `) + monthRelationRule() },
    samjaeFaq(r),
    { q: `${siteValue(r.animal)}${siteText("띠와 잘 맞는 띠는?")}`, a: `${m.good.map((g) => `${animalName(g.tti)}${siteText("띠(")}${siteValue(g.rel)})`).join(', ')}${siteText("와 잘 맞고, ")}${m.bad.map((g) => `${animalName(g.tti)}${siteText("띠(")}${siteValue(g.rel)})`).join(', ')}${siteText("와는 서로 맞추는 노력이 필요합니다.")}` },
  ];
  const page = {
    path: `/tti/${y}/${ANIMAL_SLUG[t]}/`, h1: name, ogType: 'article', section: '/tti/',
    title: `${name}${siteText(" — 총운·재물·애정·건강과 출생 연도별 운세")}`,
    description: tr(`${name}는 ${r.score}점입니다. ${exampleYears.join('·')}년생의 월별 점수와 띠 공통의 월지 관계, 삼재 여부를 확인하세요.`, `${name} scores ${r.score} points. Compare monthly scores for birth years including ${exampleYears.join(', ')} with the sign’s month branch relationships and Samjae status.`),
    crumbs: [[siteText('띠별 운세'), '/tti/'], [`${y}${siteText("년")}`, `/tti/${y}/`], [`${siteValue(r.animal)}${siteText("띠")}`, `/tti/${y}/${ANIMAL_SLUG[t]}/`]],
  };
  page.ld = [article(ctx, page), faqLd(faq)];
  page.body = `<article class="article"><div class="zodiac-hero">${animalIcon(t)}${hero(name, r.summary, tr(`종합 ${r.score}점 · ${r.headline}`, `Overall ${r.score} · ${r.headline}`))}</div>
    <p class="cta zodiac-annual-links">${annualLink}</p>
    <section id="tti-cohort"><h2>${y}${siteText("년 1~12월 운세")}</h2><a class="chip" href="#tti-birth-year"><span data-month-basis>${tr('띠 공통','All birth years')}</span> · ${tr('출생 연도 변경','Change birth year')}</a></section>
    <section class="box-sec"><p class="hint">${siteText("각 달 15일의 월운 65% + 연간 점수 35%에 출생 연도의 천간 관계를 반영합니다. 월별 점수는 이 사이트의 해석 규칙이며 통계적 예측값이 아닙니다.")}</p><div class="monthly-flow" data-monthly-flow>${ttiMonthCards(data.all)}</div>${monthlyData}<div class="cohort-picker box card"><h3>${tr('출생 연도별 월간 점수 비교', 'Compare scores by birth year')}</h3><p class="hint">${tr('출생 연도는 월간 점수에 같은 폭의 보정을 적용합니다. 출생 연도별 점수가 달라도 가장 높거나 낮은 달은 같을 수 있습니다. 아래에서 내 출생 연도를 고르면 달마다 어떤 내용인지 볼 수 있습니다.', 'The birth-year adjustment applies equally across the months. The highest or lowest months can therefore match even when scores differ. Select your birth year below to read all twelve months.')}</p><label for="tti-birth-year">${siteText("출생 연도")}<select class="input" id="tti-birth-year" data-cohort data-tti="${siteValue(t)}" data-year="${y}"><option value="">${siteValue(r.animal)}${siteText("띠 공통 운세")}</option>${cohorts.map((c) => `<option value="${c.birthYear}">${c.birthYear}${siteText("년생 · ")}${c.pillarText}</option>`).join('')}</select></label><div data-cohort-compare hidden></div><p data-cohort-text aria-live="polite">${siteText("출생 연도를 선택하면 해당 연생의 해석과 월별 점수만 보여드립니다.")}</p>${personalOffer}<p class="hint">${siteText("위 총운·분야별 해석은 띠 공통입니다. 띠는 입춘 기준이므로 1월~2월 초 출생은 앞 띠일 수 있습니다. 개인 원국 전체를 반영한 결과는 사주 운세에서 확인하세요.")}</p></div>${cohortTable}</section>
    <section class="cats-static">${r.cats.map((c) => `<article class="cat"><div class="cat-top"><h3>${c.name}</h3>${bandChip(c.score)}<div class="track"><i style="width:${c.score}%"></i></div><span class="num">${c.score}</span></div><p>${esc(c.text)}</p></article>`).join('')}</section>
    ${bookReadEnd}
    <p class="hint" data-month-relations>${monthRelationRule()}</p>
    ${factTable([[tr('띠 공통 연간 점수', 'Annual sign score'), `<span class="num">${r.score}</span>${siteText("점 ")}${bandChip(r.score)}`], ...relations, [siteText('행운의 색 · 숫자 · 방향'), `${r.lucky.color} · ${r.lucky.number} · ${r.lucky.dir}`]], `${name}${siteText(" 핵심 정리")}`)}
    <section class="tti-reading-basis"><h3>${tr('점수와 해석의 근거 보기', 'How the score and reading were derived')}</h3><p>${esc(r.basis)}</p>
    ${factTable([[siteText('해와의 관계'), `${branchName(r.pillar.b)}(${BR_H[r.pillar.b]}) ↔ ${branchName(t)}(${BR_H[t]}) · ${r.rel === '없음' ? siteText('특별한 합충 없음') : siteValue(r.rel)}`], [siteText('삼재'), r.samjae ? r.samjae.name : siteText('해당 없음')]])}
    </section>
    ${birthYears ? zodiacBirthEvidence(y, cohorts, data, birthYears) : ''}
    ${birthGuide ? `<p>${birthGuideLink(birthGuide)}</p>` : ''}
    ${bookLink ? `<p class="cta zodiac-book-link">${bookLink}</p>` : ''}
    ${faqBlock(faq)}
    <nav class="chips" aria-label="${siteText("다른 띠")}">${ANIMAL.map((n, i) => `<a class="chip${i === t ? ' on' : ''}"${i === t ? ' aria-current="page"' : ''} href="/tti/${y}/${ANIMAL_SLUG[i]}/">${animalIcon(i)}${siteValue(n)}${siteText("띠")}</a>`).join('')}</nav>
    <p class="updated">${siteText("최종 업데이트 ")}${ctx.buildDate} · <a href="/about/">${siteText("계산 방법")}</a></p></article>`;
  return page;
}

export function samjae(ctx) {
  const c = TTI_COPY.samjae;
  const year = ctx.today.y;
  const thisY = samjaeYear(year), nextY = samjaeYear(year + 1);
  const ipchunThisYear = solarTerms(year).find(t => t.name === '입춘');
  const ipchun = ipchunThisYear && toUTC(ctx.today) <= toUTC(ipchunThisYear.date)
    ? ipchunThisYear
    : solarTerms(year + 1).find(t => t.name === '입춘');
  const stageList = entries => entries.map((s, i) => `<span>${animalName(s.tti)}${siteText("띠 ")}${siteValue(s.name)}${i < entries.length - 1 ? ',' : ''}</span>`).join(' ');
  const boundary = ipchun ? `<section class="prose"><h2>${tr(`${ipchun.date.y}년 삼재는 언제 바뀌나요?`, `When does Samjae change in ${ipchun.date.y}?`)}</h2><p>${tr(`포춘은 ${fmtDate(ipchun.date)} ${ipchun.time} (한국 표준시) 입춘을 기준으로 삼재의 해를 구분합니다.`, `Fortune uses Ipchun on ${fmtDate(ipchun.date)} at ${ipchun.time} Korea Standard Time as the boundary between Samjae years.`)}</p>
    ${factTable([[tr('입춘 직전', 'Just before Ipchun'), stageList(samjaeYear(ipchun.date.y - 1))], [tr('입춘부터', 'From Ipchun'), stageList(samjaeYear(ipchun.date.y))]])}
    <p>${tr('삼재는 출생 띠와 대상 연도의 지지를 대조합니다. 해당 연도 띠별 운세에서 삼재 여부와 달별 해석을 함께 확인할 수 있습니다.', 'Samjae compares your birth sign with the target year branch. See each sign’s Samjae status alongside its monthly outlook.')} <a href="/tti/${ipchun.date.y}/">${tr(`${ipchun.date.y}년 12띠 운세표`, `All twelve signs for ${ipchun.date.y}`)}</a></p>
    <p><a href="/guides/ipchun-boundary/">${tr('입춘 전후로 내 띠 확인하는 법', 'How to check your sign around Ipchun')}</a></p></section>` : '';
  const signNames = entries => entries.map(s => `${animalName(s.tti)}${siteText('띠')}`).join(tr('·', ', '));
  const stage = entries => entries[0].name;
  let title = c.title;
  if (ctx.lang !== 'en') {
    const currentSigns = signNames(thisY), nextSigns = signNames(nextY);
    title = currentSigns === nextSigns
      ? `${year}·${year + 1}년 ${c.title} | ${currentSigns}는 언제 끝날까?`
      : `${year}년 ${c.title} ${currentSigns} | ${year + 1}년 ${nextSigns}`;
  }
  const years = [];
  for (let y = ctx.today.y - 1; y <= ctx.today.y + 10; y++) years.push(y);
  const groups = [[8, 0, 4], [5, 9, 1], [2, 6, 10], [11, 3, 7]];
  const page = {
    path: '/tti/samjae/', title, h1: c.h1,
    description: tr(
      `${year}년 ${stage(thisY)}는 ${signNames(thisY)}, ${year + 1}년 ${stage(nextY)}는 ${signNames(nextY)}입니다. 입춘 기준과 띠별 삼재 연도표를 확인하세요.`,
      `${stage(thisY)} in ${year} — ${signNames(thisY)}. ${stage(nextY)} in ${year + 1} — ${signNames(nextY)}. Check the Ipchun boundary and the cycle by sign.`,
    ),
    crumbs: [[siteText('띠별 운세'), '/tti/'], [siteText('삼재'), '/tti/samjae/']], section: '/tti/', ogType: 'article',
  };
  page.ld = [article(ctx, page), faqLd(c.faq)];
  page.body = `<article class="article">${hero(c.h1, c.lead)}
    ${factTable([[`${year}${siteText("년 삼재")}`, stageList(thisY)], [`${year + 1}${siteText("년 삼재")}`, stageList(nextY)]], siteText('올해와 내년 삼재'))}
    ${boundary}
    <section class="prose"><h2>${siteText("띠 그룹별 삼재 연도")}</h2><div class="table-wrap" tabindex="0" role="region" aria-label="${tr('띠 그룹별 삼재 연도', 'Samjae years by zodiac group')}"><table class="grid-table"><thead><tr><th scope="col">${siteText("띠")}</th><th scope="col">${siteText("삼재가 드는 해의 지지")}</th><th scope="col">${years[0]}~${years[years.length - 1]}${siteText("년 중 삼재 해")}</th></tr></thead><tbody>
    ${groups.map((g) => { const br = samjaeBranches(g[0]); const ys = years.filter((y) => br.includes(yearPillar(y).b)); return `<tr><th scope="row">${g.map((t) => `${animalName(t)}${siteText("띠")}`).join('·')}</th><td>${br.map((b) => `${branchName(b)}(${BR_H[b]})`).join('·')}${siteText("년")}</td><td>${ys.map((y) => `${y}(${[siteText('들'), siteText('눌'), siteText('날')][br.indexOf(yearPillar(y).b)]})`).join(', ')}</td></tr>`; }).join('')}
    </tbody></table></div></section>
    <section class="prose"><h2>${siteText("삼재 3년의 의미")}</h2><dl class="dl"><dt>${siteText("들삼재")}</dt><dd>${TT.samjae[0]}</dd><dt>${siteText("눌삼재")}</dt><dd>${TT.samjae[1]}</dd><dt>${siteText("날삼재")}</dt><dd>${TT.samjae[2]}</dd></dl></section>
    ${faqBlock(c.faq)}<p class="updated">${siteText("최종 업데이트 ")}${ctx.buildDate}</p></article>`;
  return page;
}

export function compat(ctx) {
  const c = TTI_COPY.compat;
  const stories = [];
  // 같은 두 띠의 근거와 예시는 한 번만 고른다. 양쪽 표에서 이미 쓴 예시를 함께 피한다.
  const used = ANIMAL.map(() => new Set());
  const pairs = ANIMAL.map(() => []);
  for (let i = 0; i < ANIMAL.length; i++) for (let j = i; j < ANIMAL.length; j++) {
    pairs[i][j] = pairs[j][i] = ttiCompat(i, j, {
      has: key => used[i].has(key) || used[j].has(key),
      add: key => { used[i].add(key); used[j].add(key); },
    });
  }
  const signLabel = a => isEnglish() ? siteValue(a) : a + '띠';
  const head = `<tr><th scope="col">${siteText("띠")}</th>${ANIMAL.map((a) => `<th scope="col">${signLabel(a)}</th>`).join('')}</tr>`;
  const rows = ANIMAL.map((a, i) => `<tr><th scope="row"><a href="#tti-${ANIMAL_SLUG[i]}">${signLabel(a)}</a></th>${ANIMAL.map((_, j) => { const r = pairs[i][j]; return `<td class="hm" style="--s:${r.score}" title="${siteValue(a)}${siteText("띠·")}${animalName(j)}${siteText("띠 ")}${r.score}${siteText("점")}">${r.score}</td>`; }).join('')}</tr>`).join('');
  const sections = ANIMAL.map((a, i) => {
    const m = ttiMatches(i);
    const examples = new Map();
    const pairRows = ANIMAL.map((_, j) => {
      const pair = pairs[i][j];
      if (!isEnglish() && i <= j) {
        const key = ANIMAL_SLUG[i] + '-' + ANIMAL_SLUG[j];
        const [story, tip] = pairStories[key];
        const relation = pair.rel === '합' ? '육합' : pair.rel === '없음' ? '뚜렷한 합충 없음' : pair.rel === '같음' ? '같은 띠' : pair.rel;
        stories.push(`<template id="pair-${key}"><p class="m-pair-story">${esc(story)}</p><p class="m-pair-tip">${esc(tip)}</p><small class="m-pair-basis">점수 근거 · ${relation}<br>${esc(pair.basis)}</small></template>`);
      }
      if (!examples.has(pair.rel)) examples.set(pair.rel, pair.reading);
      return `<tr><th scope="row">${signLabel(ANIMAL[j])}</th><td>${siteValue(pair.rel)}</td><td class="num">${pair.score}</td><td>${esc(pair.basis)} ${esc(isEnglish() ? pair.practice : pair.reading)}</td></tr>`;
    }).join('');
    const label = signLabel(a);
    const group = signs => signs.map(({ tti }) => signLabel(ANIMAL[tti])).join(', ');
    return `<section class="sign-guide" id="tti-${ANIMAL_SLUG[i]}">
      <div class="sign-profile">
        <img src="/myod/zodiac/${ANIMAL_SLUG[i]}.webp" alt="" width="76" height="76" loading="lazy">
        <div><h2>${tr(`${label} 궁합`, `${label} compatibility`)}</h2>
          <dl>
            <div><dt>${tr('잘 맞는 띠', 'Good matches')}</dt><dd>${group(m.good)}</dd></div>
            <div><dt>${tr('조심할 띠', 'Take care with')}</dt><dd>${group(m.bad)}</dd></div>
          </dl>
        </div>
      </div>
      <details class="sign-pairs"><summary>${tr(`${label}와 열두 띠의 관계 풀이`, `Read all twelve pairings for ${animalName(i)}`)}</summary><div class="table-wrap"><table class="grid-table"><caption>${tr(`${a}띠 기준 조합별 해석`, `Pairings from the perspective of ${animalName(i)}`)}</caption><thead><tr><th scope="col">${tr('상대 띠','Other sign')}</th><th scope="col">${tr('지지 관계','Branch relationship')}</th><th scope="col">${siteText('점수')}</th><th scope="col">${tr('관계 풀이','Interpretation')}</th></tr></thead><tbody>${pairRows}</tbody></table></div><details class="sign-examples"><summary>${tr('지지 관계별 풀이 예시', 'Worked examples by branch relationship')}</summary><dl>${[...examples].map(([rel, reading]) => `<dt>${siteValue(rel)}</dt><dd>${esc(reading)}</dd>`).join('')}</dl></details></details></section>`;
  }).join('');
  const page = {
    path: '/tti/compatibility/', title: c.title, h1: c.h1, description: siteText('12띠 띠 궁합표. 쥐띠부터 돼지띠까지 모든 조합의 궁합 점수와 육합·삼합(잘 맞는 띠), 충·원진·형(조심할 띠)을 정리했습니다.'),
    crumbs: [[siteText('띠별 운세'), '/tti/'], [siteText('띠 궁합'), '/tti/compatibility/']], section: '/tti/', ogType: 'article',
  };
  page.ld = [article(ctx, page), faqLd(c.faq)];
  const price = fortuneProduct('compatibility').price;
  const offer = ctx.cfg.paidReadings
    ? `<section class="cta pair-offer" data-pair-offer>
        <div class="pair-intro">
          <img src="/myod/pair.webp" width="88" height="88" alt="">
          <div><h2>${tr('두 사람의 사주 궁합', 'Saju for two')}</h2>
            <p id="pair-scope">${tr(`두 사람 합계 <strong>${price}원</strong> · PDF 포함`, `<strong>KRW ${price}</strong> for both · Reading and PDF in Korean`)}</p>
          </div>
        </div>
        <p>${tr('생년월일로 연애, 대화, 돈 관리 등 다섯 분야를 비교해요. 태어난 시각을 알면 함께 반영해요.',
          'Compare personality, affection, communication, money and family using both birth dates and any known birth times.')}</p>
        <div class="pair-actions">
          <a class="btn" href="/compatibility/" aria-describedby="pair-scope">${tr('두 사람 사주 비교하기', 'Compare our charts')}</a>
          <a class="sbtn" href="/compatibility/#public-example">${tr('무료 견본 보기', 'Free sample')}</a>
        </div></section>`
    : `<p class="cta"><a class="btn" href="/compatibility/">${tr('두 사람의 전체 사주로 비교하기', 'Compare both full charts')}</a></p>`;
  page.body = `<article class="article">${hero(c.h1, c.lead)}<div data-sign-match></div><div class="table-wrap" tabindex="0" role="region" aria-label="${tr('띠별 궁합 점수', 'Zodiac compatibility scores')}"><table class="grid-table heat small"><caption>${siteText("세로 띠와 가로 띠가 만나는 칸이 궁합 점수입니다 (100점 만점)")}</caption><thead>${head}</thead><tbody>${rows}</tbody></table></div>
    ${offer}${sections}${faqBlock(c.faq)}<p class="updated">${siteText("최종 업데이트 ")}${ctx.buildDate}</p>${stories.join('')}</article>`;
  return page;
}

function ttiDayList(rows, period) {
  const items = rows.map(({ reading: r, href, name }) => {
    const copy = isEnglish() ? null : myodZodiacSummary(r, period);
    return `<li class="tti-row" data-animal="${ANIMAL_SLUG[r.tti]}"><a href="${href}" class="tti-name" data-ga-cta="zodiac_week_detail">${animalIcon(r.tti)}${name}</a><span class="num tti-score">${r.score}</span>${bandChip(r.score)}<p><strong class="tti-reading-headline">${esc(copy?.title ?? r.headline)}</strong><br><span>${esc(copy?.outlook ?? r.outlook)}</span></p></li>`;
  }).join('');
  const list = `<ol class="tti-list">${items}</ol>`;
  return '<div data-my-sign></div>' + list;
}

export function dailyList(ctx, period) {
  const tomorrow = period === 'tomorrow';
  const date = tomorrow ? addDays(ctx.today, 1) : ctx.today;
  const day = tomorrow ? siteText('내일') : siteText('오늘');
  const heading = tomorrow ? tr('띠별 내일의 운세', 'Tomorrow’s Zodiac Fortune') : TTI_COPY.today.h1;
  const lead = tomorrow
    ? tr('내 띠를 누르면 내일의 금전운·직장운·연애운 등 일곱 분야와 앞으로 7일의 흐름을 볼 수 있어요.', 'Choose your sign for seven readings, including money, work and love, and the outlook for the next seven days.')
    : TTI_COPY.today.lead;
  const path = `/tti/${period}/`;
  const rows = ANIMAL_SLUG.map((slug, t) => ({
    reading: ttiDay(t, date), href: `${path}${slug}/`, name: `${animalName(t)}${siteText('띠')}`,
  }));
  return {
    path,
    title: tomorrow ? tr(`[무료] 띠별 내일의 운세 (${date.m}월 ${date.d}일) — 12띠 내일 운세`, `${heading} (${date.m}/${date.d}) — All 12 Signs`)
      : `${siteText("[무료] 띠별 오늘의 운세 (")}${date.m}${siteText("월 ")}${date.d}${siteText("일) — 12띠 오늘 운세")}`,
    h1: heading, section: '/tti/', daily: true, ttiDate: isoDate(date),
    description: tr(
      `${fmtDate(date)} 띠별 ${day}의 운세입니다. 열두 띠의 점수와 풀이를 비교하고 내 띠를 골라 금전·직장·연애 등 일곱 분야와 7일 흐름을 살펴보세요.`,
      `${fmtDate(date)} — Compare ${tomorrow ? 'tomorrow’s' : 'today’s'} scores for all twelve zodiac signs. Choose your sign for seven areas of life and a seven-day outlook.`,
    ),
    ...editorialIndex(ctx, heading, rows.map(r => [r.href, r.name])),
    crumbs: [[siteText('띠별 운세'), '/tti/'], [heading, path]],
    body: `${hero(`${heading} · ${date.m}${siteText("월 ")}${date.d}${siteText("일")}`, lead)}${dayBox(date, day)}${ttiDayList(rows, period)}${bookReadEnd}<p class="cta"><a class="btn" href="/${period}/">${tomorrow ? tr('내 사주로 내일의 운세 보기', 'Read my personal fortune for tomorrow') : siteText("내 사주로 오늘의 운세 보기")}</a></p>`,
  };
}

// 띠별 오늘·내일: 그 띠만의 점수 근거, 12띠 중 순위, 7일 흐름, 출생 연도, 잘 맞는 띠를 함께 싣는다.
export function animalDay(t, ctx, tomorrow = false) {
  const date = tomorrow ? addDays(ctx.today, 1) : ctx.today;
  const animal = animalName(t), slug = ANIMAL_SLUG[t], period = tomorrow ? 'tomorrow' : 'today';
  const word = tomorrow ? siteText('내일') : siteText('오늘');
  const birthGuide = ZODIAC_BIRTH_GUIDES[slug];
  const dailyTitle = tr(`${animal}띠 ${word}의 운세`, `${animal} Fortune for ${word}`);
  const r = ttiDay(t, date);
  const nextDate = addDays(ctx.today, 1);
  const todayReading = tomorrow ? ttiDay(t, ctx.today) : r;
  const tomorrowReading = tomorrow ? r : ttiDay(t, nextDate);
  const change = tomorrowReading.score - todayReading.score;
  const beforeFactors = ttiDayDetails(t, ctx.today);
  const afterFactors = ttiDayDetails(t, nextDate);
  const factorNames = [
    tr('일진의 지지 관계', 'Day branch relationship'),
    tr('일진의 오행 관계', 'Day element relationship'),
    tr('월운의 지지 관계', 'Month branch relationship'),
  ];
  const differences = afterFactors.map((factor, i) => Number((factor.value - beforeFactors[i].value).toFixed(2)));
  const largestChange = Math.max(...differences.map(Math.abs));
  const signedPoints = value => `${value > 0 ? '+' : ''}${value}${tr('점', ' points')}`;
  const factors = differences.flatMap((value, i) => Math.abs(value) === largestChange
    ? [`${factorNames[i]} ${signedPoints(value)}`]
    : []);
  const changeNote = largestChange
    ? tr(`기여도가 가장 많이 달라진 항목은 ${factors.join(' · ')}입니다. 이 차이는 종합 점수를 반올림하고 상·하한을 적용하기 전 값입니다.`, `The largest changes before rounding and applying the score limits were ${factors.join(', ')}.`)
    : tr('일진의 지지·오행과 월운에서 반영하는 점수 기여도는 두 날이 같습니다.', 'The day branch, day elements and month branch contribute the same values on both dates.');
  const dayComparison = factTable([
    [fmtDate(ctx.today), tr(`종합 ${todayReading.score}점 · ${T.catName[todayReading.focus]} 중심 · 지지 관계 ${term(todayReading.rel)}`, `Overall ${todayReading.score} · ${T.catName[todayReading.focus]} in focus · Branch relationship ${term(todayReading.rel)}`)],
    [fmtDate(nextDate), tr(`종합 ${tomorrowReading.score}점 · ${T.catName[tomorrowReading.focus]} 중심 · 지지 관계 ${term(tomorrowReading.rel)}`, `Overall ${tomorrowReading.score} · ${T.catName[tomorrowReading.focus]} in focus · Branch relationship ${term(tomorrowReading.rel)}`)],
    [tr('내일 종합 점수 변화', 'Tomorrow’s change in overall score'), signedPoints(change)],
  ], tr(`${animal}띠 오늘·내일 운세 비교`, `Today and tomorrow for ${animal}`));
  const all = [...Array(12).keys()].map((i) => ttiDay(i, date));
  const rank = 1 + all.filter((x) => x.score > r.score).length;
  const week = [...Array(7).keys()].map((i) => { const d = addDays(date, i); return { d, score: ttiDay(t, d).score }; });
  const high = Math.max(...week.map(w => w.score));
  const best = week.filter(w => w.score === high).map(w => fmtShort(w.d) + ' (' + weekdayName(dow(w.d)) + ')').join(tr(' · ', ', '));
  const m = ttiMatches(t);
  const y = ctx.today.y;
  const births = ttiYear(t, y).cohorts.filter((c) => c.age >= 6 && c.age <= 90).map((c) => c.birthYear);
  const first = (isEnglish() ? r.outlookBody : myodZodiacSummary(r, period).story).split(/(?<=[.!?])\s+/)[0];
  const page = {
    path: `/tti/${period}/${slug}/`, section: '/tti/', ogType: 'article', dailySign: slug, ttiDate: isoDate(date),
    title: tr(`${animal}띠 ${word}의 운세 — ${date.m}월 ${date.d}일 ${r.score}점`, `${dailyTitle} — ${date.m}/${date.d} · ${r.score} points`),
    description: tr(
      `${fmtDate(date)} ${dailyTitle}는 ${r.score}점으로 12띠 중 ${rank}위입니다. ${first}`,
      `${fmtDate(date)} — ${dailyTitle} scores ${r.score} points, ranked ${rank} of 12. ${first}`,
    ),
    crumbs: [[siteText('띠별 운세'), '/tti/'], [tomorrow ? tr('띠별 내일의 운세', 'Tomorrow’s Zodiac Fortune') : TTI_COPY.today.h1, `/tti/${period}/`], [`${animal}${siteText("띠 ")}${word}${siteText(" 운세")}`, `/tti/${period}/${slug}/`]],
    body: `<div class="m-daily" data-sign="${slug}" style="--hat:url('/myod/zodiac/${slug}.webp')">${hero(dailyTitle, tr(`${fmtDate(date)} · ${r.score}점 · 12띠 중 ${rank}위`, `${fmtDate(date)} · ${r.score} points · Ranked ${rank} of 12`))}</div>
      <article class="box card">${ttiDailyDetail(t, date, period, { handoff: true })}</article>
      <p class="cta"><a class="btn ghost" data-ga-cta="zodiac_other_day" href="/tti/${tomorrow ? 'today' : 'tomorrow'}/${slug}/">${tomorrow
        ? tr(`${animal}띠의 오늘 풀이 보기`, `Read today’s ${animal} outlook`)
        : tr(`${animal}띠의 내일 풀이 보기`, `Read tomorrow’s ${animal} outlook`)}</a></p>
      <section class="box card tti-week"><h2>${animal}${siteText("띠의 앞으로 7일")}</h2>
        <ol class="tti-week-list" data-start="${date.y}-${date.m}-${date.d}" data-sign-index="${t}">${week.map((w, i) => `<li${i === 0 && !tomorrow ? ' class="is-today"' : ''}><span>${weekdayName(dow(w.d))} ${fmtShort(w.d)}</span><i style="--s:${w.score}" aria-hidden="true"></i><b class="num">${w.score}</b>${bandChip(w.score)}</li>`).join('')}</ol>
        <p class="hint">${tr(`이번 7일의 최고점은 ${high}점입니다. 해당 날짜는 ${best}입니다.`, `The highest score in these seven days is ${high}. Dates at that score: ${best}.`)}</p>
      </section>
      ${dayComparison}
      <p class="note" data-zodiac-day-change>${esc(changeNote)}</p>
      <div class="zodiac-read-end" data-zodiac-read-end></div>
      ${factTable([
        [siteText('출생 연도'), `${births.map((b) => `${b}`).join(' · ')}${siteText("년생 ")}<small>${siteText("(1월~2월 초 출생은 입춘 전이라 앞 띠일 수 있습니다)")}</small>`],
        [siteText('잘 맞는 띠'), m.good.map((g) => `${animalName(g.tti)}${siteText("띠(")}${siteValue(g.rel)})`).join(', ')],
        [siteText('조심할 띠'), m.bad.map((g) => `${animalName(g.tti)}${siteText("띠(")}${siteValue(g.rel)})`).join(', ')],
        [`${y}${siteText("년 · ")}${y + 1}${siteText("년 운세")}`, `<a href="/tti/${y}/${slug}/">${y}${siteText("년 ")}${animal}${siteText("띠 운세")}</a> · <a href="/tti/${y + 1}/${slug}/">${y + 1}${siteText("년 ")}${animal}${siteText("띠 운세")}</a>`],
      ], `${animal}${siteText("띠 한눈에 보기")}`)}
      ${birthGuide ? `<p>${birthGuideLink(birthGuide)}</p>` : ''}
      <nav class="chips" aria-label="${siteText("다른 띠 ")}${word}${siteText(" 운세")}">${ANIMAL.map((n, i) => `<a class="chip${i === t ? ' on' : ''}"${i === t ? ' aria-current="page"' : ''} href="/tti/${period}/${ANIMAL_SLUG[i]}/">${animalIcon(i)}${siteValue(n)}${siteText("띠")}</a>`).join('')}</nav>
      <a class="btn ghost" href="/tti/${period}/">${tomorrow ? tr('내일의 12띠 운세로 돌아가기', 'Back to tomorrow’s twelve signs') : siteText("12띠 오늘의 운세로 돌아가기")}</a>`,
  };
  page.ld = [{ ...article(ctx, page), datePublished: ctx.todayISO, temporalCoverage: isoDate(date) }];
  return page;
}
