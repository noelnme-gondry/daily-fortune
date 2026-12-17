// Each token corresponds to a complete manuscript in ACTION (high, good,
// mid, low) or stretches (open, caution). Several drivers may use one plan.
// A help, C collaboration, D division, P pressure, X disruption, R review by
// others, E expression, F routine, M expansion, V study, L attention.
const actions = {
  career:['EM M ER R RC PA MC RV','EV A PV C EM E PF VA','FP PV RF VX P CV ER XF','XC VR MX P XV XE AP FP'],
  money:['F D M F MD F V M','F M V V MV D F CD','DP F F V V X P F','XD P F CD X M V D'],
  love:['LE C LM E M CF LM L','L V M E AV E C LE','F C X V E X P L','XE V P X P E X VE'],
  move:['M M MR C M V F M','M F X P V F P C','P V M P F X V P','M X V P X P V C'],
  health:['M P F E C M R V','F F M P F M V V','F P V X G V P F','P V X F X X V P'],
  social:['M A L L C A M A','L E A C C E E F','F P R V X F E V','E D X P E E D X'],
  study:['R P R E RV M F C','M R F A V E E F','V P R F V E F V','R M P V P V F X'],
};
const windows = {
  career:['ER C F MA RV CE MX','RV C P X RV CD PX'],money:['M F D V RV FC MX','X P M F RV CD PX'],
  love:['C L V E LV CE MF','X P E V RV CD PX'],move:['M V F X RV CE MF','P M X F RV CD PX'],
  health:['V M F P RV CE MF','V P F X RV CD PX'],social:['L A C M RV CE MF','V X P E RV CD PX'],study:['V E M R RV CE MF','V P R F RV CD PX'],
};
const code = {도움:'A',협업:'C',분배:'D',압박:'P',변동:'X',평가:'R',표현:'E',유지:'F',확장:'M',검토:'V',관심:'L'};
const families={A:'ACV',C:'CAD',D:'DCF',P:'PVR',X:'XPV',R:'RVE',E:'ELR',F:'FVP',M:'MEL',V:'VFR',L:'LCE'};
const timing={earlyLow:'PV',spike:'MER',sustained:'CF',falling:'FR',rising:'VE',scattered:'XD'};
const tags=new Map();
// Clause boundaries are grammatical, not a proxy for evidence.
export function clauses(text) {
  const found=text.match(/^([^.!?]*?(?:다면|라면|으면|할 때는|해야 한다면|이면|되면|하면))[, ]+(.+)$/);
  return {condition:found?.[1]??null,verb:found?.[2]??text,slots:['act_day']};
}
const restrictions={
  'health-low-6':{target:['몸'],stance:['회복']},
  'health-mid-4':{target:['몸'],stance:['회복']},
  'health-mid-3':{stance:['회복','보류','조율']},
  'career-good-7':{stance:['조율','추진']},
};
function bindTag(cat,text,id,label) {
  const requires={domain:cat,...restrictions[id]};
  const generic=label==='G'||id==='health-low-6';
  const mechanisms=Object.keys(code).filter(key=>label.includes(code[key]));
  tags.set(cat+'|'+text,{id,label,requires,generic,mechanisms,...clauses(text)});
}
export function registerActions(bank,stretches) {
  for (const [cat,groups] of Object.entries(actions)) {
    const bind=(list,row,id)=>{
      const labels=row.split(' ');
      if (list.length!==labels.length) throw Error('Missing action tags '+id);
      list.forEach((t,i)=>bindTag(cat,t,id+'-'+i,labels[i]));
    };
    ['high','good','mid','low'].forEach((b,i)=>bind(bank[cat][b],groups[i],cat+'-'+b));
    stretches[cat].forEach((list,i)=>bind(list,windows[cat][i],cat+'-window-'+i));
  }
}
const extraLabels={
  'health-single':['E','V','P'],'love-shared':['D','C'],'money-single':['M','E'],
  conflict:['V','V','R','C'],scope:'P',priority:'R',handoff:'C',draft:'E',record:'V',brief:'R',
  budget:'D',recurring:'F',receipt:'D',comparison:'V',shared:'C',value:'M',
  space:'X',listening:'V',promise:'F',thanks:'A',plans:'C',invitation:'L',
  buffer:'P',route:'X',packing:'V',meeting:'C',booking:'F',visit:'M',
  rest:'P',sleep:'F',unwind:'V',desk:'G',pace:'P',meal:'F',
  boundary:'P',agreement:'C',reply:'E',roles:'D',credit:'R',request:'A',
  routine:'F',review:'V',source:'V',practice:'R',question:'A',explain:'E',
  'move-mid':['F','F','X'],'health-mid':['X','X'],'social-high':['C','C'],
  'money-low':['X','P','D'],'money-mid':['F','V'],'money-good':['M','V','F'],
  'money-high':['M','F'],'study-mid':['V','E','V','R'],
};
export function registerExtra(cat,topic,i,text) {
  const entry=extraLabels[topic];
  const label=Array.isArray(entry)?entry[i]:entry;
  if (!label) throw Error('Missing practice label '+topic);
  const key=cat+'|'+text;
  if (!tags.has(key)) bindTag(cat,text,cat+'-'+topic+'-'+i,label);
}
export function actionTag(d,text) {
  const tag=tags.get(d.domain+'|'+text);
  if (!tag) return null;
  const {requires,label,generic}=tag;
  if (generic || (requires.stance && !requires.stance.includes(d.stance)) ||
      (requires.target && !requires.target.includes(d.target))) return {...tag,fit:0};
  const matches=set=>!!set && [...label].some(c=>set.includes(c));
  const direct=matches(families[code[d.mechanism]]);
  const offset=[d.counter,d.support].some(f=>matches(code[f?.mechanism]));
  const phase=matches(timing[d.timing]);
  const background=d.mechanism==='기본' && !d.counter && !d.support;
  const schedule=d.domain==='health' && d.target==='일정' && label.includes('X');
  const fit=schedule ? 2 : Number(direct || offset || phase || background);
  return {...tag,fit,via:schedule?'schedule':direct?'driver':offset?'offset':phase?'timing':background?'background':null};
}
