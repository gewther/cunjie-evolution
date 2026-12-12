'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = file => fs.readFileSync(__dirname+'/../src/'+file+'.js','utf8');
const scene = source('fenrir-scene-v1');
for (const [map,weather,id,wet] of [
 ['port','local','port',false],['city','storm','city',true],['ruins','mist','ruins',false],
 ['__proto__','invalid','city',true],['../other','clear','city',false]
]){
 const window={parent:{fenrirLaunch:{map,weather}}};
 vm.runInNewContext(scene,{window});
 assert.equal(window.fenrirZone.id,id);
 assert.equal(window.fenrirZone.wet,wet);
 assert.equal(window.fenrirZone.scale.heightM,30);
 assert.equal(window.fenrirZone.speed[2],1);
}
const game=source('fenrir-gameplay');
const st={chain:0,best:0,points:0,last:-Infinity,attempts:0,hits:0,totalClock:0};
let reward=0;
vm.runInNewContext(game.slice(game.indexOf('  st.recordStomp='),game.indexOf('  // Landing shockwave')),{
 st,canAct:()=>true,addPopup(){},speak(){},addThrill:n=>reward+=n,paw_x:100,floor_y:200,w:400
});
for(const t of [0,1,3,4]){
 st.totalClock=t;
 st.recordStomp(true);
}
assert.deepEqual([st.best,st.hits,st.points,reward],[4,4,290,12]);
st.recordStomp(false);
assert.equal(st.chain,0);
st.recordStomp(true);
st.totalClock+=3.1;
st.recordStomp(true);
assert.equal(st.chain,1);
const controls=source('fenrir-controls');
const listeners={};
function on(type,cb){(listeners[type]??=[]).push(cb);}
const oc={setPointerCapture(){},hasPointerCapture(){return false;}};
const sandbox={
 window:{fenrirZone:{drag:true},addEventListener:on},
 document:{createElement:()=>({setAttribute(){}}),addEventListener:on},
 dock:{append(){}},oc,active:true,pause:false,tr:false,hunt:{finished:false},
 focusCanvas(){},setPilot(){},realmTouchDisown(){},canvas_coords:e=>[e.x,e.y],
 clamp:(x,min,max)=>Math.min(max,Math.max(x,min)),w:400,h:240,paw_min_y:0,paw_y:55,paw_x:122,floor_y:220
};
vm.runInNewContext(controls.slice(controls.indexOf(' let direct ='),controls.indexOf(" oc.addEventListener('pointerdown'")),sandbox);
function fire(type,pointerId,x=120,y=215){
 const e={type,target:oc,pointerId,x,y,button:0,preventDefault(){},stopImmediatePropagation(){}};
 for(const cb of listeners[type])cb(e);
}
for(const end of ['pointercancel','lostpointercapture','orientationchange','resize','blur','fullscreenchange']){
 fire('pointerdown',1);
 assert(sandbox.mp && sandbox.my>120);
 fire('pointermove',1,250,33);
 fire('pointerdown',2,10,1);
 fire('pointerup',2);
 assert.equal(sandbox.mx,250);
 assert(sandbox.mp);
 fire(end,1);
 assert.equal(sandbox.mp,false);
 assert.equal(sandbox.paw_dest_y,55);
}
fire('pointerdown',3);
fire('pointerup',3);
fire('lostpointercapture',3);
assert.equal(sandbox.paw_dest_y,240);
console.log('Fenrir V2 presets, collision streak, gesture ownership, interruption and release passed.');
