import { BR_K, STEM_K, josa, relKey, tenGod } from '../engine/core.js';
import { year } from '../engine/fortune.js';
import T from '../content/text.js';
import { readingSentences, TEN_GOD_PRACTICE } from '../domain/premium-reading.js';
import { esc } from '../site/util.js';

// 공개 예시와 구매 파일은 같은 문단을 사용한다. 이 모듈은 엔진 점수를 읽기만 한다.
const yearTitles = {
  love: '마음을 표현하기 편한 달과 서운함이 쌓이기 쉬운 달',
  money: '한 해의 돈 흐름이 달라지는 달',
  career: '일이 풀리는 시기와 부담이 커지는 시기',
  social: '사람을 만날 때 달라지는 분위기',
  move: '이동과 변화의 흐름',
  study: '공부와 문서에 힘이 실리는 달',
  health: '일정과 회복의 리듬',
};

export function annualPassages(annual, months) {
  return annual.cats.map(area => {
    const readings = months.map(month => month.cats.find(c => c.key === area.key));
    const scores = readings.map(c => c.score);
    const hi = Math.max(...scores), lo = Math.min(...scores);
    const peak = scores.indexOf(hi);
    const monthSection = (score, label) => {
      const tied = months.filter((_, i) => scores[i] === score);
      const index = scores.indexOf(score);
      const representative = tied.length > 1 ? `동점인 달 가운데 ${tied[0].m}월 풀이입니다. ` : '';
      return [`${tied.map(m => m.m + '월').join('·')} · ${score}점 (${label})`,
        representative + readings[index].text];
    };
    let sections;
    if (hi === lo) {
      sections = [['열두 달의 흐름', `열두 달 모두 ${hi}점입니다. 달을 고를 만한 점수 차이가 없어 연간 풀이를 함께 실었습니다.`, area.text]];
    } else {
      const before = months[peak - 1], after = months[peak + 1];
      const following = after ? (scores[peak + 1] === hi ? ` ${after.m}월에도 이 흐름이 이어집니다.` : ` ${after.m}월에는 ${scores[peak + 1]}점으로 내려옵니다.`) : '';
      const trend = before
        ? `${before.m}월 ${scores[peak - 1]}점에서 ${months[peak].m}월 ${hi}점까지 올라갑니다.`
        : `${months[peak].m}월은 ${hi}점으로 가장 높습니다.`;
      sections = [monthSection(hi, '가장 높은 달'), monthSection(lo, '가장 낮은 달'),
        [`${months[peak].m}월 전후의 흐름`, trend + following]];
    }
    return { id: 'annual-' + area.key, label: '신년운세 · ' + area.name, title: yearTitles[area.key],
      intro: `${annual.year}년 ${area.name}은 연간 ${area.score}점입니다. 같은 사람의 열두 달을 이 분야 안에서 비교했습니다.`,
      preview: hi === lo
        ? { heading: '열두 달의 흐름', text: readingSentences(area.text)[0] }
        : { heading: `${months[peak].m}월 · ${hi}점`, text: readingSentences(readings[peak].text).at(-1).replace(/^(또|다만|그래도) /, '') },
      sections };
  });
}

const contrasts = [
  [/손에 들어온 즉시 소비|쌓일 날이 없|얻는 대로 쌓임|얻는 대로 나가/, '들어오는 돈과 남는 돈', '재물이 들어온다는 말과 모인다는 말은 여기서 뜻이 갈립니다. 받을 돈이 있어도 이미 내기로 한 몫이 크면 남는 돈은 작지요. 이달에 받기로 한 금액에서 먼저 나갈 돈을 빼 보면 이 구절이 내 사정과 맞는지 알 수 있습니다.'],
  [/구설|시비|말조심/, '말이 전해지는 과정', '옛 글에서 구설이나 시비를 언급할 때는 누가 나를 해칠지 찾기보다 말이 어떻게 달리 전해질지를 살펴볼 만합니다. 여러 사람이 함께 정한 일이라면 각자 이해한 내용이 같은지 그 자리에서 확인해 보세요.'],
  [/귀인|도와주|도움을|사람이 도와/, '도움을 주고받는 자리', '도움이 등장하는 대목은 혼자 힘으로 밀어붙이는 장면과 다릅니다. 이미 조언을 건네준 사람이 있었다면 그중 어느 부분이 실제로 막힌 일을 풀어 주었는지 돌아보세요. 다음에 도움을 청할 때 부탁할 내용도 구체적이 됩니다.'],
  [/타향|출행|원행|먼 곳/, '장소를 바꾼다는 말', '옛 풀이에서 먼 곳은 지금 익숙한 생활권 바깥을 가리킵니다. 이 구절을 읽을 때에는 움직이라는 말인지, 길을 나설 때 조심하라는 말인지 문장의 끝까지 보세요. 같은 이동을 두고도 권하는 바가 달라집니다.'],
  [/공명|관록|공로|성취/, '일의 성과가 드러나는 때', '이 대목은 일을 하는 과정과 그 결과가 알려지는 때를 나눠 읽을 수 있습니다. 이미 마친 일이 있다면 무엇을 맡았고 어디까지 끝냈는지 상대에게 전해졌는지 살펴보세요.'],
  [/재물|재산|이익|손재/, '재물을 말하는 대목', '옛 글의 재물에는 이미 가진 몫과 앞으로 얻을 몫이 함께 등장합니다. 이 구절이 기회를 얻는 장면인지, 이미 가진 몫을 지키라는 당부인지 살펴보세요. 기대와 결과를 갈라 주는 부분입니다.'],
];
export function tojeongPassages(r, reading) {
  const seen = new Set();
  return [[1, 3], [4, 6], [7, 9], [10, 12]].map(([start, end]) => {
    const lines = [];
    for (let m = start; m <= end; m++) {
      const sentences = readingSentences(reading.months[m]);
      for (const [i, line] of sentences.entries()) {
        let quote = line;
        if (i && /^(만일 그러|만약 그러|그곳|그리하면|그러면|그런즉|이로 인해)/.test(line)) quote = sentences[i - 1] + ' ' + line;
        else if (line.length < 15 && sentences[i + 1]) quote += ' ' + sentences[i + 1];
        lines.push({ m, line, quote });
      }
    }
    let chosen = lines[0], title = '원문과 총운 함께 읽기', note = '한 달의 풀이 안에서도 처음의 비유와 마지막의 당부가 다른 경우가 있습니다. 첫 문장만 떼어 한 달 전체의 길흉으로 읽기보다 뒤에 붙는 조건을 함께 보세요.';
    for (const [pattern, heading, explanation] of [...contrasts].sort((a, b) => Number(seen.has(a[1])) - Number(seen.has(b[1])))) {
      const match = lines.find(v => pattern.test(v.line));
      if (match) { chosen = match; title = heading; note = explanation; seen.add(heading); break; }
    }
    const others = lines.filter(v => v.m !== chosen.m && v.line !== chosen.line);
    const companion = others.find(v => contrasts.find(([pattern]) => pattern.test(v.line))?.[1] === title)
      || others.find(v => contrasts.some(([pattern]) => pattern.test(v.line))) || others[0];
    const sections = [['구절 풀이', note]];
    if (companion) {
      const otherTopic = contrasts.find(([pattern]) => pattern.test(companion.line))?.[1];
      const heading = `음력 ${companion.m}월과 함께 읽기`;
      const comparison = title === '들어오는 돈과 남는 돈' && /이익|재물/.test(companion.line)
        ? `${chosen.m}월 구절의 초점은 얼마가 남는가에 있습니다. ${companion.m}월에는 돈을 얻을 여건을 어떻게 묘사하는지 읽어 보세요.`
        : otherTopic && otherTopic !== title ? `${chosen.m}월에서 짚은 대목은 ‘${title}’이고, ${companion.m}월에 눈여겨볼 대목은 ‘${otherTopic}’입니다.` : '';
      sections.push([heading, `“${companion.quote}”`, ...(comparison ? [comparison] : [])]);
    }
    if (start === 1) sections.push(['한 해의 총운', reading.interpretation || readingSentences(reading.chongun)[0]]);
    return { id: 'tojeong-' + start, label: '토정비결', title: `음력 ${chosen.m}월 · ${title}`,
      intro: `${r.targetYear}년 ${r.code}괘에서 고른 음력 ${chosen.m}월 대목입니다. “${chosen.quote}”`, sections };
  });
}

export function lifetimePassages(r, today, chart) {
  const current = r.daeun.find(cycle => cycle.current);
  const next = r.daeun.find(cycle => cycle.startYear > today.y);
  const cycleSection = cycle => [`${cycle.startYear}년부터 · ${cycle.pillarText}`, `이 대운에서 지지의 십신은 ${cycle.tgB}입니다. ${josa(cycle.tgB, '은/는')} ‘${T.tgMeaning[cycle.tgB]}’으로 풀이합니다. 이 시기의 주제는 ‘${cycle.keyword}’이고, 분야별로는 ${josa(cycle.best, '이/가')} 두드러집니다.`, TEN_GOD_PRACTICE[cycle.tgB]];
  const sections = [current, next].filter(Boolean).map(cycleSection);
  if (!sections.length) sections.push(['일간의 성향', r.dayMaster.summary]);
  const years = [today.y, today.y + 1, today.y + 2].map(y => year(chart, y));
  const workAndMoney = years.map(yr => {
    const work = yr.cats.find(c => c.key === 'career');
    const money = yr.cats.find(c => c.key === 'money');
    return [`${yr.year}년 · 직장운 ${work.score}점 / 금전운 ${money.score}점`, `일 · ${work.text}`, `돈 · ${money.text}`];
  });
  return [{ id: 'lifetime-cycle', label: '평생 사주', title: current && next ? `지금의 ‘${current.keyword}’, 다음 대운의 ‘${next.keyword}’` : '내 사주에서 읽는 대운의 흐름',
    intro: current ? `${today.y}년은 ${current.startYear}년에 시작한 ${current.pillarText} 대운에 속합니다. 대운은 십 년에 걸친 배경이어서 해가 한 번 바뀌었다고 주제도 곧바로 바뀌지는 않습니다.` : `${today.y}년은 계산된 대운 구간 밖에 있습니다. 타고난 성향은 일간 ${r.dayMaster.title}에서 읽습니다.`, sections },
    { id: 'lifetime-nature', label: '평생 사주', title: `${r.dayMaster.title}의 강점이 드러나는 방식`, intro: r.dayMaster.summary,
      sections: [['강점과 주의할 점', `이 일간에서 강점으로 읽는 면은 ${r.dayMaster.strengths.join('·')}입니다. 반면 ${r.dayMaster.weaknesses.join('·')}도 함께 짚습니다.`], ['균형을 살피는 기준', r.strength.text, r.career.note]] },
    { id: 'lifetime-years', label: '평생 사주', title: '앞으로 세 해, 일과 돈의 흐름',
      intro: '일이 잘 풀리는 시기와 그 일이 수입으로 이어지는 시기는 다를 수 있습니다. 앞으로 세 해에 맡는 일과 손에 남을 돈을 같은 해끼리 짝지어 보세요. 어느 해에 두 흐름이 함께 가고, 어느 해에 엇갈리는지 살필 수 있습니다.',
      sections: workAndMoney }];
}

const pairNotes = {
  personality: ['결정을 서두르는 쪽과 시간을 두는 쪽', '같이 정할 일이 생기면 각자 언제까지 답이 필요한지 먼저 말해 보세요. 곧바로 나오는 대답과 오래 생각한 대답은 속도가 다를 뿐, 어느 쪽이 더 성의 있는지는 그것만으로 알 수 없습니다.'],
  love: ['마음이 전해지는 방식', '내가 애정을 표현한 순간과 상대가 사랑받는다고 느낀 순간을 하나씩 떠올려 보세요. 둘이 서로 다른 일을 기억한다면 표현이 부족했다기보다 마음이 닿는 방식이 달랐을 수 있습니다.'],
  talk: ['말이 통한다고 느끼는 순간', '같은 대화를 나눈 뒤 각자가 무엇을 부탁했다고 생각하는지 이야기해 보세요. 한쪽은 고민을 나누려 했고 다른 쪽은 답을 찾으려 했다면, 다음번에는 듣고 싶은 것부터 말해도 좋습니다.'],
  money: ['함께 쓰는 돈의 기준', '둘이 함께 결정할 금액과 각자 편하게 쓸 금액을 나눠 보세요. 절약이나 소비를 좋아하는 정도보다 어떤 지출을 미리 의논해야 한다고 생각하는지에서 차이가 드러날 수 있습니다.'],
  family: ['일상을 나누는 방법', '함께하는 일 중 한 사람이 먼저 알아차려야만 시작되는 것이 있는지 살펴보세요. 맡은 일을 절반씩 나눠도 챙기고 기억하는 몫은 한 사람에게 남아 있을 수 있습니다.'],
};
const pairTopics = {
  talk: '이야기를 나눌', love: '마음을 표현할', money: '돈을 함께 쓸',
  family: '일상을 나눌', personality: '평소의 속도를 맞출',
};
const relationMeaning = {
  합: '두 글자가 서로 짝을 이루는 합입니다. 표현을 주고받는 데 힘이 덜 든다고 읽습니다.',
  삼합: '두 글자가 같은 삼합 무리에 속합니다. 관심사가 맞으면 이야기를 함께 발전시키기 쉬운 조합으로 읽습니다.',
  같음: '같은 글자를 지녀 익숙한 반응이 겹칩니다. 비슷한 점이 편안함이 될 수도 있고 둘 다 먼저 움직이지 않는 이유가 될 수도 있습니다.',
  없음: '이 자리에는 뚜렷한 합이나 충이 없습니다. 이 두 글자만으로 친밀함이나 갈등을 앞서 판단하기 어렵습니다.',
  충: '두 글자가 정면으로 마주 서는 충입니다. 같은 일을 두고 먼저 바꾸고 싶은 것부터 다를 수 있습니다.',
  원진: '원진은 악의 없이 건넨 표현에도 서운함이 남기 쉬운 관계로 읽습니다. 어떤 뜻으로 한 말인지와 어떻게 들렸는지를 나눠 볼 만합니다.',
  형: '형은 각자 옳다고 여기는 기준이 부딪히는 관계로 읽습니다. 두 사람에게 익숙한 방식이 어디서 갈리는지 살펴보세요.',
  해: '해는 의도와 달리 말이나 행동이 상대의 흐름을 방해할 수 있는 관계로 읽습니다.',
  파: '파는 이미 맞췄다고 여긴 약속에 작은 어긋남이 생기기 쉬운 관계로 읽습니다.',
};
function branchReading(a, b, pillar, label, key) {
  return `${label}에 놓인 글자는 차례로 ${josa(BR_K[a.pillars[pillar].b], '과/와')} ${BR_K[b.pillars[pillar].b]}입니다. ${relationMeaning[key]}`;
}

export function pairPassages(r, a, b) {
  const ranked = [...r.cats].sort((a, b) => b.score - a.score);
  const high = ranked[0], low = ranked.at(-1);
  const namesAt = score => ranked.filter(c => c.score === score).map(c => c.name).join('·');
  const perspective = (from, to, name) => {
    const god = tenGod(from.dm, to.dm);
    return `${name}의 일간 ${STEM_K[from.dm]}에서 상대의 ${josa(STEM_K[to.dm], '을/를')} 보면 ‘${god}’입니다. 전통 풀이에서 이 이름은 ${josa(T.tgMeaning[god], '을/를')} 가리킵니다.`;
  };
  const shared = {
    personality: [perspective(a, b, r.nameA), perspective(b, a, r.nameB)],
    talk: [branchReading(a, b, 'month', '태어난 달의 지지', r.keys.month)],
    love: [branchReading(a, b, 'day', '태어난 날의 지지', r.keys.day)],
    money: r.complement,
    family: [branchReading(a, b, 'year', '태어난 해의 지지', r.keys.year),
      a.pillars.hour && b.pillars.hour ? branchReading(a, b, 'hour', '태어난 시각의 지지', relKey(a.pillars.hour.b, b.pillars.hour.b)) : '출생 시각을 모르는 사람이 있어 시간에 해당하는 두 글자는 비교에서 빠졌습니다.'],
  };
  const different = high.key === 'talk' && low.key === 'love'
    ? '다음에 언제 만날지는 쉽게 정해도, 그 만남을 얼마나 기다렸는지는 따로 말해야 전해질 수 있는 조합입니다.'
    : `두 사람이 ${pairTopics[high.key]} 때의 호흡이 ${pairTopics[low.key]} 때에도 그대로 이어질지는 따로 살펴보세요.`;
  const comparison = { id: 'compatibility-overview', label: '두 사람 궁합 · 비교', title: '둘이 편한 부분과 조율할 부분',
    intro: high.score === low.score ? `다섯 분야 모두 ${high.score}점입니다. 분야 간 우열은 없지만, 각 점수에 쓰인 두 사람의 글자는 서로 다릅니다.`
      : `종합은 ${r.total}점입니다. ${namesAt(high.score)}(${high.score}점)에서 가장 높고 ${namesAt(low.score)}(${low.score}점)에서 가장 낮습니다.`,
    sections: high.score === low.score
      ? [['어디부터 읽을까요?', '결정을 같이 내릴 때의 차이가 궁금하면 성격을, 한 말을 서로 다르게 받아들인 적이 있다면 소통을 먼저 펼쳐 보세요.']]
      : [['둘이 함께 읽을 대목', different], ['나머지 분야의 위치', ranked.filter(area => area.score !== high.score && area.score !== low.score).map(area => `${area.name} ${area.score}점`).join(' · ') || '나머지 분야도 위의 두 점수 중 하나로 묶입니다. 같은 점수라도 아래에서 분야마다 다른 근거를 볼 수 있습니다.']] };
  const fields = ranked.map(area => {
    const [title, note] = pairNotes[area.key];
    return { id: 'compatibility-' + area.key, label: '두 사람 궁합 · ' + area.name, title,
      intro: `두 사람의 ${area.name} 궁합은 ${area.score}점입니다.`,
      sections: [['두 원국에서 읽은 근거', ...shared[area.key]], ['둘이 함께 읽을 때', note]] };
  });
  return [comparison, ...fields];
}

export function passageBody(passage) {
  const paragraph = text => '<p>' + esc(text) + '</p>';
  return paragraph(passage.intro) + passage.sections.map(([title, ...lines]) => '<h4>' + esc(title) + '</h4>' + lines.map(paragraph).join('')).join('');
}

export function paidPassages(passages) {
  return '<section class="reading-closeup"><h2>내 풀이를 자세히 읽기</h2>' + passages.map((p, index) => `<details class="reading-fold"${index === 0 ? ' open' : ''}><summary><strong>${esc(p.label)}</strong> · ${esc(p.title)}</summary><div class="reading-fold-body">${passageBody(p)}</div></details>`).join('') + '</section>';
}
