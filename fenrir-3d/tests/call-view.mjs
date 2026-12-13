import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three/three.module.js';
import {navigation} from '../dist/src/navigation.js';
class Element extends EventTarget {
  classList={toggle(){},remove(){}};
  firstElementChild={style:{}};
  setAttribute(){}
  setPointerCapture(){}
}
const items=new Map();
globalThis.window=new Element();
globalThis.matchMedia=()=>({matches:true});
globalThis.document=Object.assign(new Element(),{
  querySelectorAll:()=>[],
  getElementById(id){if(!items.has(id))items.set(id,new Element());return items.get(id);}
});
const canvas=new Element(),camera=new T.PerspectiveCamera(),unit=new T.Group();
const nav=navigation({camera,canvas,controls:{target:new T.Vector3()},
  state:{unit,camLerp:{},shakeOffset:new T.Vector3()}});
items.get('walk').onclick();
nav.follow();
nav.update(.016,true);
assert.equal(camera.position.y,1.7);
const initial=camera.rotation.x;
unit.position.z=8;
nav.update(.016,true);
assert(camera.rotation.x>initial);
function touch(type,x){
  canvas.dispatchEvent(Object.assign(new Event(type),{pointerId:4,button:0,clientX:x,clientY:80}));
}
touch('pointerdown',20);touch('pointermove',70);touch('pointercancel',70);
nav.update(.016,true);
const yaw=camera.rotation.y;
assert(Math.abs(yaw+.3)<.001);
unit.position.x=5;
touch('pointermove',150);
nav.update(.016,true);
assert.equal(camera.rotation.y,yaw);
nav.leave();
assert(!nav.pedestrian);
items.get('curb').onclick();
nav.update(.016);
assert(nav.pedestrian);
assert.equal(camera.position.x,-13.9);
assert.equal(camera.position.z,14);
assert(camera.getWorldDirection(new T.Vector3()).x>.97);
nav.follow();
nav.leave();
