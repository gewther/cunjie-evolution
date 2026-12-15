// Three.js scene integration without a GPU. Stub rasterization and IBL only.
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
registerHooks({resolve(name,ctx,next){
  if(name==='three'||name.startsWith('three/addons/'))return {shortCircuit:true,url:new URL('../dist/vendor/'+(name==='three'?'three/three.module.js':name),import.meta.url).href};
  return next(name,ctx);
}});
const T=await import('three');
const {buildRainyCityScene}=await import('../dist/src/environment.js');
T.PMREMGenerator.prototype.compileEquirectangularShader=()=>{};
T.PMREMGenerator.prototype.fromScene=()=>({texture:new T.Texture()});
T.PMREMGenerator.prototype.dispose=()=>{};
T.TextureLoader.prototype.load=(path,cb)=>{const tex=new T.Texture({});cb?.(tex);return tex;};
globalThis.fetch=async path=>({ok:true,arrayBuffer:async()=>new Uint8Array(readFileSync(new URL(path))).buffer});
const ctx=new Proxy({},{get:()=>()=>({addColorStop(){}})});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
globalThis.window={innerWidth:390,innerHeight:844};
globalThis.innerWidth=390;
const scene=new T.Scene(),env=buildRainyCityScene(scene,{});
await new Promise(resolve=>setImmediate(resolve));
const {episode}=await import('../dist/src/episode.js');
const {navigation}=await import('../dist/src/navigation.js');
const {face,stops}=await import('../dist/src/nightShift.js');
const {createMotion}=await import('../dist/src/motion.js');
const canvasStub=document.createElement();
class Element extends EventTarget{
  firstElementChild={style:{}};
  attrs={};style={setProperty(){}};dataset={};
  classList={toggle(c,b){this[c]=b;},add(c){this[c]=true;},remove(c){this[c]=false;}};
  setAttribute(k,v){this.attrs[k]=v;}
  getAttribute(k){return this.attrs[k];}
  click(){if(!this.disabled)this.onclick?.();}
  replaceWith(a){this.next=a;}
  getContext(){return canvasStub.getContext();}
  toDataURL(){return 'data:image/jpeg';}
  setPointerCapture(){}
}
const markup=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
const elements=new Map([...markup.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
function get(id){assert(elements.has(id),'missing '+id);return elements.get(id);}
globalThis.document=Object.assign(new Element(),{getElementById:get,querySelectorAll:()=>[],createElement:()=>new Element()});
globalThis.window=new Element();
globalThis.MutationObserver=class {observe(){}};
globalThis.matchMedia=()=>({matches:true});
for(const id of ['circuits','keypad','notes'])get(id).children=Array.from({length:id==='notes'?4:3},()=>new Element());
const file=readFileSync(new URL('../dist/assets/fenrir_v3_rigged_web.glb',import.meta.url));
const {nodes}=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)));
const parts=nodes.map(n=>{
 const b=new T.Bone();b.name=T.PropertyBinding.sanitizeNodeName(n.name);
 if(n.translation)b.position.fromArray(n.translation);
 if(n.rotation)b.quaternion.fromArray(n.rotation);
 return b;
});
nodes.forEach((n,i)=>n.children?.forEach(j=>parts[i].add(parts[j])));
const unit=new T.Group(),camera=new T.PerspectiveCamera(45,390/844,.08,600);
unit.add(parts.find(b=>b.name==='Root'),env.reactorLight);scene.add(unit);
unit.position.set(2,0,stops[0].park);unit.rotation.y=face(stops[0]);
env.daylight(false,false);
env.pedestrians.peace=true;
const gait=createMotion(unit,()=>{}, {},undefined,env.wear.heightAt);
const state={unit,camLerp:{},shakeOffset:new T.Vector3(),paused:false};
const canvas=get('sceneCanvas');canvas.width=390;canvas.height=844;
const nav=navigation({camera,canvas,controls:{target:new T.Vector3()},state});
const song=[];
get('pauseBtn').onclick=()=>state.paused=!state.paused;
get('captions').setAttribute('aria-pressed','true');
const story=episode({scene,unit,camera,canvas,env,nav,state,sound:(_,v,{note})=>song.push(note)});
const lamps=env.scaleGroup.children.filter(l=>l.name==='lamp');
assert(lamps.every(l=>l.children[3].material.opacity===0));
function frame(){
 const dt=state.paused?0:1/30;
 story.advance(dt);nav.update(1/30);
 gait.restore();gait.update(dt,{brain:story.brain},false);
 env.pedestrians.update(dt,unit.position,[],1,env.traffic.flow,true);
 story.render(dt);scene.updateMatrixWorld();camera.updateMatrixWorld();story.capture();
}
function until(predicate){
 for(let i=0;i<30*23;i++){frame();if(predicate())return;}
 assert.fail('timeout '+get('station').textContent+' '+get('meters').textContent+' '+get('listenHint').textContent);
}
function keyboard(type,code){window.dispatchEvent(Object.assign(new Event(type),{code}));}
keyboard('keydown','KeyW');frame();keyboard('keyup','KeyW');assert(camera.position.z<31);
get('autoWalk').click();
for(let i=0;i<3;i++){
 song.length=0;
 until(()=>get('listenHint').textContent==='记住灯号'&&!get('tuneGame').hidden);
 get('nightPause').click();const before=camera.position.clone();
 for(let n=0;n<100;n++)frame();
 assert.deepEqual(camera.position,before);assert.equal(song.length,0);
 get('nightPause').click();
 until(()=>!get('again').disabled);
 assert.equal(song.length,2+i);
 const seq=song.splice(0);
 const wrong=(seq[0]+1)%3;
 get('keypad').children[wrong].click();get('keypad').children[wrong].click();
 assert(get('notes').children[0].classList.hint);
 get('again').click();until(()=>!get('again').disabled);
 assert.deepEqual(seq,song);
 const projection=bone=>bone.getWorldPosition(new T.Vector3()).project(camera);
 const core=projection(env.reactorLight);
 assert(Math.abs(core.y)<.65&&Math.abs(core.x)<.6);
 for(const key of seq)keyboard('keydown','Digit'+(key+1));
 until(()=>get('circuits').children[i].classList.lit);
 for(let n=0;n<29;n++)frame();
 const head=lamps[4-2*i].children[2],target=projection(head);
 assert(Math.abs(target.x)<.3&&Math.abs(target.y)<.4);
 assert.equal(lamps.filter(l=>l.children[3].material.opacity>0).length,(i+1)*2);
 until(()=>!get('lead').hidden||!get('nightEnd').hidden);
 console.log('lamp',i+1,'on; receiver screen',target.toArray().slice(0,2));
}
assert.equal(get('souvenir').next.download,'Fenrir-Rainport.jpg');
const stars=scene.children.find(n=>n.isGroup&&n.children.some(o=>o.isPoints));
for(const aspect of [320/740,390/844,16/9,844/390]){
 camera.aspect=aspect;camera.updateProjectionMatrix();frame();
 const bounds=new T.Box3();
 const coords=stars.children.find(m=>m.isPoints).geometry.attributes.position;
 for(let i=0;i<coords.count;i++)bounds.expandByPoint(stars.localToWorld(new T.Vector3().fromBufferAttribute(coords,i)).project(camera));
 console.log('sky bounds',aspect.toFixed(2),bounds.min.toArray(),bounds.max.toArray());
 assert(bounds.max.x<.95&&bounds.min.x>-.95&&bounds.max.y<.78&&bounds.min.y>-.52);
}
console.log('keyboard + assist + replay + pause + final capture wiring PASS');

// Use the same DOM, street, GLB joints and escort camera for the second route.
gait.cancel();unit.position.set(2,0,stops[0].park);unit.rotation.y=face(stops[0]);
state.paused=false;
let outages=0;
const darkStory=episode({dark:true,scene,unit,camera,canvas,env,nav,state,sound:(_,v,o)=>{if(o.outage)outages++;}});
function runDark(done){
 for(let i=0;i<1100;i++){
  const dt=state.paused?0:1/30;
  darkStory.advance(dt);nav.update(dt);
  gait.restore();gait.update(dt,{brain:darkStory.brain,scripted:true},false);
  env.wear.update(dt);darkStory.render(dt);scene.updateMatrixWorld();
  assert(camera.position.toArray().every(Number.isFinite));
  if(done())return;
 }
 assert.fail('dark route timed out at '+get('station').textContent+' '+get('nightLine').textContent);
}
get('autoWalk').click();
for(let i=0;i<3;i++){
 runDark(()=>!get('verdict').hidden);
 assert.equal(get('station').textContent,stops[i].name);
 get('nightPause').click();
 get('choiceA').click();assert(!get('verdict').hidden);
 get('nightPause').click();
 if(i===1)keyboard('keydown','Digit2');else get('choiceA').click();
 assert(get('verdict').hidden);
}
runDark(()=>!get('lastLight').hidden);
assert.equal(get('result').textContent,'全街停电');
assert.equal(outages,3);
assert(env.wear.damaged>=3&&env.wear.depth>0);
assert(lamps.every(l=>l.children[3].material.opacity===0));
assert(env.traffic.flow.cars.every(c=>c.powerLost));
assert.equal(env.pedestrians.stats.deaths,0);
console.log('Blackout route, pause, dialogue, circuits and traffic PASS');

const back=get('returnWalk');
function waitDark(seconds){
 let frames=0;
 runDark(()=>++frames>=seconds*30);
}
function framed(point){
 camera.updateMatrixWorld();
 const screen=point.clone().project(camera);
 assert(Math.abs(screen.x)<.6&&Math.abs(screen.y)<.6&&screen.z<1,screen.toArray().join(','));
}
camera.aspect=.44;camera.updateProjectionMatrix();
back.click();waitDark(.3);
get('nightPause').click();
const held=camera.position.clone();
waitDark(1);assert(camera.position.equals(held));
get('nightPause').click();
runDark(()=>back.textContent==='按窗灯开关');
waitDark(1.6);
const pane=scene.getObjectByName('Nightfall signal');
assert(pane.visible);framed(pane.position);
keyboard('keydown','KeyE');waitDark(.2);
assert(back.disabled&&pane.material.color.r<.03);
assert(get('nightLine').textContent.includes('没亮'));
waitDark(.6);back.click();waitDark(.7);
assert.equal(get('nightLine').textContent,'');
runDark(()=>back.textContent==='去便利店'&&!back.hidden);
back.click();
runDark(()=>back.textContent==='播放留言');
waitDark(1.6);
assert(scene.getObjectByName('Two bowls').visible);
framed(new T.Vector3(-16.76,1.13,18));
back.click();waitDark(2);
assert(get('nightLine').textContent.includes('多放葱'));
get('nightPause').click();waitDark(6);get('nightPause').click();
assert(get('nightLine').textContent.includes('多放葱'));
waitDark(14);
assert(get('nightLine').textContent.includes('一起'));
runDark(()=>get('result').textContent==='尾声 · 两碗面');
assert.equal(outages,3);
assert(back.hidden&&!get('toLights').hidden);
console.log('Return walk, window switch, portrait framing, tape and pause PASS');

// Use the same scene, real navigation and GLB skeleton for the escape HUD.
{
 const {escapeGame}=await import('../dist/src/escape.js');
 const streetLamp=lamps[0];
 env.daylight(false,false);env.circuit(0,1);
 env.triggerStompWave(streetLamp.position.x,streetLamp.position.z,1);
 env.updateAtmosphere(.04,new T.Vector3());
 assert(!streetLamp.children[3].visible);
 env.updateAtmosphere(1,new T.Vector3());
 assert(streetLamp.children[3].visible);
 assert(!env.contactCar(0,0,1));
 assert(env.contactCar(-9.4,7.4,.5,true)&&env.carDamage);
 assert(!env.contactCar(-9.4,7.4,.5));
 env.restoreStreet();assert(!env.carDamage);
 unit.position.set(0,0,-10);unit.rotation.y=0;gait.cancel();
 state.escape=true;state.paused=false;
 const fresh=navigation({camera,canvas,controls:{target:new T.Vector3()},state});
 const cues=[];
 const mode=escapeGame(T,scene,env,unit,fresh,(_,v,o)=>cues.push(o.cue),get('foley'),()=>{});
 const r=mode.run;
 assert.equal(camera.position.y,1.7);
 assert(r.locked);get('runGo').click();assert(!r.locked);
 get('runDash').onpointerdown({pointerId:2});assert(r.sprint);
 get('runDash').dispatchEvent(Object.assign(new Event('lostpointercapture'),{pointerId:2}));
 assert(!r.sprint);
 window.dispatchEvent(Object.assign(new Event('keydown'),{code:'KeyW',repeat:false}));
 for(let i=0;i<20;i++){
   fresh.update(.033);mode.tick(.033);gait.restore();gait.update(.033,{brain:r},false);
 }
 assert(cues.includes('heart'));assert(camera.position.z<31);
 get('runPause').click();const frozen=r.time;
 fresh.update(.1);mode.tick(.1);assert.equal(r.time,frozen);
 get('runGo').click();
 for(const s of r.stops){r.view(s.x,s.z,0,0);mode.tick(.033);}
 assert.equal(r.result,'safe');assert(!get('escapeSheet').hidden);
 console.log('Escape input, lights, vehicle, HUD, signal and extraction PASS');
}
