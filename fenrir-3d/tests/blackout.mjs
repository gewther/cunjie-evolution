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
      advance(7);assert.equal(game.phase,'choice');
      game.choose(3);assert.equal(game.phase,'choice');
      game.choose((bits>>i)&1);game.choose(0);
      assert.equal(game.phase,'switch');
      const before=cuts.length;
      advance(1);game.update(0,0);assert.equal(cuts.length,before);
      advance(6);
    }
    advance(8);assert.equal(game.phase,'end');
    assert.equal(game.ending,bits&4?'北岸留灯':bits&2?'全街停电':'只剩书店');
    assert.deepEqual(game.power,[false,!(bits&6),!!(bits&4)]);
    assert.equal(new Set(cuts).size,cuts.length);
    assert.equal(cuts.length,3-game.power.filter(Boolean).length);
  }
}
console.log('32 combinations of choices and frame rates PASS');
