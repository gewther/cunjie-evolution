import assert from 'node:assert/strict';
import {dialogue} from '../dist/src/radio.js';
const log=[],store=new Map(),button={setAttribute(){}},panel={dataset:{},querySelector:()=>({})};
globalThis.document={getElementById:id=>id==='radio'?panel:button};
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
const voice={speak:x=>log.push(x),stop(){}};
const rng=Math.random;
try{
 Math.random=()=>0;
 for(const style of ['bold','wry','calm']){
   const r=dialogue(voice);
   for(let i=0;i<10;i++){r.tick(14);r.intent(style,'巡视');}
   assert.equal(new Set(log.slice(-5)).size,5);
   const recent=log.slice(-2);
   const reload=dialogue(voice);reload.tick(2);reload.intent(style,'巡视');
   assert(!recent.includes(log.at(-1)));
 }
 const r=dialogue(voice);
 Math.random=()=>.4;
 for(let i=0;i<18;i++){r.tick(11);r.step(1,false,0);}
 assert.equal(new Set(log.slice(-9)).size,9);
 const n=log.length;
 r.scene('拾起');assert.equal(log.length,n);
 r.tick(12);Math.random=()=>.99;r.intent('calm','放行');assert.equal(log.length,n);
 button.onclick();r.intent('bold','接管');assert.equal(log.length,n);
 assert(log.every(Boolean));
}finally{Math.random=rng;}
