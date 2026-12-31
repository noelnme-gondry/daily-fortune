// 원국 구조 판단: 강약의 세 근거(득령·득지·득세), 계절 왕쇠, 격국, 용신을 고른 방법.
// 강약 비율(ratio)과 십신 그룹 가중치(groupW)는 chart.js의 analyze에서 계산한 값을 받는다.
import { STEM_EL, BR_EL, BR_MAIN, HIDDEN, elRel, tenGod } from './core.js';

// 십신 그룹: 0 비겁 · 1 식상 · 2 재성 · 3 관성 · 4 인성
export const GROUP_KO = ['비겁', '식상', '재성', '관성', '인성'];
const supports = g => g === 0 || g === 4;
// 일간 오행과 월지 오행의 관계로 본 계절 왕쇠
const SEASON = ['왕', '휴', '수', '사', '상'];

export function chartBasis(pillars, positions) {
  const dm = pillars.day.s, dmEl = STEM_EL[dm];
  const groupOfStem = s => elRel(dmEl, STEM_EL[s]);
  const monthMain = BR_MAIN[pillars.month.b], dayMain = BR_MAIN[pillars.day.b];
  const deukryeong = supports(groupOfStem(monthMain));
  const deukji = supports(groupOfStem(dayMain));
  // 득세: 일간·월지·일지를 뺀 나머지 글자(연간·연지·월간·시간·시지)의 도움
  const others = [];
  for (const pos of positions) {
    if (pos !== 'day') others.push(pillars[pos].s);
    if (pos !== 'day' && pos !== 'month') others.push(BR_MAIN[pillars[pos].b]);
  }
  const helping = others.filter(s => supports(groupOfStem(s))).length;
  // 각 자리에 실제로 놓인 십신 그룹. 나머지 글자는 가장 많은 그룹을 쓰고, 같으면 null이다.
  const tally = [0, 0, 0, 0, 0];
  for (const s of others) tally[groupOfStem(s)]++;
  const most = Math.max(...tally);
  const at = { month: groupOfStem(monthMain), day: groupOfStem(dayMain), others: tally.filter(n => n === most).length === 1 ? tally.indexOf(most) : null };
  const deukse = helping * 2 > others.length;
  // 통근: 지지 속(지장간)에 일간과 같은 오행이 있는 자리
  const roots = positions.filter(pos => HIDDEN[pillars[pos].b].some(([h]) => STEM_EL[h] === dmEl));
  const season = SEASON[elRel(dmEl, BR_EL[pillars.month.b])];
  return { deukryeong, deukji, deukse, at, helping, others: others.length, roots, season };
}

// 격국: 월지 지장간 중 천간에 드러난(투간) 글자를 정기→중기→여기 순으로 고르고, 없으면 정기로 정한다.
export function chartGyeok(pillars, positions) {
  const dm = pillars.day.s;
  const hidden = HIDDEN[pillars.month.b].map(([h]) => h).reverse();
  const stems = positions.filter(pos => pos !== 'day').map(pos => pillars[pos].s);
  const revealed = hidden.find(h => stems.includes(h));
  const stem = revealed ?? hidden[0];
  const tg = tenGod(dm, stem);
  const name = tg === '비견' ? '건록격' : tg === '겁재' ? (dm % 2 === 0 ? '양인격' : '월겁격') : tg === '편관' ? '칠살격' : `${tg}격`;
  return { name, tg, stem, revealed: revealed !== undefined };
}

// 서로 극하는 두 그룹 사이를 이어 주는 그룹 (통관): 극하는 쪽이 생하고, 극받는 쪽을 생하는 그룹
const BRIDGE = { '0-2': 1, '1-3': 2, '2-4': 3, '3-0': 4, '4-1': 0 };

// 용신을 고르는 방법을 판정한다. 결과는 그룹별 선호 가중치(favG, 비겁·식상·재성·관성·인성 순)의 보정값이다.
// 기본은 억부(강하면 덜어내고 약하면 돕기). 극단적인 원국은 종격, 두 세력이 맞서면 통관을 더한다.
export function yongMethod({ ratio, groupW, roots, strong }) {
  const total = groupW.reduce((a, b) => a + b, 0) || 1;
  const share = groupW.map(w => w / total);
  const dominant = [1, 2, 3].sort((a, b) => groupW[b] - groupW[a])[0];
  // 종격: 일간이 뿌리 없이 고립되어 한 세력을 따르는 경우 / 일간 세력이 압도적인 경우
  if (ratio < 0.1 && roots.length === 0) {
    const favG = [-1.2, -0.4, -0.4, -0.4, -1];
    favG[dominant] = 1.4;
    favG[(dominant + 4) % 5] += 0.6; // 따르는 세력을 생해 주는 그룹
    return { method: '종격', follow: dominant, favG };
  }
  if (ratio > 0.82 && share[3] < 0.05) return { method: '종왕격', follow: 0, favG: [1, 0.6, -0.6, -1.4, 1.1] };
  // 통관: 서로 극하는 두 세력이 모두 크고 팽팽한데 둘을 잇는 그룹이 거의 없을 때, 그 그룹을 희신급으로 올린다.
  for (const [key, bridge] of Object.entries(BRIDGE)) {
    const [a, b] = key.split('-').map(Number);
    // 약한 원국은 돕는 그룹(비겁·인성)만, 강한 원국은 덜어내는 그룹(식상·재성·관성)만 다리로 쓴다.
    if (strong ? supports(bridge) : !supports(bridge)) continue;
    if (share[a] >= 0.25 && share[b] >= 0.25 && Math.min(groupW[a], groupW[b]) / Math.max(groupW[a], groupW[b]) >= 0.75 && share[bridge] < 0.06) {
      return { method: '통관', between: [a, b], bridge, bonus: [bridge, 0.6] };
    }
  }
  return { method: strong ? '억부-설기' : '억부-생조' };
}
