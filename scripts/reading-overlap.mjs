import pairs from './reading-equivalents.json' with { type: 'json' };

const clean = s => s.normalize('NFKC').replace(/[\p{P}\s]/gu, '');
const vetted = new Map(pairs.flatMap((row, i) => row.map(s => [clean(s), 'intent-' + i])));

// Keep actor, direction and negation. Only collapse known equivalent clauses.
export function meaning(s) {
  const base = s.replace(/^(또 |다만 |그래도 )/, '')
    .replace(/^(들어온 기운이 내 사주의 |이날의 기운이 내 |내 사주를 보면 이날의 기운이 )/, '관계 ')
    .replace(/^(?:함께 들어온 )?([가-힣]+\([가-힣 ]+\))(?:의 기운이 들어와 | 기운이 깃들어 |의 영향으로 | 기운이 작용해 | 기운이 들어오는 만큼 | 때문에 | 덕분에 )/, '$1 ')
    .replace(/때가 있습니다\.$/, '때입니다.');
  return vetted.get(clean(s)) ?? clean(base).replace(/\d+/g, '#');
}

// A sentence may contain several distinct claims. Shared fragments
// are review signals, not proof that two predictions have identical intent.
function fragments(line) {
  const body = line.replace(/^[^,.]*세 가지를 견주면 (?:도움이 더 큰 편이라|부담이 더 큰 편이라|도움과 부담이 균형을 이루는 가운데) /,'')
    .replace(/^(전날|이달|올해)의 (도움|부담)은 [^,]*?(?:작지만 |커서 )/,'')
    .replace(/^(또 |다만 |그래도 )/,'')
    .replace(/^.*?에 특히 |^(?:하순보다 초순에|초순보다 하순에) 더 자주 /,'');
  return body.split(/(?:지만|고|는데|도|서), /).map(t=>t
    .replace(/^(?:이달|올해|전날) 흐름까지 보면 /,'')
    .replace(/^(?:함께 들어온 )?[가-힣]+\([가-힣 ]+\)(의 기운이 들어와 | 기운이 깃들어 |의 영향으로 | 기운이 작용해 | 기운이 들어오는 만큼 | 때문에 | 덕분에 |의 기운으로 )/,'')
    .replace(/^(?:들어온 기운이 내 사주의 |이날의 기운이 내 |내 사주를 보면 이날의 기운이 )/,'관계 ')
    .replace(/[^가-힣]/g,'').slice(0,9)).filter(t=>t.length===9);
}
export function sharedFragment(current, prior) {
  const past = new Set(prior.flatMap(t=>t.fragments));
  return current.some(t=>t.fragments.some(f=>past.has(f)));
}

// Require an actual token change, not just another exact match. Preserve
// negation, role and polarity. This catches weekday swaps inside a sentence.
export function calendarSkeleton(text) {
  return clean(text.replace(/[월화수목금토일]요일/g,'요일')
    .replace(/(?:초|중|하)순/g,'기간').replace(/\d+(?:[.~·-]\d+)*/g,'수'));
}
export function calendarOnly(current, prior) {
  const earlier=new Map();
  for (const s of prior) {
    if (!earlier.has(s.calendar)) earlier.set(s.calendar,new Set());
    earlier.get(s.calendar).add(s.exact);
  }
  return current.some(s=>{
    const set=earlier.get(s.calendar);
    return set && (set.size>1 || !set.has(s.exact));
  });
}
export function sentences(s) {
  return s.trim().split(/(?<=[.!?。！？])\s+/u).filter(Boolean)
    .map(t => ({ exact: clean(t), calendar: calendarSkeleton(t), intent: meaning(t), fragments:fragments(t), text: t }));
}

// A repeated sentence counts even if every other sentence has changed.
export function overlap(current, earlier) {
  const exact = new Set(earlier.map(t => t.exact));
  const intents = new Set(earlier.map(t => t.intent));
  return { exact: current.some(t => exact.has(t.exact)), intent: current.some(t => intents.has(t.intent)) };
}
