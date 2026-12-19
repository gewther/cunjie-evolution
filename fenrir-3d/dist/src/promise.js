import {actClock,lookDwell,turnDistance} from './actClock.js';
const fen='芬里尔',courier='格维',dispatch='调度台';
const promise='我说了，这一脚不落你身上。';
const instruction='别回头，贴着车门进去。';

export function promiseAct(emit){
  const act=actClock(emit),{at,line,cue,ask}=act;
  let deal=false,muted=false,corner=false,anchor=0,lookYaw=0,broken=false;
  const reflections=lookDwell(1,()=>emit('reflection'));
  const face=lookDwell(1.5,()=>emit('face','看这么紧，是在猜我先抬哪只脚？'));
  ask(8,7,['示弱求饶','谈条件','沉默'],2,(i,t)=>{
    deal=i===1;
    if(i===0){
      line(t,courier,'我害怕……你刚才点头了，放我走吧。');
      line(t+3,fen,'这么紧张干嘛。答应你的事，我从来都算话。');
      line(t+6,fen,promise);
    }else if(i===1){
      line(t,courier,'车里有电台，我把街口让给你，不叫人。');
      cue(t+2.7,'chuckle');
    }else{
      line(t,fen,'怎么哑巴了？刚才喊我名字的时候，声音不是挺清楚的？');
      line(t+3.7,fen,promise);
    }
  });
  line(22,dispatch,instruction,'whisper');
  line(24,fen,instruction);
  ask(22,5,['压低声音回调度台','立刻伸手关掉耳麦','直接往轿车方向冲'],0,(i,t)=>{
    const start=Math.max(26,t);
    muted=i===1;
    if(i===0){
      line(start,courier,'别说了，他在听——');
      line(start+1.5,fen,'他让你别回头。可你刚才听见我叫你，还是转过来了。');
    }else if(i===1){
      cue(t,'mute');
      line(start,fen,'手挺快。可惜你眼睛早就往那辆车瞟了三次了。');
    }else cue(t,'rush');
    const hit=i===2?Math.max(29.4,t+1.15):34;
    if(deal)line(hit-2.1,fen,'你不是说车里有电台吗？那我帮你关掉。');
    cue(hit-.9,'carWindup');
    cue(hit,'carHit',i===2);
    cue(hit+.4,'carCut');
    line(hit+.65,fen,'你看。我说了，这一脚不落你身上。');
    line(37.2,fen,'路没了。现在，你不用赶着走了。还剩几秒呢。选吧，格维。');
    if(!muted)for(let next=hit+1.9;next<48;next+=1.5)at(next,()=>{if(next<staticEnd)emit('static');});
  });
  let staticEnd=Infinity;
  at(41,()=>ask(41,7,['抬手留在原地：「我不走，把脚放下」','趁黑沿主道往南硬跑',
    '扔掉'+(muted?'亮屏手机':'耳麦')+'，侧退进断电门廊——不回头'],0,resolve));
  function fatal(t,result){
    cue(t-.5,'prepareFatal');
    cue(t,'fatal');
    at(t+1.05,()=>act.end(result));
  }
  function resolve(i,t){
    staticEnd=t;
    if(i===0){
      line(t,courier,'我听你的，我不跑……你把脚放——');
      line(t+2.65,fen,'上一脚不算。这脚才归你。');
      fatal(t+4.65,'算话');
    }else if(i===1){
      cue(t,'runSouth');cue(t+1.45,'tailStrike');
      fatal(t+2.35,'尺度差');
    }else{
      cue(t,'discard',muted?'phone':'headset');
      cue(t,'retreat');
      at(t+1.35,()=>{corner=true;anchor=lookYaw;emit('guard');});
      line(t+3.35,fen,'格维。');
      at(t+7.35,()=>{
        if(!corner)return;
        corner=false;
        emit('chip');emit('leave');
        line(t+8.05,fen,'……学聪明了啊，格维。下次再叫你，看你回不回头。');
        at(t+12.7,()=>act.end('暗角'));
      });
    }
  }
  return Object.assign(act,{

    input(dt,look){
      if(act.ended||dt<=0)return;
      lookYaw=look.yaw;
      if(corner&&turnDistance(lookYaw,anchor)>Math.PI/4){
        corner=false;broken=true;
        emit('caught');fatal(act.time+1.12,'回头');
      }
      if(!corner&&!broken&&act.time<41){
        reflections(dt,look.reflection);
        face(dt,look.face);
      }
    }
  });
}
