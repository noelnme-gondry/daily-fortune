import { animalName, weekdayName } from '../../i18n/terms.js';
import { tr } from '../../i18n/runtime.js';
import { siteText, displayPillar, siteValue } from '../copy.js';
// 만세력 표: 연도별(24절기·월건) / 월별(날짜별 일진·음력·절기)
import { JEOL } from '../../engine/calendar.js';
import { MANSE_COPY } from '../../content/pages.js';
import { STEM_EL, addDays, buildChart, daysIn, dow, isoDate, pillarLabel, pillarH, dayPillar, monthPillar, yearPillar, lunarOf, solarTerms, toUTC } from '../../engine/index.js';
import { hero } from './tools.js';
import { factTable } from '../util.js';
import { yearGuide } from '../year-guide.js';

function calendarDataset(ctx, path, name, description, temporalCoverage) {
  return {
    '@type': 'Dataset', name, description, temporalCoverage,
    url: `${ctx.site}${path}`, inLanguage: tr('ko-KR', 'en'),
    creator: { '@id': `${ctx.site}/#org` }, isAccessibleForFree: true,
  };
}

export function manseYear(y, ctx) {
  const c = MANSE_COPY.year(y);
  const path = `/manseryeok/${y}/`;
  const terms = solarTerms(y);
  const spring = terms.find(term => term.name === '입춘');
  const description = tr(
    `${y}년 입춘은 한국 시각 ${spring.date.m}월 ${spring.date.d}일 ${spring.time}입니다. 만세력에서 24절기 시각과 월별 간지, 날짜별 일진과 음력을 확인하세요.`,
    `The ${y} saju year starts at Ipchun on February ${spring.date.d} at ${spring.time} KST. See all 24 solar terms, monthly pillars and daily lunar calendars.`);
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = i + 1;
    const current = ctx.today.y === y && ctx.today.m === m;
    const mp = monthPillar({ y, m, d: 15 });
    const name = tr(`${m}월`, new Date(Date.UTC(y, i, 15)).toLocaleString('en', { month: 'short' }));
    return `<a href="/manseryeok/${y}/${m}/"${current ? ' aria-current="date"' : ''}>
      <b>${name}</b>${current ? `<small>${tr('이달', 'Now')}</small>` : ''}
      <span><span class="hz el-${STEM_EL[mp.s]}">${pillarH(mp)}</span> ${displayPillar(mp)}</span></a>`;
  }).join('');
  return {
    path, title: c.title, description,
    crumbs: [[siteText('만세력'), '/manseryeok/'], [`${y}${siteText("년")}`, `/manseryeok/${y}/`]], section: '/manseryeok/', ogType: 'article',
    ld: [calendarDataset(ctx, path, c.h1, c.lead, `${y}-01-01/${y}-12-31`)],
    supplement: yearGuide(y, ctx, `/manseryeok/${y}/`),
    body: `${hero(c.h1, c.lead, `${pillarLabel(yearPillar(y))}${siteText("년 · ")}${animalName(yearPillar(y).b)}${siteText("띠")}`)}
      <section class="box-sec manse-picker">
        <div class="sec-head"><h2>${siteText("월별 만세력")}</h2><a href="#manse-terms">${tr('24절기 보기', 'Solar terms')} ↓</a></div>
        <p class="hint">${tr('각 달의 15일 기준 월주입니다. 달을 선택하면 일진과 음력을 볼 수 있어요.', 'Month pillars are based on the 15th. Choose a month for day pillars and lunar dates.')}</p>
        <div class="manse-months">${months}</div>
      </section>
      <section class="box-sec" id="manse-terms"><div class="sec-head"><h2>${y}${siteText("년 24절기 절입 시각 (한국 표준시)")}</h2></div>
        <div class="table-wrap"><table class="grid-table"><thead><tr><th scope="col">${siteText("절기")}</th><th scope="col">${siteText("날짜")}</th><th scope="col">${siteText("시각")}</th></tr></thead>
          <tbody>${terms.map((t) => `<tr><th scope="row">${siteValue(t.name)}</th><td><a href="/manseryeok/${y}/${t.date.m}/#day-${t.date.d}">${t.date.m}${siteText("월 ")}${t.date.d}${siteText("일 (")}${weekdayName(dow(t.date))})</a></td><td class="num">${t.time}</td></tr>`).join('')}</tbody></table></div>
      </section>
      <p class="cta"><a class="btn" href="/manseryeok/">${siteText("생년월일시로 사주 원국 계산하기")}</a></p>`,
  };
}

function december2026Reference(terms) {
  const snow = terms.find(term => term.name === '대설');
  const solstice = terms.find(term => term.name === '동지');
  const sample = (time) => pillarLabel(buildChart({ ...snow.date, time, calendar: 'solar', gender: 'M' }).pillars.month);
  const lunarNinth = lunarOf({ y: 2026, m: 12, d: 9 });
  return `<section class="prose box-sec" aria-labelledby="december-almanac-check">
    <h2 id="december-almanac-check">${tr('대설 전후 월주와 동지·음력 날짜', 'Month pillars around Daeseol, the solstice and lunar dates')}</h2>
    ${factTable([
      [tr('12월 7일 대설', 'December 7 · Daeseol'), tr(`포춘 계산 ${snow.time} · 한국천문연구원 역서 11:52 · 온라인 달력자료 11:53`, `Fortune ${snow.time} · KASI almanac 11:52 · online calendar data 11:53`)],
      [tr('12월 7일 출생 시각 비교', 'December 7 · birth-time comparison'), `11:50 ${sample('11:50')} → 11:55 ${sample('11:55')}`],
      [tr('12월 9일 음력', 'December 9 · lunar date'), tr(`${lunarNinth.m}월 ${lunarNinth.d}일`, `Month ${lunarNinth.m}, day ${lunarNinth.d}`)],
      [tr('12월 22일 동지', 'December 22 · Winter solstice'), tr(`${solstice.time} · 월주는 ${pillarLabel(monthPillar(solstice.date))}로 유지됩니다.`, `${solstice.time} · the month pillar remains ${pillarLabel(monthPillar(solstice.date))}.`)],
    ], tr('한국 시각 기준 계산 예시', 'Worked examples in Korean civil time'))}
    <p>${tr('대설 직전·직후 두 시각을 같은 생일에 입력해 월주를 비교했습니다. 포춘이 표시하는 시각은 역서의 분 단위 표기와 같습니다. 같은 기관의 온라인 달력자료에는 1분 늦게 표시됩니다. 아래 달력의 월주 열에는 그날 정오의 값을 적었습니다.', 'The two birth times use the same date and bracket the solar term. Fortune matches the printed almanac to the minute. The same institute’s online calendar lists the term one minute later. The calendar below gives the month pillar at noon.')} <a href="https://astro.kasi.re.kr/file/astro_almanac_pdf/20260325110341610.pdf#page=34">${tr('한국천문연구원 12월 역서', 'KASI almanac for December')}</a> · <a href="https://astro.kasi.re.kr/kor/life/post/calendarData?year=2026">${tr('2026년 온라인 달력자료', '2026 online calendar data')}</a> · <a href="/manseryeok/">${tr('내 출생 시각으로 월주 확인', 'Check my month pillar using my birth time')}</a></p></section>`;
}

export function manseMonth(y, m, ctx) {
  const c = MANSE_COPY.month(y, m);
  const path = `/manseryeok/${y}/${m}/`;
  const n = daysIn(y, m);
  const terms = solarTerms(y).filter((t) => t.date.m === m);
  const entry = terms.find(t => t.name === JEOL[m - 1]);
  const rows = [], jumps = [];
  for (let d = 1; d <= n; d++) {
    const o = { y, m, d };
    const dp = dayPillar(o), mp = monthPillar(o);
    const l = lunarOf(o);
    const term = terms.find((t) => t.date.d === d);
    let transition = '';
    if (term) {
      const before = monthPillar(addDays(o, -1)), after = monthPillar(addDays(o, 1));
      if (before.b !== after.b) transition = ` · ${tr('월주', 'Month pillar')} ${pillarH(before)} → ${pillarH(after)}`;
    }
    const isToday = toUTC(o) === toUTC(ctx.today);
    if (isToday || term) {
      const label = [isToday && tr('오늘', 'Today'), term && siteValue(term.name)].filter(Boolean).join(' · ');
      jumps.push(`<a href="#day-${d}">${label} <span>${m}/${d}</span></a>`);
    }
    rows.push(`<tr id="day-${d}"${isToday ? ' class="is-today" aria-current="date"' : ''}${dow(o) === 0 ? ' data-sun' : ''}>
      <th scope="row">${m}/${d} <span class="muted">${weekdayName(dow(o))}</span>${isToday ? `<small>${tr('오늘', 'Today')}</small>` : ''}</th>
      <td><span class="hz el-${STEM_EL[dp.s]}">${pillarH(dp)}</span> ${displayPillar(dp)}</td>
      <td>${l ? `${l.leap ? siteText('윤') : ''}${l.m}.${l.d}` : ''}</td>
      <td><span class="hz">${pillarH(mp)}</span></td></tr>`);
    if (term) {
      rows.push(`<tr class="manse-term"><th scope="row">${m}/${d}</th><td colspan="3">${siteText("절기")} · ${siteValue(term.name)} ${term.time}${transition}</td></tr>`);
    }
  }
  const mp = monthPillar({ y, m, d: 15 });
  const prev = m === 1 ? [y - 1, 12] : [y, m - 1];
  const next = m === 12 ? [y + 1, 1] : [y, m + 1];
  const lead = tr(
    `${y}년 ${m}월은 ${entry.date.d}일 ${entry.time} ${siteValue(entry.name)}에 월주가 ${pillarLabel(mp)}로 바뀝니다. 일진과 음력 날짜 옆의 월주 칸은 한국 시각 정오 기준입니다. 절입일에 태어났다면 실제 출생 시각과 절입 시각을 비교하세요.`,
    `The month pillar changes to ${pillarLabel(mp)} at ${siteValue(entry.name)} on ${y}-${String(m).padStart(2, '0')}-${String(entry.date.d).padStart(2, '0')} at ${entry.time} KST. Rows show day pillars, lunar dates and the month pillar at noon in Korea. For a birth on that date, compare the birth time with the transition time.`,
  );
  const inRange = (yy) => ctx.years.includes(yy);
  const reference = y === 2026 && m === 12 ? december2026Reference(terms) : '';
  return {
    ld: [calendarDataset(ctx, path, c.h1, lead, `${isoDate({ y, m, d: 1 })}/${isoDate({ y, m, d: n })}`)],
    path, title: c.title, description: tr(`${y}년 ${m}월 만세력. 날짜별 일진, 음력 날짜, 정오의 월주를 확인하세요. ${terms.map(t => siteValue(t.name)).join('·')}의 한국 시각과 월주가 바뀌는 절입 전후의 간지를 한 표로 볼 수 있습니다.`, `Calendar for ${y}-${String(m).padStart(2, '0')}, with daily pillars, lunar dates and noon month pillars. See local Korean times for ${terms.map(t => siteValue(t.name)).join(' and ')} and the month pillars on either side of the transition.`),
    crumbs: [[siteText('만세력'), '/manseryeok/'], [`${y}${siteText("년")}`, `/manseryeok/${y}/`], [`${m}${siteText("월")}`, `/manseryeok/${y}/${m}/`]], section: '/manseryeok/', ogType: 'article',
    body: `${hero(c.h1, lead)}${reference}
      <nav class="manse-jumps" aria-label="${tr('달력 날짜 바로 가기', 'Jump to a calendar date')}">${jumps.join('')}</nav>
      <div class="table-wrap" tabindex="0" role="region" aria-label="${tr('월별 만세력', 'Monthly calendar pillars')}"><table class="grid-table manse"><thead><tr><th scope="col">${siteText("양력")}</th><th scope="col">${siteText("일진")}</th><th scope="col">${siteText("음력")}</th><th scope="col">${siteText("월주")}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
      <nav class="pager" aria-label="${siteText("이전·다음 달")}">${inRange(prev[0]) ? `<a href="/manseryeok/${prev[0]}/${prev[1]}/">← ${prev[0]}${siteText("년 ")}${prev[1]}${siteText("월")}</a>` : '<span></span>'}<a href="/manseryeok/${y}/">${y}${siteText("년 만세력")}</a>${inRange(next[0]) ? `<a href="/manseryeok/${next[0]}/${next[1]}/">${next[0]}${siteText("년 ")}${next[1]}${siteText("월 →")}</a>` : '<span></span>'}</nav>
      <p class="cta"><a class="btn" href="/manseryeok/">${siteText("내 사주 원국 계산하기")}</a></p>`,
  };
}
