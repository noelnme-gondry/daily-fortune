import { buildChart } from '../../src/engine/index.js';
import { rawOf, dayParts, addDays } from './engine.mjs';import { STEPS } from './text.mjs';import { readFileSync, writeFileSync } from 'fs';
let s=11;const R=n=>{s=(s*48271)%2147483647;return s%n};const o={};
const P=Array.from({length:60},(_,i)=>buildChart({y:1960+R(47),m:1+R(12),d:1+R(28),time:String(R(24)).padStart(2,'0')+':00',gender:i%2?'M':'F'})).flatMap(c=>Array.from({length:50},(_,j)=>dayParts(c,addDays({y:2027,m:1,d:1},j*13+R(9)))));
for(const[k,q]of Object.entries(STEPS)){const a=P.map(p=>rawOf(p,q)),m=a.reduce((x,y)=>x+y)/a.length;o[k]=[m,Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length)]}
const c=JSON.parse(readFileSync('cal.json'));c.steps=o;writeFileSync('cal.json',JSON.stringify(c));console.log(o);
