import * as T from 'three';

// A single batch of soft, camera-facing wisps. Use the same world-space
// footprint for every camera, including a pedestrian standing in the dust.
export function plumes(scene,compact=false){
  const limit=compact?32:64;
  const slots=Array.from({length:limit},()=>({life:0,age:0}));
  const shape=new T.PlaneGeometry(1,1);
  const alpha=new T.InstancedBufferAttribute(new Float32Array(limit),1);
  shape.setAttribute('density',alpha);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      attribute float density;
      varying vec2 p;
      varying vec4 tint;
      void main(){
        p=uv*2.-1.;
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);
        tint=vec4(instanceColor,density*smoothstep(.6,3.,-eye.z));
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      varying vec2 p;
      varying vec4 tint;
      void main(){
        float fade=max(0.,1.-dot(p,p));
        float clump=.8+.12*sin(p.x*8.+sin(p.y*6.))+.08*cos(p.y*11.-p.x*4.);
        gl_FragColor=vec4(tint.rgb,tint.a*fade*fade*clump);
        #include <colorspace_fragment>
      }`
  });
  const batch=new T.InstancedMesh(shape,material,limit);
  batch.count=0;batch.frustumCulled=false;batch.renderOrder=4;
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const dummy=new T.Object3D(),color=new T.Color();
  batch.setColorAt(0,color);
  scene.add(batch);
  let cursor=0;
  function emit(p,yaw,scale,power,wet,level,plaza){
    const n=Math.ceil((level===0?7:compact?12:19)*Math.sqrt(power));
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    const k=Math.min(2,scale),force=Math.sqrt(power*k);
    for(let i=0;i<n;i++){
      const s=slots[cursor++%limit];
      const a=2*Math.PI*(i+Math.random()*.68)/n;
      const x=2.05*k*Math.cos(a),z=3.4*k*Math.sin(a);
      s.x=p.x+x*cs+z*sn;s.z=p.z-x*sn+z*cs;
      s.speed=(2+Math.random()*4)*force;
      s.dx=Math.cos(a-yaw);s.dz=Math.sin(a-yaw);
      s.rise=(.7+Math.random()*1.45)*force;
      s.angle=a;s.size=(1.4+Math.random()*1.35)*force;
      s.life=(wet?.64:1.55)*(.8+Math.random()*.55);
      s.age=-.055*Math.random();s.wet=wet;
      s.density=(wet?.44:.61)*Math.sqrt(power);
      s.tint=wet?0xb6d1e0:plaza?0xc2b8a6:0x969187;
    }
  }
  function update(dt,camera){
    batch.count=0;
    for(const s of slots){
      if(s.age>=s.life)continue;
      s.age+=dt;
      if(s.age<0||s.age>=s.life)continue;
      const t=s.age/s.life,dist=s.speed*(1-Math.exp(-2.3*s.age))*.53;
      const y=s.wet?4*t*(1-t)*s.rise*.62:s.rise*(1-Math.exp(-1.35*s.age));
      dummy.position.set(s.x+s.dx*dist,.09+y,s.z+s.dz*dist);
      dummy.quaternion.copy(camera.quaternion);
      dummy.rotateZ(.19*Math.sin(s.angle+2*t));
      const w=s.size*(.54+1.6*t);
      dummy.scale.set(w,w*(s.wet?.9:.64),1);dummy.updateMatrix();
      const j=batch.count++;
      batch.setMatrixAt(j,dummy.matrix);batch.setColorAt(j,color.setHex(s.tint));
      alpha.setX(j,s.density*Math.min(1,t*10)*(1-t)**1.6);
    }
    if(batch.count)alpha.needsUpdate=batch.instanceMatrix.needsUpdate=batch.instanceColor.needsUpdate=true;
  }
  function clear(){batch.count=0;for(const s of slots)s.life=0;}
  return {emit,update,clear};
}
