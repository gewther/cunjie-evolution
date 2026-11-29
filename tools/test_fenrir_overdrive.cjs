'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createFenrirOverdrive} = require('../src/fenrir-overdrive.js');
const {buildFenrirRuntime, installFenrirRuntime} = require('./build_fenrir.cjs');

const bug = (x, hp = 1) => ({x, hp, alive() { return this.hp > 0; }});
function fixture(full = true) {
 const state = {thrill:99, overdrive:false};
 const mechanics = {speed:2400, fatigue:34};
 const enemies = [bug(51),bug(82),bug(114)];
 const hits = [];
 const p8 = createFenrirOverdrive(state, {
  boost() {
   const prior = {...mechanics};
   Object.assign(mechanics, {speed:3000,fatigue:0});
   return prior;
  },
  restore:prior => Object.assign(mechanics,prior),
  expired:() => { state.thrill = 0; },
  valid:b => !!b?.alive() && b.x >= 0 && b.x < 400,
  retarget:x => enemies.filter(b => b.alive() && b.x < 400)
   .sort((a,b) => Math.abs(a.x-x)-Math.abs(b.x-x))[0],
  targetY:() => 175,
  hit:b => {assert(b.alive()); b.hp--; hits.push(b);},
  fullEffects:() => full
 });
 const advance = n => {for (let i=0;i<n;i++)p8.tick(.01);};
 return {state,mechanics,enemies,hits,p8,advance};
}
{
 const {state,mechanics,p8,advance}=fixture();
 assert.equal(p8.start(),false);
 assert.equal(p8.pressEmp(30,60,[]),false);
 assert.equal(p8.pressSalvo(30,60,[bug(80)]),false);
 state.thrill=100;
 assert.equal(p8.start(),true);
 assert.equal(p8.start(),false);
 assert.equal(state.overdriveLeft,7);
 assert.deepEqual(mechanics,{speed:3000,fatigue:0});
 advance(699);
 assert(state.overdrive);
 advance(1);
 assert.equal(state.overdriveLeft,0);
 assert.equal(state.thrill,0);
 assert.deepEqual(mechanics,{speed:2400,fatigue:34});
 state.thrill=100;
 assert.equal(p8.start(),false);
 advance(126);
 assert.equal(p8.start(),true);
}
{
 const {state,enemies,p8,advance}=fixture();
 state.thrill=100;
 p8.start();
 assert.equal(p8.pressEmp(51,60,enemies),true);
 assert.equal(p8.pressEmp(114,60,enemies),false);
 assert(p8.isSuppressed(enemies[0]));
 assert(p8.isSuppressed(enemies[1]));
 assert(!p8.isSuppressed(enemies[2]));
 assert.equal(enemies[0].hp,1);
 advance(119);
 assert(p8.isSuppressed(enemies[0]));
 advance(1);
 assert(!p8.isSuppressed(enemies[0]));
 p8.stop();
 assert.equal(state.empUsed,false);
 assert.equal(p8.emp,null);
 assert(p8.start());
 assert(p8.pressEmp(114,60,enemies));
}
{
 const {state,mechanics,enemies,p8,advance}=fixture();
 state.thrill=100;
 p8.start();
 p8.pressEmp(51,60,enemies);
 assert(p8.pressSalvo(50,64,[enemies[0]]));
 assert(p8.missiles.every(m=>m.target===enemies[0]));
 p8.landing(510,90,.7);
 p8.stop();
 assert.equal(p8.missiles.length,0);
 assert.equal(p8.cracks.length,0);
 assert(!p8.isSuppressed(enemies[0]));
 assert(!state.overdrive&&!state.empUsed&&!state.salvoUsed);
 assert.deepEqual(mechanics,{speed:2400,fatigue:34});
 state.finished=true;
 advance(150);
 assert.equal(p8.start(),false);
}
for(const full of [true,false]){
 const {state,enemies,hits,p8,advance}=fixture(full);
 state.thrill=100;
 p8.start();
 assert.equal(p8.pressSalvo(80,64,[]),false);
 assert(p8.pressSalvo(80,64,enemies));
 assert.equal(p8.pressSalvo(80,64,enemies),false);
 assert.deepEqual(p8.missiles.map(m=>m.target),enemies);
 advance(10);
 assert.equal(p8.missiles.some(m=>m.trail.length>0),full);
 enemies[0].x=410;
 advance(220);
 assert.equal(p8.missiles.length,0);
 assert.deepEqual(new Set(hits),new Set(enemies.slice(1)));
 assert.equal(hits.length,2);
 for(let i=0;i<8;i++)p8.landing(600+i,90,.6);
 assert.equal(p8.cracks.length,6);
 assert.equal(p8.cracks[0].worldX,602);
 advance(361);
 assert.equal(p8.cracks.length,0);
 p8.stop();
 assert.equal(state.salvoUsed,false);
}
const root=path.resolve(__dirname,'..');
const release=path.join(root,'dist-release/game');
const raw=fs.readFileSync(path.join(release,'data/touch-v1-free.js'),'utf8');
const legacy=JSON.parse(raw.slice(raw.indexOf('=')+1).trim().replace(/;$/,''));
const host=fs.readFileSync(path.join(release,'scripts/impact-host-3.js'),'utf8');
const anchor='ptime = performance.now();\nmainloop();';
const runtime=buildFenrirRuntime(root);
const fenrir=installFenrirRuntime(legacy,runtime,anchor);
assert(!legacy.includes('createFenrirOverdrive'));
assert(host.includes(JSON.stringify(runtime)));
assert.match(fenrir,/if \(window\.xlFenrirState\?\.isSuppressed\(b\)\) continue;/);
assert.match(fenrir,/hurt_bug\(b,b===target\?4:2,bugs\.indexOf\(b\)\)/);
assert.match(fenrir,/combat\.landing\(event\.x[^\n]+\+cameraX\(\)/);
assert.match(fenrir,/if\(!canAct\(\)\)return;[\s\S]{0,1900}combat\.tick\(dt,hold\)/);
console.log('Fenrir Overdrive tests passed: lifecycle, EMP, guided salvo, contact budget, low effects and release wiring.');
