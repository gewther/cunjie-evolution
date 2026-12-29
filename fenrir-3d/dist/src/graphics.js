import * as T from 'three';

const labels=['流畅','均衡','精细'];
export function resolution(level,mobile,w,h,dpr){
  const limit=(mobile?[.74,1,1.35]:[.85,1.15,1.55])[level];
  const pixels=(mobile?[460000,850000,1500000]:[1200000,2300000,4300000])[level];
  return Math.min(dpr,limit,Math.sqrt(pixels/Math.max(1,w*h)));
}
// Require persistent GPU/CPU pressure, and substantially more headroom to upgrade.
export function governor(initial){
  let level=initial,slow=0,fast=0,hold=1;
  return fps=>{
    if(hold){hold--;return level;}
    slow=fps<29?slow+1:0;
    fast=fps>51?fast+1:0;
    if((slow>=2&&level>0)||(fast>=7&&level<2)){
      level+=slow>=2?-1:1;
      slow=fast=0;hold=4;
    }
    return level;
  };
}
export function graphics(renderer,env,mobile,reflect,levelChanged=()=>{}){
  const ui=document.getElementById('quality'),readout=document.getElementById('perf');
  let level=mobile?1:2,elapsed=0,frames=0,shadowTime=1,choose=governor(level);
  // The mobile puddle pass draws the whole scene a second time. Reuse its
  // texture and matching projection between updates, never across a lens cut.
  const water=mobile&&env.reflector;
  let mirrorTime=1;
  if(water){
    const render=water.onBeforeRender,projection=new T.Matrix4();
    let previous=null;
    water.onBeforeRender=function(renderer,scene,camera,...args){
      if(mirrorTime+1e-7<1/(level===2?30:15)&&previous===camera&&
         !water.forceUpdate&&projection.equals(camera.projectionMatrix))return;
      mirrorTime=0;previous=camera;projection.copy(camera.projectionMatrix);
      render.call(this,renderer,scene,camera,...args);
    };
  }
  try{ui.value=localStorage.getItem('fenrir.quality')||'auto';}catch{}
  if(!ui.value)ui.value='auto';
  function resize(){
    renderer.setDrawingBufferSize(innerWidth,innerHeight,resolution(level,mobile,innerWidth,innerHeight,devicePixelRatio||1));
    elapsed=frames=0;
  }
  function apply(){
    resize();
    document.body.dataset.detail=String(level);
    renderer.shadowMap.enabled=level>0;
    renderer.shadowMap.autoUpdate=false;
    renderer.shadowMap.needsUpdate=true;
    env.setDetail(level);
    reflect(level);
    levelChanged(level);
    mirrorTime=shadowTime=1;
  }
  ui.onchange=()=>{
    level=ui.value==='auto'?(mobile?1:2):Number(ui.value);
    choose=governor(level);apply();
    try{localStorage.setItem('fenrir.quality',ui.value);}catch{}
  };
  if(ui.value!=='auto')level=Number(ui.value);
  apply();
  document.addEventListener('visibilitychange',()=>{elapsed=frames=0;mirrorTime=shadowTime=1;});
  return {resize,get level(){return level;},frame(dt,ready){
    shadowTime+=dt;
    if(water)mirrorTime=water.visible?mirrorTime+dt:1;
    const interval=mobile?1/(level===2?30:20):(level===2?0:1/24);
    if(level>0&&shadowTime+1e-7>=interval){
      renderer.shadowMap.needsUpdate=true;shadowTime=0;
    }
    if(!ready||dt<=0||dt>.35||document.hidden)return;
    frames++;elapsed+=dt;
    if(elapsed<1)return;
    const fps=frames/elapsed;
    const next=ui.value==='auto'?choose(fps):level;
    readout.textContent=labels[level]+' · '+Math.round(fps)+' FPS · '+renderer.domElement.width+' × '+renderer.domElement.height;
    frames=elapsed=0;
    if(next!==level){level=next;apply();}
  }};
}

// Sculpted three-claw contact occlusion + broader lift penumbra + tail proximity shadow.
export function footShadows(scene,heightAt=()=>0){
  function radial(ctx,x,y,r0,r1,c0,c1,c2){
    const g=ctx.createRadialGradient(x,y,r0,x,y,r1);
    g.addColorStop(0,c0);g.addColorStop(.55,c1);g.addColorStop(1,c2);
    ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  }
  const coreCanvas=document.createElement('canvas');coreCanvas.width=coreCanvas.height=128;
  const cCtx=coreCanvas.getContext('2d');
  // V71 sculpted Fenrir sole silhouette (+Z toes map to canvas bottom after rotateX(-PI/2)).
  radial(cCtx,64,30,4,24,'rgba(2,5,11,.94)','rgba(2,5,11,.66)','rgba(2,5,11,0)');
  radial(cCtx,64,56,3,22,'rgba(2,5,11,.88)','rgba(2,5,11,.54)','rgba(2,5,11,0)');
  radial(cCtx,64,80,5,28,'rgba(2,5,11,.95)','rgba(2,5,11,.68)','rgba(2,5,11,0)');
  radial(cCtx,38,104,2,16,'rgba(2,5,11,.92)','rgba(2,5,11,.56)','rgba(2,5,11,0)');
  radial(cCtx,64,111,2,17,'rgba(2,5,11,.95)','rgba(2,5,11,.62)','rgba(2,5,11,0)');
  radial(cCtx,90,104,2,16,'rgba(2,5,11,.92)','rgba(2,5,11,.56)','rgba(2,5,11,0)');
  const coreTex=new T.CanvasTexture(coreCanvas);

  const softCanvas=document.createElement('canvas');softCanvas.width=softCanvas.height=128;
  const sCtx=softCanvas.getContext('2d');
  radial(sCtx,64,64,0,62,'rgba(4,9,18,.82)','rgba(4,9,18,.38)','rgba(4,9,18,0)');
  const softTex=new T.CanvasTexture(softCanvas);

  const makePad=(tex,order)=>{
    const geo=new T.PlaneGeometry(1,1,8,12);
    geo.rotateX(-Math.PI/2);
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
    mesh.visible=false;mesh.renderOrder=order;scene.add(mesh);return mesh;
  };
  const pads=[0,1].map(()=>makePad(coreTex,2));
  const penumbras=[0,1].map(()=>makePad(softTex,1));
  const tailGeo=new T.PlaneGeometry(1,1,4,4);tailGeo.rotateX(-Math.PI/2);
  const tailShadow=new T.Mesh(tailGeo,new T.MeshBasicMaterial({map:softTex,transparent:true,depthWrite:false}));
  tailShadow.visible=false;tailShadow.renderOrder=1;scene.add(tailShadow);

  const toe=new T.Vector3();
  function conform(mesh,yaw){
    const pos=mesh.geometry.attributes.position;
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    for(let j=0;j<pos.count;j++){
      const x=pos.getX(j)*mesh.scale.x,z=pos.getZ(j)*mesh.scale.z;
      pos.setY(j,heightAt(mesh.position.x+x*cs+z*sn,mesh.position.z-x*sn+z*cs));
    }
    pos.needsUpdate=true;
  }
  return (ankles,points,size,day,tailPos=null)=>{
    if(!ankles.length){
      for(const m of [...pads,...penumbras,tailShadow])m.visible=false;
      return;
    }
    ankles.forEach((bone,i)=>{
      const a=points[i],m=pads[i],p=penumbras[i],s=size.scale*size.foot;
      bone.getObjectByName(bone.name==='FootL'?'ToesL':'ToesR').getWorldPosition(toe);
      const yaw=Math.atan2(toe.x-a.x,toe.z-a.z);
      const lift=Math.max(0,(a.y-heightAt(a.x,a.z))/size.scale-2.55);
      const len=(7.6+2*((size.toe||1)-1))*s;
      const cx=a.x+Math.sin(yaw)*1.75*s,cz=a.z+Math.cos(yaw)*1.75*s;
      // Tight contact core locks claws & heel directly to the pavement when planted.
      m.position.set(cx,.024,cz);
      m.rotation.y=yaw;
      m.scale.set(4.35*s+lift*.22,1,len+lift*.28);
      conform(m,yaw);
      m.material.opacity=(day?.74:.90)/(1+lift*1.55);
      m.visible=m.material.opacity>.02;
      // Broader penumbra swells & softens overhead as the 30m foot rises.
      p.position.set(cx,.019,cz);
      p.rotation.y=yaw;
      p.scale.set(5.9*s+lift*.58,1,(len*1.22)+lift*.68);
      conform(p,yaw);
      p.material.opacity=(day?.34:.48)/(1+lift*.42);
      p.visible=p.material.opacity>.02;
    });
    if(tailPos){
      const groundY=heightAt(tailPos.x,tailPos.z);
      const tailLift=Math.max(0,(tailPos.y-groundY)/size.scale);
      if(tailLift<10){
        const s=size.scale;
        tailShadow.position.set(tailPos.x,.018,tailPos.z);
        tailShadow.scale.set((2.1+tailLift*.35)*s,1,(2.8+tailLift*.42)*s);
        conform(tailShadow,0);
        tailShadow.material.opacity=(day?.28:.42)/(1+tailLift*.46);
        tailShadow.visible=tailShadow.material.opacity>.02;
      }else tailShadow.visible=false;
    }
  };
}

// Only hide objects between the orbit camera and its focal point.
export function sightline(objects){
  const boxes=objects.map(object=>new T.Box3().setFromObject(object));
  const ray=new T.Ray(),hit=new T.Vector3();
  return (eye,focus,enabled,clearance=0)=>{
    ray.origin.copy(eye);
    ray.direction.subVectors(focus,eye);
    const distance=ray.direction.lengthSq();
    ray.direction.normalize();
    boxes.forEach((box,i)=>{
      objects[i].visible=!enabled||!(box.distanceToPoint(eye)<=clearance||
        (ray.intersectBox(box,hit)&&eye.distanceToSquared(hit)<distance));
    });
  };
}
