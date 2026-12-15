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
button.onclick();
const d=dialogue(voice);
function pass(dt,stroke=false){d.emotion(dt,stroke);d.tick(dt);}
pass(2);
d.intent('bold','重踏');assert.equal(d.mood,'冷酷');
pass(3);d.intent('bold','后拖');pass(3);d.intent('bold','横碾');
assert.equal(d.mood,'暴怒');
const before=log.length;
pass(0);pass(4);pass(2.1);assert.equal(d.mood,'冷酷');assert.equal(log.length,before+1);
pass(9.1);assert.equal(d.mood,'');
pass(.01,true);assert.equal(d.mood,'暴怒');
const first=log.length;pass(10,true);assert.equal(log.length,first);
d.peace(true);pass(1,true);assert.equal(d.mood,'');
d.peace(false);pass(2);d.intent('wry','打量');assert.equal(d.mood,'傲慢');
pass(11);assert.equal(d.mood,'');
d.intent('wry','巡视');assert.equal(d.mood,'傲慢');
d.emotion(.01,false,true);assert.equal(d.mood,'');
const {voices}=await import('../dist/src/voices.js');
globalThis.SpeechSynthesisUtterance=class{};
const audio=[],toggle={setAttribute(){}};
const v=voices(toggle,{value:'bold'},{getVoices:()=>[{localService:true,lang:'zh-CN'}],cancel(){},speak:u=>audio.push(u.rate)});
toggle.onclick();
for(const mood of ['暴怒','冷酷','傲慢'])v.speak('测试',false,mood);
assert.deepEqual(audio.slice(-3),[1.24,.88,1.02]);
