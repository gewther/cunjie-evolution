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
    // The nose shares neck weights in the source skin. Keep the rigid
    // front shell in the visor frame when the head turns independently.
    if(Math.abs(v.x)<.78 && v.y>-.46 && v.y<1.08 && v.z>2.48){
      skinIndex.setXYZW(i,joint,0,0,0);
      skinWeight.setXYZW(i,1,0,0,0);
    }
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
  fitMask(head,jaw);
  // Bound rearward travel of the lower rim during pitch.
  plate.computeBoundingBox();
  const reach=plate.boundingBox;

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
    const angle=.81*open;
    const clearance=reach.max.z*(1-Math.cos(angle))-reach.min.y*Math.sin(angle);
    jaw.position.z=pivot.z+Math.max(.39*(1-(1-open)**3),clearance);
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

// Folded helmet panels in Head bind space. Batch both sides by material.
function fitMask(head,jaw){
  function panels(parent,name,draw,lit=false){
    const positions=[],colors=[];
    function band(a,b,tint){
      const c=new T.Color(tint);
      for(const sign of [-1,1])for(let i=1;i<a.length;i++){
        for(const [x,y,z] of [a[i-1],b[i-1],a[i],a[i],b[i-1],b[i]]){
          positions.push(sign*x,y-(parent===jaw?pivot.y:0),z-(parent===jaw?pivot.z:0));
          colors.push(c.r,c.g,c.b);
        }
      }
    }
    draw(band);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    g.computeVertexNormals();
    const opts={vertexColors:true,side:T.DoubleSide};
    const mesh=new T.Mesh(g,lit?new T.MeshBasicMaterial({...opts,color:new T.Color(1.48,1.48,1.48)}):
      new T.MeshStandardMaterial({...opts,metalness:.72,roughness:.28}));
    mesh.name=name;mesh.receiveShadow=!lit;parent.add(mesh);
  }
  const brow=[[0,.28,3.48],[.21,.34,3.35],[.47,.47,3.10],[.76,.62,2.85]];
  const cheek=[[0,-.36,3.28],[.19,-.22,3.12],[.46,.04,2.93],[.76,.32,2.78]];
  panels(head,'VisorFrame',band=>{
    band([[0,.87,3.44],[.21,.76,3.33],[.47,.71,3.03],[.76,.69,2.74]],brow,0xa4bbcb);
    band([[0,.87,3.44],[.21,.76,3.33],[.47,.71,3.03],[.76,.69,2.74]],
         [[0,1.04,3.02],[.21,.96,2.98],[.47,.84,2.81],[.76,.77,2.58]],0x536778);
    band([brow[3],cheek[3]],[[.83,.56,2.53],[.82,.25,2.21]],0x446679);
    band(brow,cheek,0x122339);
    band(cheek,[[0,-.43,2.78],[.19,-.34,2.76],[.46,-.22,2.56],[.76,.17,2.39]],0x7896aa);
    band([[0,.43,3.51],[.115,.32,3.46]],[[0,-.39,3.36],[.07,-.32,3.29]],0x537589);
  });
  panels(head,'Optics',band=>{
    band([[.115,.18,3.46],[.32,.27,3.25],[.68,.52,2.96]],
         [[.115,.055,3.44],[.32,.155,3.22],[.68,.49,2.96]],0x46eaff);
    band([[.15,.155,3.46],[.32,.235,3.26],[.54,.414,3.09]],
         [[.15,.095,3.46],[.32,.18,3.26],[.54,.405,3.09]],0xeaffff);
  },true);
  panels(jaw,'ChinGuard',band=>{
    const ridge=[[0,-.81,2.81],[.16,-.81,2.75],[.32,-.70,2.47]];
    band([[0,-.67,2.79],[.16,-.66,2.77],[.32,-.59,2.41]],ridge,0x345064);
    band([[0,-.67,2.79],[.16,-.66,2.77],[.32,-.59,2.41]],
         [[0,-.68,2.58],[.16,-.67,2.54],[.32,-.60,2.29]],0x1e394c);
    band(ridge,[[0,-1.06,2.48],[.13,-1.04,2.45],[.29,-.84,2.27]],0x98adbb);
  });
}
