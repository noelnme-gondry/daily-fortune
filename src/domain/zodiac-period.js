import { passages } from '../content/reading-editions.js';
import { zodiacPeriodStories } from '../content/myod-zodiac-areas.js';
import { ZODIAC_MONTH } from '../content/zodiac-outlook.js';

const editions = new Map();
function catalogue(key, favorable) {
  const name = key + Number(favorable);
  if (!editions.has(name)) {
    const themes = ['love','social'].includes(key)
      ? ['peer','expression','learning','change','pace']
      : ['peer','expression','wealth','duty','learning'];
    const rows = [];
    const add = (theme, text) => {
      const [scene, practice] = text.split(/(?<=\.) /);
      rows.push({themes:[theme],scene,practice});
    };
    for (const [theme,pair] of Object.entries(passages[key])) add(theme,pair[favorable?0:1]);
    zodiacPeriodStories(key,favorable).forEach((group,i)=>group.forEach(text=>add(themes[i],text)));
    editions.set(name,rows);
  }
  return editions.get(name);
}

// Allocate the whole comparison set before returning any one reading.
// Only the two uniqueness ledgers, never a sign/month number, break ties.
export function monthStory(key,label,score,{relation,element,cohort},earlier,peers) {
  const rows=catalogue(key,score>=60);
  const weight=({themes=[]})=>Number(themes.includes(relation))*4+
    Number(themes.includes(cohort))*2+Number(themes.includes(element));
  let best=-1,chosen;
  for (const row of rows) {
    const text=label+' · '+row.scene+' '+row.practice;
    if (earlier.has(text) || peers.has(text)) continue;
    if (peers.has(row.scene) || peers.has(row.practice)) continue;
    const value=weight(row);
    if (value>best) { best=value; chosen=text; }
  }
  const text=chosen ?? ZODIAC_MONTH[key][score>=60?0:1];
  earlier.add(text);
  peers.add(text);
  if (chosen) {
    const row=rows.find(r=>label+' · '+r.scene+' '+r.practice===text);
    peers.add(row.scene);
    peers.add(row.practice);
  }
  return text;
}

// The caller owns one ledger per comparison set. Filter duplicates
// before choosing the closest relation. No year, sign or cohort ordinal.
export function periodTip(key,score,basis,withScene=false,used=new Set()) {
  const rows=catalogue(key,score>=60);
  const fit=({themes=[]})=>Number(themes.includes(basis.relation))*4+
    Number(themes.includes(basis.cohort))*2+Number(themes.includes(basis.element));
  const text=r=>withScene?r.scene+' '+r.practice:r.practice;
  const available=rows.filter(row=>!used.has(text(row)));
  const fresh=available.filter(row=>!used.has(row.scene) && !used.has(row.practice));
  const choice=(fresh.length?fresh:available).sort((a,b)=>fit(b)-fit(a))[0];
  if (!choice) throw Error('No eligible annual example: '+key);
  used.add(text(choice));
  if (withScene) { used.add(choice.scene);used.add(choice.practice); }
  return text(choice);
}
