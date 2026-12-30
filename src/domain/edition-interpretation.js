import { findings } from '../content/edition-findings.js';
import { origin, theme } from './edition-evidence.js';

// 원고는 합니다체로 작성한다. 두 장면이 같은 방향인지 엇갈리는지를 한 문장으로 잇는다.
const stems = {
  '됩니다':'되', '습니다':'', '집니다':'지', '립니다':'리', '입니다':'이',
  '듭니다':'들', '납니다':'나', '옵니다':'오', '엽니다':'열', '깁니다':'기',
};
function connect(text, opposed) {
  const stem = stems[text.slice(-3)];
  if (stem === undefined) return text+'. ';
  return text.slice(0,-3) + stem + (opposed ? '지만 ' : '고 ');
}

const tag = f => '장면/'+theme(f.key)+'/'+Math.sign(f.value);

// 질문 안에서만 비교한다. 사소한 기여를 근거로 끌어오거나 같은 주제를 두 번 쓰지 않는다.
export function interpret(id, chart, first, factors, used, scenes = findings[id]) {
  if (!first || used.has(tag(first))) return null;
  const strong = factors.filter(f => theme(f.key)!==theme(first.key) && !used.has(tag(f))
    && Math.abs(f.value)*3 >= Math.abs(factors[0].value));
  const contrary = strong.find(f => f.value*first.value < 0);
  const second = contrary ?? strong[0];
  const scene = f => scenes[theme(f.key)][Number(f.value<0)];
  const labels = [first,second].filter(Boolean);
  const basis = labels.map(f => origin(chart,f)+(f.value>0?' 도움':' 부담')).join(' · ');
  const reason = second ? connect(scene(first),Boolean(contrary))+scene(second) : scene(first);
  return { basis, reason:reason+'.', keys:labels.map(tag), contrary, second };
}
