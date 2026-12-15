import * as T from 'three';

// Frame the high constellation above the shoulders in the pilot's local frame.
export function skyPose(unit,aspect,size){
  const back=T.MathUtils.clamp(33/Math.max(.3,aspect),45,86);
  const height=23+(size.rise||0);
  const pos=unit.localToWorld(new T.Vector3(-5.6,height,-back));
  const target=unit.localToWorld(new T.Vector3(0,height+1,13));
  return {pos,target,fov:54};
}

// The two ribbons are sampled along a curved musical phrase. The only
// endpoints accepted here are the field's three floating crystal positions.
export function skyEcho(layer,arrive){
  const group=new T.Group();
  group.name='SkyEcho';group.visible=false;
  layer.add(group);
  const count=22;
  const streak=new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({toneMapped:false,fog:false}),2*count);
  streak.frustumCulled=false;
  streak.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const ring=new T.Mesh(new T.RingGeometry(.92,1,36),
    new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false,fog:false}));
  group.add(streak,ring);
  // Both tapered strips use a single dynamic buffer. The white beads sit
  // on the centreline, with room between them for the coloured ribbon.
  const geometry=new T.BufferGeometry(),indices=[];
  const strip=new T.BufferAttribute(new Float32Array(2*count*2*3),3);
  geometry.setAttribute('position',strip.setUsage(T.DynamicDrawUsage));
  for(let i=0;i<2*count;i++){
    if((i+1)%count===0)continue;
    const v=i*2;
    indices.push(v,v+1,v+2,v+1,v+3,v+2);
  }
  geometry.setIndex(indices);
  const trail=new T.Mesh(geometry,new T.MeshBasicMaterial({
    side:T.DoubleSide,transparent:true,opacity:.91,depthWrite:false,toneMapped:false,fog:false
  }));
  trail.frustumCulled=false;group.add(trail);
  const delta=new T.Vector3(),normal=new T.Vector3(),last=new T.Vector3(),previous=new T.Vector3();
  const origins=[new T.Vector3(),new T.Vector3()],end=new T.Vector3();
  const temp=new T.Object3D(),star=new T.Color(),white=new T.Color(0xfffbe4);
  const side=new T.Vector3();
  let current=null,progress=0;
  function draw(){
    const {id,bonus,k}=current;
    const q=1-(1-progress)**1.35;
    let n=0,ribbon=0;
    for(let i=0;i<2;i++){
      if(id!==2&&id!==i)continue;
      const direction=i?1:-1;
      const start=origins[i];
      previous.copy(side);
      for(let j=0;j<count;j++){
        const u=Math.max(0,q-j*.021);
        const envelope=Math.sin(Math.PI*u);
        const twist=(id===2?3:1)*Math.PI*u;
        const r=k*envelope*(bonus?5:3.2);
        temp.position.lerpVectors(start,end,u);
        temp.position.addScaledVector(side,direction*r*Math.sin(twist));
        temp.position.y+=k*envelope*5+r*Math.cos(twist);
        const fade=1-j/count;
        const width=k*(bonus?1.3:1)*fade;
        if(j>0){
          delta.subVectors(last,temp.position);
          normal.set(-delta.y*side.x,delta.dot(side),-delta.y*side.z);
          if(normal.lengthSq()>.00001){
            normal.normalize();
            if(normal.dot(previous)<0)normal.negate();
            previous.copy(normal);
          }
        }
        last.copy(temp.position);
        normal.copy(previous).multiplyScalar(.39*width);
        strip.setXYZ(ribbon++,last.x-normal.x,last.y-normal.y,last.z-normal.z);
        strip.setXYZ(ribbon++,last.x+normal.x,last.y+normal.y,last.z+normal.z);
        if(j%3)continue;
        const size=width*(j===0?1.22:.49);
        temp.rotation.set(u*3,j+q*6,q*4);
        temp.scale.set(size,size*1.5,size);
        temp.updateMatrix();
        streak.setMatrixAt(n,temp.matrix);
        streak.setColorAt(n,j===0||j%2?white:star);
        if(j===0)ring.position.copy(temp.position);
        n++;
      }
    }
    geometry.setDrawRange(0,(id===2?2:1)*(count-1)*6);
    strip.needsUpdate=true;
    trail.material.color.copy(star);
    streak.count=n;
    streak.instanceMatrix.needsUpdate=true;
    streak.instanceColor.needsUpdate=true;
    ring.rotation.set(.3*Math.sin(q*6),Math.atan2(-side.z,side.x),q*3);
    ring.scale.setScalar(k*(bonus?3:1.85));
  }
  function clear(){
    current=null;group.visible=false;
  }
  return {
    start(id,palms,goal,rotation,k,color,linked){
      origins.forEach((v,i)=>v.copy(palms[i].position));
      end.copy(goal);
      side.set(1,0,0).applyQuaternion(rotation);
      star.setHex(color);ring.material.color.copy(star);
      current={id,k,linked,bonus:false,color};
      group.visible=true;progress=0;draw();
    },
    repeat(id){
      if(!current||current.bonus||id!==current.id)return false;
      current.bonus=true;
      ring.material.color.setHex(0xffe587);
      draw();return true;
    },
    advance(dt){
      if(!current||dt<=0)return;
      progress+=dt/[.54,.60,.74][current.id];
      if(progress<1-1e-9){draw();return;}
      const event=current;
      clear();
      arrive(event,end);
    },
    get pending(){return current?.id??null;},
    get invitation(){return current&&!current.bonus?current.id:null;},
    clear
  };
}
