import * as T from 'three';

// All times run on the simulation clock. Appearance preview is deliberately
// separate from the charged mode so it never grants points or faster actions.
export function overdrive(){
  let energy=0,left=0;
  const duration=12;
  return {
    get active(){return left>0;},
    get energy(){return energy;},
    get seconds(){return left;},
    get fraction(){return left>0?left/duration:energy/100;},
    get ready(){return energy===100;},
    activate(){
      if(energy!==100)return false;
      energy=0;left=duration;return true;
    },
    hit(id){
      if(left>0)return 2;
      energy=Math.min(100,energy+[25,25,50][id]);
      return 1;
    },
    advance(dt){left=left-dt<1e-9?0:left-dt;},
    reset(){energy=left=0;}
  };
}

// A faceted solar plume in its own local frame. A recessed copper edge,
// enamel panels and a white-hot vein share a single vertex-colour batch.
function feather(){
  const points=[],tints=[];
  function tri(a,b,c,tint){
    points.push(...a,...b,...c);
    const rgb=new T.Color(tint).toArray();
    tints.push(...rgb,...rgb,...rgb);
  }
  const base=[0,0,0],tip=[1,0,-.48],a=[.23,.62,-.02],b=[.48,.85,-.12];
  const c=[.49,-.64,-.18],d=[.19,-.53,-.08],ridge=[.37,.01,.29];
  tri(base,a,ridge,0x8c301a);tri(a,b,ridge,0xff6d16);
  tri(ridge,b,tip,0xffae26);tri(ridge,tip,c,0xf5531b);
  tri(d,ridge,c,0xae261b);tri(base,ridge,d,0x471f29);
  // Short, dark insets break up the broad facets at the wing root.
  tri([.16,.18,.31],[.42,.32,.27],[.61,.19,.07],0x612334);
  tri([.15,-.13,.32],[.46,-.33,.26],[.56,-.21,.21],0x541537);
  for(const side of [1,-1]){
    const mid=[.37,.15*side,.33],end=[.94,0,-.33],start=[.08,0,.16];
    tri(start,mid,[.37,0,.39],0xffed8a);
    tri([.37,0,.39],mid,end,0xffffdf);
    tri([.18,side*.76,-.13],[.48,side*1.04,-.23],[.78,side*.48,-.32],0xffb43e);
  }
  return coloured(points,tints);
}
function coloured(positions,colors){
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return geometry;
}
function diadem(){
  const pos=[],colors=[];
  const at=(radius,angle)=>[radius*Math.cos(angle),radius*Math.sin(angle),0];
  for(let i=0;i<120;i++){
    const a=Math.PI*i/60,b=a+.051;
    const r=i%10===0?6.28:i%5===0?5.83:5.61;
    const tint=new T.Color(i%5===0?0xfff9d1:0xffac27).toArray();
    if(i%10===9)continue;
    pos.push(...at(5.49,a),...at(r,a),...at(r,b),...at(r,b),...at(5.49,b),...at(5.49,a));
    for(let j=0;j<6;j++)colors.push(...tint);
  }
  return coloured(pos,colors);
}
const smooth=x=>{x=T.MathUtils.clamp(x,0,1);return x*x*(3-2*x);};
export function corona(unit,light){
  const chest=unit.getObjectByName('Chest'),rack=new T.Group();
  rack.name='Corona';rack.visible=false;chest.add(rack);
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  const shape=feather();
  // Keep both handednesses out of the instance matrix. Negative scales
  // are unsupported by InstancedMesh, so mirror the parent for the right fan.
  const fans=[1,-1].map(side=>{
    const fan=new T.InstancedMesh(shape,material,3);
    fan.position.set(side*2.74,3.25,-2.35);
    fan.scale.x=side;fan.frustumCulled=false;
    fan.instanceMatrix.setUsage(T.DynamicDrawUsage);
    rack.add(fan);return fan;
  });
  const halo=new T.Mesh(diadem(),material);
  halo.position.set(0,5.67,-3.95);
  rack.add(halo);
  const lightBase=light.color.clone(),sun=new T.Color(0xff7225);
  const temp=new T.Object3D();
  let time=0,amount=0,kick=0;
  return {
    flare(){kick=1;},
    get strength(){return amount;},
    update(dt,on,running){
      time+=dt;
      kick=Math.max(0,kick-dt/.48);
      amount=T.MathUtils.clamp(amount+(on?dt/.56:-dt/.43),0,1);
      rack.visible=amount>0;
      light.color.copy(lightBase).lerp(sun,smooth(amount));
      if(!rack.visible){kick=0;return;}
      const beat=Math.sin(time*3.8);
      const spread=smooth(amount);
      halo.scale.setScalar(spread*(1.22+.028*beat+.12*kick));
      halo.rotation.z=time*.31;
      for(let i=0;i<3;i++){
        const open=smooth((amount-i*.095)/.81);
        const angle=.81-i*.61+.042*Math.sin(time*3.8-i*.91);
        temp.rotation.set(.07*i,.16+(running?.32:0)+.48*(1-open),
          -1.05+(angle+1.05)*open+.11*kick);
        temp.scale.set((12.55-i*.75)*open*(1+.11*kick),open*(1.47-i*.12),open);
        temp.position.set(.42*i,1.16-i*1.28,-.29*i);
        temp.updateMatrix();
        for(const fan of fans)fan.setMatrixAt(i,temp.matrix);
      }
      for(const fan of fans)fan.instanceMatrix.needsUpdate=true;
    }
  };
}
