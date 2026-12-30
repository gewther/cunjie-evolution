// Draw the union of the same five ellipses used for escape, without
// overlapping translucent disks or internal warning lines.
export function shadowField(T,scene){
  const pads=Array.from({length:5},()=>new T.Vector4());
  const axes=Array.from({length:5},()=>new T.Vector2());
  const urgency={value:0};
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
    uniforms:{pads:{value:pads},axes:{value:axes},urgency},
    vertexShader:`varying vec2 street;
      void main(){vec4 p=modelMatrix*vec4(position,1.);street=p.xz;
      gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`varying vec2 street;
      uniform vec4 pads[5];uniform vec2 axes[5];uniform float urgency;
      void main(){
        float d=10.;
        for(int i=0;i<5;i++){
          vec2 delta=street-pads[i].xy, a=axes[i];
          vec2 local=vec2(dot(delta,vec2(a.y,-a.x)),dot(delta,a));
          d=min(d,length(local/pads[i].zw)-1.);
        }
        float edge=1.-smoothstep(.014,.067,abs(d));
        vec3 ink=mix(vec3(.003,.009,.018),mix(vec3(.94,.52,.11),vec3(1.,.08,.025),urgency),edge);
        gl_FragColor=vec4(ink,.76*(1.-smoothstep(.02,.13,d)));
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(1,1),material);
  mesh.name='LandingShadow';mesh.rotation.x=-Math.PI/2;mesh.visible=false;
  mesh.renderOrder=3;scene.add(mesh);
  return attack=>{
    mesh.visible=!!attack?.marks&&!attack.hit;
    if(!mesh.visible)return;
    const center=attack.marks[1];
    mesh.position.set(center.x,.092,center.z);
    mesh.scale.setScalar(center.w*11);
    attack.marks.forEach((p,i)=>{
      pads[i].set(p.x,p.z,p.w,p.d);
      axes[i].set(Math.sin(p.yaw),Math.cos(p.yaw));
    });
    urgency.value=attack.remaining<=.8?1:0;
  };
}

export function helmet(run,camera,floor,canvas,reduced){
  const h=run.hunt;
  const gap=h.roof-floor;
  const eye=Math.max(.16,Math.min(1.7,gap-.35));
  camera.position.y=floor+eye;
  canvas.style.opacity=h.caught?'0':String(Math.min(1,Math.max(0,(gap-eye-.08)/.17)));
  if(!reduced){
    const t=h.stagger/.64;
    camera.rotation.z+=.12*Math.sin(Math.PI*t)*t;
    camera.position.y-=.054*t+.028*(1-run.energy)*Math.sin(run.time*9);
  }
}
