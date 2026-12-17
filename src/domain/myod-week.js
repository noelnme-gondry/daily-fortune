import { bandOf } from './score-band.js';
import { myodVoice } from './myod-daily.js';

// 기존 행동 원고의 의미를 보존하고 주간 기준으로 시점과 어미만 바꾼다.
const endings = Object.entries({
  '손을 드세요': '손을 들어 봐', '챙겨 드세요': '챙겨 먹어',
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
  if (action === '함께 일하는 사람에게 먼저 진행 상황을 공유하세요.') {
    const when = rhythm.kind !== 'steady' && rhythm.best.length === 1 ? rhythm.best[0].label + '요일엔' : '이번 주엔';
    if (!context) return when+' 동료에게 지금까지 해 놓은 일을 먼저 보여 줘.';
    const follow = rhythm.best[0].label==='일' || rhythm.kind==='falling'
      ? '한꺼번에 수정할 일이 쌓이기 전에 ' : '다음 단계도 같이 정할 수 있게 ';
    return follow+when+' 동료에게 지금까지 해 놓은 일을 먼저 보여 줘.';
  }
  const week = action.replaceAll('오늘은', '이번 주엔').replaceAll('오늘', '이번 주');
  const pair = endings.find(([suffix]) => week.endsWith(suffix + '.'));
  const line = pair ? week.slice(0, -pair[0].length - 1) + pair[1] + '.' : myodVoice(week);
  if (!context) return line;
  if (rhythm.kind==='steady') {
    const main=context.main;
    const driver = main && context.peak;
    if (!driver) return line;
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
      return prep+label(peak)+'이 어렵다면 '+backup+'에 '+practice;
    }
  }
  if (context.peak && driver && driver[1]>0 && rhythm.high>=60 && context.peak!==label(peak) &&
      context.peak.split('·').every(day=>scores['월화수목금토일'.indexOf(day[0])]>=60)) {
    const timing=driver[0]==='운성'?'활력이 높아지는':driver[0]+' 기운이 강한';
    return timing+' '+context.peak+'도 괜찮고, 하루만 고른다면 '+label(peak)+'에 '+practice.replace('있다면','있을 때');
  }
  if (context.peak && driver && driver[1]<0 && context.peak!==soft && rhythm.low<60) {
    const what=driver[0]==='운성'?'기운이 약해질 때':driver[0]+'의 부담이 커질 때';
    return context.peak+'에 '+what+'를 생각해서 미리 '+practice;
  }
  if (rhythm.low>=60) {
    const prep= floor<peak?'미리 준비할 일이 있다면 '+soft+'에 챙기고, ':'여러 날에 나눠 할 수 있어도 ';
    if (end>start) return prep+label(peak)+'엔 '+practice;
    return soft+'도 괜찮지만 '+when+' '+practice;
  }
  if (cat==='health' && rhythm.low<45) {
    const care = rhythm.high>=60 ? '몸을 쓸 일은 '+label(peak)+'에 잡되, ' : '활동량을 늘리기보단 ';
    return care+soft+'엔 '+practice.replace('피곤하면 약속을 줄여 봐.','미리 약속을 줄여 쉴 시간을 남겨 둬.');
  }
  if (floor<start) return soft+'엔 '+pacing[cat]+', '+when+' '+practice;
  if (rhythm.quiet.length>1 || rhythm.best.length>1) return soft+'보다 '+label(peak)+'에 '+practice;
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

// The weekly band describes the whole period, not each individual day.
function outlook(conclusion, context) {
  const short = conclusion.replace(/한 주입니다\.$/,'한 주야.');
  if (!context || !short.endsWith('한 주야.')) return short;
  const {scores,shape:[good,low,spread]}=context;
  const base=short.slice(0,-2);
  const consecutive=limit=>scores.some((x,i)=>limit(x) && i>0 && limit(scores[i-1]));
  if (spread<8) return short;
  const windows = limit => {
    const sections=[];
    for (let i=0; i<scores.length;) {
      if (!limit(scores[i])) {i++;continue;}
      const from=i;
      while (i<scores.length && limit(scores[i])) i++;
      sections.push([from,i-1]);
    }
    const longest=Math.max(...sections.map(([a,b])=>b-a));
    const candidates=sections.filter(([a,b])=>b-a===longest);
    if (candidates.length!==1) return '';
    const [a,b]=candidates[0], label=j=>'월화수목금토일'[j]+'요일';
    return a===b?label(a):label(a)+'부터 '+label(b)+'까지';
  };
  if (low) {
    const dip=windows(x=>x<45);
    const recovery=windows(x=>x>=60);
    if (dip && recovery) return base+'인데 '+dip+(dip.includes('부터')?'는':'엔')+' 쉬어 가고 '+recovery+(recovery.includes('부터')?'는':'엔')+' 속도를 내도 좋아.';
    if (dip) return base+'인데 '+dip+(dip.includes('부터')?'는':'만큼은')+' 속도를 늦춰 봐.';
    return base+'라 중간중간 부담이 커질 때 쉬어 가는 게 좋아.';
  }
  if (good===7) {
    const strong=windows(x=>x>=75);
    if (strong && scores.some(x=>x<75)) return base+'라 '+strong+(strong.includes('부터')?' 특히 흐름이 좋아.':'에 특히 힘이 실려.');
    return base+'라 하루를 놓쳐도 다른 날을 고를 여유가 있어.';
  }
  if (good===1) return base+'인데 흐름이 분명하게 좋아지는 건 하루뿐이야.';
  if (good>1) {
    const open=windows(x=>x>=60);
    if (open && consecutive(x=>x>=60)) return base+'라 '+open+' 일정을 나눠 잡기 좋아.';
    return base+'인데 기회가 하루씩 띄엄띄엄 찾아와.';
  }
  return short;
}

export function myodWeekText({ conclusion, reason, action, context }, rhythm, cat) {
  const basis = reason
    ? reason.split(/(?<=[.!?])\s+/).map(myodVoice).join(' ')
    : '이번 주 점수를 한 가지 기운만으로 설명하긴 어려워.';
  return [outlook(conclusion,context), basis, timing(rhythm, cat), advice(action, rhythm, cat, context)].filter(Boolean).join(' ');
}
