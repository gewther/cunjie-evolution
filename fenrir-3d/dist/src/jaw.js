import * as T from 'three';

// The V3 bind pose has a continuous helmet/neck skin. Split the original
// chin along its armour seams once, before bodyRig records rest transforms.
const pivot=new T.Vector3(0,-.49,2.12);
export function fitJaw(model){
  const head=model.getObjectByName('Head');
  if(head.getObjectByName('Mandible'))return;
  const shell=model.getObjectByName('Fenrir_30m_Mesh');
  const g=shell.geometry, {position,normal,uv,skinWeight,skinIndex}=g.attributes;
  const joint=shell.skeleton.bones.indexOf(head);
  const bind=shell.skeleton.boneInverses[joint].clone().multiply(shell.bindMatrix);
  const nmat=new T.Matrix3().getNormalMatrix(bind);
  const v=new T.Vector3(),points=new Map(),rim=new Map(),seam=new Set();
  const key=p=>p.toArray().map(x=>Math.round(x*10000)).join(',');
  for(let i=0;i<position.count;i++){
    v.fromBufferAttribute(position,i).applyMatrix4(bind);
    if(Math.abs(v.x)<1.1&&v.y> -1.65&&v.y<.2&&v.z>1.5)points.set(i,v.clone());
  }
  // Pair edges by position so duplicated UV and hard-normal vertices
  // don't leave false ribs crossing the aperture.
  function edge(a,b){
    const ka=key(a),kb=key(b),id=ka<kb?ka+'/'+kb:kb+'/'+ka;
    if(!rim.delete(id))rim.set(id,[a,b]);
  }
  const pos=[],norm=[],tex=[],indices=g.index.array;
  let end=0;
  for(let i=0;i<indices.length;i+=3){
    const a=points.get(indices[i]),b=points.get(indices[i+1]),c=points.get(indices[i+2]);
    if(a&&b&&c){
      const {x,y,z}=v.copy(a).add(b).add(c).multiplyScalar(1/3);
      if(Math.abs(x)<.46&&y> -1.08&&y<-.48-.17*Math.max(0,1-Math.abs(x)/.35)&&z>2.24){
        edge(a,b);edge(b,c);edge(c,a);
        for(let j=i;j<i+3;j++){
          const k=indices[j];
          v.copy(points.get(k)).sub(pivot).toArray(pos,pos.length);
          v.fromBufferAttribute(normal,k).applyNormalMatrix(nmat).toArray(norm,norm.length);
          tex.push(uv.getX(k),uv.getY(k));
        }
        continue;
      }
    }
    indices[end++]=indices[i];indices[end++]=indices[i+1];indices[end++]=indices[i+2];
  }
  if(!pos.length)return;
  g.setIndex(new T.BufferAttribute(indices.slice(0,end),1));
  for(const pair of rim.values())for(const p of pair)seam.add(key(p));
  for(const [i,p] of points){
    if(!seam.has(key(p)))continue;
    skinIndex.setXYZW(i,joint,0,0,0);
    skinWeight.setXYZW(i,1,0,0,0);
  }
  const plate=new T.BufferGeometry();
  plate.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  plate.setAttribute('normal',new T.Float32BufferAttribute(norm,3));
  plate.setAttribute('uv',new T.Float32BufferAttribute(tex,2));
  const jaw=new T.Mesh(plate,shell.material);
  jaw.name='Mandible';jaw.position.copy(pivot);
  jaw.castShadow=jaw.receiveShadow=true;
  head.add(jaw);

  // Recessed flexible lining between the two copies of the cut perimeter.
  const lining=new T.BufferGeometry();
  const coords=new T.BufferAttribute(new Float32Array(rim.size*12*3),3);
  lining.setAttribute('position',coords.setUsage(T.DynamicDrawUsage));
  const inner=new T.Mesh(lining,new T.MeshBasicMaterial({color:0x100f19,side:T.DoubleSide}));
  inner.name='JawLiner';inner.frustumCulled=false;inner.visible=false;
  head.add(inner);
  const movedA=new T.Vector3(),movedB=new T.Vector3(),midA=new T.Vector3(),midB=new T.Vector3();
  let offset=0,last=0;
  function emit(p){p.toArray(coords.array,offset);offset+=3;}
  function strip(a,b,c,d){emit(a);emit(b);emit(c);emit(c);emit(b);emit(d);}
  jaw.userData.articulate=open=>{
    if(open===last)return;
    last=open;
    // Slide clear of the collar before the main hinge travel.
    jaw.position.z=pivot.z+.39*(1-(1-open)**3);
    jaw.position.y=pivot.y-.085*open;
    jaw.rotation.x=.81*open;
    inner.visible=open>0;
    if(!open)return;
    jaw.updateMatrix();
    offset=0;
    for(const [a,b] of rim.values()){
      movedA.copy(a).sub(pivot).applyMatrix4(jaw.matrix);
      movedB.copy(b).sub(pivot).applyMatrix4(jaw.matrix);
      midA.lerpVectors(a,movedA,.5);midB.lerpVectors(b,movedB,.5);
      midA.z-=.28*open;midB.z-=.28*open;
      strip(a,b,midA,midB);strip(midA,midB,movedA,movedB);
    }
    coords.needsUpdate=true;
  };
}
