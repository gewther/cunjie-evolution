// A route is one stretch of pavement or one zebra crossing. The plaza
// instead has four closed circuits. No city lane is shared across maps.
import {crossings} from './traffic.js';

const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export function streetStart(i){
  const side=i%2?1:-1,j=i%12,block=Math.floor(i/12);
  const cross=j===2||j===3||j===6||j===7;
  const dir=cross?side*(block%2?-1:1):i%4<2?-1:1;
  const stripe=crossings[j<6?0:1];
  const x=side*(cross?[2.6,9,1.25,10.5][block]:13.85+dir*.77);
  const z=cross?stripe-dir*.79:((i*17+48)%60)-30;
  return {x,z,cross,dir,stripe};
}
export function footpaths(people){
  let plaza=false;
  const cells=new Map();
  const cell=(x,z)=>Math.floor(x/3)+256*Math.floor(z/3);
  function map(square){
    if(plaza===square)return;
    plaza=square;
    for(const p of people){
      if(p.dead||p.locked)continue;
      const i=p.variant;
      let {x,z,cross,dir,stripe}=streetStart(i);
      if(square){
        // Offset the four groups so they do not all take a corner together.
        const r=p.radius=7+(i%4)*5;
        const t=4*(Math.floor(i/4)+.17*(i%4))/(people.length/4);
        const edge=Math.floor(t),u=2*(t-edge)-1;
        cross=edge%2===0;
        x=r*[u,1,-u,-1][edge];z=r*[-1,u,1,-u][edge];
        dir=edge<2?1:-1;
      }
      p.root.position.set(x,0,z);
      p.root.rotation.y=cross?dir*Math.PI/2:dir<0?Math.PI:0;
      Object.assign(p,{dir,cross,stripe,panic:0,delay:0,waiting:false,turnDelay:0,glance:0});
      p.root.updateMatrixWorld(true);
    }
  }
  // Work from one immutable snapshot for all walkers, regardless of order.
  // Reuse the people themselves for the linked lists of neighbours.
  function plan(){
    cells.clear();
    for(const p of people){
      if(p.dead||p.locked)continue;
      const {x,z}=p.root.position;
      p.prevX=x;p.prevZ=z;
      const key=cell(x,z);
      p.adjacent=cells.get(key);cells.set(key,p);
    }
    for(const p of people){
      if(p.dead||p.locked)continue;
      const key=cell(p.prevX,p.prevZ);
      let slide=0,pace=1;
      p.queueBusy=false;
      const bank=Math.sign(p.prevX);
      let inner=12.19,outer=15.65;
      for(let a=-256;a<=256;a+=256)for(let b=-1;b<=1;b++){
        for(let other=cells.get(key+a+b);other;other=other.adjacent){
          if(p===other)continue;
          const dx=other.prevX-p.prevX,dz=other.prevZ-p.prevZ;
          if(!p.cross&&other.cross&&Math.abs(dx)<2.95&&Math.abs(dz)<2.65&&Math.abs(other.prevX)>11.6)p.queueBusy=true;
          const ahead=(p.cross?dx:dz)*p.dir,offset=p.cross?dz:dx;
          if(ahead<-.6||ahead>2.6||Math.abs(offset)>1.18)continue;
          const gap=p.umbrella||other.umbrella?1.07:.78;
          const same=p.cross===other.cross&&p.dir===other.dir;
          if(ahead>0&&Math.abs(offset)<gap*.88){
            // Give right of way to people clearing the road.
            const yielding=same&&p.cross;
            const speed=clamp((ahead-gap)/1.15,yielding?0:same?.26:.56,1);
            pace=Math.min(pace,speed);
          }
          // A queue can overflow onto the pavement. Reserve a passing
          // lane before reaching it, including when the lead walker stops.
          if(!p.cross&&ahead<1.62&&Math.abs(offset)<1.02){
            const x=bank*other.prevX;
            const passOutside=x<=13.08||(x<14.82&&
              (Math.abs(offset)<.09?p.dir>0:offset*bank<0));
            const width=clamp(gap,.79,.96);
            if(passOutside)inner=Math.max(inner,x+width);
            else outer=Math.min(outer,x-width);
            if(ahead>.18&&Math.abs(offset)<.55)pace=Math.min(pace,.48);
          }
          if(same&&p.cross)continue;
          const side=Math.abs(offset)>.05?-Math.sign(offset):p.variant<other.variant?-1:1;
          slide+=side*clamp((1.9-Math.abs(ahead))*.65,0,1)*(1-Math.abs(offset)/1.18);
        }
      }
      p.inner=inner;p.outer=outer;
      p.clearance=pace;p.slide=clamp(slide,-1,1);
    }
  }
  function walk(p,dt,speed){
    if(!dt)return;
    const v=p.root.position,key=p.cross?'x':'z',lat=p.cross?'z':'x';
    p.turnDelay=Math.max(0,(p.turnDelay||0)-dt);
    if(speed<=0)return;
    const travel=speed*dt;
    v[key]+=travel*p.dir;
    if(plaza){
      if(Math.abs(v[key])>=p.radius){
        v[key]=Math.sign(v[key])*p.radius;
        p.dir=(p.cross?1:-1)*Math.sign(v[key]);
        p.cross=!p.cross;
      }
      return;
    }
    if(p.cross){
      const lane=p.stripe-p.dir*.79;
      v.z+=clamp(lane+p.slide*.46-v.z,-dt*1.6,dt*1.6);
      if(v.x*p.dir>=13.45){
        p.cross=false;p.turnDelay=4;
        p.dir=(p.variant+p.trips++)%2?1:-1;
      }
    }else{
      if(Math.abs(v.x)>=11.75){
        const lane=Math.sign(v.x)*(13.85+p.dir*.77);
        const goal=lane+p.slide*.84;
        const path=p.inner<=p.outer?Math.sign(v.x)*clamp(Math.abs(goal),p.inner,p.outer):goal;
        v[lat]+=clamp(path-v.x,-dt*1.7,dt*1.7);
      }
      if(Math.abs(v.z)>=32){p.dir=-Math.sign(v.z);v.z=Math.sign(v.z)*31.999;}
      if(p.turnDelay>0||p.panic||Math.abs(v.x)<11.9)return;
      for(const z of crossings){
        if(Math.abs(v.z-z)>.25+travel)continue;
        p.turnDelay=4;
        // Some commuters stay on their block, others change sides.
        if((p.variant+p.trips++)%3!==0||p.queueBusy)break;
        p.dir=-Math.sign(v.x);p.cross=true;p.stripe=z;
        break;
      }
    }
  }
  return {map,plan,walk};
}
