import * as T from 'three';

const V=T.Vector3, tau=Math.PI*2;
const graphite=0x28313e, steel=0x8395a6, edge=0xc3d1da, dark=0x101724;
const gold=0xf5ae35, brass=0xab5b17, highlight=0xffda77, red=0x982533;

// Flat facets are deliberate. Store the source joint indices, never a copy
// of its inverse binds: bodyRig edits those in place for every preset.
function batch(root,shell,name,material){
  const pos=[],rgb=[],indices=[],weights=[],uv=[];
  const color=new T.Color();
  let bone,other,blend;
  function mount(a,b=a,t=0){
    const bones=shell.skeleton.bones;
    bone=bones.findIndex(o=>o.name===a);
    other=b===a?bone:bones.findIndex(o=>o.name===b);
    if(bone<0||other<0)throw new Error('Missing hardware joint '+a+'/'+b);
    blend=t;
  }
  function vertex(v,c){
    pos.push(v.x,v.y,v.z);
    color.setHex(c).toArray(rgb,rgb.length);
    const t=v.mix??blend;
    indices.push(bone,other,0,0);weights.push(1-t,t,0,0);
  }
  function tri(a,b,c,tint){
    vertex(a,tint);vertex(b,tint);vertex(c,tint);
  }
  function strip(a,b,c){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length;
      const tint=Array.isArray(c)?c[i%c.length]:c;
      tri(a[i],a[j],b[j],tint);tri(a[i],b[j],b[i],tint);
    }
  }
  function cap(loop,c){
    for(let i=2;i<loop.length;i++)tri(loop[0],loop[i-1],loop[i],c);
  }
  function build(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
    if(uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.computeVertexNormals();
    const mesh=new T.SkinnedMesh(g,material);
    mesh.name=name;mesh.frustumCulled=false;
    mesh.bind(shell.skeleton,shell.bindMatrix);
    root.add(mesh);
    return mesh;
  }
  // Copy complete triangles so the paint deforms identically at joint seams.
  function paint(i,u,v){
    const a=shell.geometry.attributes;
    pos.push(a.position.getX(i),a.position.getY(i),a.position.getZ(i));
    rgb.push(1,1,1);uv.push(u,v);
    for(let k=0;k<4;k++){
      indices.push(a.skinIndex.getComponent(i,k));
      weights.push(a.skinWeight.getComponent(i,k));
    }
  }
  function ink(point,u,v){vertex(point,0xffffff);uv.push(u,v);}
  return {mount,ink,tri,strip,cap,build,material,paint};
}

function ring(center,r,n=8,axis=new V(0,0,1)){
  const q=new T.Quaternion().setFromUnitVectors(new V(0,0,1),axis);
  return Array.from({length:n},(_,i)=>{
    const a=(i+.5)*tau/n;
    return new V(r*Math.cos(a),r*Math.sin(a),0).applyQuaternion(q).add(center);
  });
}

// Successive sections of a hose use the same frame. Each section may
// carry its own interpolation between the two moving end fittings.
function pipe(m,a,b,r,c,n=8,t0=0,t1=t0){
  const axis=b.clone().sub(a).normalize();
  const start=ring(a,r,n,axis),end=ring(b,r,n,axis);
  for(const v of start)v.mix=t0;
  for(const v of end)v.mix=t1;
  m.strip(start,end,c);m.cap(start,c);m.cap(end,c);
}

function reactor(m,outer,core,lens){
  for(const part of [m,outer,core,lens])part.mount('Chest');
  // Recess the luminous stack below the upper chest ridge (z=4.36).
  // The skirt flares into the hull instead of extending as a straight barrel.
  const at=(r,z,n)=>ring(new V(0,22.65,z),r,n);
  let last=at(1.02,3.32);
  for(const [r,z,c] of [[1.00,4.14,graphite],[.93,4.31,steel],[.90,4.50,graphite],
    [.84,4.59,edge],[.71,4.59,graphite],[.67,4.55,brass],[.64,4.27,dark],[.58,4.21,steel]]){
    const next=at(r,z);
    m.strip(last,next,c);last=next;
  }
  m.cap(last,dark);
  for(let i=0;i<8;i++){
    const a=i*tau/8,x=.717*Math.cos(a),y=22.65+.717*Math.sin(a);
    pipe(m,new V(x,y,4.585),new V(x,y,4.615),.041,steel,6);
  }
  outer.strip(at(.55,4.25,32),at(.47,4.25,32),0xffffff);
  core.strip(at(.37,4.28,24),at(.30,4.28,24),0xffffff);
  core.cap(at(.22,4.30,12),0xffffff);
  lens.cap(at(.65,4.36),0xffffff);
  // Split the louvers around the hot centre.
  for(const s of [-1,1])for(const y of [-.27,0,.27]){
    const slat=(x,h)=>new V(s*x,22.65+y+.11*(x-.36)+h,4.48+h);
    const section=x=>[slat(x,-.027),slat(x,.027),slat(x,.027).add(new V(0,0,-.07)),slat(x,-.027).add(new V(0,0,-.07))];
    const a=section(.39),b=section(.68);
    m.strip(a,b,[steel,edge,dark,graphite]);m.cap(a,brass);
  }
}

function claws(m,s,side){
  m.mount('Toes'+side);
  // x, height of ridge, forward distance, half-width. Outer digit
  // terminates ~0.65 m earlier than the two medial claws.
  const digits=[
    [[4.42,1.83,2.11,.39],[4.57,1.60,3.04,.42],[4.75,1.04,3.77,.31],[4.86,.35,4.44,.025]],
    [[5.50,1.80,2.10,.42],[5.73,1.56,3.02,.43],[5.9,1.01,3.77,.32],[6.03,.35,4.42,.025]],
    [[6.49,1.67,1.98,.38],[6.73,1.23,2.77,.39],[6.94,.68,3.33,.26],[7.08,.34,3.78,.025]]
  ];
  for(const digit of digits){
    let last;
    for(const [x,y,z,w] of digit){
      const section=[[-1,-.9],[-.95,-.43],[-.65,-.12],[-.21,-.08],[0,.08],[.21,-.08],[.65,-.12],[.95,-.43],[1,-.9],[.53,-1.15],[-.53,-1.15]]
        .map(([u,v])=>new V(s*(x+u*w),y+v*w,z));
      if(last)m.strip(last,section,[brass,gold,highlight,brass,highlight,gold,highlight,gold,brass,brass,brass]);
      else m.cap(section,brass);
      last=section;
    }
    m.cap(last,gold);
    const [x,y,z,w]=digit[0],pin=u=>new V(s*(x+u),y-.13,z+.12);
    pipe(m,pin(-w),pin(w),.19,graphite,12);
    for(const k of [-1,1]){
      pipe(m,pin(k*w),pin(k*(w+.045)),.15,gold,10);
      pipe(m,pin(k*(w+.045)),pin(k*(w+.058)),.08,steel,6);
    }
  }
  m.mount('Shin'+side,'Foot'+side);
  for(const shift of [-.14,.14]){
    const curve=new T.CubicBezierCurve3(new V(s*5.54,3.42,shift),new V(s*6.51,3.26,shift+.11),
      new V(s*6.93,2.12,shift+.82),new V(s*6.12,1.51,shift+1.1));
    let last;
    const braid=[red,0x681b2a,0xb93e40,0x681b2a];
    for(let i=0;i<=32;i++){
      const t=i/32,lock=i<=5||i>=27;
      const loop=ring(curve.getPoint(t),lock?.133:.096,8,curve.getTangent(t));
      for(const v of loop)v.mix=T.MathUtils.smoothstep(t,.17,.83);
      if(last)m.strip(last,loop,lock?(i%2?steel:graphite):braid.map((_,j)=>braid[(i+j)%4]));
      last=loop;
    }
  }
}

function exhaust(m,heat,s,side){
  m.mount('Shoulder'+side);heat.mount('Shoulder'+side);
  const at=(r,z)=>ring(new V(s*5.7,26.4,z),r,12);
  let last=at(.76,-1.04);
  for(const [r,z,c] of [[.84,-1.93,graphite],[.76,-2.06,steel],[.74,-2.25,0x514b83],
    [.61,-2.34,0x587cb6],[.54,-2.32,steel],[.43,-1.96,dark]]){
    const next=at(r,z);m.strip(last,next,c);last=next;
  }
  m.cap(last,graphite);
  heat.strip(at(.43,-2.01),at(.27,-2.01),0xffffff);
  heat.cap(at(.19,-2.02),0xffffff);
  for(let i=0;i<12;i++){
    function vane(r,z,width){
      return [[-1,0],[1,0],[1,.074],[-1,.074]].map(([k,h])=>{
        const a=i*tau/12+width*k;
        return new V(s*5.7+(r+h)*Math.cos(a),26.4+(r+h)*Math.sin(a),z);
      });
    }
    const a=vane(.72,-2.07,.24),b=vane(.56,-2.76,.205);
    m.strip(a,b,[dark,steel,i%3?graphite:0x475673,steel]);m.cap(b,0x736ea3);
  }
}

function tail(m){
  const axis=new V(0,1,.17).normalize();
  m.mount('Tail_05');
  const at=y=>new V(0,y,-4.51+(y-3.5)*.17);
  for(const [y,r,c] of [[3.45,.48,graphite],[3.37,.50,gold],[3.27,.47,steel]]){
    m.strip(ring(at(y),r,12,axis),ring(at(y+.105),r,12,axis),c);
  }
  for(const s of [-1,1]){
    let last;
    for(const [y,x,w,h] of [[3.31,.21,.22,.32],[2.92,.26,.32,.32],[1.86,.29,.19,.23],[.51,.14,.010,.011]]){
      const section=[[-.43,-1],[.16,-.9],[.89,-.33],[1,0],[.89,.33],[.16,.9],[-.43,1],[-1,0]]
        .map(([u,v])=>at(y).add(new V(s*(x+w*u),0,h*v)));
      if(last)m.strip(last,section,[brass,gold,highlight,highlight,gold,brass,graphite,graphite]);
      last=section;
    }
    m.cap(last,highlight);
    for(const [i,y0,z0,y1,z1] of [[2,12.8,-3.94,10,-4.22],[3,10,-4.22,7.05,-4.56],[4,7.05,-4.56,4,-4.67]]){
      m.mount('Tail_0'+i,'Tail_0'+(i+1));
      const point=t=>new V(s*.24,T.MathUtils.lerp(y0,y1,t),T.MathUtils.lerp(z0,z1,t));
      pipe(m,point(0),point(0).add(new V(0,0,.52)),.15,graphite);
      if(i===4)pipe(m,point(1),point(1).add(new V(0,0,.47)),.15,graphite,8,1,1);
      for(const [a,b,r,c] of [[0,.11,.16,steel],[.11,.69,.105,red],[.69,.76,.14,graphite],[.76,.93,.076,steel],[.93,1,.15,brass]]){
        pipe(m,point(a),point(b),r,c,8,Math.max(0,(a-.69)/.31),Math.max(0,(b-.69)/.31));
      }
    }
  }
}

// Canvas borders are transparent, so clamp-to-edge also clips triangles
// crossing the projection rectangle. No asynchronous texture fetch.
function stencil(label){
  const canvas=globalThis.document?.createElement?.('canvas');
  const ctx=canvas?.getContext?.('2d');
  if(!ctx)return null;
  canvas.width=1024;canvas.height=512;
  ctx.fillStyle='#861826';
  if(label==='Scars'){
    for(let i=0;i<3;i++){
      const x=42+i*252;
      ctx.beginPath();ctx.moveTo(x,480-i*20);ctx.lineTo(x+130,213);
      ctx.lineTo(x+314,29+i*12);ctx.lineTo(x+218,220);
      ctx.lineTo(x+226,212);ctx.closePath();ctx.fill();
    }
    for(let i=1;i<=1700;i++)ctx.clearRect(i*317%1024,i*i*53%509,1+i%14,1+i%5);
  }else{
    ctx.fillStyle='#19212b';ctx.fillRect(22,62,980,388);
    ctx.fillStyle='#efb237';
    for(let i=0;i<19;i++)ctx.fillRect(50+49*i,88,31,34);
    ctx.fillStyle='#eee8d5';ctx.textAlign='center';
    ctx.font=label==='01'?'900 272px Arial':'900 265px monospace';ctx.fillText(label,512,385,925);
    if(label==='CAUTION // HYDRAULIC'){
      ctx.fillStyle='#efb237';ctx.fillRect(50,407,915,10);
    }
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

function markings(root,shell,m){
  const parts=[];
  function decal(label){
    const map=stencil(label);
    const paint=batch(root,shell,label,new T.MeshBasicMaterial({map,alphaTest:.12,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
    parts.push(paint);
    return paint;
  }
  const scars=decal('Scars');
  const {index,attributes:a}=shell.geometry;
  const shoulder=shell.skeleton.bones.findIndex(b=>b.name==='ShoulderL');
  const P=a.position;
  for(let i=0;i<index.count;i+=3){
    const j=index.getX(i);
    if(a.skinIndex.getX(j)!==shoulder)continue;
    const tri=[j,index.getX(i+1),index.getX(i+2)];
    const u=k=>.5-P.getZ(k)/2.45;
    const v=k=>.5+(P.getY(k)-26.65)/2.12;
    if(tri.every(k=>P.getX(k)<6.1)||tri.every(k=>u(k)<0)||tri.every(k=>u(k)>1)||
       tri.every(k=>v(k)<0)||tri.every(k=>v(k)>1))continue;
    for(const k of tri)scars.paint(k,u(k),v(k));
  }

  // A folded panel can span multiple depths at the same projected UV.
  // Seat engraved ID plates across the ridges so text stays legible.
  function plate(paint,joint,w,h,depth,point){
    paint.mount(joint);m.mount(joint);
    const face=(scale,d)=>[[-1,-1],[1,-1],[1,1],[-1,1]]
      .map(([x,y])=>point(x*w*scale/2,y*h*scale/2,d));
    const back=face(1,-depth),rim=face(1,-.035),front=face(.94,0);
    m.strip(back,rim,graphite);m.strip(rim,front,steel);m.cap(front,dark);
    for(const k of [0,1,2,0,2,3])paint.ink(front[k],k===1||k===2?1:0,k>=2?1:0);
  }
  plate(decal('01'),'ShoulderR',1.15,.76,.54,(x,y,d)=>new V(-6.99-d,y+26.55,x));
  plate(decal('XM-048'),'Chest',1.31,.48,.43,(x,y,d)=>new V(x-2.22,22.92+y,3.32+.26*x+d));
  const warning=decal('CAUTION // HYDRAULIC');
  for(const s of [-1,1]){
    plate(warning,s>0?'ShinL':'ShinR',1.42,.24,.28,(x,y,d)=>new V(s*(4.86+d),5.78+y,-.59-s*x));
  }
  for(const paint of parts)paint.build().visible=!!paint.material.map;
  return parts;
}

export function fitHardware(unit,model,armor,reflector){
  const shell=model.getObjectByName('Fenrir_30m_Mesh');
  const root=new T.Group();
  root.name='XM048Hardware';root.visible=false;unit.add(root);
  const opts={vertexColors:true,side:T.DoubleSide};
  const metal=new T.MeshStandardMaterial({...opts,roughness:.35,metalness:.61});
  armor.add(metal);
  const m=batch(root,shell,'Machined',metal);
  const glow=name=>batch(root,shell,name,new T.MeshBasicMaterial(opts));
  const outer=glow('PulseRing'),core=glow('CoreRing'),heat=glow('JetHeat');
  const lens=batch(root,shell,'Sapphire',new T.MeshStandardMaterial({
    color:0x113860,transparent:true,opacity:.26,roughness:.14,metalness:.34,depthWrite:false
  }));
  reactor(m,outer,core,lens);
  for(const [s,side] of [[1,'L'],[-1,'R']]){
    claws(m,s,side);exhaust(m,heat,s,side);
  }
  tail(m);
  const paint=markings(root,shell,m);
  m.build().receiveShadow=true;
  for(const part of [outer,core,heat,lens])part.build();
  const opaque=[m,outer,core,heat,...paint];
  for(const part of opaque)part.material.alphaHash=true;
  const point=new V(),tint=new T.Color(),rage=new T.Color(0xff2410),sun=new T.Color(0xffb428);
  // Puddle cameras keep the original silhouette without a second hardware pass.
  const layer=29;
  for(const mesh of root.children)mesh.layers.set(layer);
  let clock=0;
  function update(camera,level,dt,color,solar=0,mood='',night=true,running=false,braking=false){
    clock+=dt;
    camera.layers.enable(layer);
    reflector?.getReflectionCamera(camera).layers.disable(layer);
    const distance=unit.getWorldPosition(point).distanceTo(camera.position)/unit.scale.x;
    const limit=level===2?70:42;
    const fade=1-T.MathUtils.smoothstep(distance,limit-8,limit);
    root.visible=level>0&&fade>0;
    if(!root.visible)return;
    for(const part of opaque)part.material.opacity=fade;
    lens.material.opacity=.26*fade;
    const angry=mood==='暴怒';
    tint.copy(angry?rage:color).lerp(sun,solar);
    const strength=(night?1:.49)*(1+solar*.86);
    outer.material.color.copy(tint).multiplyScalar(strength*(1.75+.48*Math.sin(clock*2.5)));
    core.material.color.copy(tint).multiplyScalar(3.5*strength);
    heat.material.color.copy(tint).multiplyScalar(strength*Math.max(.06,braking?3:0,running?2.7:0,solar*3,angry?2.5:0));
  }
  return {root,update};
}
