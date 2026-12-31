// 주간에는 같은 요일에 같이 처리하기 좋은 일과 따로 시간을 낼 일을 구분한다.
const weekConditions={
  career:['근무 일정이 정해지는 대로 남는 시간을 활용하기 좋습니다.','마감이 늦어질 수 있으니 퇴근 직후에는 다른 약속을 잡지 않는 편이 낫습니다.'],
  money:['필요한 비용까지 함께 의논하기 좋습니다.','준비한 금액을 넘는다면 취소 비용이 들기 전에 예약을 조정하는 편이 낫습니다.'],
  love:['가까운 사람과 함께할 시간도 내기 수월합니다.','중요한 이야기는 다른 일정 사이에 끼워 넣지 않는 편이 좋습니다.'],
  move:['평소 들르기 어려웠던 곳까지 다녀올 만합니다.','이동이 겹친다면 먼 곳의 볼일부터 다른 날로 옮기는 편이 낫습니다.'],
  health:['한동안 미룬 바깥일을 겸할 여력이 따릅니다.','중간에 쉬지 못하는 긴 일정은 피하는 편이 좋습니다.'],
  social:['서로 모르는 두 사람을 소개하기에도 좋은 날입니다.','여럿의 답을 기다리는 일은 각자 가능한 시간부터 받아 두면 수월합니다.'],
  study:['필요한 자료를 함께 검토하기 수월합니다.','확인할 서류가 많다면 검토를 마친 뒤로 약속을 잡는 편이 낫습니다.'],
};

import { bandOf } from './score-band.js';
import { myodVoice } from './myod-daily.js';

// 기존 행동 원고의 의미를 보존하고 주간 기준으로 시점과 어미만 바꾼다.
const endings = Object.entries({
  '잘 맞습니다':'잘 맞아', '좋겠습니다':'좋겠어', '따릅니다':'따라', '편안하겠습니다':'편안하겠어', '하지 마세요':'하지 마', '짜 보세요':'짜 봐', '손을 드세요': '손을 들어 봐', '챙겨 드세요': '챙겨 먹어',
  하세요: '해 봐', 내세요: '내 봐', 잡으세요: '잡아 봐', 알리세요: '알려 줘',
  주세요: '줘', 보세요: '봐', 두세요: '둬', 세우세요: '세워 봐', 내리세요: '내려 봐',
  마세요: '마', 챙기세요: '챙겨', 사세요: '사 봐', 지키세요: '지켜', 미루세요: '미뤄 봐',
  쓰세요: '써 봐', 가세요: '가 봐', 삼으세요: '삼아 봐', 다녀오세요: '다녀와 봐',
  움직이세요: '움직여 봐', 줄이세요: '줄여 봐', 앞당기세요: '앞당겨 봐',
  다니세요: '다녀', 고르세요: '골라 봐', 마시세요: '마셔', 내려놓으세요: '내려놔',
  넣으세요: '넣어 봐', 주무세요: '자 봐', 쉬세요: '쉬어', 나누세요: '나눠 봐',
  맡기세요: '맡겨 봐', 채우세요: '채워 봐', 아끼세요: '아껴', 만드세요: '만들어 봐',
  다지세요: '다져 봐', 괜찮습니다: '괜찮아', 일입니다: '일이야',
});

// Choose a preparation step if the dip comes first, or keep the
// demanding part away from a later dip. Do not turn a relative low
// into a warning when every day is favourable.
const pacing = {
  career:'작업 범위를 정해 두고', money:'이미 나갈 비용부터 확인하고',
  move:'동선부터 알아보고', love:'서로의 일정을 확인하고', social:'의견을 먼저 듣고',
  health:'쉴 틈을 남겨 두고', study:'막혔던 부분을 표시하고',
};
function advice(action, rhythm, cat, context) {
  if (!action) return '';
  if (action === '함께 일하는 사람에게 먼저 진행 상황을 공유하세요.') {
    const when = rhythm.kind !== 'steady' && rhythm.best.length === 1 ? rhythm.best[0].label + '요일엔' : '이번 주엔';
    if (!context) return when+' 동료에게 지금까지 해 놓은 일을 먼저 보여 줘.';
    if (context.continues) return '지난주에 이어 협업이 중요해. '+when+' 동료에게 지금까지 해 놓은 일을 먼저 보여 줘.';
    const follow = rhythm.kind==='falling'
      ? '한꺼번에 수정할 일이 쌓이기 전에 ' : '다음 단계도 같이 정할 수 있게 ';
    return follow+when+' 동료에게 지금까지 해 놓은 일을 먼저 보여 줘.';
  }
  const timed=context && rhythm.kind!=='steady';
  const week=timed ? action.replace('오늘의 할 일','우선 할 일').replace('오늘 배운','새로 배운')
    .replace(/오늘(?:은)? |지금 (?!관계)|이때 /g,'') :
    action.replaceAll('오늘은','이번 주엔').replaceAll('오늘','이번 주');
  const pair = endings.find(([suffix]) => week.endsWith(suffix + '.'));
  const line = pair ? week.slice(0, -pair[0].length - 1) + pair[1] + '.' : myodVoice(week);
  if (!context) return line;
  // A factor can peak on a different day from the overall score.
  // Never postpone a precaution to the best day of the week.
  if (context.manuscript?.scope && (cat==='health' || cat==='love')) {
    const day=context.peak;
    const negative=context.main[1]<0;
    const emphasis=negative ? '의 부담이 큰 ' : '의 도움이 큰 ';
    if (context.continues) return context.main[0]+(negative?'의 부담이':'의 도움이')+' 지난주에 이어지니 '+line;
    if (day && (negative || cat==='health' || day.split('·').every(t=>context.scores['월화수목금토일'.indexOf(t[0])]>=60))) {
      return context.main[0]+emphasis+day+'엔 '+line;
    }
    if (negative || rhythm.kind==='steady' || rhythm.high<60) return line;
    return names(rhythm.best)+'에 '+line;
  }
  if (context.continues) return context.main[0]+(context.main[1]>0?'의 도움이':'의 부담이')+' 지난주에 이어지니 '+line;
  if (rhythm.kind==='steady') {
    const main=context.main;
    const driver = main && context.peak;
    if (!driver) return line;
    if (main[1]<0 && /면[ ,]/.test(line)) return driver+'에 '+main[0]+'의 부담이 커져. '+line;
    return (main[1]>0 ? driver+'에 '+main[0]+' 기운을 살려 ' : driver+'에 '+main[0]+'의 부담을 덜려면 ')+line;
  }
  const {scores} = context;
  const peak=scores.indexOf(rhythm.high);
  const floor=scores.indexOf(rhythm.low);
  const label=i=>'월화수목금토일'[i]+'요일';
  const threshold=Math.max(60,rhythm.high-8);
  let start=peak,end=peak;
  while (start>0 && scores[start-1]>=threshold) start--;
  while (end<6 && scores[end+1]>=threshold) end++;
  const when = end>start ? label(start)+'부터 '+label(end)+'까지' : names(rhythm.best)+'에';
  const practice = line.replace(/^이번 주(?:엔)? /,'');
  const soft=names(rhythm.quiet);
  const driver=context.main;
  if (rhythm.best.length>1 && rhythm.high>=60) {
    const best=names(rhythm.best);
    const prep=rhythm.low<45 ? soft+'엔 '+pacing[cat]+', ' : '';
    return prep+best+' 중 일정에 맞는 날을 골라 '+practice;
  }
  // Keep the original trip and first choice. Offer a backup only for a
  // distinct high period or a strong travel day near the top score.
  if (cat==='move' && driver?.[0]==='역마' && driver[1]>0 &&
      context.score>=60 && rhythm.low>=45 && rhythm.high>=60) {
    const travel=scores.findIndex((_,i)=>label(i)===context.peak);
    const separate=i=>i<start || i>end;
    const close=travel>=0 && separate(travel) && scores[travel]>=threshold;
    const peaks=scores.flatMap((s,i)=>separate(i) && bandOf(s)==='high' &&
      scores.slice(Math.min(i,peak),Math.max(i,peak)).some(n=>bandOf(n)!=='high') ? [i] : []);
    const backup=close ? '역마 기운이 강한 '+label(travel) :
      peaks.length===1 ? label(peaks[0]) : '';
    if (backup) {
      const alternative=close ? travel : peaks[0];
      const first=Math.min(peak,alternative);
      const prepare=scores.flatMap((s,i)=>i<first && s===rhythm.low && s<60 ? [label(i)] : []);
      const prep=prepare.length ? prepare.join('·')+'엔 동선부터 알아봐. ' : '';
      if (context.manuscript?.condition || /면[ ,]/.test(practice)) return prep+label(peak)+'이 어렵다면 '+backup+'도 괜찮아. '+practice;
      return prep+label(peak)+'이 어렵다면 '+backup+'에 '+practice;
    }
  }
  if (context.peak && driver && driver[1]>0 && rhythm.high>=60 && !context.peak.split('·').includes(label(peak)) &&
      context.peak.split('·').every(day=>scores['월화수목금토일'.indexOf(day[0])]>=60 && scores['월화수목금토일'.indexOf(day[0])]>rhythm.low)) {
    const timing=driver[0]==='운성'?'활력이 높아지는':driver[0]+' 기운이 강한';
    return timing+' '+context.peak+'도 괜찮지만 점수가 가장 높은 '+label(peak)+'에 '+practice.replace('있다면','있을 때');
  }
  if (cat==='health' && practice.includes('병원에')) return practice;
  if (context.peak && driver && driver[1]<0 && context.peak!==soft && rhythm.low<60) {
    const what=driver[0]==='운성'?'기운이 약해질 때':driver[0]+'의 부담이 커질 때';
    return context.peak+'에 '+what+'를 생각해서 '+(practice.includes('미리') || /에는 |다면 |하면 /.test(practice)?'':'미리 ')+practice;
  }
  if (context.decision?.timing==='spike' && end===start && rhythm.low>=45) {
    return label(peak)+' 하루에만 흐름이 좋아지니 '+practice;
  }
  if (rhythm.low>=60) {
    const prep= floor<peak?'준비할 일은 '+soft+'에 챙기고, ':'여러 날에 나눠 할 수 있어도 ';
    if (end>start) return prep+label(peak)+'엔 '+practice;
    return soft+'도 괜찮지만 '+when+' '+practice;
  }
  if (cat==='health' && rhythm.low<45) {
    const care = rhythm.high>=60 ? '몸을 쓸 일은 '+label(peak)+'에 잡되, ' : '활동량을 늘리기보단 ';
    return care+soft+'엔 '+practice.replace('피곤하면 약속을 줄여 봐.','미리 약속을 줄여 쉴 시간을 남겨 둬.');
  }
  if (floor<start) return soft+'엔 '+pacing[cat]+', '+when+' '+practice;
  if (rhythm.quiet.length>1 || rhythm.best.length>1) return soft+'보다 '+label(peak)+'에 '+practice;
  if (rhythm.high>=60 && end>start && peak===start)
    return soft+'까지 기다리지 말고 '+when+' '+practice;
  if (rhythm.high>=60 && end>start) return soft+'까지 미루기보단 '+when+' 여유를 두고 '+practice;
  return soft+'까지 미루기보단 '+label(peak)+'에 '+practice;
}

const names = days => days.map(day => day.label + '요일').join('·');
function timing({ high, low, best, quiet, kind }, cat) {
  if (high === low) return `이번 주는 매일 ${high}점으로 같아.`;
  const trend = {
    rising: '금~일 평균이 월~수보다 높아.',
    falling: '월~수 평균이 금~일보다 높아.',
    mixed: '주초와 주말의 평균은 비슷해도 요일별로 차이가 있어.',
    steady: '요일별 점수 차이는 크지 않아.',
  };
  const top = names(best), bottom = names(quiet);
  if (cat === 'money' || cat === 'health') return `가장 낮은 날은 ${bottom}(${low}점), 가장 높은 날은 ${top}(${high}점)이야. ${trend[kind]}`;
  if (cat === 'love' || cat === 'social') return `${trend[kind]} 최고점은 ${top} ${high}점, 최저점은 ${bottom} ${low}점이야.`;
  return `${trend[kind]} ${top}은 ${high}점으로 가장 높고, ${bottom}은 ${low}점으로 가장 낮아.`;
}

const dayScores=(days,scores)=>days.split('·').map(day=>scores['월화수목금토일'.indexOf(day[0])]);

// The weekly band describes the whole period, not each individual day.
function outlook(conclusion, context, published) {
  const short = conclusion.replace(/한 주입니다\.$/,'한 주야.');
  if (!context || !short.endsWith('한 주야.')) return short;
  const {scores,shape:[good,low,spread],from=0}=context;
  const before=context.previous?.[0];
  const prior=before?.main,main=context.main;
  const same=main && prior && main[0]===prior[0] && main[1]*prior[1]>0;
  const change=before && good-before.shape[0];
  const shifted=same && change ? scores.flatMap((v,i)=>
    i>=from && (change>0 ? v>=60 && before.scores[i]<60 : v<60 && before.scores[i]>=60)
      ? ['월화수목금토일'[i]+'요일'] : []) : [];
  const when=shifted.length>3 ? shifted[0]+'과 '+shifted.at(-1)+'을 비롯해 여러 날에' : shifted.join('·')+'에';
  const transition=shifted.length ? when+(change>0?' 지난주와 달리 여유가 생겼고, ':' 지난주보다 여유가 줄었고, ') : '';
  const base=transition+short.slice(0,-2);
  const consecutive=limit=>scores.some((x,i)=>i>from && limit(x) && limit(scores[i-1]));
  if (spread<8) return short;
  // 이미 지난 요일은 권하거나 조심하라고 하지 않는다.
  const windows = test => {
    const limit=(x,i)=>i>=from && test(x);
    const sections=[];
    for (let i=0; i<scores.length;) {
      if (!limit(scores[i],i)) {i++;continue;}
      const open=i;
      while (i<scores.length && limit(scores[i],i)) i++;
      sections.push([open,i-1]);
    }
    if (!sections.length) return '';
    const longest=Math.max(...sections.map(([a,b])=>b-a));
    const candidates=sections.filter(([a,b])=>b-a===longest);
    if (candidates.length!==1) return '';
    const [a,b]=candidates[0], label=j=>'월화수목금토일'[j]+'요일';
    return a===b?label(a):label(a)+'부터 '+label(b)+'까지';
  };
  if (context.manuscript?.scope && ['love','health'].includes(context.decision.domain)) {
    const remaining = scores.slice(from);
    if (!remaining.length) return short;
    const minimum = Math.min(...remaining), maximum = Math.max(...remaining);
    const days=limit=>scores.flatMap((x,i)=>i>=from && limit(x)?['월화수목금토일'[i]+'요일']:[]);
    const quiet=days(x=>x<45);
    const open=days(x=>x>=60);
    if (quiet.length===1 && open.length && main[1]<0) {
      return base+'인데 '+quiet[0]+'엔 여유가 적고 '+days(x=>x===maximum).join('·')+'엔 한결 여유가 있어.';
    }
    if (quiet.length && quiet.length<=3) return base+'인데 '+quiet.join('·')+'엔 평소보다 여유를 둬.';
    if (main[1]<0 && context.peak) {
      const peak=context.peak.split('·');
      const overlap=peak.filter(t=>open.includes(t));
      if (overlap.length && minimum<60 && context.manuscript.scope==='space') {
        const rest=days(x=>x===minimum).join('·');
        return base+'인데 '+rest+'은 물론 흐름이 좋은 '+overlap.join('·')+'에도 마음이 지치면 쉬어 가.';
      }
      if (overlap.length) return base+'인데 '+overlap.join('·')+'은 전체 흐름이 좋아도 이 점은 조심해.';
    }
    if (main[1]>0 && open.length && open.length<=3) return base+'인데 '+open.join('·')+'에 특히 여유가 있어.';
    const top=days(x=>x===maximum).join('·');
    const bottom=days(x=>x===minimum).join('·');
    if (quiet.length>=4) return base+'라 '+bottom+'엔 특히 무리하지 않는 게 좋아.';
    if (main[1]<0 || !open.length) return base+'인데 '+bottom+'엔 한층 더 신경 써 봐.';
    const run=windows(x=>x>=60);
    if (run && run.includes('부터') && open.length<7) {
      return base+'라 '+run+' 여유가 이어지고 가장 좋은 날은 '+top+'이야.';
    }
    return base+'라 '+top+'에 가장 여유가 있어.';
  }
  if (low) {
    const dip=windows(x=>x<45);
    const recovery=windows(x=>x>=60);
    if (dip && recovery) return base+'인데 '+dip+(dip.includes('부터')?'는':'엔')+' 여유가 적고 '+recovery+(recovery.includes('부터')?'는':'엔')+' 한결 여유가 있어.';
    if (dip) return base+'인데 '+dip+(dip.includes('부터')?'는':'만큼은')+' 부담이 커질 수 있어.';
    return from ? short : base+'인데 부담이 커지는 날이 띄엄띄엄 있어.';
  }
  if (good===7) {
    const strong=windows(x=>x>=75);
    if (strong && scores.some(x=>x<75)) return base+'라 '+strong+(strong.includes('부터')?' 특히 흐름이 좋아.':'에 특히 힘이 실려.');
    if (published) {
      const peak=windows(x=>x===Math.max(...scores));
      if (peak) return base+'라 다른 날도 무난하지만 '+peak+(peak.includes('부터')?'가':'이')+' 가장 수월합니다.';
    }
    return base+'라 하루를 놓쳐도 다른 날을 고를 여유가 있어.';
  }
  if (from && good && good<7 && !scores.slice(from).some(x=>x>=60)) return short;
  if (good===1 && published) return base+'인데 여유가 생기는 날은 '+windows(x=>x>=60)+' 하루입니다.';
  if (good===1) return base+'인데 흐름이 분명하게 좋아지는 건 하루뿐이야.';
  if (good>1) {
    const open=windows(x=>x>=60);
    if (open && consecutive(x=>x>=60)) {
      const goal=context.intent?.id;
      const plan=goal==='credit' ? '성과가 드러난 과정을 짚어 보기 좋아.' :
        context.main?.[0]==='귀인' && context.decision.domain==='career' ?
        '도움이 필요한 부분을 물어보고 답을 듣기 좋아.' : '';
      const strong=windows(x=>x>=75);
      if (!plan && strong && !strong.includes('부터')) {
        return base+'인데 '+open+' 여유가 이어지고 특히 '+strong+'에 힘이 실려.';
      }
      return base+'인데 '+open+' '+(plan||'여유 있는 날이 이어져.');
    }
    return base+(consecutive(x=>x>=60)?'라 여유 있는 날이 이틀 이상 이어지는 구간이 있어.':'인데 여유 있는 날이 하루씩 띄엄띄엄 있어.');
  }
  return short;
}

// 남은 요일 가운데 가장 높은 날과 낮은 날. 한 주의 최고·최저 기록은 그대로 둔다.
function remaining(rhythm,context) {
  const from=context?.from ?? 0;
  if (!from) return rhythm;
  const left=context.scores.map((score,i)=>({score,label:'월화수목금토일'[i]})).slice(from);
  const high=Math.max(...left.map(d=>d.score)), low=Math.min(...left.map(d=>d.score));
  return {...rhythm,kind:'steady',high,low,best:left.filter(d=>d.score===high),quiet:left.filter(d=>d.score===low)};
}
export function myodWeekText({ conclusion, reason, action, context }, whole, cat, published = false) {
  const rhythm=remaining(whole,context);
  const basis = reason
    ? reason.split(/(?<=[.!?])\s+/).map(myodVoice).join(' ')
    : '이번 주 점수를 한 가지 기운만으로 설명하긴 어려워.';
  // 과거 주간 형식에서만 기존 어미로 통일한다. 공개 원고는 publishedReading이 담당한다.
  if (context?.manuscript?.via==='purpose') action=myodVoice(action);
  let practice=action;
  if (context?.manuscript?.via!=='purpose') practice=advice(action,rhythm,cat,context);
  else if (context.main) {
    const {main,peak,shape,intent}=context;
    const supported=main[1]>0;
    const high=names(rhythm.best);
    if (intent.id==='expansion' && shape[0]>=5 && rhythm.best.length===1) {
      practice=high+'엔 동료와 새로 맡을 일의 범위와 필요한 인력을 의논해 봐.';
    } else if (peak && !supported) {
      practice=main[0]+'의 부담이 큰 '+peak+'엔 '+action;
    } else if (peak && peak!==high && supported && dayScores(peak,context.scores).every(n=>n>=60)) {
      practice=peak+'에 '+main[0]+'의 도움을 살려 '+action;
    } else if (supported && rhythm.high>=60 && rhythm.best.length<=2) {
      practice=high+'엔 '+action;
    } else if (!supported && rhythm.quiet.length<=2 && rhythm.low<45) {
      practice=names(rhythm.quiet)+'엔 특히 '+action;
    }
  }
  if (context) context.renderedAction=practice;
  let interpretation=basis;
  if (!reason && context && rhythm.high!==rhythm.low) {
    const [good,low]=context.shape;
    const range=good && low ? '힘이 실리는 날과 쉬어 갈 날이 섞여 있어' :
      good ? names(rhythm.best)+'에 힘이 가장 많이 실려' :
      low ? names(rhythm.quiet)+'에 여유를 두는 편이 좋아' : '매일 흐름이 무난해';
    interpretation='이번 주 점수를 한 가지 기운만으로 설명하긴 어려워서 일별 흐름을 보면, '+range+'.';
  }
  const opening = outlook(conclusion,context,published);
  if (published) {
    const {high,low,best,quiet} = whole;
    const dates = high===low ? '이번 주는 매일 '+high+'점으로 같습니다.'
      : '가장 높은 날은 '+names(best)+'('+high+'점), 가장 낮은 날은 '+names(quiet)+'('+low+'점)입니다.';
    const pair=context?.pair;
    if (pair) {
      const {peer,i,later}=pair;
      const when='월화수목금토일'[i]+'요일';
      const turn=later==null ? '' : ' · '+'월화수목금토일'[later]+'요일에는 두 분야 모두 60점 이상';
      // 한 주의 기록은 동점까지 그대로 적고, 최고일이 이미 지났으면 남은 날 가운데 고른 날을 따로 적는다.
      const contrast='최저 '+names(quiet)+' '+low+'점 · 최고 '+names(best)+' '+high+'점'
        +(context.scores[i]===high ? '' : ' · 남은 날 중 '+when+' '+context.scores[i]+'점');
      const timing=when+' '+peer.name+' '+peer.score+'점 · '+weekConditions[peer.key][Number(pair.pressure)];
      return {text:[opening,reason || interpretation,timing,practice].filter(Boolean).join(' '),dates:contrast+turn};
    }
    // 최고·최저가 한 번씩이면 실제 순서로 읽는다. 동점이면 요일을 모두 보인다.
    const order='월화수목금토일';
    const first=order.indexOf(best[0].label)<order.indexOf(quiet[0].label);
    const top=names(best)+'('+high+'점)', bottom=names(quiet)+'('+low+'점)';
    const comparison=best.length!==1 || quiet.length!==1 ? dates :
      first ? top+'에 가장 높고 '+bottom+'에 가장 낮습니다.' : bottom+'에 가장 낮고 '+top+'에 가장 높습니다.';
    // 최고·최저 요일은 점수 줄로 따로 보여 주고, 본문에는 할 일에 필요한 요일만 남긴다.
    return {text:[opening,reason || interpretation,practice].filter(Boolean).join(' '),dates:comparison};
  }
  return [opening, interpretation, timing(rhythm,cat), practice].filter(Boolean).join(' ');
}
