import * as T from 'three';

// Rigid parts share one vertex-colour batch. The joint hierarchy is private,
// never added to the GLB skeleton. Only moving batches need a buffer upload.
export function partsBatch(name,metalness=.52){
  const root=new T.Group(),parts=[],vertices=[],indices=[],colors=[];
  const cube=new T.BoxGeometry(),v=new T.Vector3(),n=new T.Vector3();
  function joint(parent,x=0,y=0,z=0){
    const node=new T.Group();
    node.position.set(x,y,z);parent.add(node);return node;
  }
  function box(parent,color,x,y,z,w,h,d,taper=1){
    const node=joint(parent,x,y,z),start=vertices.length/3;
    const tint=new T.Color(color);
    for(let i=0;i<24;i++){
      v.fromBufferAttribute(cube.attributes.position,i);
      const k=v.y>0?taper:1;
      vertices.push(v.x*w*k,v.y*h,v.z*d*k);
      colors.push(tint.r,tint.g,tint.b);
    }
    for(const i of cube.index.array)indices.push(start+i);
    parts.push({node,start});
    return node;
  }
  function build(parent){
    const g=new T.BufferGeometry();
    g.setIndex(indices);
    const attr=(key,data)=>g.setAttribute(key,new T.Float32BufferAttribute(data,3).setUsage(T.DynamicDrawUsage));
    attr('position',vertices);attr('color',colors);g.computeVertexNormals();
    const {position,color,normal}=g.attributes,base=normal.array.slice();
    normal.setUsage(T.DynamicDrawUsage);
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,metalness,roughness:.34}));
    mesh.name=name;mesh.frustumCulled=false;parent.add(mesh);
    function refresh(){
      root.updateMatrixWorld(true);
      for(const {node,start} of parts){
        const m=node.matrixWorld;
        for(let i=start;i<start+24;i++){
          v.fromArray(vertices,3*i).applyMatrix4(m).toArray(position.array,3*i);
          n.fromArray(base,3*i).transformDirection(m).toArray(normal.array,3*i);
        }
      }
      position.needsUpdate=normal.needsUpdate=true;
    }
    refresh();
    return {mesh,refresh,tint(node,r,g,b){
      const {start}=parts.find(p=>p.node===node);
      for(let i=start;i<start+24;i++)color.setXYZ(i,r,g,b);
      color.needsUpdate=true;
    }};
  }
  return {root,joint,box,build};
}

// Draco bind-space bounds on both wrists: x ±1.16, y 0..2.85, z -2.44..-.20.
// +Y points distally, -Z out of the pad. Flexion is negative about local X.
export const palmY=2.24,palmDepth=3.68;
function glove(hand,sign){
  const {root,joint,box,build}=partsBatch(hand.name+'Gauntlet',.68);
  const alloy=0xd8e4eb,ti=0x263843,gold=0xffb43e;
  box(root,ti,0,1.59,-2.36,2.74,2.84,.31,1.14);
  for(const x of [-.92,0,.92])box(root,0x49606a,x,1.62,-2.54,.76,2.36,.09);
  const fingers=[];
  for(let i=0;i<5;i++){
    const thumb=i===4,x=thumb?-sign*1.35:(i-1.5)*.75;
    const a=joint(root,x,thumb?.86:2.99,-2.38);
    const length=thumb?1.15:[1.32,1.51,1.46,1.32][i],w=thumb?.81:.71;
    const b=joint(a,0,length,0);
    box(a,ti,0,0,0,w,.49,.58);
    box(a,0x485966,0,length*.5,0,w*.9,length,.47);
    box(a,alloy,0,length*.49,.24,w,length*.72,.23,.92);
    box(a,gold,0,.28,-.24,w*.89,.07,.04);
    box(b,ti,0,0,0,w*.94,.48,.54);
    box(b,0x526673,0,.52,0,w*.94,1.04,.42,.88);
    box(b,alloy,0,.55,.22,w,.79,.18,.82);
    box(b,gold,0,1.16,-.1,w*.81,.62,.42,.16).rotation.x=-.36;
    fingers.push({a,b,thumb,x});
  }
  const batch=build(hand);
  return {hand,...batch,curl:.2,spread:.35,tilt:0,pose:{curl:.2,spread:.35,tilt:0},
    flex(){
      const crush=T.MathUtils.smoothstep(this.curl,.62,1);
      for(const {a,b,x,thumb} of fingers){
        // Keep thumb splayed outward as a lateral guardrail while cradling,
        // closing across the centre only during high-pressure crush.
        a.rotation.set(thumb?-(.48*this.curl+.56*crush):-1.26*this.curl,0,
          thumb?sign*(.92+.44*this.spread-.78*crush):-x*.34*this.spread,'ZXY');
        b.rotation.x=-(thumb?.74*this.curl+.62*crush:1.58*this.curl);
      }
      this.refresh();
    }};
}
export function handRig(unit){
  const hands={L:glove(unit.getObjectByName('HandL'),1),R:glove(unit.getObjectByName('HandR'),-1)};
  const clamp=T.MathUtils.clamp;
  for(const h of Object.values(hands))h.flex();
  function setPose(side,{curl=.2,spread=.35,tilt=0}={}){
    const p=hands[side].pose;
    p.curl=clamp(curl,0,1);p.spread=clamp(spread,0,1);p.tilt=clamp(tilt,-.6,.6);
  }
  function update(qualityLevel,activeSide,dt){
    const k=1-Math.exp(-17*dt);
    for(const [side,h] of Object.entries(hands)){
      h.mesh.visible=qualityLevel>0||activeSide===side;
      let dirty=false;
      for(const key of ['curl','spread','tilt']){
        const diff=h.pose[key]-h[key];
        if(Math.abs(diff)<1e-6)continue;
        h[key]+=diff*k;dirty=true;
      }
      if(dirty)h.flex();
    }
  }
  function palmAnchor(side,outPos,outQuat,clearOffset=0){
    const h=hands[side].hand;
    outPos.set(0,palmY,-palmDepth-clamp(clearOffset,-.18,.18)).applyMatrix4(h.matrixWorld);
    outQuat.setFromRotationMatrix(rotation.extractRotation(h.matrixWorld)).multiply(flat);
    return outPos;
  }
  const rotation=new T.Matrix4(),flat=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
  return {hands,setPose,update,palmAnchor};
}
