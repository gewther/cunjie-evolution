import * as T from 'three';
import {uniformColors as palette} from './crew.js';

import {footpaths,streetStart} from './footpaths.js';
import {considerAppeal,appealPose,resetAppeal} from './appeal.js';
import {pedestrianDetail} from './pedestrianDetail.js';
const navy=0x172437;
function joint(parent,x,y,z){
  const j=new T.Object3D();
  parent.add(j);j.position.set(x,y,z);
  return j;
}

// Logical joints live outside the scene. Each shape shares one draw call across the street.
export function crowd(group,compact,solo=false){
  const count=solo?1:compact?24:48;
  const lists={round:[],box:[],coat:[],canopy:[],shade:[]};
  let accessory=false,owner=0;
  function part(kind,parent,color,x,y,z,w,h,d){
    const obj=joint(parent,x,y,z);
    obj.scale.set(w,h,d);
    // Geometry offsets are rigid. Only the contact shadow deforms.
    if(kind!=='shade'){obj.updateMatrix();obj.matrixAutoUpdate=false;}
    lists[kind].push({obj,color:new T.Color(color),accessory,owner});
    return obj;
  }
  const anchor=new T.Vector3();
  const people=Array.from({length:count},(_,i)=>{
    owner=i;
    const root=new T.Object3D();
    const {x,z,cross,dir,stripe}=streetStart(i);
    root.position.set(x,0,z);
    root.rotation.y=cross?dir*Math.PI/2:dir<0?Math.PI:0;
    root.scale.setScalar(i===0?1:.94+((i*7)%13)*.01);
    const coat=palette[i%palette.length];
    const umbrella=!solo&&i%3===0;
    const press=joint(root,0,0,0);
    const hip=joint(press,0,.87,0), body=joint(hip,0,0,0);
    part('coat',body,coat,0,.24,0,.42,.64,.29);
    part('round',body,coat,0,.515,0,.42,.22,.29);
    part('coat',body,0xb6d9d8,0,.09,0,.428,.034,.299);
    part('round',body,navy,0,.57,0,.28,.15,.26);
    const head=joint(body,0,.59,0);
    part('round',head,0xbfcdd6,0,.11,0,.406,.33,.294);
    part('round',head,0x164558,0,.119,.072,.364,.171,.185);
    part('box',head,coat,0,.26,0,.058,.034,.139);
    if(i%2)part('box',head,0x76deeb,0,.139,.157,.16,.013,.013);
    accessory=true;
    const gear=joint(body,0,0,0);
    if(!umbrella){
      part('box',gear,navy,0,.32,-.174,.31,.39,.145);
      part('box',gear,0x79bccc,0,.37,-.248,.2,.035,.01);
    }
    accessory=false;
    const limbs=[-1,1].map(s=>{
      const leg=joint(hip,s*.102,0,0),knee=joint(leg,0,-.414,0);
      part('round',leg,navy,0,-.185,0,.163,.51,.18);
      part('round',knee,0x27374c,0,-.17,0,.136,.459,.15);
      const ankle=joint(knee,0,-.366,0);
      part('box',ankle,0x111722,0,-.024,.048,.142,.122,.26);
      part('box',ankle,0x8194a6,0,-.079,.048,.143,.026,.265);
      const arm=joint(body,s*.211,.491,0),elbow=joint(arm,0,-.29,0);
      part('round',arm,coat,0,-.123,0,.147,.393,.16);
      part('round',elbow,coat,0,-.125,0,.121,.327,.14);
      part('round',elbow,navy,0,-.28,0,.106,.15,.114);
      return {leg,knee,arm,elbow,s,ankle};
    });
    accessory=true;
    if(umbrella){
      const shaft=joint(gear,.208,.29,.194);
      shaft.rotation.z=.17;
      part('box',shaft,0x8ea3b7,0,.376,0,.019,.88,.019);
      part('canopy',shaft,coat,0,.8,0,1.19,.24,1.19);
      part('round',shaft,navy,0,.925,0,.049,.06,.049);
    }
    const shade=part('shade',root,0x000000,0,.019,0,.61,.012,.87);
    accessory=false;
    return {variant:i,stripe,trips:0,glance:0,cooldown:0,encounters:0,appeal:null,gear,press,shade,dead:false,age:0,root,hip,body,head,limbs,umbrella,cross,dir,phase:i,panic:0,delay:0,look:0,pace:1.12+i%5*.087};
  });
  const shapes={round:new T.SphereGeometry(.5,compact?6:8,compact?4:6),box:new T.BoxGeometry(),
    coat:new T.CylinderGeometry(.44,.5,1,10),canopy:new T.CylinderGeometry(.105,.5,1,12),
    shade:new T.CylinderGeometry(.5,.5,1,12)};
  const cloth=new T.MeshStandardMaterial({roughness:.78,emissive:0x06090e});
  const draws=Object.entries(lists).map(([key,list])=>{
    const mat=key==='shade'?new T.MeshBasicMaterial({transparent:true,opacity:.56,depthWrite:false}):cloth;
    const mesh=new T.InstancedMesh(shapes[key],mat,list.length);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled=false;
    list.forEach(({color},i)=>mesh.setColorAt(i,color));
    group.add(mesh);
    return {mesh,list,slots:list.slice()};
  });
  const view=new T.Matrix4(),lens=new T.Matrix4();
  let frozen=false,reflected=false;
  const paths=footpaths(people),detail=pedestrianDetail(group,people,compact,solo);
  if(typeof window!=='undefined'){
    fetch(new URL('../assets/crew.bin',import.meta.url)).then(r=>r.arrayBuffer()).then(data=>{
      frozen=false;
      detail.load(data);
      detail.select(0);
      draw();
    }).catch(error=>console.warn('Using fallback crowd',error));
  }
  function draw(){
    for(const {mesh,list,slots} of draws){
      let n=0,changed=false;
      for(const item of list){
        const owner=people[item.owner];
        if(owner.culled||(!item.accessory&&owner.detail))continue;
        if(slots[n]!==item){
          mesh.setColorAt(n,item.color);slots[n]=item;changed=true;
        }
        mesh.setMatrixAt(n++,item.obj.matrixWorld);
      }
      mesh.count=n;
      if(changed)mesh.instanceColor.needsUpdate=true;
      if(n){
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0,n*16);
        mesh.instanceMatrix.needsUpdate=true;
      }
    }
  }
  const stats={steps:0,deaths:0,escaped:0};
  const stains=new T.InstancedMesh(new T.CircleGeometry(1,10),new T.MeshBasicMaterial({
    color:0x77151c,transparent:true,opacity:.78,depthWrite:false
  }),count*5);
  stains.frustumCulled=false;
  stains.renderOrder=3;
  stains.count=0;
  group.add(stains);
  const drop=new T.Object3D();
  drop.rotation.x=-Math.PI/2;
  let heightAt=()=>0;
  let peace=false;
  function strike(ankle,toe,scale,width,length,slide=false,power=1,travel=null,candidates=people){
    if(!slide)stats.steps++;
    if(peace)return 0;
    const dx=toe.x-ankle.x,dz=toe.z-ankle.z;
    const len=Math.hypot(dx,dz);
    if(len<.001||ankle.y>3.35*scale)return 0;
    let hits=0;
    for(const p of candidates){
      if(p.dead&&(!travel||p.age>2))continue;
      const x=p.root.position.x-ankle.x,z=p.root.position.z-ankle.z;
      const along=(x*dx+z*dz)/len,across=(x*dz-z*dx)/len;
      const k=scale*width;
      const heel=(across/(1.42*k))**2+((along-.5*k)/(1.94*k))**2;
      const pad=(across/(1.64*k))**2+((along-2.68*k)/(1.67*k))**2;
      const claw=[-1,0,1].some(j=>((across-j*.91*k)/(.44*k))**2+
        ((along-(3.32+.84*length)*k)/(1.15*k*length))**2<=1);
      if(heel>1&&pad>1&&!claw)continue;
      // Keep the hit point fixed. A later sweep can move the impression
      // while the discarded equipment stays in its own coordinate frame.
      if(travel&&p.dead){
        p.drag.addScaledVector(travel,.48).clampLength(0,1.2);
        continue;
      }
      resetAppeal(p);p.dead=true;p.age=0;
      p.root.add(p.gear);
      p.startY=p.hip.position.y;
      p.initialYaw=p.root.rotation.y;
      const angle=Math.atan2(dx,dz)+T.MathUtils.clamp(across/k,-1,1)*.58;
      p.turn=Math.atan2(Math.sin(angle-p.initialYaw),Math.cos(angle-p.initialYaw));
      p.force=T.MathUtils.clamp(.36+.64*power-.18*Math.min(1,Math.abs(across/k)),.3,1);
      p.drag=new T.Vector3();
      p.side=across<0?-1:1;
      stats.deaths++;hits++;
    }
    return hits;
  }
  function fallen(p,dt){
    if(p.age>=22)return;
    p.age+=dt;
    const fall=1-(1-Math.min(1,p.age/.16))**3;
    const load=T.MathUtils.smoothstep(p.age,0,.125);
    const squeeze=load*(.63+.26*p.force);
    const spread=load*(.18+.25*p.force)+.12*Math.sin(Math.PI*load);
    const yaw=p.initialYaw+p.turn*fall;
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    p.root.rotation.y=yaw;
    // Scale above the hip joint so vertical compression stays vertical
    // after the body rotates. Both the skinned and fallback meshes follow.
    const x=(p.drag.x*cos-p.drag.z*sin)/p.root.scale.x;
    const z=(p.drag.x*sin+p.drag.z*cos)/p.root.scale.x;
    p.press.position.set(x,.04*load,z);
    p.press.scale.set(1+spread,1-squeeze,1+.09*load);
    p.hip.position.y=p.startY*(1-fall)+.23*fall;
    p.hip.rotation.x=fall*Math.PI/2;
    p.body.rotation.set(0,0,0);
    p.head.rotation.set(0,0,0);
    for(const {leg,knee,arm,elbow,s} of p.limbs){
      leg.rotation.set(-.04,0,.21*s);
      knee.rotation.x=.08;
      arm.rotation.set(0,0,s*(.76+.42*load)+.13*p.side);
      elbow.rotation.x=-.12;
    }
    p.shade.position.set(x,.024,z);
    p.shade.scale.set(.61+.68*load,.012,.87+1.24*load);
    const u=Math.min(1,p.age/.68);
    p.gear.position.set(p.side*2.3*u,(1-u)*1.3+Math.sin(Math.PI*u)*.92+(p.umbrella?.57:.22),.36*u);
    p.gear.rotation.z=-p.side*1.46*u;
    p.root.updateMatrixWorld(true);
    if(!stains.visible)return;
    const fade=T.MathUtils.smoothstep(p.age,0,.46)*(1-T.MathUtils.smoothstep(p.age,16,22));
    if(!fade)return;
    const drag=Math.hypot(p.drag.x,p.drag.z);
    const heading=drag>.02?Math.atan2(p.drag.x,p.drag.z):yaw;
    for(let j=0;j<5;j++){
      const r=fade*(.72+.28*p.force)*(j===0?.57:.055+j*.014);
      const a=j*2.4+yaw;
      drop.position.copy(p.root.position).addScaledVector(p.drag,j===0?.5:j*.24);
      drop.position.y=p.root.position.y+.036+j*.001;
      if(j){drop.position.x+=Math.sin(a)*.55;drop.position.z+=Math.cos(a)*.55;}
      drop.rotation.z=heading;
      drop.scale.set(r*.84,r*1.18+(j===0?fade*drag*.5:0),1);
      drop.updateMatrix();
      stains.setMatrixAt(stains.count++,drop.matrix);
    }
  }
  function shock(x,z,power){
    for(const p of people){
      if(p.dead)continue;
      const v=p.root.position;
      const dist=Math.hypot(v.x-x,v.z-z);
      const radius=9+14*Math.sqrt(power);
      if(dist>=radius)continue;
      const delta=p.cross?v.x-x:v.z-z;
      p.dir=delta>=0?1:-1;
      p.panic=Math.max(p.panic,1.4+2*(1-dist/radius));
      p.delay=.09+(p.variant%5)*.02;
    }
  }
  // Stagger a short glance towards the light show. Never stop a crossing
  // or interrupt an existing reaction to perform a spectator animation.
  function watch(point){
    if(!peace)return;
    for(const p of people){
      if(p.dead||p.locked||p.panic||p.cross||p.glance>0||p.variant%4===1)continue;
      p.glance=1.8+(p.variant%6)*.08;
      p.skyX=point.x;p.skyZ=point.z;
    }
  }
  function update(dt,unit,feet=[],scale=1,flow=null,rain=true,camera=null,mirror=false){
    frozen=false;
    detail.select(dt,camera,mirror);
    if(!solo)paths.plan();
    stains.count=0;
    let started=false;
    let available=3;
    for(const p of people)if(p.appeal)available--;
    for(const p of people){
      if(!p.locked)p.root.position.y=heightAt(p.root.position.x,p.root.position.z);
      if(p.umbrella&&!p.dead)p.gear.scale.setScalar(rain?1:.0001);
      if(p.dead){fallen(p,dt);continue;}
      const {root,hip,body,head,limbs,umbrella,cross}=p;
      if(p.locked){
        if(p.appeal)resetAppeal(p);
        p.phase+=dt*13;
        const high=root.position.y>.1;
        hip.position.y=high?.86:.58;
        body.rotation.x=high?0:.46;
        head.rotation.x=-1;
        for(const {leg,knee,arm,elbow,s} of limbs){
          const tremor=s*Math.sin(p.phase);
          arm.rotation.x=-1.65+.21*tremor;
          elbow.rotation.x=-1.1;
          leg.rotation.x=high?.46*tremor:-.86;
          knee.rotation.x=high?.65:1.76;
        }
        root.updateMatrixWorld(true);
        continue;
      }
      const v=root.position,key=cross?'x':'z';
      const dx=unit.x-v.x,dz=unit.z-v.z, distance=Math.hypot(dx,dz);
      if(p.panic>0&&p.panic<=dt)stats.escaped++;
      p.panic=Math.max(0,p.panic-dt);p.delay=Math.max(0,p.delay-dt);
      if(!peace&&!solo&&considerAppeal(p,feet,scale,dt,flow,available)){
        started=true;available--;
      }
      if(p.appeal){
        const reaction=p.appeal;
        reaction.age+=dt;
        if(reaction.age>=reaction.duration){
          resetAppeal(p);
          if(!solo){
            p.panic=Math.max(p.panic,1.6);
            p.dir=v[key]>=unit[key]?1:-1;
          }
        }else if(!solo&&feet.some(f=>Math.hypot(v.x-f.x,v.z-f.z)<4.5*scale)){
          reaction.age=Math.max(reaction.age,.79*reaction.duration);
          p.panic=Math.max(p.panic,1.6);
        }
      }
      const reacting=p.appeal&&p.appeal.age>=0;
      // Raised ankle, not just the unit's centre, determines the early escape direction.
      if(p.panic<=0){
        for(const f of feet){
          if(f.y<3.55*scale||Math.hypot(v.x-f.x,v.z-f.z)>7.4*scale)continue;
          p.dir=v[key]>=f[key]?1:-1;
          p.panic=1.15;
          break;
        }
      }
      p.greeting=peace&&!p.panic?Math.max(0,(p.greeting||0)-dt):0;
      const reply=T.MathUtils.smoothstep(p.greeting,0,.32)*(1-T.MathUtils.smoothstep(p.greeting,1.9,2.42));
      const run=p.panic>0;
      p.glance=peace&&!run&&!p.cross&&!reply?Math.max(0,p.glance-dt):0;
      const sky=T.MathUtils.smoothstep(p.glance,0,.36)*(1-T.MathUtils.smoothstep(p.glance,1.46,1.8));
      const watch=!run&&(distance<19||reply>0||sky>0);
      p.look=T.MathUtils.damp(p.look,watch?1:0,5,dt);
      let speed=reacting||solo||reply>0||p.delay>0?0:run?4.25:p.pace*(1-.38*p.look);
      if(!solo)speed*=p.clearance*(1-.8*sky);
      if(flow&&cross)speed=flow.crossingSpeed(p,speed,dt);
      if(p.entry)speed=p.entry.speed;
      p.waiting=!!flow&&cross&&!speed&&!reply&&!p.delay&&Math.abs(v.x)>11.8;
      p.still=T.MathUtils.damp(p.still||0,speed===0?1:0,12,dt);
      if(!solo&&!p.entry)paths.walk(p,dt,speed);
      const target=p.entry?p.entry.yaw:reacting||solo||reply>0?Math.atan2(dx,dz):cross?p.dir*Math.PI/2:p.dir<0?Math.PI:0;
      const yaw=root.rotation.y;
      root.rotation.y+=Math.atan2(Math.sin(target-yaw),Math.cos(target-yaw))*(1-Math.exp(-11*dt));
      const gaze=(sky?Math.atan2(p.skyX-v.x,p.skyZ-v.z):Math.atan2(dx,dz))-root.rotation.y;
      head.rotation.y=T.MathUtils.clamp(Math.atan2(Math.sin(gaze),Math.cos(gaze)),-1.12,1.12)*p.look;
      head.rotation.x=-.6*p.look-.53*sky;
      if(p.entry)head.rotation.x=-1.19*p.entry.alarm;
      p.phase+=dt*speed*(run?2.96:5.6);
      const wave=Math.sin(p.phase)*(1-p.still), flinch=p.delay/.17;
      let support=0;
      body.rotation.x=(run?.31:.055)+.34*flinch;
      body.rotation.y=.095*wave;
      for(const {leg,knee,arm,elbow,s} of limbs){
        const swing=wave*s;
        const bend=Math.max(0,-s*Math.cos(p.phase))*(1-p.still);
        leg.rotation.x=swing*(run?.77:.41)-bend*(run?.54:.23)-.38*flinch;
        knee.rotation.x=bend*(run?1.29:.54)+.76*flinch;
        // Use the lower of the two soles to set pelvis height.
        const a=leg.rotation.x, b=a+knee.rotation.x;
        support=Math.max(support,.414*Math.cos(a)+.458*Math.cos(b)+.048*Math.sin(b)+.132*Math.abs(Math.sin(b)));
        arm.rotation.x=umbrella&&rain&&s===1?.16:-swing*(run?.78:.37);
        elbow.rotation.x=umbrella&&rain&&s===1?-1.47:run?-1.24:-.28;
        if(s===-1&&p.entry){
          arm.rotation.x-=p.entry.alarm*1.12;
          elbow.rotation.x-=p.entry.alarm*1.45;
        }
        if(s===-1&&sky){
          arm.rotation.x-=sky*1.06;
          elbow.rotation.x-=sky*(1.63+.14*Math.sin(p.phase));
        }
        if(s===-1&&reply){
          arm.rotation.x-=reply*1.4;
          elbow.rotation.x-=reply*(1.18+.37*Math.sin(12*p.greeting));
        }
      }
      hip.position.y=support;
      if(reacting)appealPose(p,p.appeal.age/p.appeal.duration,p.appeal.style);
      if(!p.culled)root.updateMatrixWorld(true);
    }
    if(stains.count)stains.instanceMatrix.needsUpdate=true;
    const live=people.find(p=>!p.dead);
    if(live){anchor.copy(live.root.position);anchor.y=2.19;}
    else anchor.set(0,-10000,0);
    draw();
    return started;
  }
  function reframe(camera,mirror){
    camera.updateWorldMatrix(true,false);
    if(frozen&&mirror===reflected&&view.equals(camera.matrixWorld)&&lens.equals(camera.projectionMatrix))return;
    view.copy(camera.matrixWorld);lens.copy(camera.projectionMatrix);
    frozen=true;reflected=mirror;
    detail.select(.16,camera,mirror);
    for(const p of people)if(!p.culled)p.root.updateMatrixWorld(true);
    draw();
  }
  function clearReactions(){
    for(const p of people){if(p.appeal)resetAppeal(p);p.cooldown=0;}
  }
  update(0,new T.Vector3());
  return {reframe,clearReactions,map:paths.map,setDetail(level){frozen=false;detail.setLevel(level);},watch,surface(sample){heightAt=sample;},get peace(){return peace;},set peace(on){if(on)clearReactions();peace=!!on;},people,update,shock,anchor,strike,stats,stains,near:(x,z,r)=>people.some(p=>!p.dead&&Math.hypot(p.root.position.x-x,p.root.position.z-z)<r)};
}
