import { tr } from '../i18n/runtime.js';
// 사주 원국 세우기: 년·월주는 절기 기준(UTC+8 라이브러리 시각으로 환산), 일·시주는 동경 127.5° 평균태양시 기준.
import {
  STEM_EL, BR_EL, BR_MAIN, HIDDEN, DOHWA, YEOKMA, HWAGAE, GWIIN, MUNCHANG, YANGIN, GWEGANG, BAEKHO,
  gz, pillarH, elRel, tenGod, stageOf, hongran, cheonhui,
} from './core.js';
import { Solar, lunarText, solarOfLunar, utcOffset } from './calendar.js';
import { resolveBirthTime, offsetNote } from '../domain/birth-time.js';
import { BIRTH_YEAR_MIN, BIRTH_YEAR_MAX } from '../domain/birth-input.js';
import { STRENGTH_BANDS, BALANCE_THRESHOLD, BRANCH_STRENGTH_WEIGHT, SEASON_BONUS } from '../domain/chart-rules.js';
import { chartBasis, chartGyeok, yongMethod } from './structure.js';

const PILLAR_KO = { year: '년주', month: '월주', day: '일주', hour: '시주' };

export class ChartInputError extends Error {}

// 입력 시각과 시간 미상 검사가 같은 표준시·절입·야자시 규칙을 쓴다.
export function birthPillars(birth, off, minute, hasTime = true) {
  const base = Date.UTC(birth.y, birth.m - 1, birth.d, 0, minute);
  const at = (shift) => {
    const t = new Date(base + shift * 60000);
    return Solar.fromYmdHms(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes(), 0);
  };
  const solA = hasTime ? at(480 - off) : at(0);
  const solB = hasTime ? at(510 - off) : at(0);
  const ecA = solA.getLunar().getEightChar(); ecA.setSect(1);
  const ecB = solB.getLunar().getEightChar(); ecB.setSect(1);
  const pillars = { year: gz(ecA.getYear()), month: gz(ecA.getMonth()), day: gz(ecB.getDay()), hour: hasTime ? gz(ecB.getTime()) : null };
  return { pillars, ecA };
}

export function buildChart(input) {
  let birth = { y: +input.y, m: +input.m, d: +input.d };
  if (input.calendar === 'lunar') {
    const s = solarOfLunar(birth.y, birth.m, birth.d, input.leap);
    if (!s) throw new ChartInputError(tr('존재하지 않는 음력 날짜입니다.', 'This lunar date does not exist.'));
    birth = s;
  }
  if (!(birth.y >= BIRTH_YEAR_MIN && birth.y <= BIRTH_YEAR_MAX)) throw new ChartInputError(tr('1900~2050년 사이의 날짜만 계산할 수 있습니다.', 'Only dates from 1900 through 2050 can be calculated.'));
  const { off, dst } = utcOffset(birth);
  // 시진만 고른 경우: 그 날짜의 시계 기준 시진 구간 가운데 시각으로 바꿔 정확한 시각과 같은 보정을 거친다.
  const branchMode = input.timeBranch != null && input.timeBranch !== '';
  const selected = branchMode ? resolveBirthTime(input.timeBranch, off) : null;
  if (branchMode && !selected) throw new ChartInputError(tr('태어난 시진을 선택해 주세요.', 'Select your birth time interval.'));
  const time = selected ? selected.time : input.time;
  const hasTime = typeof time === 'string' && /^\d{1,2}:\d{2}$/.test(time);
  const [hh, mi] = hasTime ? time.split(':').map(Number) : [12, 0];
  const { pillars, ecA } = birthPillars(birth, off, hh * 60 + mi, hasTime);
  const gender = input.gender === 'F' ? 'F' : 'M';
  const a = analyze(pillars, gender);
  // 대운은 시작 연도로 전환한다. 표시 나이는 시작 연도 - 출생 연도이며 생일 기준 만 나이가 아니다.
  const yun = ecA.getYun(gender === 'M' ? 1 : 0);
  const daeun = yun.getDaYun().slice(1, 10).map((d) => ({ startYear: d.getStartYear(), age: d.getStartYear() - birth.y, ...gz(d.getGanZhi()) }));

  return {
    ...a, input, birth, hasTime, dst: hasTime && dst, name: (input.name || '').trim(),
    timeLabel: !hasTime ? tr('시간 모름', 'Time unknown') : selected ? selected.label : time,
    lunarText: lunarText(birth, true), daeun,
    cycleBasis: { forward: yun.isForward(), years: yun.getStartYear(), months: yun.getStartMonth(), days: yun.getStartDay() },
  };
}

// 입력 폼용: 날짜(양력·음력)에 맞는 시계 기준 시진 구간. 날짜가 잘못되면 평소(UTC+9) 구간을 준다.
export function birthTimesFor(input) {
  let birth = { y: +input.y, m: +input.m, d: +input.d };
  if (input.calendar === 'lunar') birth = solarOfLunar(birth.y, birth.m, birth.d, input.leap) || birth;
  let off = 540;
  try { off = utcOffset(birth).off; } catch { /* 범위 밖 날짜 */ }
  return { off, note: offsetNote(off) };
}

// 네 기둥(또는 세 기둥)만으로 하는 분석. 날짜 라이브러리를 쓰지 않아 전체 사주 집계(랭킹)에도 쓴다.
export function analyze(pillars, gender = 'M') {
  const positions = ['year', 'month', 'day', 'hour'].filter((p) => pillars[p]);
  const dm = pillars.day.s;

  // 오행 개수(겉글자)·가중치(지장간)·십신 그룹 가중치·일간을 돕는 힘
  const counts = [0, 0, 0, 0, 0];
  const weights = [0, 0, 0, 0, 0];
  const groupW = [0, 0, 0, 0, 0];
  let sup = 0, tot = 0;
  for (const pos of positions) {
    const p = pillars[pos];
    counts[STEM_EL[p.s]]++; counts[BR_EL[p.b]]++;
    weights[STEM_EL[p.s]] += 1;
    if (pos !== 'day') {
      const g = elRel(STEM_EL[dm], STEM_EL[p.s]);
      groupW[g] += 1;
      if (g === 0 || g === 4) sup += 1;
      tot += 1;
    }
    const bw = BRANCH_STRENGTH_WEIGHT[pos];
    for (const [hs, days] of HIDDEN[p.b]) {
      const w = bw * days / 30;
      weights[STEM_EL[hs]] += days / 30;
      const g = elRel(STEM_EL[dm], STEM_EL[hs]);
      groupW[g] += w;
      if (g === 0 || g === 4) sup += w;
      tot += w;
    }
  }
  const ratio = sup / tot;
  // 경계값은 무작위 원국 300개 분포의 10·35·65·90 백분위
  const strengthLabel = STRENGTH_BANDS.findLast(band => ratio >= band.min).label;
  const strong = ratio >= BALANCE_THRESHOLD;

  // 억부(강약 조절) + 조후(계절 온도)로 오행 선호도 산출
  let favG;
  if (strong) {
    favG = [-1.4, 1, 1.1, 1, -1.1];
    if (groupW[4] > groupW[0]) { favG[2] += 0.9; favG[4] -= 0.5; } else if (groupW[3] > 0.6) favG[3] += 0.9; else favG[1] += 0.9;
  } else {
    favG = [1.1, -1, -1.1, -1.1, 1.3];
    const drains = [1, 2, 3].sort((a, b) => groupW[b] - groupW[a]);
    if (drains[0] === 2) favG[0] += 0.9; else favG[4] += 0.7;
    favG[drains[0]] -= 0.5;
  }
  // 원국 구조: 강약의 세 근거·격국·용신을 고른 방법(억부·통관·종격)
  const basis = chartBasis(pillars, positions);
  const gyeok = chartGyeok(pillars, positions);
  const method = yongMethod({ ratio, groupW, roots: basis.roots, strong });
  if (method.bonus) favG[method.bonus[0]] += method.bonus[1];
  const tilt = method.favG ? 1 : Math.min(1, Math.abs(ratio - BALANCE_THRESHOLD) / 0.15 + 0.35);
  favG = (method.favG || favG).map((v) => v * tilt);
  const fav = [0, 0, 0, 0, 0];
  favG.forEach((v, g) => { fav[(STEM_EL[dm] + g) % 5] = v; });
  const mb = pillars.month.b;
  let seasonalElement = null;
  // 조후: 겨울(해·자·축월)에 불이 거의 없으면 화, 여름(사·오·미월)에 물이 거의 없으면 수를 보탠다. 종격은 세력을 따르므로 제외한다.
  if (!method.favG && [11, 0, 1].includes(mb) && counts[1] <= 1) { fav[1] += SEASON_BONUS; seasonalElement = 1; }
  if (!method.favG && [5, 6, 7].includes(mb) && counts[4] <= 1) { fav[4] += SEASON_BONUS; seasonalElement = 4; }
  const order = [0, 1, 2, 3, 4].sort((a, b) => fav[b] - fav[a]);
  const roles = { yong: order[0], hee: order[1], han: order[2], gu: order[3], gi: order[4] };

  // 신살
  const yb = pillars.year.b, db = pillars.day.b;
  const ss = {
    dohwa: new Set([DOHWA[yb % 4], DOHWA[db % 4]]),
    yeokma: new Set([YEOKMA[yb % 4], YEOKMA[db % 4]]),
    hwagae: new Set([HWAGAE[yb % 4], HWAGAE[db % 4]]),
    gwiin: new Set(GWIIN[dm]),
    hongran: new Set([hongran(yb), cheonhui(yb)]),
    munchang: MUNCHANG[dm],
    yangin: YANGIN[dm],
  };
  const natalSS = [];
  for (const pos of positions) {
    const b = pillars[pos].b;
    if (pos !== 'year' && ss.dohwa.has(b)) natalSS.push(['도화살', pos]);
    if (pos !== 'year' && ss.yeokma.has(b)) natalSS.push(['역마살', pos]);
    if (pos !== 'year' && ss.hwagae.has(b)) natalSS.push(['화개살', pos]);
    if (ss.gwiin.has(b)) natalSS.push(['천을귀인', pos]);
    if (ss.munchang === b) natalSS.push(['문창귀인', pos]);
    if (ss.yangin === b) natalSS.push(['양인살', pos]);
  }
  if (GWEGANG.includes(pillarH(pillars.day))) natalSS.push(['괴강살', 'day']);
  if (BAEKHO.includes(pillarH(pillars.day))) natalSS.push(['백호살', 'day']);

  const cols = positions.map((pos) => {
    const p = pillars[pos];
    return {
      pos, label: PILLAR_KO[pos], s: p.s, b: p.b,
      tgS: pos === 'day' ? '일간' : tenGod(dm, p.s),
      tgB: tenGod(dm, BR_MAIN[p.b]),
      hidden: HIDDEN[p.b].map(([h]) => h),
      stage: stageOf(dm, p.b),
    };
  });
  const tenGodCount = {};
  for (const c of cols) {
    if (c.pos !== 'day') tenGodCount[c.tgS] = (tenGodCount[c.tgS] || 0) + 1;
    tenGodCount[c.tgB] = (tenGodCount[c.tgB] || 0) + 1;
  }
  const key = `${positions.map((p) => pillarH(pillars[p])).join('')}|${gender}`;
  return {
    key, gender, pillars, positions, dm, cols, counts, weights, groupW, ratio, strengthLabel, strong,
    fav, roles, ss, natalSS, tenGodCount,
    analysisBasis: { support: sup, total: tot, seasonalElement },
    structure: { basis, gyeok, method: method.method, follow: method.follow, between: method.between, bridge: method.bridge, seasonalElement },
  };
}

// 만세력의 기본 아홉 구간이 지난 경우에도 같은 순행·역행을 이어 간다.
// 점수 보정 표본과 0~89세 이야기에서 사용하는 원본 목록은 변경하지 않는다.
export function daeunThrough(c, year) {
  const last = c.daeun.at(-1);
  if (!last || year < last.startYear + 10 || !Number.isInteger(year) || year > 9999 ||
      typeof c.cycleBasis?.forward !== 'boolean') return c.daeun;
  const cycles = [...c.daeun];
  const step = c.cycleBasis.forward ? 1 : -1;
  for (let startYear = last.startYear + 10; startYear <= year; startYear += 10) {
    const previous = cycles.at(-1);
    cycles.push({ startYear, age: previous.age + 10,
      s: (previous.s + step + 10) % 10, b: (previous.b + step + 12) % 12 });
  }
  return cycles;
}

export const coversYear = (cycle, year) => cycle.startYear <= year && year < cycle.startYear + 10;
export function daeunAt(c, y) {
  return daeunThrough(c, y).find(d => coversYear(d, y)) ?? null;
}
