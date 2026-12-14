import assert from 'node:assert/strict';
import {blackout} from '../dist/src/blackout.js';
for(const hz of [15,30,60,120]){
  for(let bits=0;bits<8;bits++){
    const cuts=[],game=blackout(i=>cuts.push(i));
    const advance=seconds=>{for(let i=0;i<hz*seconds;i++)game.update(1/hz,1);};
    for(let i=0;i<3;i++){
      assert.equal(game.stage,i);
      advance(1);assert.equal(game.phase,'walk');
      game.ready=true;game.update(1,3);assert.equal(game.phase,'walk');
      advance(17);assert.equal(game.phase,'choice');
      game.choose(3);assert.equal(game.phase,'choice');
      game.choose((bits>>i)&1);game.choose(0);
      assert.equal(game.phase,'switch');
      const before=cuts.length;
      advance(1);game.update(0,0);assert.equal(cuts.length,before);
      advance(7);
    }
    advance(14);assert.equal(game.phase,'end');
    assert.equal(game.ending,bits&4?'北岸留灯':bits&2?'全街停电':'只剩书店');
    assert.deepEqual(game.power,[false,!(bits&6),!!(bits&4)]);
    assert.equal(new Set(cuts).size,cuts.length);
    assert.equal(cuts.length,3-game.power.filter(Boolean).length);
  }
}
console.log('32 combinations of choices and frame rates PASS');

const {lastFerry}=await import('../dist/src/lastFerry.js');
for(const bits of [0,1,2,3,4,5,6,7]){
  const sounds=[],cue=s=>sounds.push(s);
  const game=blackout(()=>{},cue);
  for(let i=0;i<3;i++){
    game.ready=true;
    game.update(.01,0);game.update(17,0);
    if(i===1)assert.deepEqual(sounds.slice(-4),['click','click','horn','horn']);
    const before=game.caption();
    game.update(9,0);assert.notEqual(game.caption(),before);
    game.choose((bits>>i)&1);
    game.update(8,0);
  }
  game.update(13,0);
  const old=game.power.slice();
  const trip=lastFerry(game,cue);
  trip.press();assert(trip.auto);trip.manual();assert(!trip.auto);
  trip.locate(-14,18);assert(!trip.at);
  trip.locate(-14,-4);trip.press();trip.press();
  assert.equal(trip.part,'book');
  assert.equal(trip.caption().includes('灯没亮'),!game.power[1]);
  trip.update(.7);trip.press();
  assert(trip.locked);
  trip.update(1);assert.equal(trip.caption(),'');
  trip.update(3);assert.equal(trip.caption().includes('他到了'),game.power[2]);
  trip.update(6);assert.equal(trip.part,'shop');
  trip.locate(-14,18);trip.press();
  trip.update(2);assert(trip.caption().includes('多放葱'));
  trip.update(8);assert.equal(trip.caption().includes('一碗就够了'),!game.power[2]);
  trip.update(6);assert.equal(trip.caption().includes('一起'),!(bits&1));
  trip.update(3);assert.equal(trip.part,'free');
  assert.deepEqual(game.power,old);
  assert.equal(sounds.at(-1),'hum');
}
console.log('All eight return walks, hesitation, audio cues and remembered choices PASS');
