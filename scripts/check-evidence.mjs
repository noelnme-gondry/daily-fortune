// A fixed validation cohort outside the 120 development profiles.
// Run from the project root. Never use stored visitor or purchaser data.
import * as E from '../src/engine/index.js';
import { dayReadingFactors } from '../src/engine/fortune.js';
import { myodDailyReadings } from '../src/domain/myod-daily.js';
import { createFortuneReport } from '../src/server/fortune-report.js';
import { calendarOnly, sentences, overlap, sharedFragment } from './reading-overlap.mjs';
import assert from 'node:assert/strict';

const stats={}, cross=new Map(), log=[];
const measure=(key,value)=>{
  const row=stats[key]??={n:0,hits:0};
  row.n++;
  if (value) row.hits++;
};
const extra=process.argv.includes('--new-cohort');
const items=Array.from({length:extra?24:16},(_,i)=>({
  y:extra?1957+(i*13)%64:1961+i*3,m:extra?1+(i*7+3)%12:1+(i*5)%12,d:extra?1+(i*11+7)%28:i===13?28:2+(i*9)%25,gender:i%2?'F':'M',
  time:i%4===0?null:['00:01','05:29','12:44','23:59','07:31'][i%5],
  noTime:i%4===0,calendar:'solar',timeMode:'exact',
}));
const basis=({main,counter,support})=>[main,counter,support].map(x=>x&&[x[0],Math.sign(x[1])]);
const checks=(key,row,others)=>{
  if (!others.length) return;
  const past=others.flatMap(p=>p.lines);
  measure(key+' full',others.some(p=>p.text===row.text));
  measure(key+' sentence',overlap(row.lines,past).exact);
  measure(key+' calendar',calendarOnly(row.lines,past));
  measure(key+' fragment',sharedFragment(row.lines,past));
};
// Use the same 52-week horizon and count both members of each duplicate
// group, independently from the rolling four-week sentence diagnostic.
function annualEdges(chart,year,id) {
  const rows=E.CATS.map(()=>new Map());
  for(let j=0;j<52;j++) {
    const d=E.addDays({y:year,m:1,d:5},7*j);
    E.week(chart,d,{published:true}).cats.forEach(({text},i)=>{
      const parts=sentences(text);
      const key=parts[0].exact+parts.at(-1).exact;
      const map=rows[i];
      map.set(key,(map.get(key)??0)+1);
    });
  }
  rows.forEach((map,i)=>{
    const count=[...map.values()].reduce((sum,n)=>sum+(n>1?n:0),0);
    const row=stats['week 52 edges']??={hits:0,n:0,max:0,failures:[]};
    row.hits+=count;
    row.n+=52;
    row.max=Math.max(row.max,count);
    if(count/52>0.05) row.failures.push({id,field:E.CATS[i],count});
  });
}
const year=extra?2030:2028;
const today=extra?{y:year,m:6,d:21}:{y:year,m:2,d:29};
for (const [index,person] of items.entries()) {
  const c=E.buildChart(person);
  const k=index+1;
  annualEdges(c,year,k);
  for (const [kind,size,window] of [['day',56,14],['week',16,4],['month',12,3]]) {
    const past=E.CATS.map(()=>[]);
    for(let j=0;j<size;j++){
      const d=E.addDays({y:year,m:extra?6:2,d:2},j*(kind==='week'?7:1));
      const facts=[];
      const calc=chart=>{
        const trace=t=>facts.push(t);
        if(kind==='day') return myodDailyReadings(chart,E.day(chart,d));
        if(kind==='week') return E.week(chart,d,{published:true,trace}).cats;
        return E.month(chart,year,j+1,{published:true,trace}).cats;
      };
      const rows=calc(c);
      const daily=kind==='day' && dayReadingFactors(c,d);
      if (j===0||j===size-1) {
        const fresh=calc(E.buildChart({...person}));
        assert.deepEqual(rows,fresh);
        measure(kind+' inconsistent',false);
      }
      for (const [i,x] of rows.entries()){
        const fact=daily?daily[i]:facts[i];
        if (daily) {
          assert.equal(x.score,fact.score);
          for(const [slot,entry] of [['main',fact.main],['counter',fact.counter]]) if(entry)
            assert.ok(x.evidence.some(e=>e.slot===slot && e.id===entry[0] && e.value===entry[1]));
          assert.ok(x.allowed.includes(E.bandOf(x.score)) && x.clauses.every(z=>x.reason.includes(z)));
        }
        if(fact) assert.equal(x.score,fact.score);
        const text=daily?x.reason:x.text;
        assert.ok(text && !/NaN|undefined/.test(text));
        const body=kind==='week'?sentences(text).filter(s=>!/(?:\d+점|주초와 주말의 평균|요일별 점수 차이|평균이)/.test(s.text)):sentences(text);
        const sig=JSON.stringify(daily ? x.evidence.map(e=>[e.slot,e.source,e.id,Math.sign(e.value)]) : fact?basis(fact):null);
        const row={text:body.map(s=>s.text).join(' '),lines:body,sig};
        if (j>=window) {
          checks(kind,row,past[i]);
          for(const same of [true,false]) checks(kind+(same?' same':' different'),row,past[i].filter(p=>(p.sig===sig)===same));
        }
        past[i].push(row);if(past[i].length>window)past[i].shift();
        const field=E.CATS[i];
        assert.equal(daily ? fact.key : x.key,field);
        const group=kind+' '+field+' '+j;
        if(!cross.has(group))cross.set(group,[]);
        cross.get(group).push(row);
        measure(kind+' tone',kind!=='day'?/(?:해줘|할게|이야|같아)\./.test(text):/(?:니다|세요)\./.test(text));
        log.push([kind,k,j,field,x.score,sig,row.text,x.scene,x.action]);
      }
    }
  }
  const book=createFortuneReport({productId:'bundle',people:[person],targetYear:year+1,tojeongYear:year+1,privacyConsent:true},today).reports.book;
  const paragraphs=[...book.matchAll(/<p>([^<]+)<\/p>/g)].map(m=>m[1]).filter(t=>t.length>=18);
  assert.ok(paragraphs.length>10);
  const chunks=paragraphs.map(text=>({text,lines:sentences(text)}));
  chunks.forEach((row,i)=>checks('book',row,chunks.filter((_,n)=>i!==n)));
  const people=[person,items[(index+5)%items.length]];
  const pair=createFortuneReport({productId:'compatibility',people,privacyConsent:true},today).html.split('id="reading-practice"')[1].split('class="reading-chapter"')[0];
  const prompts=[...pair.matchAll(/<p[^>]*>((?:나|상대|두 사람) · [^<]+)<\/p>/g)].map(m=>m[1]);
  assert.equal(prompts.length, prompts[0]?.startsWith('두 사람 · ') ? 1 : 2);
  measure('pair internal',prompts.length === 2 && prompts[0].split('— ').at(-1)===prompts[1].split('— ').at(-1));
  log.push(['pair',k,0,'pair',null,null,prompts.join(' ')]);
}
for (const [group,rows] of cross) {
  const name=group.split(' ')[0];
  for (const [i,row] of rows.entries()) for (const same of [true,false])
    checks('cross '+name+(same?' same':' different'),row,rows.filter((p,j)=>i!==j&&(row.sig===p.sig)===same));
}
const questions=log.filter(r=>r[0]==='pair').map(r=>({text:r[6],lines:sentences(r[6])}));
questions.forEach((r,i)=>checks('pair cross',r,questions.filter((_,j)=>i!==j)));
if (process.argv.includes('--json')) console.log(JSON.stringify({items,log,stats}));
else for(const [key,v] of Object.entries(stats)) {
  if(key==='week 52 edges') console.log(v.failures.length?'FAIL':'PASS',key,v.hits+'/'+v.n,'max',v.max+'/52',v.failures);
  else console.log('REVIEW',key,v.hits+'/'+v.n);
}
if(stats['week 52 edges'].failures.length) process.exitCode=1;
