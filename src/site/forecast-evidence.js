import { tr } from '../i18n/runtime.js';
import { animalName } from '../i18n/terms.js';
import { birthTimeOptions } from '../domain/birth-time.js';
import { addDays, buildChart, day, fmtDate, isoDate, pillarLabel, solarOfLunar, solarTerms, utcOffset, year, yearMonths, yearPillar } from '../engine/index.js';
import { EXAMPLE_INPUT, DEEP_EXAMPLE_INPUT, PARTNER_EXAMPLE_INPUT } from './public-examples.js';
import { esc, factTable } from './util.js';
import { ttiDay } from '../engine/tti.js';
import { zodiacScoreComparison } from './zodiac-comparison.js';

const birthDate = input => isoDate(input) + (input.time ? ` ${input.time}` : '');
const scoreDiff = score => score > 0 ? `+${score}` : String(score);

function scoreTable(id, columns, rows) {
  return `<div class="table-wrap" tabindex="0" role="region" aria-labelledby="${id}"><table class="grid-table" aria-labelledby="${id}">
    <thead><tr>${columns.map(label => `<th scope="col">${esc(label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([label, ...cells]) => `<tr><th scope="row">${esc(label)}</th>${cells.map(cell => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
}

export function dailyTimeEvidence(date) {
  const input = { ...EXAMPLE_INPUT, time: null };
  const unknown = day(buildChart(input), date);
  const samples = birthTimeOptions(utcOffset(input).off).map(({ label, time }) => {
    const chart = buildChart({ ...input, time });
    return { label, time, day: chart.pillars.day, hour: chart.pillars.hour, reading: day(chart, date) };
  });
  const overall = tr('종합', 'Overall');
  const scores = ({ overall: total, cats }) => [total.score, ...cats.map(cat => cat.score)];
  const sampleScores = samples.map(sample => scores(sample.reading));
  const summary = scores(unknown).map((score, i) => {
    const values = sampleScores.map(row => row[i]);
    return [i === 0 ? overall : unknown.cats[i - 1].name, score, Math.min(...values), Math.max(...values)];
  });
  const id = 'today-birth-time-comparison';
  const casesId = 'today-birth-time-samples';
  return `<section class="prose box-sec" aria-labelledby="${id}">
    <h2 id="${id}">${tr('태어난 시간을 모르면 오늘 운세가 얼마나 달라질까요?', 'How much can birth time change today’s reading?')}</h2>
    <p>${tr(`기준일 ${fmtDate(date)}. 양력 ${birthDate(input)} 남성이라는 가상 입력으로, 시간을 모를 때와 시진마다 대표 시각을 입력했을 때의 점수를 비교했습니다.`, `For ${fmtDate(date)}, compare an unknown birth time against the midpoint of each clock-time interval for a fictional male born ${birthDate(input)}.`)}</p>
    ${scoreTable(id, [tr('분야', 'Area'), tr('시간 모름', 'Time unknown'), tr('표본 최저', 'Sample minimum'), tr('표본 최고', 'Sample maximum')], summary)}
    <details><summary id="${casesId}">${tr('시진별 대표 시각과 종합 점수 보기', 'See each interval, sample time and overall score')}</summary>
    ${scoreTable(casesId, [tr('한국 시계 기준 시진', 'Korean clock-time interval'), tr('입력 시각', 'Sample time'), tr('일주', 'Day pillar'), tr('시주', 'Hour pillar'), overall], samples.map(sample => [sample.label, sample.time, pillarLabel(sample.day), pillarLabel(sample.hour), sample.reading.overall.score]))}</details>
    <p>${tr('시각을 모르면 시주를 빼고 계산합니다. 표의 최저·최고는 이 가상 생일의 표본에서 관측한 점수입니다. 자시는 앞뒤로 나눠 표시했고, 밤 23:30 이후의 일주도 표에서 확인할 수 있습니다.', 'The unknown-time calculation omits the hour pillar. The minimum and maximum describe the sampled times for this fictional birth date. The table separates the two Rat-hour intervals and shows what happens after 23:30.')}</p>
    <p><a href="/guides/birth-time/">${tr('출생 시간을 모를 때 입력하는 법', 'How to enter an unknown birth time')}</a> · <a href="#tool">${tr('내 생년월일로 오늘 운세 계산하기', 'Calculate today’s reading for my own birth date')}</a></p></section>`;
}

export function tomorrowPersonalEvidence(today, tomorrow) {
  const id = 'tomorrow-personal-comparison';
  const rows = [EXAMPLE_INPUT, DEEP_EXAMPLE_INPUT, PARTNER_EXAMPLE_INPUT].map(input => {
    const chart = buildChart(input);
    const before = day(chart, today);
    const after = day(chart, tomorrow, 'tomorrow');
    const diffs = after.cats.map((cat, i) => ({ name: cat.name, value: cat.score - before.cats[i].score }));
    const greatest = Math.max(...diffs.map(diff => Math.abs(diff.value)));
    const changes = greatest === 0 ? tr('분야별 변화 없음', 'No area changed') : diffs.filter(diff => Math.abs(diff.value) === greatest).map(diff => `${diff.name} ${scoreDiff(diff.value)}`).join(' · ');
    return [`${birthDate(input)} · ${input.gender === 'M' ? tr('남성', 'Male') : tr('여성', 'Female')}`, before.overall.score, after.overall.score, scoreDiff(after.overall.score - before.overall.score), changes];
  });
  return `<section class="prose box-sec" aria-labelledby="${id}">
    <h2 id="${id}">${tr('같은 내일, 개인 운세는 얼마나 다를까요?', 'How much do personal readings vary for the same tomorrow?')}</h2>
    <p>${tr('가상 인물 세 명의 출생 정보는 각각 그대로 두고, 대상 날짜만 오늘에서 내일로 바꿨습니다. 마지막 열에는 일곱 분야 중 점수 변화가 가장 큰 분야를 모두 표시했습니다.', 'For each of three fictional people, only the reading date changes. The last column lists every area tied for the largest absolute score change.')}</p>
    ${scoreTable(id, [tr('가상 출생 정보 (양력)', 'Fictional birth details (solar)'), fmtDate(today), fmtDate(tomorrow), tr('종합 변화', 'Overall change'), tr('변화가 큰 분야', 'Largest area change')], rows)}
    <p>${tr('이 표는 개인 원국으로 계산한 사례입니다. 내 출생 정보로 계산하면 변화의 크기와 방향이 달라질 수 있습니다.', 'These are worked examples based on individual charts. Your own chart may produce a different size or direction of change.')}</p>
    <p><a href="/today/#today-birth-time-comparison">${tr('오늘 운세에서 출생 시간의 영향 보기', 'See how birth time changes today’s reading')}</a></p></section>`;
}

export function dailyEvidence(mode, today) {
  if (mode === 'today') return dailyTimeEvidence(today);
  const tomorrow = addDays(today, 1);
  return zodiacScoreComparison({
    id: 'tomorrow-zodiac-comparison',
    heading: tr('띠별 오늘·내일 운세 점수 비교', 'Today vs. tomorrow by zodiac sign'),
    before: fmtDate(today),
    after: fmtDate(tomorrow),
    beforeScore: sign => ttiDay(sign, today).score,
    afterScore: sign => ttiDay(sign, tomorrow).score,
    detail: slug => `/tti/tomorrow/${slug}/`,
  }) + tomorrowPersonalEvidence(today, tomorrow);
}

export function newYearEvidence(y) {
  const id = 'next-year-personal-example';
  const ipchun = solarTerms(y).find(term => term.name === '입춘');
  const lunarNewYear = solarOfLunar(y, 1, 1, false);
  const boundary = ipchun && lunarNewYear ? `<p>${tr(
    `${y}년 입춘은 ${fmtDate(ipchun.date)} ${ipchun.time}(한국 시각), 음력 설날은 ${fmtDate(lunarNewYear)}입니다. 포춘의 명리 달력에서 세운의 기준은 입춘입니다. 이때 ${pillarLabel(yearPillar(y - 1))}년에서 ${pillarLabel(yearPillar(y))}년으로 넘어갑니다.`,
    `Ipchun falls on ${fmtDate(ipchun.date)} at ${ipchun.time} in Korea, and Lunar New Year is ${fmtDate(lunarNewYear)}. Fortune uses Ipchun to switch from the ${pillarLabel(yearPillar(y - 1))} year pillar to ${pillarLabel(yearPillar(y))}.`,
  )} <a href="/manseryeok/${y}/2/">${tr('2월 절기와 음력 날짜 확인', 'Check February’s solar terms and lunar dates')}</a></p>` : '';
  const chart = buildChart({ ...EXAMPLE_INPUT });
  const reading = year(chart, y, 'next');
  const months = yearMonths(chart, y);
  return `<section class="prose box-sec" aria-labelledby="${id}">
    <h2 id="${id}">${tr(`${y}년 신년운세를 내 사주로 계산하면`, `A personal ${y} New Year reading, worked through`)}</h2>${boundary}
    <p>${tr(`가상 입력(양력 ${birthDate(EXAMPLE_INPUT)}, 남성)으로 계산한 ${y}년 종합은 ${reading.overall.score}점입니다. 월별로는 같은 원국에 각 달의 간지를 적용합니다.`, `For a fictional male born ${birthDate(EXAMPLE_INPUT)} (solar calendar), the ${y} overall score is ${reading.overall.score}. Each month applies its own pillars to the same birth chart.`)}</p>
    ${scoreTable(id, [tr('월', 'Month'), tr('15일 기준 월주', 'Month pillar on the 15th'), tr('종합 점수', 'Overall score'), tr('점수가 높은 분야', 'Highest-scoring area')], months.map(month => [month.m, month.pillarText, month.score, `${month.best.name} ${month.best.score}`]))}
    <p>${tr('월별 표에는 한 가상 인물의 계산값을 표시했습니다. 위의 12띠 비교는 띠 공통 풀이이므로 두 표의 점수는 비교 조건이 다릅니다.', 'This table shows one fictional person’s calculation. The twelve-sign comparison above uses sign-wide inputs, so it answers a different question.')}</p></section>`;
}

export function zodiacBirthEvidence(y, cohorts, data, years) {
  const [first, second] = years;
  const id = 'tti-birth-year-months';
  const firstMonths = data.cohorts[first].months;
  const secondMonths = data.cohorts[second].months;
  const namedYear = year => tr(`${year}년생`, `Born in ${year}`);
  const ipchun = solarTerms(first).find(term => term.name === '입춘');
  const [h, m] = ipchun.time.split(':').map(Number);
  const edge = Date.UTC(first, ipchun.date.m - 1, ipchun.date.d, h, m);
  const examples = [-10, 10].map(delta => {
    const clock = new Date(edge + delta * 60000);
    const input = { y: clock.getUTCFullYear(), m: clock.getUTCMonth() + 1, d: clock.getUTCDate(), time: clock.toISOString().slice(11, 16), gender: 'M', calendar: 'solar' };
    const pillar = buildChart(input).pillars.year;
    const animal = animalName(pillar.b);
    return [birthDate(input), `${pillarLabel(pillar)} · ${tr(`${animal}띠`, animal)}`];
  });
  const cohort = cohorts.find(entry => entry.birthYear === first);
  return `<section class="prose box-sec" aria-labelledby="${id}">
    <h2 id="${id}">${tr(`${first}년생과 ${second}년생, ${y}년 열두 달 비교`, `Compare all twelve months of ${y} for ${first} and ${second} births`)}</h2>
    <p>${tr(`${first}년생의 간지는 ${cohort.pillarText}입니다. 두 출생 연도의 달별 점수를 나란히 보면 띠가 같아도 연생 보정만큼 점수가 달라질 수 있음을 확인할 수 있습니다.`, `The ${first} cohort uses the ${cohort.pillarText} year pillar. Comparing the two cohorts shows how a birth-year adjustment can change scores within one sign.`)}</p>
    ${scoreTable(id, [tr('월', 'Month'), namedYear(first), namedYear(second)], firstMonths.map((month, i) => [month.m, month.score, secondMonths[i].score]))}
    <h3>${tr(`${first}년 2월 초에 태어났다면`, `If you were born in early February ${first}`)}</h3>
    <p>${tr(`같은 양력 날짜라도 한국 시각 ${ipchun.time} 전후로 년주와 띠가 달라집니다. 아래는 포춘 원국 계산으로 입춘 시각 전후를 비교한 예입니다.`, `The year pillar and sign can change on the same date around ${ipchun.time} in Korea. These examples use Fortune’s natal-chart calculation on either side of Ipchun.`)}</p>
    ${factTable(examples, tr('입춘 전후 가상 출생 시각', 'Fictional birth times around Ipchun'))}
    <p><a href="/manseryeok/">${tr('생년월일시로 내 년주와 띠 확인', 'Check my year pillar and sign from my birth details')}</a></p></section>`;
}
