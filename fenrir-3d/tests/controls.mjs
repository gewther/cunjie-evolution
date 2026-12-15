import assert from 'node:assert/strict';
import {viewerControls} from '../dist/src/controls.js';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
const values=new Map();
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}});
let observe,resize;
globalThis.MutationObserver=class {constructor(fn){observe=fn;}observe(){}};
function launch(url='',small=true){
  const elements={},classes=new Set();
  globalThis.document={getElementById(id){
    assert(html.includes('id="'+id+'"'),id);
    return elements[id]??={hidden:true,click(){this.onclick();},setAttribute(k,v){this[k]=v;},
      classList:{toggle(k,v){if(v)classes.add(k);else classes.delete(k);},contains:k=>classes.has(k)}};
  }};
  const media={matches:small,addEventListener(_,fn){resize=fn;}};
  globalThis.matchMedia=()=>media;
  let count=0;
  const ui=viewerControls(new URLSearchParams(url),()=>{count++;ui.setActive(true);});
  ui.begin();ui.begin();
  return {count,classes,ui,media,...elements};
}
const first=launch();
assert(first.classes.has('compact'));assert.equal(first.count,0);
first.compactToggle.click();assert(!first.classes.has('compact'));
first.autoStart.click();
const next=launch();
assert.equal(next.count,1);assert(!next.classes.has('compact'));
assert.equal(next.hunt.textContent,'停止接管');
next.classes.add('walking');observe();assert.equal(next.hunt.textContent,'停止');
next.classes.delete('walking');observe();next.ui.setActive(false);
assert.equal(next.hunt.textContent,'自主接管');
next.media.matches=false;resize();assert(!next.classes.has('compact'));
next.extras=document.getElementById('extras');
document.getElementById('more').onclick=()=>{next.extras.hidden=true;};
next.extras.hidden=false;next.compactToggle.click();assert(next.extras.hidden);
assert.equal(launch('auto=0').count,0);
assert.equal(launch().count,1);
values.clear();
assert(!launch('',false).classes.has('compact'));
assert.equal(launch('auto=1').count,1);
assert.equal(launch().count,0);
localStorage.getItem=localStorage.setItem=()=>{throw Error('private storage');};
const restricted=launch('auto=1');restricted.compactToggle.click();
assert.equal(restricted.count,1);assert(!restricted.classes.has('compact'));
