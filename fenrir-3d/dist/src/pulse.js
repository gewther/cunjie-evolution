import {skyEcho} from './skyEcho.js';
import {overdrive} from './corona.js';
// 星弦 · the only interactable objects in this layer are its three light crystals.
// Everything is pooled, including the two curved bands and the impact sparks.
import * as T from 'three';
const V=T.Vector3;
const palette=[0x48efff,0xc592ff,0xffc659];
const labels=['弧光','飞星','共鸣'];
const facet=new T.OctahedronGeometry(1);
const ring=new T.RingGeometry(.93,1,40);
const ink=(color,opacity=1)=>new T.MeshBasicMaterial({
  color,toneMapped:false,transparent:true,depthWrite:false,opacity,side:T.DoubleSide
});
function band(parent){
  const geometry=new T.BufferGeometry(),vertices=new T.BufferAttribute(new Float32Array(25*6),3);
  geometry.setAttribute('position',vertices.setUsage(T.DynamicDrawUsage));
  const indices=[];
  for(let i=0;i<48;i+=2)indices.push(i,i+1,i+2,i+1,i+3,i+2);
  geometry.setIndex(indices);
  const mesh=new T.Mesh(geometry,ink(0xffffff));
  mesh.frustumCulled=false;mesh.visible=false;
  parent.add(mesh);
  return {
    mesh,
    draw(a,b,side,k,color){
      mesh.visible=true;mesh.material.color.setHex(color);
      for(let i=0;i<=24;i++){
        const t=i/24,w=Math.sin(Math.PI*t)*k;
        const x=a.x+(b.x-a.x)*t+side*1.6*w;
        const y=a.y+(b.y-a.y)*t+(side>0?1.7:-1.3)*w;
        const z=a.z+(b.z-a.z)*t;
        vertices.setXYZ(2*i,x,y+.31*w,z);
        vertices.setXYZ(2*i+1,x,y-.31*w,z);
      }
      vertices.needsUpdate=true;
    }
  };
}
export function pulseField(scene,unit,feedback=()=>{}){
  const drive=overdrive();
  const layer=new T.Group();
  layer.name='Starstring';layer.visible=false;scene.add(layer);
  let far=false,echo=null;
  const targets=palette.map((color,i)=>{
    const group=new T.Group(),core=new T.Mesh(facet,ink(color));
    const rim=new T.Mesh(ring,ink(color)),edge=new T.Mesh(facet,ink(0xffffff,.8));
    edge.material.wireframe=true;edge.scale.set(1.08,1.62,1.08);
    core.scale.set(.78,1.25,.78);
    rim.scale.setScalar(1.75);
    group.add(core,rim,edge);layer.add(group);
    return {group,core,rim,edge,color};
  });
  const wisps=[band(layer),band(layer)];
  const palms=wisps.map(()=>{
    const gem=new T.Mesh(facet,ink(0xffffff));
    const orbit=new T.Mesh(ring,ink(0xffffff));
    gem.add(orbit);orbit.scale.setScalar(1.9);layer.add(gem);return gem;
  });
  // The two open crescents form a matched pair. Keep them in the effects
  // layer so hiding the kit never changes the skinned model or its materials.
  const crescents=[-1,1].map((side,i)=>{
    const group=new T.Group(),tint=palette[i];
    const outer=new T.Mesh(new T.RingGeometry(1.46,1.63,32,1,.16,4.42),ink(tint,.86));
    const inner=new T.Mesh(new T.RingGeometry(1.16,1.24,24,1,3.15,2.7),ink(0xffffff,.87));
    const star=new T.Mesh(facet,ink(0xffd276));
    star.scale.set(.19,.46,.19);star.position.set(1.54,0,0);
    group.add(outer,inner,star);layer.add(group);
    return {group,outer,side};
  });
  function follow(){
    if(!layer.visible)return;
    crescents.forEach(({group,outer,side,hand},i)=>{
      hand.getWorldPosition(group.position);
      group.quaternion.copy(unit.quaternion);
      group.rotateY(side*.39);group.rotateX(.44+.17*Math.sin(time*3));
      group.rotateZ(side*(time*1.6+(palms[i].visible?palms[i].scale.x/k:0)));
      group.scale.setScalar(k*(palms[i].visible?1.28:1));
      outer.material.color.setHex(drive.active?0xff7417:mask===3?palette[2]:palette[i]);
      outer.material.opacity=(ready(i)||mask===3) ? .94 : .35;
    });
  }
  const flash=new T.Mesh(ring,ink(0xffffff));
  const bits=new T.InstancedMesh(facet,ink(0xffffff),14);
  bits.frustumCulled=false;layer.add(flash,bits);
  const tmp=new T.Object3D(),point=new V();
  let k=1,rise=0,time=0,mask=0,score=0,wave=1,chain=0,ttl=0,next=0,life=0;
  let message='',until=0,burst=0,castAge=0;
  const say=(s,d=.72)=>{message=s;until=time+d;};
  function place(){
    echo?.clear();
    mask=next=life=castAge=0;
    for(const p of palms)p.visible=false;
    for(const w of wisps)w.mesh.visible=false;
    flash.visible=bits.visible=false;
    targets.forEach(({group},i)=>{
      const skew=(wave%3-1)*(i===0?1:-1);
      group.position.set(i===2?0:i?5.8:-5.8,rise+(i===2?16:19+skew*1.7),i===2?14:12.6+skew);
      if(far){
        group.position.set(i===2?0:i?9:-9,rise+(i===2?57:45+2*skew),i===2?62:i?52:44);
      }
      unit.localToWorld(group.position);
      group.scale.setScalar(k*(far?2.1:1));
      group.quaternion.copy(unit.quaternion);
      group.visible=true;
    });
    draw();
  }
  function ready(i){
    return layer.visible&&!next&&echo?.pending!==i&&[0,1,2].includes(i)&&!(mask&(1<<i))&&(i!==2||mask===3);
  }
  function draw(){
    targets.forEach(({group,core,rim,edge},i)=>{
      const locked=i===2&&mask!==3;
      core.position.y=edge.position.y=.28*Math.sin(2.3*time+i*2);
      core.rotation.y=edge.rotation.y=time*1.85+i;
      rim.rotation.y=.63*Math.sin(2*time+i);
      rim.rotation.x=.5*Math.cos(time*2.35+i);
      rim.position.y=core.position.y;
      edge.material.opacity=locked?.18:.86;
      core.material.opacity=locked?.19:.94;
      rim.material.opacity=locked?.18:.72+.22*Math.sin(time*5+i);
      group.visible=!(mask&(1<<i));
    });
    const f=1-life;
    flash.visible=bits.visible=life>0;
    if(life>0){
      flash.material.opacity=bits.material.opacity=life;
      flash.scale.setScalar((1+f*4)*burst);
      for(let i=0;i<bits.count;i++){
        const a=i*2.4,r=(1+f*(2+i%4))*burst;
        tmp.position.set(r*Math.cos(a),r*Math.sin(a)-f*f*burst,r*.42*Math.sin(i*7));
        tmp.rotation.set(a,f*7,a+f*3);
        tmp.scale.set(.12,.52,.12).multiplyScalar(life*burst);
        tmp.updateMatrix();bits.setMatrixAt(i,tmp.matrix);
      }
      bits.instanceMatrix.needsUpdate=true;
    }
    for(const w of wisps){
      w.mesh.visible=w.mesh.visible&&castAge>0;
      w.mesh.material.opacity=castAge;
    }
  }
  function sample(id,t,right,left,fire,linked){
    if(!layer.visible)return;
    const color=drive.active?(id===2?0xffee92:0xff7925):palette[id],target=targets[id];
    const glow=Math.sin(Math.PI*Math.min(1,t/.77));
    for(let i=0;i<2;i++){
      const gem=palms[i];
      gem.visible=(id===2||id===i)&&t<.77;
      if(!gem.visible)continue;
      (i?left:right).getWorldPosition(gem.position);
      gem.scale.setScalar(glow*k*(id===2?1.15:.86));
      gem.rotation.set(t*5,i+t*8,t*4);
      gem.children[0].material.color.setHex(color);
      gem.material.opacity=glow;
    }
    if(!fire||!ready(id))return;
    // Fixed in world space after placement. Driving away can miss. Evaluate
    // the live hand positions at exactly 51% of the skeletal action.
    point.copy(target.group.position);
    point.y+=target.core.position.y*target.group.scale.y;
    if(far){
      // Each phrase is anchored to the current arrangement. If Fenrir has
      // left it behind, the player can reframe from a new position.
      const local=unit.worldToLocal(point.clone());
      const aligned=local.z>0&&Math.abs(local.x)<27&&local.z<82;
      if(!aligned){chain=ttl=0;say('偏离星阵 · 重排',1.6);return false;}
      echo.start(id,palms,point,unit.quaternion,k,color,linked);
      return true;
    }
    const reach=(id===2?18:9)*k;
    const hit=palms.every(g=>!g.visible||g.position.distanceToSquared(point)<=reach*reach);
    if(!hit){
      chain=ttl=0;say('落空 · 点重排',1.6);return;
    }
    for(let i=0;i<2;i++)if(palms[i].visible)
      wisps[i].draw(palms[i].position,point,i?1:-1,k,color);
    castAge=1;
    return resolve(id,color,linked,false);
  }
  function arrive({id,color,linked,bonus},end){
    const target=targets[id];
    point.copy(target.group.position);
    point.y+=target.core.position.y*target.group.scale.y;
    if(!far||!ready(id)||point.distanceToSquared(end)>4*k*k)return;
    resolve(id,color,linked,bonus);
  }
  function resolve(id,color,linked,bonus){
    life=1;burst=k*(id===2?1.48:1)*(far?2:1);
    for(const fx of [bits,flash]){
      fx.position.copy(point);fx.quaternion.copy(unit.quaternion);
      fx.material.color.setHex(color);
    }
    mask|=1<<id;
    chain++;ttl=far?3.35:2.45;
    const value=drive.hit(id)*((id===2?300:100)+25*Math.min(8,chain-1)+(linked?50:0)+(bonus?80:0));
    score+=value;
    if(id===2)next=1.05;
    say((bonus?'回响':linked?'合拍':labels[id])+' +'+value,id===2?1:.52);
    draw();
    feedback(id,point,chain,bonus);
    return true;
  }
  function advance(dt){
    if(!layer.visible||dt<=0)return;
    drive.advance(dt);
    time+=dt;
    ttl=Math.max(0,ttl-dt);
    if(ttl===0)chain=0;
    life=Math.max(0,life-dt/.58);
    castAge=Math.max(0,castAge-dt/.29);
    if(next>0&&(next-=dt)<=0){wave++;place();}
    echo?.advance(dt);
    draw();
  }
  return {
    sample,advance,ready,follow,drive,
    get far(){return far;},
    get repeatable(){return echo?.invitation??null;},
    repeat(id){return echo?.repeat(id)??false;},
    begin(size,remote=false){
      far=remote;
      if(far&&!echo)echo=skyEcho(layer,arrive);
      drive.reset();
      layer.visible=true;
      k=size.scale;rise=size.rise||0;
      crescents[0].hand=unit.getObjectByName('HandR');
      crescents[1].hand=unit.getObjectByName('HandL');
      time=chain=ttl=score=until=0;wave=1;place();follow();
    },
    reframe(){
      if(!layer.visible)return;
      drive.reset();
      chain=ttl=score=until=0;wave=1;place();
    },
    end(){drive.reset();echo?.clear();far=false;layer.visible=false;},
    get active(){return layer.visible;},
    get score(){return score;},get wave(){return wave;},get chain(){return chain;},
    get remaining(){return ttl/(far?3.35:2.45);},
    get hint(){
      if(echo?.pending!=null)return echo.invitation===null?'回响已接':'再点'+labels[echo.pending];
      if(time<until)return message;
      return ['弧光 + 飞星','接飞星','接弧光','共鸣就绪'][mask]||'下一组';
    }
  };
}
