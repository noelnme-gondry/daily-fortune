import { buildChart } from '../../src/engine/index.js';
import { QUESTIONS, rawOf, monthParts, dayParts, yearParts, sajuMonths, addDays } from './engine.mjs';
import { writeFileSync } from 'fs';
let s=7;const R=n=>{s=(s*48271)%2147483647;return s%n};
const people=Array.from({length:240},(_,i)=>buildChart({y:1955+R(52),m:1+R(12),d:1+R(28),time:String(R(24)).padStart(2,'0')+':'+String(R(60)).padStart(2,'0'),gender:i%2?'M':'F'}));
const months=sajuMonths({y:2026,m:12,d:26});
const st=a=>{const m=a.reduce((x,y)=>x+y)/a.length;return[m,Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length)]};
const corr=(a,b)=>{const[m,p]=st(a),[n,q]=st(b);return a.reduce((x,v,i)=>x+(v-m)*(b[i]-n),0)/a.length/p/q};
const cal={};
for(const[a,qs]of Object.entries(QUESTIONS)){const ks=Object.keys(qs);const data=people.map(c=>{const parts=months.map(m=>monthParts(c,m.mid));return{base:parts.map(p=>rawOf(p,{mix:{[a]:1},sig:{}})),q:ks.map(k=>parts.map(p=>rawOf(p,qs[k])))}});
cal[a]={};ks.forEach((k,i)=>{cal[a][k]={m:st(data.flatMap(d=>d.q[i]))};const dd=people.slice(0,40).flatMap(c=>Array.from({length:60},(_,j)=>rawOf(dayParts(c,addDays({y:2027,m:1,d:1},j*11)),qs[k])));cal[a][k].d=st(dd);cal[a][k].y=st(people.flatMap(c=>[2027,2028,2029,2030,2031].map(y=>rawOf(yearParts(c,y),qs[k]))))});
const best=v=>v.indexOf(Math.max(...v)),top3=v=>v.map((x,i)=>[x,i]).sort((x,y)=>y[0]-x[0]).slice(0,3).map(x=>x[1]).sort((x,y)=>x-y).join();
const c=(i,j)=>(people.reduce((x,_,n)=>x+corr(data[n].q[i],data[n].q[j]),0)/people.length).toFixed(2);
console.log(a,ks.join('/'),'corr 1-2',c(0,1),'1-3',c(0,2),'2-3',c(1,2),
'| 세 질문의 최고달이 모두 다름',Math.round(100*data.filter(d=>new Set(d.q.map(best)).size===3).length/people.length)+'%',
'| 책의 분야 최고달과 다름',ks.map((k,i)=>qs[k].name+' '+Math.round(100*data.filter(d=>best(d.q[i])!==best(d.base)).length/people.length)+'%').join(' '),
'| 상위3달 종류/240명',ks.map((k,i)=>new Set(data.map(d=>top3(d.q[i]))).size).join('/'))}
writeFileSync('cal.json',JSON.stringify(cal));console.log(JSON.stringify(cal.career));
