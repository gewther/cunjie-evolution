'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {fenrirToeLoadFrame,fenrirToeLiftFrame,createFenrirDirector,createFenrirRoadMaterials,fenrirEnemyKind,fenrirEnemyPose,fenrirFootRegistration}=require('../src/fenrir-mechanical-presence.js');
const {createFenrirOverdrive}=require('../src/fenrir-overdrive.js');

assert.equal(fenrirToeLiftFrame(120,240),0);
assert.equal(fenrirToeLiftFrame(0,240),8);
assert.equal(fenrirToeLiftFrame(91.2,240),4);
assert.equal(fenrirToeLiftFrame(0,0),0);
assert.equal(fenrirToeLoadFrame(0,0,0),0);
assert.equal(fenrirToeLoadFrame(1,1,0),8);
assert(fenrirToeLoadFrame(.3,1,.02)>fenrirToeLoadFrame(.3,1,.5));
assert(fenrirToeLoadFrame(.8,0,.5)>fenrirToeLoadFrame(.2,0,.5));
const d=createFenrirDirector();
const launches=[];
const state={thrill:100};
const enemy={x:20,alive:()=>true};
const combat=createFenrirOverdrive(state,{
 boost(){},restore(){},expired(){},valid:()=>true,retarget:()=>enemy,
 targetY:()=>900,hit(){assert.fail('target outside test trajectory');},fullEffects:()=>false,
 launch(index){launches.push(index);d.launch(index);}
});
assert(combat.start());d.start(false);
assert(d.intro>0&&d.core===1);
assert(combat.pressEmp(20,80,[enemy]),'controls work during intro');
function frame(dt,reduced=false){
 const hold=reduced?0:Math.min(dt,d.intro);
 d.tick(dt,state.thrill,state.overdrive,reduced);
 combat.tick(dt,hold);
}
for(let i=0;i<32;i++)frame(.02);
assert(Math.abs(state.overdriveLeft-7)<1e-8);
assert(combat.pressSalvo(0,-8,[enemy]));d.openBay(false);
assert.equal(launches.length,0);
frame(.01);assert.deepEqual(launches,[0]);
assert(d.bay>0&&d.flash[0]>0);
for(let i=0;i<20;i++)frame(.01);
assert.deepEqual(launches,[0,1,2]);
assert(state.overdriveLeft<7);
const freeze=state.overdriveLeft;
d.tick(0,state.thrill,state.overdrive,false);assert.equal(state.overdriveLeft,freeze);
d.land(.9,false);assert(d.impact>0);
d.reset();combat.stop();
assert.equal(d.bay+d.impact+d.intro+d.flash[0]+d.flash[1],0);
assert.equal(combat.missiles.length,0);
assert(combat.start());d.start(true);
frame(.02,true);assert(state.overdriveLeft<7);
d.openBay(true);assert.equal(d.bay,0);

const road=createFenrirRoadMaterials();
const first=road.deposit('crack',35,180,800,0,.65);
assert.equal(first.worldX-820,15);
assert.equal(road.deposit('crack',15,180,820,1,.85),first);
assert(first.force>.85);
road.deposit('robot',12,180,800,0);
road.deposit('polymer',40,179,800,0);
road.decay(7.6);
assert.deepEqual(road.marks.map(x=>x.kind),['robot','polymer']);
road.decay(8.1);assert.equal(road.marks.length,0);
for(let i=0;i<29;i++)road.deposit('polymer',i*27,180,800,i);
assert.equal(road.marks.length,18);
road.clear();assert.equal(road.marks.length,0);

for(let i=0;i<5;i++){
 const rear=fenrirFootRegistration(true,i,3,206,8);
 assert.equal(rear.dy-3,198);
 assert.equal(rear.scale,fenrirFootRegistration(false,i,3,206,8).scale);
}
assert.equal(fenrirFootRegistration(false,3,3,206,8).dx,0);
assert.equal(fenrirEnemyKind(2,0,false),'polymer');
assert.equal(fenrirEnemyKind(5,0,false),null);
assert.equal(fenrirEnemyKind(5,1,false),'robot');
assert.equal(fenrirEnemyKind(5,0,true),'robot');
for(const kind of ['robot','polymer']){
 const b={z:1,fenrirMechanical:kind==='robot',alive:()=>true};
 assert.equal(fenrirEnemyPose(b,true,0),3);
 assert.equal(fenrirEnemyPose({...b,knocked:true},false,0),4);
 assert.equal(fenrirEnemyPose({...b,alive:()=>false},false,0),5);
}

const root=path.resolve(__dirname,'..');
const {installFenrirRuntime,buildFenrirRuntime}=require('./build_fenrir.cjs');
const raw=fs.readFileSync(path.join(root,'dist-release/game/data/touch-v1-free.js'),'utf8');
const legacy=JSON.parse(raw.slice(raw.indexOf('=')+1).trim().replace(/;$/,''));
assert(!legacy.includes('buildFenrirMechanicalAtlas'));
const html=installFenrirRuntime(legacy,buildFenrirRuntime(root),'ptime = performance.now();\nmainloop();');
assert(html.includes('window.xlFenrirState?.drawMechanicalEnemy?.(b)'));
assert(html.includes('window.xlFenrirState?.mechanicalHit?.(b,dead)'));
assert(!html.match(/mechanicalHit = function\(b,dead\)[\s\S]*?if\(dead\)b.eliminated=true;/));
assert(html.includes('pointer-events:none'));
assert(html.includes('m.worldX-cameraX()'));
assert(legacy.includes('freeContact.squash()*(freeIsFenrir?.72:1)'));
assert(html.includes('const squash=freeIsFenrir ? 0 : freeContact.squash(),extra='));
const bridge=fs.readFileSync(path.join(root,'src/fenrir-scene-bridge.js'),'utf8');
assert(bridge.includes('geometry.frontOffsets[frame]'));
assert(bridge.includes('forLanding ? 3 : frontFrame'));
console.log('Fenrir P9 timing, launch, enemy lifecycle, rigid foot registration, material and isolation tests passed.');
