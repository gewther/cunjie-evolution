// Additive rotations in the rig's neutral frame. Motion restores these joints
// before the mixer runs. No root displacement or edits to foot contacts.
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
const pulse=(t,a,b,c,d)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)));
const names=['冲天欢呼','左右热身','歪头打量','招手致意'];
export function flair({head,chest,spine,tails,legs,root}){
  const current=new Float64Array(21),goal=current.slice();
  let clock=0,delay=1.6,near=false,index=1,manual=0,act=-1,time=0,side=1;
  // Short physical memories, in simulation seconds. A new movement always
  // wins over a follow-through and never has to wait for a performance.
  let reaction=-1,rest=0,lastLeap=-20,lastPose=-20;
  function finish(p){
    if(p.kind==='leap'){
      reaction=clock-lastLeap<4.5?0:4;
      lastLeap=clock;
    }else if(p.brake)reaction=5;
    else reaction=-1;
    rest=0;
  }
  let request=-1,turn=0,pace=0;
  function reset(){
    reaction=-1;lastLeap=lastPose=-20;rest=0;current.fill(0);turn=pace=time=0;near=false;delay=1.6;act=request=-1;
  }
  function show(){
    request=manual++%names.length;
    return names[request];
  }
  function update(dt,input,p,weight){
    if(input.scripted){reset();return;}
    const walking=p&&(p.kind==='walk'||p.kind==='close');
    const idle=!p&&weight>.9;
    const follow=input.observer;
    const dx=follow?follow.x-root.position.x:0,dz=follow?follow.z-root.position.z:0;
    const range=follow?Math.hypot(dx,dz)/root.scale.x:Infinity;
    const angle=Math.atan2(dx,dz)-root.rotation.y;
    const bearing=Math.atan2(Math.sin(angle),Math.cos(angle));
    const visible=Math.abs(bearing)<1.48;
    if(dt>0){
      clock+=dt;
      if(range>30)near=false;
      if(!idle){act=reaction=-1;rest=0;}
      else{
        rest+=dt;
        delay-=dt;
        const greet=!near&&range<25&&visible;
        if(reaction>=0&&rest>=.18&&request<0&&!greet){
          if(clock-lastPose>3.2||reaction===0){
            act=reaction;time=0;side=-side;lastPose=clock;
            input.onReaction?.(act===0?'combo':act===4?'salute':'brake');
          }
          reaction=-1;
        }
        if(request>=0||greet||(act<0&&delay<=0&&reaction<0)){
          reaction=-1;
          act=request>=0?request:greet?3:index;
          if(request>=0)input.onShow?.(names[act]);
          // Skip the last pose, vary the next choice with elapsed simulation time.
          index=(act+1+Math.floor((clock*13.37%1)*3))%names.length;
          if(greet)near=true;
          request=-1;time=0;
          side=visible&&follow?(bearing>0?1:-1):-side;
        }
        time+=dt;
        if(time>=2.45&&act>=0){act=-1;delay=1.5+1.6*Math.abs(Math.sin(clock*4));}
      }
      turn+=((walking?clamp(.5+p.omega*1.24)*2-1:0)-turn)*(1-Math.exp(-11*dt));
      pace+=((p?.sprint?1:0)-pace)*(1-Math.exp(-8*dt));
    }
    goal.fill(0);
    // Slots: head, chest, spine, paired upper arm / forearm, five tail links.
    const t=time,s=side,a=s>0?8:11,b=s>0?11:8;
    const hit=pulse(t,0,.34,1.68,2.22),late=pulse(t,.18,.62,1.79,2.36);
    let flick=0;
    if(idle){
      const attention=visible?ease((34-range)/13):0;
      goal[0]=.47*attention;
      goal[1]=bearing*.61*attention+.07*Math.sin(clock*1.8);
      goal[4]=bearing*.18*attention;
      goal[9]=goal[12]=-.13;
      if(act===0){
        // Cock the elbow before a quick overhead fist pump and a smaller echo.
        const spring=pulse(t,0,.25,.31,.55),punch=pulse(t,.25,.52,.83,1.28)+.78*pulse(t,1,1.28,1.49,2.05);
        goal[6]=.22*spring-.12*punch;
        goal[0]-=.33*punch;goal[5]=-s*.14*punch;
        goal[a]=-.54*hit-2.25*punch;goal[a+1]-=1.41*hit-1.24*punch;
        goal[a+2]=s*.34*hit;goal[b]=.54*hit;goal[b+1]-=.75*hit;
        flick=late;
      }else if(act===1){
        const jab=pulse(t,.28,.5,.57,.99),cross=pulse(t,.93,1.12,1.26,1.71);
        goal[4]+=s*.4*(jab-cross);goal[6]=.14*late;
        goal[a]=-.68*hit-.97*jab;goal[b]=-.68*hit-.97*cross;
        goal[a+1]-=1.65*hit-1.5*jab;goal[b+1]-=1.65*hit-1.5*cross;
        goal[1]-=s*.25*(jab-cross);flick=cross-jab;
      }else if(act===2){
        goal[0]+=.21*hit;goal[2]=s*.34*(hit-1.47*pulse(t,1.04,1.43,1.78,2.21));
        goal[6]=.33*late;goal[7]=s*.12*late;
        goal[a]=goal[b]=.58*late;goal[a+1]-=.55*late;goal[b+1]-=.55*late;
        flick=.55*late;
      }else if(act===4){
        // Raise the right hand to the temple, snap it out, lift the chin.
        const snap=pulse(t,.58,.79,1.05,1.45);
        goal[11]=-.64*hit-.64*snap;goal[12]-=2.29*hit-.85*snap;
        goal[13]=-.65*hit-.24*snap;goal[20]=.14*hit-.27*snap;
        goal[0]-=.2*late;goal[2]=-.14*late;goal[4]+=.2*late;
        goal[8]=.34*late;goal[9]-=.52*late;flick=hit;
      }else if(act===5){
        // A single shoulder shake after braking.
        const shrug=pulse(t,0,.22,.28,.82);
        goal[5]=s*.18*(shrug-pulse(t,.38,.64,.73,1.12));
        goal[6]=.16*shrug-.11*late;goal[0]=.18*shrug;
        goal[a]=.51*shrug;goal[b]=-.61*shrug;
        goal[b+1]-=1.18*shrug;goal[b+2]=-.34*s*shrug;flick=shrug;
      }else if(act===3){
        const wag=Math.sin(10.8*(t-.5))*pulse(t,.43,.65,1.66,1.96);
        goal[a]=-1.29*hit;goal[a+1]-=1.47*hit;goal[a+2]=s*.56*hit;
        goal[s>0?19:20]=s*.53*wag;
        goal[2]=s*.15*late;goal[0]+=.14*pulse(t,.49,.68,.78,1.02);
        goal[7]=-s*.1*late;flick=late;
      }
    }
    if(walking){
      goal[1]=.44*turn;goal[4]=.2*turn;goal[5]=-.17*turn;
      goal[3]=.18*pace;goal[0]=-.1*pace;
      const drive=-p.sign*Math.cos(Math.PI*p.time/p.duration)*pace;
      goal[8]=drive*.34;goal[11]=-drive*.34;
      goal[9]=-.97*pace+.19*drive;goal[12]=-.97*pace-.19*drive;
      goal[10]=.21*pace;goal[13]=-.21*pace;
      if(p.kind==='close')goal[6]=.18*Math.sin(2*Math.PI*p.time/p.duration);
    }
    for(let i=0;i<5;i++)if(idle||walking)
      goal[14+i]=(.039+.064*flick+.04*pace)*Math.sin(clock*(walking?5:3)-i*.69)-turn*.084;
    for(let i=0;i<current.length;i++){
      const rate=p&&!walking?28:i<3?21:i<8?12:i<14?17:14-(i-14)*2;
      current[i]+=(goal[i]-current[i])*(1-Math.exp(-rate*dt));
    }
    const c=current;
    head.rotateX(c[0]);head.rotateY(c[1]);head.rotateZ(c[2]);
    chest.rotateX(c[3]);chest.rotateY(c[4]);chest.rotateZ(c[5]);
    spine.rotateX(c[6]);spine.rotateZ(c[7]);
    legs.forEach(({arm,forearm},i)=>{
      const j=8+i*3;
      arm.rotateZ(-c[j+2]);arm.rotateX(c[j]);arm.rotateY(c[19+i]);forearm.rotateX(c[j+1]);
    });
    tails.forEach((bone,i)=>bone.rotateZ(c[14+i]));
  }
  return {update,reset,show,finish};
}
