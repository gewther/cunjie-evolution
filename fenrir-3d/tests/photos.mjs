import assert from 'node:assert/strict';
import {judge,photoBook,photoMode} from '../dist/src/photo.js';
import * as T from '../dist/vendor/three/three.module.js';
const head={x:0,y:.4,z:.95},chest={x:0,y:.2,z:.96};
let stored;
const store={getItem:()=>stored,setItem:(k,v)=>stored=v};
const log=photoBook(store);
const result=(act,t=.5)=>judge(head,chest,{act,t});
assert.equal(judge({...head,z:2},chest).score,0);
assert.equal(judge(head,{...chest,x:2}).score,0);
assert(!result('wave',.1).stamp);
assert(!result('wave',.9).stamp);
assert(!judge(head,chest).stamp);
for(const [i,id] of ['wave','inspect','bow','pose'].entries()){
  const r=result(id);
  assert.equal(r.score,100);
  assert.equal(log(r).count,i+1);
  assert(!log(r).fresh);
}
assert.equal(photoBook(store)(result('pose')).count,4);
assert.equal(photoBook(undefined)(result('wave')).count,1);
const els={};
globalThis.document={getElementById:id=>els[id]??={removeAttribute(k){delete this[k];}}};
const scene=new T.Group(),cam=new T.PerspectiveCamera(72,1,.08,600);
for(const name of ['Head','Chest']){
  const node=new T.Group();node.name=name;node.position.set(0,name==='Head'?3:1.5,-10);scene.add(node);
}
let resolve;
const mode=photoMode({toBlob:fn=>resolve=fn},cam,scene);
els.photoReview.showModal=()=>els.photoReview.open=true;
els.photoReview.close=()=>{els.photoReview.open=false;els.photoReview.onclose();};
function snap(){
  els.shutter.onclick();assert(mode.pending);
  mode.capture({act:'wave',t:.5});assert(mode.reviewing&&!mode.pending);
}
snap();const stale=resolve;els.resumePhoto.onclick();
snap();stale(new Blob());assert(!els.print.src);
resolve(new Blob(['test']));assert(els.savePrint.href.startsWith('blob:'));
els.resumePhoto.onclick();assert(!els.print.src&&!mode.reviewing);
// A shutter press only sends pose data and scores to the active controller.
let received=0;
els.shutter.onclick();
mode.capture({act:'inspect',t:.5,take:2},{rememberShot(g,r,book){
  assert.equal(g.take,2);assert.equal(r.stamp,'inspect');
  assert.deepEqual(book.missing,['bow','pose']);
  received++;return '拍摄反馈';
}});
assert.equal(received,1);
assert.equal(els.photoHelp.textContent,'拍摄反馈');
els.resumePhoto.onclick();
