// Process cues at their authored timestamps even when a frame crosses several.
export function actClock(emit){
  let time=0,queue=[],choice=null,ended=false;
  function at(when,run){
    queue.push({when,run});
    queue.sort((a,b)=>a.when-b.when);
  }
  function select(index){
    if(!choice||!Number.isInteger(index)||index<0||index>=choice.options.length)return false;
    const {resolve}=choice;
    choice=null;
    resolve(index,time);
    return true;
  }
  return {
    at,
    line(when,speaker,text,mood){at(when,()=>emit('line',{speaker,text,mood}));},
    cue(when,event,value){at(when,()=>emit(event,value));},
    ask(when,duration,options,fallback,resolve){
      at(when,()=>{
        const window={options,end:when+duration,resolve};
        choice=window;
        at(window.end,()=>{if(choice===window)select(fallback);});
      });
    },
    end(result){ended=true;choice=null;queue=[];emit('end',result);},
    get time(){return time;},get choice(){return choice;},get ended(){return ended;},
    select,
    update(dt){
      if(ended||!(dt>0)||!Number.isFinite(dt))return;
      const next=time+dt;
      while(queue.length&&queue[0].when<=next+1e-9){
        const {when,run}=queue.shift();
        time=Math.max(time,when);run();
      }
      time=next;
    }
  };
}
// Pitch is positive up. The input yaw uses Three.js YXZ convention.
export const turnDistance=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
export function lookDwell(seconds,trigger){
  let elapsed=0,used=false;
  return (dt,looking)=>{
    if(used||dt<=0)return;
    elapsed=looking?elapsed+dt:0;
    if(elapsed+1e-9>=seconds){used=true;trigger();}
  };
}
export function actView({reduced=false,steps=0,fallen=0,shake=0}={}){
  return reduced?{bob:0,roll:0,shake:0,drop:.98*fallen}:{
    bob:.044*Math.sin(Math.PI*steps)**2,roll:.18*fallen,shake,drop:1.25*fallen
  };
}
