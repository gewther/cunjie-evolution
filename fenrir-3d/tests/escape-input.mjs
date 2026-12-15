import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three/three.module.js';
import {navigation} from '../dist/src/navigation.js';
import {escapeRun,escapeGame,sheetFrameGate} from '../dist/src/escape.js';

for(const hz of [30,60,90,120]){
  const allow=sheetFrameGate();
  let frames=0;
  for(let i=0;i<hz;i++)frames+=Number(allow(true,1/hz));
  assert(frames>=10&&frames<=12);
  assert(allow(false,1/hz));
}
const ai=escapeRun();
ai.locked=false;
const pos={x:0,z:0};
ai.view(0,5,0,0);ai.sense(.1,pos,0);
ai.view(0,-18,0,0);
for(let i=0;i<6;i++)ai.sense(.1,pos,0);
assert(!ai.decide(pos,0,1,1,true).gesture);
assert.equal(ai.decide(pos,0,1,1,false).gesture.act,'listen');
assert(!ai.decide(pos,0,1,1,false).gesture);

class Element extends EventTarget {
  classList={add(){},remove(){},toggle(){},contains(){return false;}};
  firstElementChild={style:{}};
  setPointerCapture(){}
  setAttribute(){}
  getAttribute(){return 'true';}
  getBoundingClientRect(){return {width:100,height:100,left:0,top:0};}
}
const nodes=new Map();
function el(id){if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);}
globalThis.document=Object.assign(new EventTarget(),{getElementById:el,querySelectorAll:()=>[]});
globalThis.window=new EventTarget();
globalThis.matchMedia=()=>({matches:true});
const emit=(node,type,props={})=>node.dispatchEvent(Object.assign(new Event(type),props));
const canvas=el('canvas'),camera=new T.PerspectiveCamera(),unit=new T.Group();
const nav=navigation({camera,canvas,controls:{target:new T.Vector3()},
  state:{unit,escape:true,camLerp:{},shakeOffset:new T.Vector3()}});
const {run}=escapeGame(T,new T.Scene(),{circuit(){}},unit,nav,()=>{},el('audio'),()=>{});
const stick=el('stick'),dash=el('runDash'),go=el('runGo');
const left={pointerId:1,clientX:50,clientY:15};
const right={pointerId:2,clientX:90,clientY:50,button:0};
go.onclick();
stick.onpointerdown(left);emit(canvas,'pointerdown',right);dash.onpointerdown({pointerId:3});
emit(window,'keydown',{code:'KeyD'});
nav.update(.1);
assert(run.sprint&&run.energy<1);
assert.notDeepEqual(run.player,run.start);
el('runPause').onclick();
assert(!run.sprint&&run.locked);
assert.equal(stick.firstElementChild.style.transform,'');
const before={...run.player,yaw:run.yaw};
stick.onpointerdown(left);emit(window,'keydown',{code:'KeyW'});
go.onclick();
stick.onpointermove(left);emit(canvas,'pointermove',{...right,clientX:150});nav.update(.1);
assert.deepEqual({...run.player,yaw:run.yaw},before);
for(const type of ['pointercancel','lostpointercapture','pointerup']){
  dash.onpointerdown({pointerId:4});
  emit(dash,type,{pointerId:5});assert(run.sprint);
  emit(dash,type,{pointerId:4});assert(!run.sprint);
}
dash.onpointerdown({pointerId:6});emit(window,'resize');assert(!run.sprint);
emit(window,'blur');assert(run.locked);
console.log('Rainport input, pursuit and idle frame tests passed');
