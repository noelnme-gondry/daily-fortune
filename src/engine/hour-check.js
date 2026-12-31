// 출생일의 실제 시각 구간을 비교한다. 자시가 양쪽에 걸치거나 도중에 절입하면 따로 센다.
import { birthTimeOptions } from '../domain/birth-time.js';
import { utcOffset } from './calendar.js';
import { analyze, birthPillars } from './chart.js';
import { BRANCH_STRENGTH_WEIGHT } from '../domain/chart-rules.js';
import { EL_K, josa } from './core.js';

const GROUPS = ['나와 같은 힘(비겁)', '표현하는 힘(식상)', '재물의 힘(재성)', '규칙과 책임(관성)', '배우고 받는 힘(인성)'];
const branchTotal = ['year', 'month', 'day'].reduce((n, pos) => n + BRANCH_STRENGTH_WEIGHT[pos], 0);
// 세 기둥이면 재는 글자가 적다. 네 기둥일 때의 크기로 늘려 같은 기준과 비교한다.
export const groupScale = c => c.pillars.hour ? 1 : (3 + branchTotal + BRANCH_STRENGTH_WEIGHT.hour) / (2 + branchTotal);

// 재물 자리의 판정. 평생 사주와 운세책이 함께 쓴다.
export function wealthKeys(c) {
  const [bi, sik, jae] = c.groupW.map(w => w * groupScale(c));
  // 시간을 모르면 시주에 재물 글자가 있을 수 있으므로 '없다'고 단정하지 않는다.
  return [jae < 0.3 ? (c.pillars.hour ? 'none' : 'weak') : jae < 1.2 ? 'weak' : jae < 2.6 ? 'balanced' : 'strong',
    ...(sik >= 1 && jae >= 1 ? ['sikjae'] : []), ...(bi >= 3 && jae < 1.2 ? ['gunjeop'] : []), ...(jae >= 2.6 && !c.strong ? ['jaeda'] : [])];
}

const WEALTH = { none: '드러나지 않음', weak: '적은 편', balanced: '알맞은 편', strong: '많은 편' };
const topGroup = groupW => groupW.indexOf(Math.max(...groupW));
const checked = new WeakMap();
export function hourCertainty(c) {
  if (c.pillars.hour) return null;
  if (checked.has(c)) return checked.get(c);
  const tally = { yong: new Map(), strength: new Map(), group: new Map(), wealth: new Map() };
  const add = (map, key) => map.set(key, (map.get(key) || 0) + 1);
  const { off } = utcOffset(c.birth);
  const count = pillars => {
    const a = analyze(pillars, c.gender);
    add(tally.yong, a.roles.yong); add(tally.strength, a.strengthLabel); add(tally.group, topGroup(a.groupW)); add(tally.wealth, wealthKeys(a)[0]);
  };
  for (const { start, end } of birthTimeOptions(off)) {
    const first = birthPillars(c.birth, off, start).pillars;
    count(first);
    // 같은 시진 안에서도 절입을 지나면 연주나 월주가 달라진다.
    const last = birthPillars(c.birth, off, end - 1).pillars;
    if (first.month.b !== last.month.b || first.year.b !== last.year.b) count(last);
  }
  const result = Object.fromEntries(Object.entries(tally).map(([key, map]) => {
    const options = [...map].sort((x, y) => y[1] - x[1]);
    return [key, { stable: options.length === 1, options }];
  }));
  checked.set(c, result);
  return result;
}

// 시간과 상관없이 같은 것과 시간에 따라 갈리는 것을 나누어 말한다.
export function hourNotes(c) {
  const sure = hourCertainty(c);
  if (!sure) return [];
  const spread = (options, name) => options.map(([key, n]) => `${name(key)} ${n}가지`).join(', ');
  const line = (label, { stable, options }, name) => stable ? `${josa(label, '은/는')} 태어난 시간과 상관없이 ${name(options[0][0])}입니다.`
    : `${josa(label, '은/는')} 시간에 따라 갈립니다. 시진과 절기 경계로 나눠 보면 ${spread(options, name)}입니다.`;
  return [line('힘이 되는 기운', sure.yong, el => EL_K[el]), line('사주의 힘', sure.strength, label => label),
    line('가장 두드러진 성향', sure.group, g => GROUPS[g]), line('재물의 자리', sure.wealth, key => WEALTH[key]),
    ...(Object.values(sure).every(x => x.stable) ? [] : ['기본 풀이는 시주를 뺀 추정입니다. 태어난 시간을 알게 되면 갈리는 항목을 다시 확인해 보세요.'])];
}
