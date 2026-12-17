// Only reframe an already calculated relationship. Keep the sign, named
// element, natal position and comparison period; never draw a new factor.
const openings=[
  [/내게 필요한 ([가-힣]+\([木火土金水]\)) 기운이 들어와 /, '$1 기운이 내게 힘을 보태 '],
  [/내게 버거운 ([가-힣]+\([木火土金水]\)) 기운이 들어와 /, '$1 기운이 내게 부담으로 작용해 '],
  [/귀인의 기운이 들어와 /, '귀인의 도움으로 '],
  [/정면으로 부딪히는 기운이 들어와 /, '두 기운이 정면으로 맞부딪혀 '],
  [/어른과 윗사람의 후원을 받/, '윗사람과 어른의 도움을 받'],
  [/이성의 관심을 많이 받/, '이성에게서 많은 관심을 받'],
  [/전문 분야를 깊이 파고들 힘이 생/, '한 분야를 깊게 연구할 힘이 생'],
  [/믿음직한 모습이 호감을 사/, '신뢰를 주는 태도가 호감을 사'],
  [/내 기운이 가라앉는 때라 /, '기운이 잦아드는 시기라 '],
  [/내 기운이 차오르는 때라 /, '기운이 오르는 시기라 '],
  [/들어온 기운이 내 사주의 (.{1,12}) 자리와 /, '내 사주의 $1 자리가 들어온 기운과 '],
];
export function repeatedOpening(line,seen) {
  for (const [pattern,replacement] of openings) {
    const hit=line.match(pattern);
    if (!hit || !seen(hit[0])) continue;
    return line.replace(pattern,replacement);
  }
  return line;
}
