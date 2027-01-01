import { spokenIn } from '../domain/edition-actions.js';
import { laterEdition } from '../domain/later-edition.js';
import { laterHtml } from '../domain/later-voice.js';
import { lifeStage } from '../domain/life-stage.js';
import { steadyEdition } from '../content/edition-steady.js';
import { isEdition } from '../content/editions.js';
import { bookBirthError, bookYearLabel, bundleYear } from '../domain/book-edition.js';
import { READINGS as readings } from '../content/tojeong-readings.js';
import { CATS, buildChart, year, yearMonths, lifetime, compat, todayKST, isoDate, josa } from '../engine/index.js';
import { calculateTojeong, TOJEONG_RANGE, TojeongInputError } from '../domain/tojeong.js';
import { yearView } from '../client/views.js';
import { birthDateError, lunarBirthOptions } from '../domain/birth-input.js';
import { resolveBirthTime } from '../domain/birth-time.js';
import { birthTimesFor } from '../engine/chart.js';
import { careerBook } from './career-book.js';
import { editionBook, editionSummary } from './edition-book.js';
import { careerMonths } from '../domain/career-score.js';
import { editionGod, editionMonths } from '../domain/editions.js';
import { LABEL } from '../content/career.js';
import { fortuneProduct, hasBook, bundleExtras } from '../domain/fortune-products.js';
import { bundleBook, bookExcerpt, previewChapter } from './bundle-book.js';
import { tojeongPlain } from '../domain/tojeong-plain.js';
import { tojeongPremium, lifetimePremium, compatibilityPremium, reportDocument } from './premium-report.js';
import { annualPassages, lifetimePassages, pairPassages, tojeongPassages, paidPassages } from './reading-passages.js';
import { withLanguage } from '../i18n/runtime.js';

export class PurchaseError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}
function person(raw, dateOnly, today) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new PurchaseError('출생 정보를 입력해 주세요.');
  const p = { name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 12) : '', calendar: raw.calendar, leap: raw.leap === true, y: raw.y, m: raw.m, d: raw.d };
  if (p.calendar === 'lunar' && raw.leap == null) {
    const options = lunarBirthOptions(p, today);
    p.leap = options.length === 1 ? options[0].leap : null;
  }
  if (!['solar', 'lunar'].includes(p.calendar) || (p.calendar === 'solar' && p.leap)) throw new PurchaseError('달력과 윤달 여부를 확인해 주세요.');
  const error = birthDateError(p, today);
  if (error) throw new PurchaseError(error);
  if (dateOnly) return p;
  if (!['M', 'F'].includes(raw.gender)) throw new PurchaseError('성별을 선택해 주세요.');
  p.gender = raw.gender;
  p.noTime = raw.noTime === true;
  p.timeMode = !p.noTime && raw.timeMode === 'branch' ? 'branch' : 'exact';
  p.time = null;
  if (!p.noTime && p.timeMode === 'exact') {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(raw.time || '')) throw new PurchaseError('태어난 시각을 확인해 주세요.');
    p.time = raw.time;
  } else if (!p.noTime) {
    const branch = resolveBirthTime(raw.timeBranch, birthTimesFor(p).off);
    if (!branch) throw new PurchaseError('태어난 시진을 확인해 주세요.');
    p.timeBranch = branch.value;
  }
  return p;
}
const engineInput = p => ({ ...p, time: p.noTime || p.timeMode === 'branch' ? null : p.time, ...(!p.noTime && p.timeMode === 'branch' ? { timeBranch: p.timeBranch } : { timeBranch: undefined }) });

// 결제 전 유효성 검사와 구매 이력 대조에는 원문 생성이 필요하지 않다.
export function normalizeReading(input, today) {
  const product = fortuneProduct(input?.productId);
  if (!product) throw new PurchaseError('상품을 다시 선택해 주세요.');
  if (input.privacyConsent !== true) throw new PurchaseError('출생 정보 처리에 동의해 주세요.');
  if (!Array.isArray(input.people) || input.people.length !== product.people) throw new PurchaseError('상품에 필요한 출생 정보를 모두 입력해 주세요.');
  const people = input.people.map(p => person(p, product.id === 'tojeong', today));
  const normalized = { productId: product.id, people, targetYear: null };
  if (hasBook(product.id)) {
    const error = bookBirthError(people[0]);
    if (error) throw new PurchaseError(error);
    Object.assign(normalized, bookYears(input, today));
  }
  if (isEdition(product.id) || bundleExtras(product.id).length) normalized.start = isoDate(today);
  if (['annual', 'tojeong'].includes(product.id)) normalized.targetYear = input.targetYear;
  return normalized;
}

export function bookYears(input, today) {
  const { targetYear, tojeongYear = targetYear } = input;
  if (targetYear !== bundleYear(today)) throw new PurchaseError('신년운세 연도가 바뀌었습니다. 상품 페이지를 새로 열어 주세요.', 409);
  if (![today.y, today.y + 1].includes(tojeongYear)) throw new PurchaseError('토정비결은 올해 또는 내년을 선택해 주세요.');
  if (tojeongYear < TOJEONG_RANGE.min || tojeongYear > TOJEONG_RANGE.max) throw new PurchaseError('해당 연도의 토정비결은 아직 지원하지 않습니다.');
  return { targetYear, tojeongYear };
}

function checkedTojeong(person, year) {
  try { return calculateTojeong(person, year); }
  catch (error) {
    if (error instanceof TojeongInputError) throw new PurchaseError(error.message);
    throw error;
  }
}

export function createFortuneReport(input, today = todayKST()) {
  return renderReading(normalizeReading(input, today), today, input.previewArea);
}

// 만 65세부터는 강화판도 이 나이의 생활로 바꾼다. 직장·금전·학업은 구직·납품·시험을 전제한 원고라 따로 쓴 풀이를 넣는다.
export function editionForAge(html, id, chart, today, tg) {
  if (lifeStage(chart.birth, today) !== 'later') return html;
  return ['health', 'social'].includes(id) ? laterHtml(html, tg, id) : laterEdition(html, id, chart.key, tg);
}

// earlier: 같은 사람이 이미 결제한 책의 원고. 나중에 만드는 책은 거기서 읽은 조언을 다시 싣지 않는다.
export function renderReading(normalized, today, area, previewOnly = false, earlier = []) {
  return withLanguage('ko', () => {
    const product = fortuneProduct(normalized.productId);
    const { people } = normalized;
    const extras = bundleExtras(product.id);
    if (extras.length) {
      const base = renderReading({ ...normalized, productId: 'bundle' }, today, area, previewOnly, earlier);
      if (previewOnly) return { ...base, product, normalized };
      const through = {};
      const reports = { ...base.reports };
      for (const id of extras) {
        const edition = renderReading({ productId: id, people, targetYear: null, start: normalized.start },
          today, undefined, false, [...earlier, ...Object.values(reports)]);
        reports[id] = edition.reports.book;
        through[id] = edition.through;
      }
      return { ...base, product, title: base.title + ' + ' + extras.map(id => fortuneProduct(id).name).join(' · '),
        normalized, through, reports };
    }
    if (isEdition(product.id)) {
      const chart = buildChart(engineInput(people[0]));
      const name = people[0].name || '나';
      if (product.id !== 'career') {
        const title = `${name}의 ${product.name}`;
        if (previewOnly) return { product, normalized, title, summary: editionSummary(product.id, editionMonths(product.id, chart, today, 1)[0], lifeStage(chart.birth, today)) };
        const { html, summary, through, tg } = editionBook(product.id, chart, people[0], today, spokenIn(earlier));
        const steady = steadyEdition(html, chart.strong);
        return { product, normalized, title, summary, through, reports: { book: editionForAge(steady, product.id, chart, today, tg) } };
      }
      const student = lifeStage(chart.birth, today) === 'student';
      const title = `${name}의 직장운 · ${student ? '진로와 활동' : '옮길까, 남을까'}`;
      const book = previewOnly ? null : careerBook(chart, people[0], today, spokenIn(earlier));
      const now = (book?.r.months ?? careerMonths(chart, today, 1))[0];
      const summary = `${now.term}부터 ${now.end.m}월 ${now.end.d}일까지는 ‘${LABEL[now.label].name}’이에요. ${student ? '새 활동' : '옮기기'} ${now.move}점, 인정받기 ${now.rise}점입니다.`;
      if (previewOnly) return { product, normalized, title, summary };
      const through = isoDate(book.r.months.at(-1).end);
      return { product, normalized, title, summary, through, reports: { book: editionForAge(steadyEdition(book.html, chart.strong), 'career', chart, today, editionGod(chart, now)) } };
    }
    if (hasBook(product.id)) {
      const { targetYear, tojeongYear } = normalized;
      const chart = buildChart(engineInput(people[0]));
      const previewArea = CATS.includes(area) ? area : undefined;
      const tj = checkedTojeong(people[0], tojeongYear);
      const book = previewOnly
        ? previewChapter(chart, targetYear, previewArea, people[0].name)
        : bundleBook({ previewArea, chart, person: people[0], today, targetYear, spoken: spokenIn(earlier),
          tojeong: tojeongPlain(tj, readings[tj.code]) });
      const peak = previewArea && book.peak;
      const areaPreview = peak && `${targetYear}년 ${peak.name}이 가장 높은 달은 ${[peak.m, ...peak.tied].join('월, ')}월(${peak.score}점)이에요. ${peak.tied.length ? peak.m + '월 풀이 · ' : ''}${peak.text}`;
      return { product, normalized, title: `${people[0].name || '나'}의 운세책 · ${bookYearLabel(targetYear,tojeongYear)}`, summary: book.summary,
        ...(peak ? { areaPreview, excerpt: bookExcerpt(book.excerpt) } : {}), ...(!previewOnly && { reports: { book: book.html } }) };
    }
    const { targetYear } = normalized;
    let title, summary, body, passages;
    if (product.id === 'tojeong') {
      if (![today.y, today.y + 1].includes(targetYear)) throw new PurchaseError('올해 또는 내년을 선택해 주세요.');
      const r = checkedTojeong(people[0], targetYear), reading = readings[r.code];
      title = `${people[0].name || '나'}의 ${targetYear}년 토정비결`;
      summary = reading.interpretation || reading.chongun.split(/(?<=[.!?])\s+/)[0];
      passages = tojeongPassages(r, reading);
      body = tojeongPremium(r, reading);
    } else {
      const charts = people.map(p => buildChart(engineInput(p)));
      if (product.id === 'annual') {
        if (targetYear !== today.y + 1) throw new PurchaseError('구매 가능한 연도가 바뀌었습니다. 최신 운세 목록을 확인해 주세요.', 409);
        const annual = year(charts[0], targetYear, 'this', { today });
        title = `${people[0].name || '나'}의 ${targetYear}년 신년운세`;
        summary = annual.overall.headline;
        const months = yearMonths(charts[0], targetYear, { areaReadings: true });
        passages = annualPassages(annual, months);
        body = yearView(annual, months, today, { detailed: true, offline: true });
      } else if (product.id === 'lifetime') {
        const r = lifetime(charts[0], today);
        title = `${people[0].name || '나'}의 평생 사주`;
        summary = r.dayMaster.summary;
        passages = lifetimePassages(r, today, charts[0]);
        body = lifetimePremium(r, charts[0], people[0], today);
      } else {
        const r = compat(charts[0], charts[1], today);
        title = `${josa(people[0].name || '나', '과/와')} ${people[1].name || '상대'}의 궁합`;
        summary = r.headline;
        if (previewOnly) return { product, normalized, title, summary };
        passages = pairPassages(r, ...charts);
        body = compatibilityPremium(r, charts[0], charts[1], people, today);
      }
    }
    const html = reportDocument(title, paidPassages(passages) + body, isoDate(today), product.id);
    return { product, normalized, title, summary, html, passages };
  });
}
