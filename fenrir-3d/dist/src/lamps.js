import * as T from 'three';
import {colors,curb} from './nightShift.js';
const V=T.Vector3;
const smooth=T.MathUtils.smoothstep;
const glow={transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false};

// A mirrored outline of the wolf's ears, eyes, cheek plates and muzzle.
// Stars are in a vertical plane above the last stop, facing the street camera.
function crest(scene,map){
  const shape=new T.Group(),dots=[],lines=[];
  const paths=[
    [[0,4],[2.4,3.6],[7.4,7.6],[6.1,1.4],[7.3,-1.2],[5.1,-.6],[5.9,-3.2],[3,-2.4],[1.55,-5.4],[0,-6.1]],
    [[2.4,3.6],[4.4,1.2],[6.1,1.4]],[[4.4,1.2],[7.4,7.6]],
    [[0,4],[0,1.8],[1.35,-.9],[3,-2.4]],[[.9,-.6],[3.7,.42],[2.45,-.9],[.9,-.6]],
    [[1.35,-.9],[.85,-3.9],[0,-4.6],[0,-6.1]],[[.85,-3.9],[0,-3.8]]
  ];
  const seen=new Set();
  for(const side of [-1,1])for(const path of paths){
    let prev;
    for(const [x,y] of path){
      const p=new V(side*x,y,0),key=[p.x,y].join('/');
      if(!seen.has(key)){seen.add(key);dots.push(p);}
      if(prev)lines.push(prev,p);
      prev=p;
    }
  }
  const net=new T.LineSegments(new T.BufferGeometry().setFromPoints(lines),
    new T.LineBasicMaterial({...glow,color:0x7aefff}));
  const stars=new T.Points(new T.BufferGeometry().setFromPoints(dots),
    new T.PointsMaterial({...glow,color:0xffdc91,size:2.15,map}));
  stars.frustumCulled=false;
  shape.add(net,stars);shape.visible=false;scene.add(shape);
  const p=stars.geometry.attributes.position;
  return (camera,unit,t)=>{
    shape.visible=true;
    shape.position.lerpVectors(unit.position,camera.position,.30);
    shape.position.y=43;
    // Tilt the plane toward the viewer to avoid foreshortening at street height.
    shape.lookAt(camera.position);
    shape.scale.setScalar(Math.min(1.04,camera.aspect*2.12));
    net.material.opacity=smooth(t,2.45,3.65)*(.76+.14*Math.sin(t*3));
    stars.material.opacity=smooth(t,0,1);
    for(let i=0;i<dots.length;i++){
      const v=dots[i],r=1-smooth(t,.018*i,2.25+.019*i);
      p.setXYZ(i,v.x+Math.sin(i*7.8+t*3)*r*9,v.y-r*(22+5*Math.sin(i)),r*4);
    }
    p.needsUpdate=true;
  };
}

export function lamps(scene,env,unit,camera,game){
  const sheet=document.createElement('canvas');sheet.width=sheet.height=96;
  const ctx=sheet.getContext('2d'),gradient=ctx.createRadialGradient(48,48,0,48,48,48);
  for(const [r,c] of [[0,'#fff'],[.13,'#fff'],[.21,'#ffffffad'],[.52,'#ffffff31'],[1,'#ffffff00']])gradient.addColorStop(r,c);
  ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);
  const map=new T.CanvasTexture(sheet);
  const sky=crest(scene,map);
  function sprite(color,size){
    const m=new T.Sprite(new T.SpriteMaterial({...glow,map,color}));
    m.scale.setScalar(size);m.renderOrder=3;scene.add(m);return m;
  }
  const sign=sprite(0xffc75d,1.26),core=sprite(0xa7fffd,7),spark=sprite(0xffd480,2.5);
  const beacon=new T.Mesh(new T.OctahedronGeometry(.24),new T.MeshBasicMaterial({color:0xffdd91,wireframe:true,toneMapped:false}));
  const ring=new T.Mesh(new T.RingGeometry(1.11,1.19,48),new T.MeshBasicMaterial({...glow,color:0xffca73}));
  ring.rotation.x=-Math.PI/2;ring.renderOrder=2;
  const pool=ring.clone();pool.geometry=new T.PlaneGeometry(6,6);
  pool.material=new T.MeshBasicMaterial({...glow,color:0xffbb55,map,opacity:.63});
  const count=60,path=new T.BufferAttribute(new Float32Array(count*3),3);
  const arc=new T.Points(new T.BufferGeometry().setAttribute('position',path),
    new T.PointsMaterial({...glow,color:0xffdc91,map,size:.66}));
  arc.frustumCulled=false;arc.renderOrder=3;
  scene.add(ring,beacon,pool,arc);
  const hand=unit.getObjectByName('HandL'),from=new V(),to=new V(),v=new V();
  const targets=env.scaleGroup.children.filter(m=>m.name==='lamp'&&m.position.x<0)
    .sort((a,b)=>b.position.z-a.position.z).map(lamp=>lamp.children[2].getWorldPosition(new V()));
  const receiver=()=>targets[game.focus??game.stage];
  const levels=game.power?[1,1,1]:[0,0,0];
  levels.forEach((value,i)=>env.circuit(i,value));
  let clock=0,last=-10,skyTime=0;
  function flash(n){
    last=clock;
    core.material.color.setHex(colors[n]);
    env.reactorLight.color.setHex(colors[n]);
  }
  function update(dt){
    clock+=dt;
    const {phase,stage,time,stop}=game;
    for(let i=0;i<(game.lit??0);i++){
      if(levels[i]>=1)continue;
      levels[i]=Math.min(1,levels[i]+dt*1.08);
      const u=levels[i];
      env.circuit(i,smooth(u,0,1)+Math.sin(u*Math.PI)*.38);
    }
    const wave=Math.sin(clock*3.8);
    ring.visible=sign.visible=beacon.visible=pool.visible=phase==='walk';
    ring.position.set(curb,.046,stop.z);
    ring.scale.setScalar(1+.13*wave);
    pool.position.copy(ring.position);
    sign.position.set(curb,1.15+wave*.13,stop.z);
    beacon.position.copy(sign.position);
    beacon.rotation.y=clock*1.8;beacon.scale.y=1.36;
    const strength=1-smooth(clock-last,.09,.58);
    core.visible=strength>0;
    if(core.visible){
      env.reactorLight.getWorldPosition(core.position);
      core.material.opacity=strength;
      env.reactorLight.intensity+=180*strength;
    }else env.reactorLight.color.setHex(0x48e5ff);
    // Trace the transfer from the actual wrist to the lamp, leaving a
    // tapered trail. All vertices are reused between frame updates.
    arc.visible=spark.visible=phase==='light'&&time>.52&&time<2.68;
    if(arc.visible){
      hand.getWorldPosition(from);
      to.copy(receiver());
      const progress=(time-.52)/1.34;
      const opacity=smooth(time,.52,.89)*(1-smooth(time,1.88,2.68));
      spark.material.opacity=arc.material.opacity=opacity;
      for(let i=0;i<count;i++){
        const k=i/(count-1),t=smooth(progress-k*.33,0,1);
        const bend=Math.sin(Math.PI*t);
        v.lerpVectors(from,to,t);
        v.y+=bend*(2.9+.21*Math.cos(k*17));
        v.z+=bend*(2.6+.31*Math.sin(k*17));
        if(!i)spark.position.copy(v);
        path.setXYZ(i,v.x,v.y,v.z);
      }
      path.needsUpdate=true;
    }
    if(!game.power&&(phase==='sky'||phase==='end')){
      skyTime+=dt;sky(camera,unit,skyTime);
    }
  }
  return {flash,update,receiver};
}
