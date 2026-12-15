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
export function graphics(renderer,env,mobile,reflect){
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

// One shared texture, with footprint direction and softness driven by ankle height.
export function footShadows(scene,heightAt=()=>0){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(48,48,0,48,48,48);
  g.addColorStop(0,'#050b15');g.addColorStop(.53,'#050b15b8');g.addColorStop(1,'#050b1500');
  ctx.fillStyle=g;ctx.fillRect(0,0,96,96);
  const tex=new T.CanvasTexture(c);
  const pads=[0,1].map(()=>{
    const geo=new T.PlaneGeometry(1,1,8,12);
    geo.rotateX(-Math.PI/2);
    const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
    mesh.visible=false;mesh.renderOrder=1;scene.add(mesh);return mesh;
  });
  const toe=new T.Vector3();
  return (ankles,points,size,day)=>{
    ankles.forEach((bone,i)=>{
      const a=points[i],m=pads[i],s=size.scale*size.foot;
      bone.getObjectByName(bone.name==='FootL'?'ToesL':'ToesR').getWorldPosition(toe);
      const yaw=Math.atan2(toe.x-a.x,toe.z-a.z);
      const lift=Math.max(0,(a.y-heightAt(a.x,a.z))/size.scale-2.55);
      m.position.set(a.x+Math.sin(yaw)*1.65*s,.021,a.z+Math.cos(yaw)*1.65*s);
      m.rotation.y=yaw;
      m.scale.set(5*s+lift*.4,1,(8.3+2*((size.toe||1)-1))*s+lift*.45);
      const pos=m.geometry.attributes.position;
      const sn=Math.sin(yaw),cs=Math.cos(yaw);
      for(let j=0;j<pos.count;j++){
        const x=pos.getX(j)*m.scale.x,z=pos.getZ(j)*m.scale.z;
        pos.setY(j,heightAt(m.position.x+x*cs+z*sn,m.position.z-x*sn+z*cs));
      }
      pos.needsUpdate=true;
      m.material.opacity=(day?.52:.68)/(1+lift*.64);m.visible=true;
    });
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
