import { base, cases, monthCases, passages, perspective } from '../content/reading-editions.js';
import { groupOf } from '../engine/core.js';
import { peakTasks } from '../content/book-peak.js';
import { annualGuidance } from './annual-guidance.js';
import { readingVoice } from './reading-voice.js';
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
export function publishedReading({ key, score, evidence, practice }, period = 'today') {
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
  // 전용 해설은 위에서 한 벌로 유지한다. 일반 일간은 이미 근거와 이력을
  // 대조한 상황·조언을 사용한다. 보조 근거도 요지와 상세 설명을 모두 남긴다.
  if (practice) {
    const points = paragraphs.map(text => text.split(/(?<=[.!?])\s+/));
    // 분야 점수가 같아도 첫째 근거의 전망과 그에 따른 상황은 다르다.
    const [primary, ...rest] = points;
    const direct = practice.outlook && /(?:니다|습니다|됩니다|입니다|집니다)\.$/.test(practice.outlook)
      && !/입니까|[?]|함께 먹|메뉴|끼니|가상 인물/.test(practice.outlook);
    const outlook = direct ? practice.outlook : primary?.length > 1 ? primary[0] : headline;
    const body = primary?.length > 1 ? primary.slice(1) : primary ?? [];
    // 일간의 실제 일진과 반대 근거, 월운·연운과의 관계를 앞에 둔다.
    // 같은 주제에 속한다는 이유로 서로 다른 사주의 근거를 한 문구로 뭉치지 않는다.
    const reason = practice.basis ? readingVoice(practice.basis)
      : [...body, ...rest.map(([lead])=>lead)].join(' ') || perspective[key][level];
    const detail = (practice.basis ? (direct ? points.flat() : [...body,...rest.flat()]) : rest.flatMap(([, ...tail])=>tail)).join(' ');
    return {
      headline:outlook, reason, scene: readingVoice(practice.scene), action: readingVoice(practice.action),
      why: [notes.join(' · '), detail].filter(Boolean).join(' '),
    };
  }
  const reason = paragraphs.shift() || perspective[key][level];
  const scene = paragraphs.join(' ');
  const action = active.length ? perspective[key][level] : '';
  const why = notes.length ? notes.join(' · ') : '';
  return { headline, reason, scene, action, why };
}

// 유료판의 분야별 최고월과 그 견본. 일정을 나누는 일은 인접한 두 달이 모두
// 60점 이상이고 차이가 5점 이내일 때만 고른다. 원국이 동률이면 월의 십신으로 좁힌다.
export function peakAssignment(key,month,{scores,natal,tg,main,counter}) {
  const peak=Math.max(...scores), i=month-1;
  if (peak<60 || scores[i]!==peak || scores.indexOf(peak)!==i) return null;
  // 분야의 실제 가감, 월지와 원국이 함께 잡힌 쪽을 우선한다.
  const weights=natal.map((n,j)=> n<=0 ? 0 : n/Math.max(...natal)
    + Number(groupOf(tg)===j)*.5
    + Number(groupOf(main?.[0])===j)
    + (counter && groupOf(counter[0])===j ? .75 : 0));
  const axis=weights.indexOf(Math.max(...weights));
  if (weights.lastIndexOf(weights[axis])!==axis) return null;
  const near=j=>scores[j]>=60 && peak-scores[j]<=5;
  let start=i,end=i;
  while (near(start-1)) start--;
  while (near(end+1)) end++;
  const spread=end>start;
  const task=peakTasks[key]?.[Number(spread)][axis];
  if (!task) return null;
  const period=spread ? (start+1)+'~'+(end+1)+'월은 '+Math.min(...scores.slice(start,end+1))+'점 이상' : month+'월 '+peak+'점';
  return {task,axis,start:start+1,end:end+1,period};

}

export function monthPassage(key, score, factors, month, basis, used, compare, window) {
  const evidence = factors.filter(Boolean).map(([id,value]) => ({id,value}));
  const signature = [key, score>=60 ? 'up' : bandOf(score), evidence.map(({id,value})=>id+(value>0?'+':'-')).join(',')].join('|');
  const edition = monthCases[signature];
  if (edition && !used?.has(edition)) {
    used?.add(edition);
    return [month + '월은 ' + edition[0], basis, ...edition.slice(1)].filter(Boolean).join(' ');
  }
  const assignment=window && peakAssignment(key,month,window);
  if (assignment && !used.has(assignment.task)) {
    used.add(assignment.task);
    return [assignment.period+' · '+assignment.task,basis].filter(Boolean).join(' ');
  }
  const matched = compare?.();
  if (matched) {
    const {peer, reading, action} = matched;
    return [month+'월은 '+peer.name+'('+peer.score+'점)까지 함께 보면 '+reading, basis, action].filter(Boolean).join(' ');
  }
  const [main,counter,support] = factors;
  const action = annualGuidance(key,score,{main,counter,support},used);
  const headline = periodHeadline(key,levels.indexOf(bandOf(score)),'month');
  return [month + '월은 ' + headline, basis, action].filter(Boolean).join(' ');
}

/** Daily scores belong to this field, not to the combined calendar score. */
export function calendarMonthReading(scores,{conclusion,reason,action},from = 0) {
  const high = Math.max(...scores), low = Math.min(...scores);
  const at = value => scores.flatMap((s,i)=>s===value?[i+1+'일']:[]).join('·');
  const dates = high===low ? '이달에는 날짜별 점수가 모두 '+high+'점으로 같습니다.'
    : '이달에는 '+at(high)+'에 '+high+'점으로 가장 높고, '+at(low)+'에 '+low+'점으로 가장 낮습니다.';
  // 최고·최저일은 한 달의 기록이고, 지난 날이면 남은 날 가운데 고를 날을 따로 알린다.
  const left = scores.slice(from), best = Math.max(...left);
  const rest = from && left.length>1 && high!==low && !left.includes(high)
    ? ' 남은 날 중에는 '+scores.flatMap((s,i)=>i>=from && s===best?[i+1+'일']:[]).join('·')+'이 '+best+'점으로 가장 높습니다.' : '';
  return {text:[conclusion,reason,readingVoice(action)].filter(Boolean).join(' '),dates:dates+rest};
}
