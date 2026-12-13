import * as T from 'three';
const {clamp,damp,smoothstep}=T.MathUtils;
const delta=a=>Math.atan2(Math.sin(a),Math.cos(a));

// The courier has its own rigid skin and never enters the NPC selection,
// mortality or score lists. A planted foot can displace, but never kill, 07.
export function courier(scene,ground){
  const root=new T.Group(),suit=new T.Group();
  root.position.set(0,0,22);
  root.name='Rainport courier';suit.rotation.y=Math.PI;
  root.add(suit);scene.add(root);
  const shade=new T.Mesh(new T.CircleGeometry(.32,24),
    new T.MeshBasicMaterial({color:0x071021,transparent:true,opacity:.46,depthWrite:false}));
  shade.rotation.x=-Math.PI/2;shade.position.y=.025;shade.scale.y=1.24;
  shade.renderOrder=1;root.add(shade);
  const guard=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshBasicMaterial({
    color:0x6afaff,wireframe:true,depthWrite:false,toneMapped:false,transparent:true
  }));
  guard.visible=false;guard.position.y=.86;guard.scale.set(.68,1.03,.68);root.add(guard);
  const ripple=new T.Mesh(new T.RingGeometry(.94,1,40),new T.MeshBasicMaterial({
    color:0x8cffff,toneMapped:false,transparent:true,depthWrite:false,side:T.DoubleSide
  }));
  ripple.visible=false;ripple.rotation.x=-Math.PI/2;ripple.position.y=.04;root.add(ripple);
  const position=root.position;
  let rig=null,clock=0,step=0,speed=0,brace=0,shock=0,ward=0,wave=0;
  const prev=position.clone();
  function bind(model){
    const b=name=>model.getObjectByName(name);
    const mesh=b('Courier07');
    if(!mesh?.isSkinnedMesh)throw Error('Missing courier skin');
    const legs=['L','R'].map((side,i)=>({sign:i?-1:1,
      leg:b('Thigh'+side),knee:b('Shin'+side),boot:b('Boot'+side),
      arm:b('Arm'+side),elbow:b('Elbow'+side),reach:0,lift:0}));
    rig={hips:b('Hips'),body:b('Body'),head:b('Helmet'),scarf:[0,1,2,3].map(i=>b('Ribbon'+i)),legs};
    mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
    mesh.material.emissiveIntensity=1.6;
    suit.add(model);
  }
  function reset(){
    position.set(0,ground(0,22),22);prev.copy(position);
    guard.visible=ripple.visible=false;
    speed=step=brace=shock=ward=wave=0;suit.rotation.y=Math.PI;
  }
  function impact(p,force,k){
    const d=Math.hypot(position.x-p.x,position.z-p.z);
    const amount=Math.sqrt(force)*(1-smoothstep(d/Math.max(.65,k),2.5,13));
    shock=Math.max(shock,amount);
  }
  // Ankle-to-claw coordinates use the current footprint, including yaw, toe
  // length and body scaling. High lifts must never shove a nearby player.
  const pads=[{},{}],toe=new T.Vector3();
  function penetration(x,z,pad){
    const dx=x-pad.x,dz=z-pad.z;
    return 1-((dx*pad.cos-dz*pad.sin)/pad.w)**2-((dx*pad.sin+dz*pad.cos)/pad.h)**2;
  }
  function protect(dt,feet,points,size,clear){
    if(!dt||!feet.length)return;
    let n=0,inside=false;
    for(let i=0;i<feet.length;i++){
      const ankle=points[i],foot=feet[i],scale=size.scale;
      const width=scale*size.foot;
      if(ankle.y-ground(ankle.x,ankle.z)>2.55*scale+1.6)continue;
      const reach=width*(2.9+1.08*((size.toe||1)-1));
      if(Math.hypot(position.x-ankle.x,position.z-ankle.z)>2*reach+1)continue;
      foot.getObjectByName(foot.name==='FootL'?'ToesL':'ToesR').getWorldPosition(toe);
      const yaw=Math.atan2(toe.x-ankle.x,toe.z-ankle.z);
      const pad=pads[n++];pad.sin=Math.sin(yaw);pad.cos=Math.cos(yaw);
      pad.w=width*2.18+.35;pad.h=reach+.38;
      pad.x=ankle.x+pad.sin*(reach-1.38*width);
      pad.z=ankle.z+pad.cos*(reach-1.38*width);
      if(penetration(position.x,position.z,pad)>0)inside=true;
    }
    if(!inside)return;
    if(ward<.28)shock=1;
    ward=.85;
    // Search outward for the shortest path clear of both soles, cars and
    // facades. Only run this small search during contact.
    let best=Infinity,bx=0,bz=0;
    for(let i=0;i<20;i++){
      const a=i*Math.PI/10,s=Math.sin(a),c=Math.cos(a);
      let exit=0;
      for(let j=0;j<n;j++){
        const p=pads[j];
        const x=position.x-p.x,z=position.z-p.z;
        const u=(x*p.cos-z*p.sin)/p.w,v=(x*p.sin+z*p.cos)/p.h;
        const du=(s*p.cos-c*p.sin)/p.w,dv=(s*p.sin+c*p.cos)/p.h;
        const h=du*du+dv*dv,b=u*du+v*dv;
        const disc=b*b-h*(u*u+v*v-1);
        if(disc>=0)exit=Math.max(exit,(Math.sqrt(disc)-b)/h);
      }
      const d=exit+.14;
      if(d>=best)continue;
      let free=true;
      for(let r=0;r<d;r+=.28)if(!clear(position.x+s*r,position.z+c*r)){free=false;break;}
      if(!free||!clear(position.x+d*s,position.z+d*c))continue;
      best=d;bx=s;bz=c;
    }
    if(Number.isFinite(best)){
      const move=Math.min(best,dt*9);
      position.x+=bx*move;position.z+=bz*move;
    }
  }
  function animate(dt,unit,first=false){
    position.y=ground(position.x,position.z);
    const dx=position.x-prev.x,dz=position.z-prev.z;
    const distance=Math.hypot(dx,dz);
    prev.copy(position);
    clock+=dt;
    const moving=distance>.0001&&distance<.75&&ward<.56;
    speed=damp(speed,moving&&dt?Math.min(4.5,distance/dt):0,15,dt);
    const walk=smoothstep(speed,0,.95),run=smoothstep(speed,1.8,3.8);
    // One full leg cycle per travelled stride, independent of display FPS.
    const stride=1.33+.88*run;
    if(moving)step=(step+distance/stride)%1;
    const towards=Math.atan2(unit.x-position.x,unit.z-position.z);
    const target=moving?Math.atan2(dx,dz):towards;
    if(moving||wave>0)suit.rotation.y+=delta(target-suit.rotation.y)*(1-Math.exp(-dt*13));
    const look=delta(towards-suit.rotation.y);
    wave=Math.max(0,wave-dt);
    ward=Math.max(0,ward-dt);
    brace=damp(brace,Math.max(shock,ward>.54?.8:0),shock>brace?23:8,dt);
    shock=Math.max(0,shock-dt*2.7);
    suit.visible=!first;
    guard.visible=ripple.visible=ward>0&&!first;
    guard.rotation.y=clock*1.9;guard.material.opacity=.45*ward;
    ripple.material.opacity=ward;ripple.scale.setScalar(.56+1.45*(1-ward));
    shade.visible=!first;
    if(!rig)return;
    const {hips,body,head,legs,scarf}=rig;
    const signalled=smoothstep(wave,0,.38)*(1-smoothstep(wave,1.75,2.14))*(1-brace);
    const breath=Math.sin(clock*2.7);
    body.rotation.set(.035+.13*run+.4*brace+.012*breath,
      .115*walk*Math.cos(step*Math.PI*2),-.07*signalled);
    head.rotation.set(-.052-.38*Math.max(0,Math.cos(look))*(1-.76*walk)+.52*brace,
      clamp(look,-.85,.85)*(1-.7*walk),.04*breath);
    for(let i=0;i<scarf.length;i++){
      scarf[i].rotation.x=(i===0?.12+.52*walk:.025)+.083*Math.sin(6.4*clock-i*.82);
      scarf[i].rotation.z=.076*Math.cos(clock*4.1-i*.82);
    }
    let height=.928-.22*brace+.004*breath;
    for(const l of legs){
      const t=(step+(l.sign<0?.5:0))%1,a=2*t-1;
      const swing=walk*(a<0?1-4*t:2*a*a*(3-2*a)-1);
      l.reach=.25*stride*swing*(1-brace*.72);
      l.lift=(a<0?0:Math.sin(a*Math.PI)**2)*walk*(.15+.15*run);
      height=Math.min(height,.097+l.lift+Math.sqrt(.834**2-l.reach**2));
      const call=l.sign<0?signalled:0;
      l.arm.rotation.set(.13+swing*(.46+.21*run)-brace*1.12-call*1.77,0,
        l.sign*(.13+.15*brace+.41*call));
      l.elbow.rotation.set(-.34-.72*walk-brace*.96-call*1.03,0,call*Math.sin(13*wave)*.55);
    }
    hips.position.y=height;
    for(const l of legs){
      const drop=height-.097-l.lift;
      const k=clamp((drop*drop+l.reach*l.reach-.425**2-.413**2)/(2*.425*.413),-1,1);
      const knee=Math.acos(k);
      const thigh=-Math.atan2(l.reach,drop)-Math.atan2(.413*Math.sin(knee),.425+.413*k);
      l.leg.rotation.x=thigh;l.knee.rotation.x=knee;
      l.boot.rotation.x=-thigh-knee+l.lift*.98;
    }
  }
  return {root,position,bind,animate,protect,reset,impact,signal(){wave=2.14;},
    get shield(){return ward>0;},get loaded(){return !!rig;}};
}
