// 같은 점수라면 첫 달을 펼치되, 같은 점수의 달도 함께 표시한다.
export function bookPreview(months, area) {
  const rows = months.map(month => ({ m: month.m, ...month.cats.find(cat => cat.key === area) }));
  if (!rows.length || rows.some(row => !Number.isFinite(row.score) || !row.text)) return null;
  const best = rows.reduce((a, b) => a.score >= b.score ? a : b);
  const tied = rows.filter(row => row.score === best.score && row !== best).map(row => row.m);
  return { ...best, tied };
}

// 3부에서 원문이 실리는 두 분야. 나머지는 각 분야의 최고점인 첫 달에만 실린다.
export function featuredAreas(month) {
  const sorted = [...month.cats].sort((a, b) => b.score - a.score);
  return [sorted[0], sorted.at(-1)];
}

// 책과 미리보기에 같은 순서로 싣는다. 동점이면 처음 최고점에 도달한 달에만 별도 해설이 있다.
export function bookMonthAreas(month, peaks, past = false, expanded = []) {
  const [top, low] = featuredAreas(month);
  const current = peaks.filter(p => p.m === month.m);
  const fields = [top, low, ...current.filter(p => p.key !== top.key && p.key !== low.key)];
  if (past) return fields.filter(row => current.some(peak => peak.key === row.key));
  return fields.concat(month.cats.filter(cat => expanded.includes(cat.key) && cat.text && !fields.some(row => row.key === cat.key)));
}

export const firstSentence = text => text.split(/(?<=[.!?]) /)[0];
// 판매 중인 책의 미리보기 범위: 가장 높은 달은 전문, 나머지 달은 그 달의 이유를 말하는 한 문장까지.
// 첫 문장은 여러 달이 같은 경우가 많아 둘째 문장을 쓴다.
export const lockedLine = text => text.split(/(?<=[.!?]) /)[1] || firstSentence(text);


// 선택한 달과 최초 최고점을 비교한다. 이미 그 달이라면 다른 달 중 최저점을 제시한다.
export function comparisonMonths(rows, initial) {
  const peak = rows.reduce((a,b) => a.score >= b.score ? a : b);
  const selected = rows.find(row => row.m === initial) || peak;
  const other = selected !== peak ? peak : rows.filter(row => row !== peak).reduce((a,b) => a.score < b.score ? a : b);
  return [selected, other];
}

// 신규 발급판과 안내를 함께 전환한다. 검수할 분야를 지정하기 전에는 선별 해설을 유지한다.
export function expandedBookAreas(value = '') {
  const keys = ['career', 'money', 'love', 'move', 'health', 'social', 'study'];
  const requested = value.split(',').map(key => key.trim());
  return keys.filter(key => requested.includes(key));
}
