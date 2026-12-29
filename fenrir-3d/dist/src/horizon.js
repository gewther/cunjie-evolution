import * as T from 'three';

export function initialMap(story,requested,saved){
  if(story)return 'night';
  const maps=['avenue','day','night'];
  return maps.includes(requested)?requested:maps.includes(saved)?saved:'avenue';
}

// The panorama follows camera rotation only (including the puddle camera).
// Draw after opaque geometry, at the far plane, without writing depth.
export function harbor(scene,loader=typeof Image==='undefined'?null:new T.TextureLoader()){
  const sphere=new T.SphereGeometry(1,32,18);
  const wind={value:0};
  function dome(day){
    const uniforms={
      wind, skyMap:{value:null}, loaded:{value:false}, daylight:{value:day},
      horizon:{value:new T.Color(day?0xd4e4ee:0x071019)},
      zenith:{value:new T.Color(day?0x1055ad:0x030a19)}
    };
    const mesh=new T.Mesh(sphere,new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,toneMapped:false,uniforms,
      vertexShader:`
        varying vec3 ray;
        void main(){
          ray=position;
          vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
          gl_Position=clip.xyww;
        }`,
      fragmentShader:`
        varying vec3 ray;
        uniform sampler2D skyMap;
        uniform vec3 horizon,zenith;
        uniform bool loaded,daylight;
        uniform float wind;
        void main(){
          vec3 n=normalize(ray);
          vec3 sky=mix(horizon,zenith,smoothstep(0.,.9,n.y));
          if(loaded){
            // Two 180 degree spans with 8% overlap. Differentiate the
            // direction, not the wrapped longitude, to avoid a blurry seam.
            float a=atan(n.x,-n.z+1.e-7);
            float v=asin(clamp(n.y,-1.,1.))*.96+.036;
            float u=fract(a*.31830989+.406+wind*smoothstep(.23,.8,v))*.92;
            vec3 slope=vec3(-n.z,0.,n.x)*(.292845/max(.01,dot(n.xz,n.xz)));
            vec2 dx=vec2(dot(slope,dFdx(n)),dFdx(v));
            vec2 dy=vec2(dot(slope,dFdy(n)),dFdy(v));
            vec3 paint=textureGrad(skyMap,vec2(u,v),dx,dy).rgb;
            if(u<.08){
              vec3 end=textureGrad(skyMap,vec2(u+.92,v),dx,dy).rgb;
              paint=mix(end,paint,smoothstep(0.,.08,u));
            }
            float band=smoothstep(-.014,.048,v)*(1.-smoothstep(.84,1.,v));
            sky=mix(sky,paint,band);
          }
          if(daylight){
            float sun=max(0.,dot(n,normalize(vec3(24.,46.,30.))));
            sky+=vec3(1.,.84,.56)*(.23*pow(sun,18.)+1.3*pow(sun,640.));
          }
          gl_FragColor=vec4(sky,1.);
          #include <colorspace_fragment>
        }`
    }));
    mesh.name=day?'daySky':'nightSky';
    mesh.frustumCulled=false;mesh.renderOrder=900;mesh.visible=false;
    scene.add(mesh);
    let pending=false;
    return on=>{
      mesh.visible=on;
      if(!on||!loader||pending||uniforms.loaded.value)return;
      pending=true;
      const file=day?'day-harbor.webp':'night-harbor.webp';
      return new Promise(resolve=>{
        function done(){pending=false;resolve();}
        loader.load(new URL('../assets/district/'+file,import.meta.url).href,map=>{
          map.colorSpace=T.SRGBColorSpace;
          uniforms.skyMap.value=map;
          uniforms.loaded.value=true;
          done();
        },undefined,done);
      });
    };
  }
  const sun=dome(true),rain=dome(false);
  let phase=0;
  return {
    setDay(on){
      const day=sun(on),night=rain(!on);
      return on?day:night;
    },
    update(dt){
      phase=(phase+dt*.041)%(Math.PI*2);
      wind.value=.017*Math.sin(phase);
    }
  };
}
