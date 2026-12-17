// Offline, synthetic release panel. No visitor identifiers. Run on both
// revisions, passing --rows to retain the full diagnostic trail locally.
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {decisionFailures} from './decision-guard.mjs';
import assert from 'node:assert/strict';
import * as E from '../src/engine/index.js';
import { myodDailyReadings } from '../src/domain/myod-daily.js';
import { myodWeekText } from '../src/domain/myod-week.js';
import { myodZodiacDetail } from '../src/domain/myod-zodiac.js';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { tojeongPlain } from '../src/domain/tojeong-plain.js';
import { READINGS } from '../src/content/tojeong-readings.js';
import { sentences, calendarOnly, meaning } from './reading-overlap.mjs';

const reserve=process.argv.includes('--reserve');
const holdout=process.argv.includes('--holdout');
const hash=createHash('sha256');
if (holdout) {
  for (const dir of ['content','domain','engine','server']) {
    const folder=new URL('../src/'+dir+'/',import.meta.url);
    for (const file of readdirSync(folder).filter(x=>x.endsWith('.js')).sort())
      hash.update(file).update(readFileSync(new URL(file,folder)));
  }
}
const seed=hash.digest('hex').slice(0,16);
const draw=i=>createHash('sha256').update(seed+':'+i).digest();
const profiles=Array.from({length:20},(_,i)=>({
  calendar:'solar',y:1952+(i*23+(reserve?14:5))%66,m:(i*5+(reserve?2:7))%12+1,d:1+(i*19+(reserve?13:6))%27,
  gender:i%2?'F':'M',timeMode:'exact',noTime:i%5===0,time:i%5===0?null:['23:58','00:02','10:13','15:47'][i%4],
}));
if (holdout) profiles.forEach((p,i)=>{
  const bytes=draw(i);
  Object.assign(p,{y:1960+bytes[0]%45,m:1+bytes[1]%12,d:1+bytes[2]%28});
});
profiles[19]={...profiles[19],calendar:'lunar',y:1993,m:3,d:holdout?2+draw(19)[0]%8:reserve?11:1,leap:true};
const year=holdout?2039:reserve?2036:2033;
const start={y:year,m:12,d:12};
const rows=[],stats={},byPerson={},evidence=new Map(),samples=[],counts={};
const measure=(key,hit,person)=>{
  for (const bucket of [stats,byPerson[person]??={}]) {
    const row=bucket[key]??={hits:0,n:0};
    row.hits+=Number(hit);
    row.n++;
  }
};
const key=JSON.stringify;
const basis=f=>[f.main,f.counter,f.support].map(t=>t&&[t[0],Math.sign(t[1])]);
const questionRows=[];
for (const [id,person] of profiles.entries()) {
  const c=E.buildChart(person);
  for(const [kind,length,window] of [['day',42,14],['week',16,4],['month',15,3]]) {
    const history=E.CATS.map(()=>[]);
    for(let j=0;j<length;j++) {
      const date=kind==='month'?{y:year+Math.floor((11+j)/12),m:(11+j)%12+1,d:1}:E.addDays(start,j*(kind==='week'?7:1));
      const facts=[],trace=x=>facts.push(x);
      const items=kind==='day'?myodDailyReadings(c,E.day(c,date),'today',trace):
        kind==='week'?E.week(c,date,{formatWeek:myodWeekText,trace}).cats:E.month(c,date.y,date.m,{trace}).cats;
      assert.equal(items.length,7);
      items.forEach((item,i)=>{
        const field=E.CATS[i],f=facts[i],score=item.score;
        const text=kind==='day'?[item.headline,item.reason,item.scene,item.action].join(' '):item.text;
        assert.ok(text && !/undefined|NaN/.test(text));
        assert.ok(f?.decision && f.manuscript && f.selection,kind+' missing trace');
        const action=f.action??'';
        if (kind!=='day') for (const line of sentences(action)) {
          const conditions=line.text.match(/(?:다면|라면|으면|하면|되면|이면)(?=[, ])/g);
          assert.ok((conditions?.length??0)<=1,line.text);
        }
        const selected=f.selection.manuscript??f.selection;
        assert.ok(f.manuscript.omitted ? !action && !selected.eligible && kind!=='day' :
          action && selected.fit>0 && selected.top>0 && f.manuscript.id,kind+' invalid selection '+JSON.stringify([f.manuscript,action]));
        assert.ok(!f.interval?.generic && (!f.interval?.id || f.interval.fit>0));
        if(kind!=='day') measure(kind+' omitted',!!f.manuscript.omitted,id);
        const row={kind,id,j,field,date,score,text,action,scene:item.scene};
        if (kind==='day' && j>=14 && j<28)
          measure('14day-person',history[i].some(t=>t.intent===meaning(action)||t.advice===item.advice),id);
        if (f?.decision) {
          assert.equal(score,f.score);
          assert.equal(f.text,text);
          const sig=key([kind,field,score,f.main,f.counter,f.support,f.shape,f.scores]);
          const decision=key(f.decision);
          if (evidence.has(sig)) measure(kind+' inconsistent',evidence.get(sig)!==decision,id);
          evidence.set(sig,decision);
          const same=history[i].filter(t=>t.decision===decision);
          const other=history[i].filter(t=>t.basis!==key(basis(f)));
          if (j>=window && other.length) {
            measure(kind+' different evidence same decision',other.some(t=>t.decision===decision),id);
            measure(kind+' different evidence same manuscript',!!f.manuscript.id && other.some(t=>t.manuscript===f.manuscript.id),id);
          }
          if(j>=window && action && same.length) measure(kind+' same decision calendar action',calendarOnly(sentences(action),same.flatMap(t=>sentences(t.action))),id);
          if(kind!=='day') measure(kind+' generic',!!f.manuscript.generic,id);
          Object.assign(row,{decision,basis:key(basis(f)),manuscript:f.manuscript.id});
          if (samples.length<3 || (kind!=='day' && j===0 && i===0 && !id)) samples.push({person,date,kind,...f});
        }
        counts[score]=(counts[score]||0)+1;
        row.intent=meaning(action);
        row.advice=item.advice;
        history[i].push(row);
        if (history[i].length>window) history[i].shift();
        rows.push(row);
      });
    }
  }
  const book=createFortuneReport({productId:'bundle',people:[person],targetYear:year+1,tojeongYear:year+1,privacyConsent:true},start).reports.book;
  const paragraphs=[...book.matchAll(/<p>([^<]+)<\/p>/g)].map(m=>m[1]).filter(t=>t.length>=18);
  const chunks=paragraphs.map(sentences);
  chunks.forEach((s,i)=>measure('book calendar',calendarOnly(s,chunks.filter((_,j)=>i!==j).flat()),id));
  const cycles=[...book.matchAll(/<article class="book-cycle[^"]*"[^>]*>([\s\S]*?)<\/article>/g)].map(m=>m[1]);
  const text=cycles.slice(0,2).map(html=>html.split('<div class="book-halves')[0]
    .replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim()).join('\n');
  assert.ok(text.includes('대운'));
  rows.push({kind:'book',id,text});
  const people=[person,profiles[(id+7)%20]];
  const pair=createFortuneReport({productId:'compatibility',people,privacyConsent:true},start).html.split('id="reading-practice"')[1].split('class="reading-chapter"')[0];
  const qs=[...pair.matchAll(/<p[^>]*>((?:나|상대) · [^<]+)<\/p>/g)].map(m=>m[1]);
  assert.equal(qs.length,2);
  questionRows.push(qs.map(q=>q.split(' — ').at(-1).split('답하기 · ').at(-1)));
  rows.push({kind:'pair',id,text:qs.join(' ')});
}
questionRows.forEach((qs,i)=>measure('pair question only',qs.some(q=>questionRows.some((other,j)=>i!==j && other.includes(q))),i));
for(let id=0;id<12;id++){
  const history={};
  for(let j=0;j<28;j++){
    const date=E.addDays(start,j);
    const {areas}=myodZodiacDetail(E.ttiDay(id,date),date,'today');
    for(const [field,text] of Object.entries(areas)){
      const action=meaning(sentences(text).at(-1).text);
      const past=history[field]??=[];
      if(j>=14) measure('14day-zodiac',past.includes(action),'z'+id);
      past.push(action);
      if(past.length>14)past.shift();
    }
  }
  for(const m of E.ttiMonths(id,year+1)) rows.push({kind:'zodiac',id,j:m.m,text:m.text,score:m.score});
}
for(const [code,raw] of Object.entries(READINGS)){
  const result=tojeongPlain({code,targetYear:year+1,period:{start,end:start}},raw);
  for(const m of result.months)rows.push({kind:'tojeong',id:code,j:m.m,text:m.line,score:m.score,tone:m.tone});
}
const worst=Object.fromEntries(Object.keys(stats).map(k=>[k,Object.entries(byPerson).filter(([,s])=>s[k])
  .map(([id,s])=>({id,...s[k]})).sort((a,b)=>b.hits/b.n-a.hits/a.n)[0]]));
const panel=holdout?'holdout':reserve?'reserve':'fixed';
const failures=decisionFailures(stats,worst,panel);
console.log(JSON.stringify({panel,seed:holdout?seed:undefined,stats,worst,failures,profiles,counts,
  rows:process.argv.includes('--rows')?rows:undefined,samples:process.argv.includes('--gate')?undefined:samples}));
if(process.argv.includes('--gate') && failures.length) process.exitCode=1;
