// 두 분야 중 하나만 압도적으로 좋은 달에 끌려가지 않도록 낮은 쪽을 우선한다.
// 동점이면 다른 점수가 높은 달, 그마저 같으면 먼저 오는 달을 표시한다.
export function pairedMonth(months, first, second, from = 1) {
  if (first === second || !Number.isInteger(from) || from < 1 || from > 12 || !Array.isArray(months) || months.length !== 12) return null;
  const choices = [];
  for (let i = from - 1; i < 12; i++) {
    const month = months[i];
    if (month?.m !== i + 1 || !Array.isArray(month.cats)) return null;
    const pair = [first, second].map(key => month.cats.find(cat => cat?.key === key));
    if (!pair.every(cat => Number.isFinite(cat?.score) && cat.score >= 0 && cat.score <= 100)) return null;
    const [a,b] = pair.map(cat => cat.score);
    choices.push({ m: month.m, pair, low: Math.min(a,b), high: Math.max(a,b) });
  }
  const peaks = [0,1].map(i => {
    const max = Math.max(...choices.map(row => row.pair[i].score));
    return choices.filter(row => row.pair[i].score === max).map(row => row.m);
  });
  choices.sort((a,b) => b.low - a.low || b.high - a.high || a.m - b.m);
  const best = choices[0];
  const tied = choices.slice(1).filter(row => row.low === best.low && row.high === best.high);
  return { month: best.m, pair: best.pair, peaks, tied: tied.map(row => row.m) };
}
