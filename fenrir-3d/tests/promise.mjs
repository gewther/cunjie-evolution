import assert from 'node:assert/strict';
import {promiseAct} from '../dist/src/promise.js';
import {actView,turnDistance} from '../dist/src/actClock.js';

const hz=[10,30,60,120];
function run(rate,a,b,c,turn=0){
  const events=[];
  const game=promiseAct((event,data)=>events.push([game.time,event,data]));
  const step=1/rate;
  let selected=0,guard=Infinity;
  while(!game.ended&&game.time<65){
    const current=game.choice;
    if(current&&current.end!==selected){
      selected=current.end;
      const index=({15:a,27:b,48:c})[selected];
      if(index!==null)assert(game.select(index));
    }
    if(events.at(-1)?.[1]==='guard')guard=events.at(-1)[0];
    if(guard<Infinity&&game.time>guard+.4)game.input(step,{yaw:turn});
    else game.input(step,{yaw:0,reflection:game.time<1.4,face:game.time>1.5&&game.time<3.6});
    game.update(step);
  }
  const first=type=>events.find(e=>e[1]===type);
  const has=text=>events.some(e=>e[2]?.text===text);
  const hit=first('carHit'),cut=first('carCut');
  assert(hit&&cut&&Math.abs(cut[0]-hit[0]-.4)<1e-8);
  if(b===2){assert(hit[0]<34&&hit[2]);assert(first('rush'));}
  else assert.equal(hit[0],34);
  assert.equal(!!first('static'),b!==1);
  assert(first('reflection')&&first('face'));
  assert(has('你看。我说了，这一脚不落你身上。'));
  assert.equal(events.filter(e=>e[2]?.text==='别回头，贴着车门进去。').length,2);
  if(a===1)assert(has('你不是说车里有电台吗？那我帮你关掉。'));
  else assert(has('我说了，这一脚不落你身上。'));
  return {first,events};
}
for(const rate of hz){
  for(const a of [0,1,2,null])for(const b of [0,1,2,null])for(const c of [0,1,2,null]){
    const {first}=run(rate,a,b,c);
    assert.equal(first('end')[2],c===1?'尺度差':c===2?'暗角':'算话');
    if(c===2){
      assert.equal(first('discard')[2],b===1?'phone':'headset');
      assert(Math.abs(first('chip')[0]-first('guard')[0]-6)<1e-8);
    }
    if(c===1)assert(first('tailStrike'));
  }
  const tripped=run(rate,0,0,2,Math.PI/4+.01).first;
  assert.equal(tripped('end')[2],'回头');
  assert(!tripped('chip'));
  assert.equal(run(rate,0,0,2,Math.PI/4-.01).first('end')[2],'暗角');
  console.log(rate+' Hz promise choices, static cutoff, gaze, guard and endings PASS');
}
assert(turnDistance(-Math.PI+.01,Math.PI-.01)<.021);
assert.deepEqual(actView({reduced:true,steps:.5,fallen:1,shake:.08}),{bob:0,roll:0,shake:0,drop:.98});
assert(actView({steps:.5,fallen:1,shake:.08}).roll>0);
