// 같은 점수라면 첫 달을 펼치되, 같은 점수의 달도 함께 표시한다.
export function bookPreview(months, area) {
  const rows = months.map(month => ({ m: month.m, ...month.cats.find(cat => cat.key === area) }));
  if (!rows.length || rows.some(row => !Number.isFinite(row.score) || !row.text)) return null;
  const best = rows.reduce((a, b) => a.score >= b.score ? a : b);
  const tied = rows.filter(row => row.score === best.score && row !== best).map(row => row.m);
  return { ...best, tied };
}
