// 유료 운세책의 계산 결과: 타고난 나(원국), 인생 흐름(대운), 내년 운세(세운·월운).
// 문장은 content/book-text.js, 화면은 server/bundle-book.js가 맡는다.
import { STEM_EL, BR_EL, BR_MAIN, tenGod, branchRels, stemHe, stemChung, pillarLabel } from './core.js';
import { CATS, year, yearOverview, yearMonths, yearDays, daeunScores } from './fortune.js';
import { coversYear, daeunThrough } from './chart.js';
import { wealthKeys } from './hour-check.js';
import { yearPillar } from './calendar.js';
import T from '../content/text.js';

const ROLE_ORDER = ['yong', 'hee', 'han', 'gu', 'gi'];
// 오행이 이 사주에서 맡는 역할: 용신·희신은 도움, 한신은 중립, 구신·기신은 부담
export function roleOf(c, el) { return ROLE_ORDER.find(r => c.roles[r] === el); }
export const roleTone = role => role === 'yong' || role === 'hee' ? 'good' : role === 'han' ? 'mid' : 'bad';
export const ROLE_KO = { yong: '용신', hee: '희신', han: '한신', gu: '구신', gi: '기신' };
const firstSentence = text => (text || '').split(/(?<=[.!?])\s+/)[0];

export function natalProfile(c) {
  const total = c.groupW.reduce((a, b) => a + b, 0) || 1;
  const share = c.groupW.map(w => w / total);
  const wealth = wealthKeys(c);
  const spouseStars = c.gender === 'M' ? ['정재', '편재'] : ['정관', '편관'];
  const spouseCount = spouseStars.reduce((n, t) => n + (c.tenGodCount[t] || 0), 0);
  const dayRels = c.positions.filter(p => p !== 'day').flatMap(p => branchRels(c.pillars.day.b, c.pillars[p].b).filter(r => ['합', '충', '형'].includes(r)).map(rel => ({ rel, pos: p })));
  const weakest = [0, 1, 2, 3, 4].sort((a, b) => c.weights[a] - c.weights[b])[0];
  const strongest = [0, 1, 2, 3, 4].sort((a, b) => c.weights[b] - c.weights[a])[0];
  return {
    dm: c.dm, strength: c.strengthLabel, structure: c.structure, roles: c.roles, share, wealth,
    spouse: { palace: tenGod(c.dm, BR_MAIN[c.pillars.day.b]), stars: spouseStars, count: spouseCount, rels: dayRels, dohwa: c.natalSS.some(([n]) => n === '도화살') },
    health: { weakest, strongest },
    counts: c.counts,
  };
}

// 대운 하나의 해석 재료: 앞 5년(천간)·뒤 5년(지지), 원국 자리와의 관계, 분야 점수, 그 안의 좋은 해와 조심할 해
export function cycleDetail(c, d, today) {
  const sc = daeunScores(c, d);
  const tgS = tenGod(c.dm, d.s), tgB = tenGod(c.dm, BR_MAIN[d.b]);
  const roleS = roleOf(c, STEM_EL[d.s]), roleB = roleOf(c, BR_EL[d.b]);
  const palace = c.positions.flatMap(pos => branchRels(d.b, c.pillars[pos].b).filter(r => ['합', '충', '형'].includes(r)).map(rel => ({ rel, pos })));
  const stemRel = stemHe(d.s, c.dm) ? '합' : stemChung(d.s, c.dm) ? '충' : null;
  const years = Array.from({ length: 10 }, (_, i) => d.startYear + i).map(y => {
    const annual = yearOverview(c, y);
    return { y, age:y - c.birth.y, score:annual.overall.score, cats:annual.cats };
  });
  const sorted = [...years].sort((a, b) => b.score - a.score || a.y - b.y);
  const cats = CATS.map((key, i) => ({ key, name: T.catName[key], score: sc.cats[i] }));
  return {
    ...d, pillarText: pillarLabel(d), endYear: d.startYear + 9, ageTo: d.age + 9,
    tgS, tgB, roleS, roleB, toneS: roleTone(roleS), toneB: roleTone(roleB),
    score: sc.overall, cats, best: [...cats].sort((a, b) => b.score - a.score)[0], worst: [...cats].sort((a, b) => a.score - b.score)[0],
    palace, stemRel, years, peak: sorted[0], dip: sorted.at(-1),
    current: coversYear(d, today.y), past: d.startYear + 9 < today.y,
  };
}

export function lifeCycles(c, today) {
  return daeunThrough(c, today.y).map(d => cycleDetail(c, d, today));
}

// 내년 운세: 한 해 점수와 분야별 첫 문장, 열두 달
export function yearBook(c, y, today) {
  const r = year(c, y);
  const yp = yearPillar(y);
  const tgS = tenGod(c.dm, yp.s), tgB = tenGod(c.dm, BR_MAIN[yp.b]);
  const palace = c.positions.flatMap(pos => branchRels(yp.b, c.pillars[pos].b).filter(rel => ['합', '충', '형'].includes(rel)).map(rel => ({ rel, pos })));
  const months = yearMonths(c, y, { areaReadings: true }).map(m => ({
    m: m.m, pillarText: m.pillarText, tgS: m.tgS, tgB: m.tgB, score: m.score,
    best: m.best, worst: m.worst, line: firstSentence(m.text),
    cats: m.cats.map(cat => ({ key: cat.key, name: cat.name, score: cat.score, line: firstSentence(cat.text), text: cat.text })),
    roleB: roleOf(c, BR_EL[m.pillar.b]),
  }));
  const days = yearDays(c, y);
  // 열두 달 점수는 보존하고, 권하는 달만 구매일이 속한 달부터 고른다.
  const from = today?.y === y ? today : { y, m: 1, d: 1 };
  const ranked = months.filter(m => m.m >= from.m).sort((a, b) => b.score - a.score || a.m - b.m);
  const ordered = list => list.map(m => m.m).sort((a, b) => a - b);
  const bestMonths = ordered(ranked.filter(m => m.score >= 60).slice(0, 3));
  const lowMonths = ordered(ranked.filter(m => m.score < 60).slice(-2));
  return {
    y, weak: !c.strong, pillar: yp, pillarText: r.pillarText, tgS, tgB, roleS: roleOf(c, STEM_EL[yp.s]), roleB: roleOf(c, BR_EL[yp.b]),
    overall: r.overall.score, headline: r.overall.headline, outlook: r.overall.outlook, daeun: r.daeun,
    cats: r.cats.map(cat => ({ key: cat.key, name: cat.name, score: cat.score, line: firstSentence(cat.text), text: cat.text })),
    palace, months, days, from, bestMonths, lowMonths,
  };
}
