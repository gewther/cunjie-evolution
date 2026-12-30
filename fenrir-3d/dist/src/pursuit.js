import {clearance} from './footprint.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

// All timings are in simulation seconds. Never retarget in the final 0.8 s.
export const styles={
  calm:{land:5.9,lead:.95,wait:1.3,shift:1.1,resume:1.6,grace:7},
  wry:{land:7.2,lead:.35,wait:1,shift:2.35,resume:4.6,grace:5},
  bold:{land:5.1,lead:.5,wait:.18,shift:1.45,resume:1.6,grace:4}
};
const basic={...styles.calm,lead:.65,shift:1.8};

export function pursuit(player){
  let lastX=player.x,lastZ=player.z,vx=0,vz=0,cooldown=0,wasInside=false;
  let lastSide=0,repeats=0;
  return {
    temper:null,
    attack:null,stagger:0,nearMiss:0,caught:false,inside:false,roof:Infinity,
    advance(dt){
      if(!dt)return;
      const blend=1-Math.exp(-dt*9);
      vx+=(clamp((player.x-lastX)/dt,-6.4,6.4)-vx)*blend;
      vz+=(clamp((player.z-lastZ)/dt,-6.4,6.4)-vz)*blend;
      lastX=player.x;lastZ=player.z;
      cooldown=Math.max(0,cooldown-dt);
      this.stagger=Math.max(0,this.stagger-dt);
      this.nearMiss=Math.max(0,this.nearMiss-dt);
    },
    predict(a=this.attack){
      const lead=a?.style?.lead??basic.lead;
      return {x:player.x+lead*vx+(a?.biasX||0),z:player.z+lead*vz+(a?.biasZ||0)};
    },
    plan(pos,yaw,scale,exit){
      if(cooldown||this.attack)return;
      const x=player.x-pos.x,z=player.z-pos.z;
      if(Math.hypot(x,z)>10.8*scale||x*Math.sin(yaw)+z*Math.cos(yaw)<0)return;
      const side=x*Math.cos(yaw)-z*Math.sin(yaw)>=0?0:1;
      wasInside=false;
      const temper=this.temper,style=styles[temper]||basic;
      // Two escapes in the same direction bias only the next prediction.
      const read=temper&&repeats>=2?lastSide*.85*scale:0;
      const a={side,temper,style,yaw,time:0,remaining:style.land,startX:player.x,startZ:player.z,
        biasX:read*Math.cos(yaw),biasZ:-read*Math.sin(yaw),anticipating:!!read};
      if(temper==='calm'&&exit){
        const dx=exit.x-player.x,dz=exit.z-player.z,d=Math.hypot(dx,dz);
        if(d>2&&dx*vx+dz*vz>0){
          a.biasX+=dx/d*.8*scale;a.biasZ+=dz/d*.8*scale;
        }
      }
      return this.attack=Object.assign(a,this.predict(a));
    },
    sample(a,marks,time,land,cover){
      a.time=time;a.remaining=land-time;a.marks=marks;
      const {distance,height}=clearance(player,marks);
      this.inside=!cover&&distance<=0&&time>=1.2&&time<=land;
      this.roof=this.inside?height:Infinity;
      if(a.hit)return;
      if(this.inside){wasInside=true;a.closeCall=false;}
      else if(wasInside){
        a.closeCall=a.remaining<=.35;
        wasInside=false;
      }
      if(time<land-1e-9)return;
      a.hit=true;
      if(!cover&&distance<=0)this.caught=true;
      else if(!cover&&distance<2.6){
        this.stagger=.64;
        if(a.closeCall)this.nearMiss=.36;
      }
      // Record the escape at impact. Walking back during recovery must not
      // rewrite the choice. A cancelled or fatal step teaches nothing.
      if(!this.caught){
        const dx=player.x-a.startX,dz=player.z-a.startZ;
        const lateral=dx*Math.cos(a.yaw)-dz*Math.sin(a.yaw);
        const side=Math.abs(lateral)>1?Math.sign(lateral):0;
        repeats=side&&side===lastSide?repeats+1:side?1:0;
        lastSide=side;
      }
    },
    finish(){
      cooldown=this.attack?.style?.wait??basic.wait;
      this.attack=null;this.inside=false;this.roof=Infinity;
    }
  };
}
