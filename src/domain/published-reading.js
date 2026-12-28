import { base, cases, monthCases, passages, perspective } from '../content/reading-editions.js';
import { bandOf } from './score-band.js';
import { factorTheme } from './reading.js';

const levels = ['low', 'mid', 'good', 'high'];
const periodHeadline = (key, level, period) => base[key][level].replaceAll('날입니다', ({month:'달입니다',week:'주입니다',year:'해입니다'})[period] || '날입니다');

export const publishedWeekHeadlines = Object.keys(base).flatMap(key =>
  levels.map((band, level) => ({ key, band, title: periodHeadline(key, level, 'week') })));
const origins = { day: '', previousDay: '전날의 ', month: '이달의 ', year: '올해의 ' };
const dates = { tomorrow: { 오늘: '내일', 내일: '모레', 어제: '오늘' },
  dated: { 오늘: '그날', 내일: '다음 날', 어제: '전날' } };

export function passageFor(key, id, positive) {
  const theme = ['오행', '운성'].includes(id) ? 'pace' : factorTheme(id);
  return passages[key]?.[theme]?.[positive ? 0 : 1];
}

// The factors and their ordering are selected by the engine. No identity, clock
// or impression history participates in the editorial choice.
export function publishedReading({ key, score, evidence }, period = 'today') {
  if (!Object.hasOwn(base, key) || !Number.isFinite(score) || score < 0 || score > 100 || !Array.isArray(evidence))
    throw new TypeError('운세 입력을 확인할 수 없습니다.');
  const band = bandOf(score), level = levels.indexOf(band);
  const active = evidence.filter(({value}) => value !== 0);
  const factors = active.map(({id, value, source = 'day'}) => {
    if (!id || !Number.isFinite(value) || !Object.hasOwn(origins, source)) throw new TypeError('해석 근거를 확인할 수 없습니다.');
    return (source === 'day' ? '' : source + ':') + id + (value > 0 ? '+' : '-');
  });
  const signature = [key, band, factors.join(',')].join('|');
  const datesFor = dates[period];
  const atDate = text => datesFor ? text.replace(/오늘|내일|어제/g, word => datesFor[word]) : text;
  const prepared = !['month','year','week'].includes(period) && cases[signature];
  if (prepared) {
    const [headline, reason, scene, action, why] = prepared.map(atDate);
    return { headline, reason, scene, action, why };
  }
  const paragraphs = [];
  const notes = [];
  for (const {id, value, source = 'day'} of active) {
    const paragraph = passageFor(key, id, value > 0);
    if (!paragraph) throw new TypeError('지원하지 않는 운세 근거 ' + id);
    if (!paragraphs.includes(paragraph)) paragraphs.push(paragraph);
    notes.push(origins[source] + id + (value > 0 ? '의 도움' : '의 부담'));
  }
  const headline = periodHeadline(key, level, period);
  const reason = paragraphs.shift() || perspective[key][level];
  const scene = paragraphs.join(' ');
  const action = active.length ? perspective[key][level] : '';
  const why = notes.length ? notes.join(' · ') : '';
  return { headline, reason, scene, action, why };
}

export function monthPassage(key, score, factors, month, basis) {
  const evidence = factors.filter(Boolean).map(([id,value]) => ({id,value}));
  const signature = [key, score, evidence.map(({id,value})=>id+(value>0?'+':'-')).join(',')].join('|');
  const edition = monthCases[signature];
  if (edition) return [month + '월은 ' + edition[0], basis, ...edition.slice(1)].filter(Boolean).join(' ');
  const { headline, reason, scene, action } = publishedReading({key,score,evidence}, 'month');
  return [month + '월은 ' + headline, basis, reason, basis ? '' : scene, action].filter(Boolean).join(' ');
}

/** Daily scores belong to this field, not to the combined calendar score. */
export function calendarMonthReading(key, {score, main, counter, support, scores}) {
  const evidence = [main, counter, support].filter(Boolean).map(([id,value])=>({id,value,source:'month'}));
  const {headline,reason,scene,action} = publishedReading({key,score,evidence}, 'month');
  const high = Math.max(...scores), low = Math.min(...scores);
  const at = value => scores.flatMap((s,i)=>s===value?[i+1+'일']:[]).join('·');
  const dates = high===low ? '이달에는 날짜별 점수가 모두 '+high+'점으로 같습니다.'
    : '이달에는 '+at(high)+'에 '+high+'점으로 가장 높고, '+at(low)+'에 '+low+'점으로 가장 낮습니다.';
  const positive = evidence.filter(x=>x.value>0).map(x=>x.id).join('·');
  const negative = evidence.filter(x=>x.value<0).map(x=>x.id).join('·');
  const basis = positive && negative ? positive+'의 기운이 힘을 보태지만 '+negative+'의 부담도 함께 따릅니다.'
    : positive ? positive+'의 기운이 힘을 보탭니다.' : negative ? negative+'의 영향으로 부담을 느끼기 쉽습니다.' : '';
  return [headline, basis, reason, scene, action, dates].filter(Boolean).join(' ');
}
