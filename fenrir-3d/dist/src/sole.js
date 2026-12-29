import * as T from 'three';

// Coordinates along the splayed bind-pose foot, independent of animated yaw.
// Socket and Claw already incorporate the editor's adjusted inverse binds.
export function soleSuspension(hardware,unit,heightAt){
  const vertices=[],colors=[],indices=[],weights=[],faces=[],pads=[];
  const rubber=0x253340, steel=0x74818b, grip=0x49545e, brass=0xe39a43;
  for(const [side,sign] of [['L',1],['R',-1]]){
    const point=(x,y,z)=>new T.Vector3(sign*(4.3+.97014*x+.24254*z),y,-1.15+.97014*z-.24254*x);
    function joint(name,parent,x,z,toeSign=0){
      const bone=new T.Bone();
      bone.name=name+side;
      hardware.getObjectByName(parent+side).add(bone);
      pads.push({bone,center:point(x,0,z),sideSign:sign,isToe:name.includes('Toe'),toeSign});
    }
    // A closed, chamfered extrusion. Reuse the indexed rim for the bevel.
    function block(x,z,w,d,bottom,top,tint,sweep=0,taper=0){
      const a=w/2,b=d/2,c=Math.min(a,b)*.42;
      const outline=[[-a+c,-b],[a-c,-b],[a,-b+c],[a,b-c],[a-c,b],[-a+c,b],[-a,b-c],[-a,-b+c]];
      const start=vertices.length/3,col=new T.Color(tint);
      const triangle=(i,j,k)=>faces.push(start+i,start+(sign>0?j:k),start+(sign>0?k:j));
      for(const [scale,y,shade] of [[.84,bottom,1],[1,bottom+Math.min(.035,(top-bottom)*.4),1.32],[1,top,.55]]){
        for(const [u,v] of outline){
          vertices.push(...point(x+u*scale*(1-taper*v/b),y,z+(v+u*sweep)*scale).toArray());
          colors.push(col.r*shade,col.g*shade,col.b*shade);
          indices.push(pads.length-1,0,0,0);weights.push(1,0,0,0);
        }
      }
      for(let i=1;i<7;i++){
        triangle(0,i,i+1);triangle(16,17+i,16+i);
      }
      for(let i=0;i<16;i++){
        const j=i%8===7?i-7:i+1;
        triangle(i,i+8,j);triangle(j,i+8,j+8);
      }
    }
    function shoe(x,z,w,d,n,lean,top,taper=0){
      block(x,z,w,d,.055,top,rubber,0,taper);
      const pitch=(d-.12)/n;
      for(let i=0;i<n;i++){
        const t=z+(i-(n-1)/2)*pitch;
        const width=w*(1-taper*(t-z)*2/d);
        block(x,t,width*.87,pitch*.65,-.045,.085,grip,lean);
        if(n===5 && i%2===0)block(x,t+.09,width*.29,.046,.012,.07,steel,lean);
      }
      block(x,z+d*.5-.09,w*.48,.065,.024,.08,brass);
    }
    joint('HeelPad','Socket',0,-.05);
    for(const s of [-1,1]){
      shoe(s*.57,-.04,.78,1.58,5,-s*.24,.35,.08);
      block(s*.96,-.04,.09,1.09,.095,.26,steel);
    }
    joint('BallPad','Socket',.12,2.59);
    for(const s of [-1,1]){
      shoe(.12+s*.84,2.59,.57,.92,3,s*.21,.4);
      block(.12+s*.43,2.58,.16,.73,.135,.53,steel);
    }
    block(.12,2.56,.65,.89,.21,.56,rubber);
    for(let i=-1;i<=1;i++)block(.12,2.56+.19*i,.43,.094,.16,.24,steel);
    for(const [name,x,z,toeSign] of [['Inner',-.61,4.04,-1],['Center',.26,4.15,0],['Outer',1.26,3.95,1]]){
      joint(name+'ToePad','Claw',x,z,toeSign);
      const middle=name==='Center';
      const w=middle?.49:.42;
      shoe(x,z,w,middle?1.11:.98,4,name==='Inner'?-.13:.13,.42,.23);
      // Narrow root ties into the curved underside without burying the gold tip.
      block(x,z-.13,w*.78,.72,.33,.63,steel,0,.18);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  geometry.setIndex(faces);geometry.computeVertexNormals();
  const tread=new T.SkinnedMesh(geometry,new T.MeshStandardMaterial({
    vertexColors:true,metalness:.29,roughness:.57
  }));
  tread.name='SoleTreads';tread.frustumCulled=false;tread.receiveShadow=true;
  tread.bind(new T.Skeleton(pads.map(p=>p.bone),pads.map(()=>new T.Matrix4())),new T.Matrix4());
  hardware.add(tread);
  const sample=new T.Vector3(),fwd=new T.Vector3(),lat=new T.Vector3();
  return ()=>{
    const s=Math.max(.01,unit.scale.x);
    for(const {bone,center,sideSign,isToe,toeSign} of pads){
      const frame=bone.parent.matrixWorld;
      sample.copy(center).applyMatrix4(frame);
      // Slide along the local strut. Ignore steeply raised/inverted soles.
      const up=frame.elements[5];
      const ground=heightAt(sample.x,sample.z);
      const gap=sample.y-ground;
      const upright=up>.45*s;
      bone.position.y=upright?T.MathUtils.clamp(.045-gap/up,0,.105):0;
      // V71 independent pad terrain conformance & load-bearing toe claw response.
      if(upright&&gap<.16*s){
        const load=T.MathUtils.clamp((.14*s-gap)/(.16*s),0,1);
        const span=.52*s;
        fwd.set(frame.elements[8],0,frame.elements[10]).normalize();
        lat.set(frame.elements[0],0,frame.elements[2]).normalize();
        const hF=heightAt(sample.x+fwd.x*span,sample.z+fwd.z*span);
        const hB=heightAt(sample.x-fwd.x*span,sample.z-fwd.z*span);
        const hR=heightAt(sample.x+lat.x*span,sample.z+lat.z*span);
        const hL=heightAt(sample.x-lat.x*span,sample.z-lat.z*span);
        const slopePitch=T.MathUtils.clamp(Math.atan2(hB-hF,2*span),-.14,.14)*load;
        const slopeRoll=T.MathUtils.clamp(Math.atan2(hR-hL,2*span),-.12,.12)*load;
        // Grounded toe claws splay subtly outward and flatten under chassis weight.
        bone.rotation.x=slopePitch-(isToe?.038*load:0);
        bone.rotation.y=isToe?sideSign*toeSign*.075*load:0;
        bone.rotation.z=slopeRoll;
      }else if(isToe&&upright){
        // Airborne claws curl subtly downward in poise before touchdown.
        const air=T.MathUtils.clamp((gap-.25*s)/(1.6*s),0,1);
        bone.rotation.x=.075*air;
        bone.rotation.y=-sideSign*toeSign*.035*air;
        bone.rotation.z=0;
      }else{
        bone.rotation.set(0,0,0);
      }
      bone.updateMatrixWorld(true);
    }
  };
}
