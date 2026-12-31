// 분야·기간별 원점수의 평균과 표준편차를 재서 src/engine/calibration.js를 만든다.
// 사용: node scripts/gen-calibration.mjs [--check]
// 표본은 고정된 난수로 만든 가상 사주다. 실제 이용자의 정보는 쓰지 않는다.
import { writeFileSync } from 'node:fs';
import { buildChart } from '../src/engine/chart.js';
import { CATS, scoresOf, periodCombs } from '../src/engine/fortune.js';
import { calibration } from '../src/engine/calibration.js';

export function sampleCharts(count, seed = 20270101) {
  let state = seed;
  const pick = n => { state = state * 48271 % 2147483647; return state % n; };
  return Array.from({ length: count }, (_, i) => buildChart({
    y: 1950 + pick(65), m: 1 + pick(12), d: 1 + pick(28), calendar: 'solar', gender: i % 2 ? 'M' : 'F',
    time: String(pick(24)).padStart(2, '0') + ':' + String(pick(60)).padStart(2, '0'),
  }));
}

const measure = values => {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  return [mean, Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length)];
};

export function calibrate(charts) {
  const raws = {};
  for (const c of charts) for (const [kind, combs] of Object.entries(periodCombs(c))) {
    (raws[kind] ??= CATS.map(() => []));
    for (const comb of combs) scoresOf(comb, kind).raws.forEach((raw, i) => raws[kind][i].push(raw));
  }
  return Object.fromEntries(Object.entries(raws).map(([kind, rows]) => [kind,
    rows.map(row => { const [mean, sd] = measure(row); return [Number(mean.toFixed(3)), Number((sd * 2.9).toFixed(3))]; })]));
}

if (process.argv[1]?.endsWith('gen-calibration.mjs')) {
  const next = calibrate(sampleCharts(1200));
  const drift = Object.entries(next).flatMap(([kind, rows]) => rows.map((row, i) =>
    [kind + '/' + CATS[i], Math.abs(row[0] - calibration[kind][i][0]), Math.abs(row[1] - calibration[kind][i][1])]));
  if (process.argv.includes('--check')) {
    const off = drift.filter(([, mean, width]) => mean > 0.02 || width > 0.05);
    if (off.length) { console.error('점수 기준을 다시 만들어야 합니다', off); process.exit(1); }
    console.log('점수 기준 일치');
  } else {
    const rows = Object.entries(next).map(([kind, list]) => `  ${kind}: ${JSON.stringify(list).replaceAll(',', ', ')},`).join('\n');
    writeFileSync(new URL('../src/engine/calibration.js', import.meta.url),
      `// scripts/gen-calibration.mjs가 만든다. 직접 고치지 않는다.\n// 순서: ${CATS.join(', ')}. 값: [평균, 폭]. 분야마다 평균이 60점, 표준편차가 약 13점이 되게 맞춘다.\nexport const calibration = {\n${rows}\n};\n`);
    console.log('src/engine/calibration.js 작성');
  }
}
