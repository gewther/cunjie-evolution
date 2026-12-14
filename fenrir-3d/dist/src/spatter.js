import * as T from 'three';

const modes=['off','on','boost'];
export function initialMarks(saved,requested){
  if(saved==='off')return 'off';
  return modes.includes(requested)?requested:modes.includes(saved)?saved:'boost';
}

// All droplets, directional streaks and pools share one instanced draw.
// Use absolute impact age so skipping a frame never replays a burst.
export function spatter(group,count,compact){
  const max=compact?22:34;
  const mesh=new T.InstancedMesh(new T.CircleGeometry(1,10),new T.MeshBasicMaterial({
    transparent:true,opacity:.89,depthWrite:false,toneMapped:false
  }),count*max);
  mesh.frustumCulled=false;mesh.renderOrder=3;mesh.count=0;
  const drop=new T.Object3D(),color=new T.Color();
  mesh.setColorAt(0,color);
  for(const attr of [mesh.instanceColor,mesh.instanceMatrix])attr.setUsage(T.DynamicDrawUsage);
  group.add(mesh);
  let mode='on',level=1;
  function stamp(x,z,angle,w,h,tint,lift=0,camera=null){
    const slot=mesh.count++;
    drop.position.set(x,surface(x,z)+.032+lift,z);
    if(lift>0&&camera){
      drop.quaternion.copy(camera.quaternion);
      drop.rotateZ(angle);
    }else drop.rotation.set(-Math.PI/2,0,-angle);
    drop.scale.set(w,h,1);drop.updateMatrix();
    mesh.setMatrixAt(slot,drop.matrix);
    mesh.setColorAt(slot,color.setHex(tint));
  }
  let surface=()=>0;
  function draw(p,camera){
    if(!mesh.visible||p.age>=22)return;
    const t=p.age,k=p.force,fade=1-T.MathUtils.smoothstep(t,16,22);
    const x=p.root.position.x,z=p.root.position.z,drag=Math.hypot(p.drag.x,p.drag.z);
    const yaw=p.initialYaw+p.turn,heading=drag>.02?Math.atan2(p.drag.x,p.drag.z):yaw;
    const cx=x+p.drag.x*.5,cz=z+p.drag.z*.5;
    if(mode==='on'){
      const f=fade*T.MathUtils.smoothstep(t,0,.46);
      for(let j=0;j<5;j++){
        const r=f*(.72+.28*k)*(j===0?.57:.055+j*.014);
        const a=j*2.4+p.root.rotation.y;
        stamp(cx+(j?Math.sin(a)*.55:0),cz+(j?Math.cos(a)*.55:0),heading,
          r*.84,r*1.18+(j?0:f*drag*.5),0x77151c);
      }
      return;
    }
    const spread=fade*(.45+.55*k)*(.78*T.MathUtils.smoothstep(t,0,.22)+.22*T.MathUtils.smoothstep(t,0,2.4));
    const seed=p.variant*2.17;
    // Overlap irregular lobes, a darker core and two thinner drag lines.
    for(let i=0;i<5;i++){
      const a=seed+i*2.4,r=i===0?0:.62*spread;
      stamp(cx+r*Math.sin(a),cz+r*Math.cos(a),i?a:heading,
        spread*(i?.34+.07*(i%3):.98),spread*(i?.79:1.27)+(i?0:drag*fade*.5),i?0x9e0919:0x750818);
    }
    stamp(cx,cz,heading,spread*.68,spread*.91+drag*fade*.5,0x510413);
    if(drag>.02)for(const side of [-1,1]){
      stamp(cx+side*.43*Math.cos(heading),cz-side*.43*Math.sin(heading),heading,
        .09*fade,(drag+.67)*fade,0xbd1223);
    }
    // Low quality keeps eight sprays. Denser presets add to the same pattern.
    const sprays=level===0?8:max-8;
    for(let i=0;i<sprays;i++){
      const a=yaw+seed+i*2.39996;
      const sn=Math.sin(a),cs=Math.cos(a);
      const v=.5+.5*Math.sin(seed+13.7*i);
      const span=(.28+.46*v)*(.57+.43*k);
      const u=Math.min(1,t/span);
      const radius=(1.85+2.52*v)*(.47+.53*k);
      const distance=radius*u*(1.5-.5*u);
      const px=x+sn*distance,pz=z+cs*distance;
      const r=fade*(.044+.074*k)*(.61+.59*v);
      const tint=i%3?0xb90c20:0xee2934;
      if(u<1){
        const lift=4.905*span*span*u*(1-u);
        const right=camera?.matrixWorld.elements;
        const lateral=right?sn*right[0]+cs*right[2]:sn;
        const tilt=Math.atan2(-lateral*radius*(1.5-u),4.905*span*span*(1-2*u));
        stamp(px,pz,tilt,r*.74,r*2.45,tint,lift,camera);
      }else{
        stamp(px,pz,a,r,r*(1.2+2.5*(1-v)),tint);
      }
    }
  }
  function end(){
    if(!mesh.count)return;
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,mesh.count*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  return {mesh,draw,end,begin(sample){surface=sample;mesh.count=0;},
    detail(value){level=value;},
    set(value){
      mode=modes.includes(value)?value:'on';
      mesh.visible=mode!=='off';mesh.material.opacity=mode==='boost'?.89:.78;
    }};
}
