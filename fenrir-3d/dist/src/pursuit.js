import {clearance} from './footprint.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));

export function pursuit(player){
  let lastX=player.x,lastZ=player.z,vx=0,vz=0,cooldown=0,wasInside=false;
  return {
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
    predict(){
      return {x:player.x+.65*vx,z:player.z+.65*vz};
    },
    plan(pos,yaw,scale){
      if(cooldown||this.attack)return;
      const x=player.x-pos.x,z=player.z-pos.z;
      if(Math.hypot(x,z)>10.8*scale||x*Math.sin(yaw)+z*Math.cos(yaw)<0)return;
      const side=x*Math.cos(yaw)-z*Math.sin(yaw)>=0?0:1;
      wasInside=false;
      return this.attack={side,x:player.x+.65*vx,z:player.z+.65*vz,time:0,remaining:5.9};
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
    },
    finish(){
      this.attack=null;this.inside=false;this.roof=Infinity;
      cooldown=1.3; // plus 1.2 seconds of planted recovery
    }
  };
}
