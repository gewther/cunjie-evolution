// Node 24+, run with node tests/gait.mjs from the checkout.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const asset=path=>new URL('../dist/'+path,import.meta.url);
registerHooks({resolve(name,ctx,next){
  if(name==='three')return {shortCircuit:true,url:asset('vendor/three/three.module.js').href};
  return next(name,ctx);
}});
const T=await import('three');
const {governor,resolution,graphics,footShadows}=await import(asset('src/graphics.js'));
const choose=governor(1);
assert.equal(choose(12),1);
assert.equal(choose(22),1);
assert.equal(choose(22),0);
for(let i=0;i<10;i++)assert.equal(choose(60),0);
assert.equal(choose(60),1);
for(let i=0;i<50;i++)assert.equal(choose(i%2?18:55),1);
for(const mobile of [true,false])for(const [w,h] of [[390,844],[844,390],[1920,1080],[3840,2160]]){
 const levels=[0,1,2].map(i=>resolution(i,mobile,w,h,3));
 assert(levels[0]<=levels[1]&&levels[1]<=levels[2]);
 assert(levels[2]**2*w*h<=4300001);
}
const ui={value:'auto'},perf={};
Object.assign(globalThis,{innerWidth:390,innerHeight:844,devicePixelRatio:3,
 localStorage:{getItem:()=>null,setItem(){}},
 document:{body:{dataset:{}},getElementById:k=>k==='quality'?ui:perf,addEventListener(){},
 createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})}});
const renderer={shadowMap:{},domElement:{},setDrawingBufferSize(w,h,r){
 this.domElement.width=Math.floor(w*r);this.domElement.height=Math.floor(h*r);
}};
let setting;
const quality=graphics(renderer,{setDetail:l=>setting=l},true,()=>{});
for(let i=0;i<120;i++)quality.frame(.05,true);
assert.equal(setting,0);assert.equal(renderer.shadowMap.enabled,false);
console.log(perf.textContent);
ui.value='2';ui.onchange();
assert.equal(renderer.shadowMap.enabled,true);
assert.equal(setting,2);
const group=new T.Group(),shadow=footShadows(group);
const ankle=new T.Object3D(),toe=new T.Object3D();ankle.name='FootL';toe.name='ToesL';ankle.add(toe);toe.position.z=3;
const p=new T.Vector3(0,2.55,0),size={foot:1,scale:1};
shadow([ankle],[p],size,true);const base=group.children[0].material.opacity;
p.y=10;shadow([ankle],[p],size,true);assert(group.children[0].material.opacity<base/3);
console.log('resolution, adaptive thresholds, override and shadows PASS')
const {sightline}=await import(asset('src/graphics.js'));
const wall=new T.Mesh(new T.BoxGeometry(3,8,3));
const check=sightline([wall]),a=new T.Vector3(0,1,8),b=new T.Vector3(0,1,-8);
check(a,b,true);assert(!wall.visible);
check(a,b,false);assert(wall.visible);
check(a,new T.Vector3(0,1,4),true);assert(wall.visible);
check(new T.Vector3(),b,true);assert(!wall.visible);
console.log('occlusion PASS');
