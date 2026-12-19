import assert from 'node:assert/strict';
import {verdictAct} from '../dist/src/verdict.js';
import {complicityKey,readComplicity,writeComplicity,outcomes,aftermath,dispatchName,implicated} from '../dist/src/complicity.js';

for(const rate of [10,30,60,120]){
  for(const mode of [0,1,2,3,'timeout','exit']){
    const history=[],save=new Map();
    const local={setItem:(key,value)=>save.set(key,value),getItem:key=>save.get(key)};
    assert.equal(readComplicity(local),'none');
    const game=verdictAct((event,value)=>history.push([game.time,event,value]),local);
    game.update(0);
    assert.equal(game.time,0);
    let chosen=false;
    while(!game.ended&&game.time<90){
      const {time}=game;
      if(game.choice&&typeof mode==='number'&&!chosen){
        const before=game.time;
        game.update(0);
        assert.equal(game.time,before);
        assert(game.select(mode));assert(!game.select(0));chosen=true;
      }
      const look=time>22.4&&time<24||mode==='exit'&&time>=36.2;
      game.input(1/rate,{exit:look});
      game.update(1/rate);
    }
    const first=event=>history.find(row=>row[1]===event);
    const index=typeof mode==='number'?mode:0,result=outcomes[index];
    assert.equal(first('end')[2],result);
    assert.equal(first('decision')[2].saved,true);
    assert.equal(save.get(complicityKey),result);
    assert.equal(readComplicity(local),result);
    assert.equal(dispatchName(result),index<2?'07':'格维');
    assert.equal(implicated(result),index<2);
    assert(aftermath[result]&&first('aside'));
    for(const text of ['上次是我点头放你走。这次换你点头，格维。','我……我也得……','快一点哦。雨越下越大了。']){
      assert(history.some(([,event,line])=>event==='line'&&line.text===text));
    }
    if(index===0){
      assert(Math.abs(first('stepAside')[0]-first('witnessHit')[0]-2.2)<1e-8);
      assert(history.some(e=>e[2]?.text==='走吧，格维。别装没看见——这次可是你点的头。'));
    }
    if(index===2)assert(first('releaseWitness')&&!first('witnessHit'));
    if(index===3)assert(first('smash')&&first('defianceHit'));
    if(mode==='timeout')assert.equal(first('decision')[0],48);
    if(mode==='exit')assert(first('decision')[0]>=40&&first('decision')[0]<41);
  }
  console.log(rate+' Hz verdict choices, continuous exit gaze, pause and storage PASS');
}
const denied={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};
assert.equal(readComplicity(denied),'none');
assert.equal(writeComplicity('defied',denied),false);
assert.equal(writeComplicity('bad',denied),false);
assert.equal(readComplicity({getItem:()=>'{invalid}'}),'none');
