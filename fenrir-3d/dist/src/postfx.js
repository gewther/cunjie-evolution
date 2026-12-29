import * as THREE from 'three';

// Cut 1 stays deliberately small: the scene is rendered once into linear HDR,
// then bloom and display mapping happen in this one final composite.
const vertex = `varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}`;
const fullscreen = (fragment, uniforms) => new THREE.ShaderMaterial({
  uniforms, vertexShader: vertex, fragmentShader: fragment,
  depthTest: false, depthWrite: false,
});

const extract = `
  uniform sampler2D tSource; uniform float threshold; uniform float knee;
  varying vec2 vUv;
  void main(){ vec3 c=texture2D(tSource,vUv).rgb; float l=max(max(c.r,c.g),c.b);
    float soft=clamp((l-threshold+knee)/(2.0*knee),0.0,1.0);
    float mask=max(step(threshold,l),soft)*smoothstep(threshold-knee,threshold+knee,l);
    gl_FragColor=vec4(c*mask,1.0); }
`;
const blur = `
  uniform sampler2D tSource; uniform vec2 direction; uniform vec2 texel;
  varying vec2 vUv;
  void main(){ vec3 c=texture2D(tSource,vUv).rgb*0.227027;
    c+=texture2D(tSource,vUv+direction*texel*1.384615).rgb*0.316216;
    c+=texture2D(tSource,vUv-direction*texel*1.384615).rgb*0.316216;
    c+=texture2D(tSource,vUv+direction*texel*3.230769).rgb*0.070270;
    c+=texture2D(tSource,vUv-direction*texel*3.230769).rgb*0.070270;
    gl_FragColor=vec4(c,1.0); }
`;
const composite = `
  uniform sampler2D tScene; uniform sampler2D tBloom; uniform float bloomStrength;
  uniform float vignette; uniform float night; uniform float exposure;
  varying vec2 vUv;
  vec3 aces(vec3 x){ const mat3 A=mat3(0.59719,0.07600,0.02840,0.35458,0.90834,0.13383,0.04823,0.01566,0.83777);
    const mat3 B=mat3(1.60475,-0.10208,-0.00327,-0.53108,1.10813,-0.07276,-0.07367,-0.00605,1.07602);
    x=A*(x*exposure/0.6); vec3 a=x*(x+0.0245786)-0.000090537;
    vec3 b=x*(0.983729*x+0.4329510)+0.238081; return clamp(B*(a/b),0.0,1.0); }
  vec3 srgb(vec3 x){return mix(12.92*x,1.055*pow(max(x,vec3(0.0)),vec3(1.0/2.4))-0.055,step(vec3(0.0031308),x));}
  void main(){ vec2 p=vUv-.5; float edge=smoothstep(.92,.22,length(p)*1.4142);
    vec3 c=texture2D(tScene,vUv).rgb+texture2D(tBloom,vUv).rgb*bloomStrength;
    c=aces(c); c=mix(c,c*vec3(0.97,1.0,1.035),night*.16);
    c=mix(c,c*vec3(1.018,0.995,0.965),night*.10); c*=mix(1.0,edge,vignette);
    gl_FragColor=vec4(srgb(c),1.0); }
`;

export function createPostFX(renderer) {
  let level = 0, night = true, width = 1, height = 1, dpr = 1;
  let active = false, disposed = false;
  let sceneTarget, halfTarget, quarterTarget, blurA, blurB, quadScene, quadCamera;
  const oldTone = renderer.toneMapping;
  try {
    if (!renderer?.capabilities?.isWebGL2 || !renderer.setRenderTarget) throw new Error('WebGL2 HDR unavailable');
    const target = (w,h,samples=0) => new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,
      format:THREE.RGBAFormat, minFilter:THREE.LinearFilter, magFilter:THREE.LinearFilter,
      depthBuffer:true, stencilBuffer:false, samples});
    sceneTarget=target(1,1,4); halfTarget=target(1,1); quarterTarget=target(1,1);
    blurA=target(1,1); blurB=target(1,1);
    quadScene=new THREE.Scene(); quadCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
    const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),fullscreen(composite,{
      tScene:{value:null},tBloom:{value:null},bloomStrength:{value:.42},vignette:{value:.16},
      night:{value:1},exposure:{value:1.14},
    }));
    quad.frustumCulled=false; quadScene.add(quad); quadScene.userData.quad=quad; quadScene.userData.composite=quad.material;
    const extractMat=fullscreen(extract,{tSource:{value:null},threshold:{value:.88},knee:{value:.35}});
    const blurMat=fullscreen(blur,{tSource:{value:null},direction:{value:new THREE.Vector2(1,0)},texel:{value:new THREE.Vector2(1,1)}});
    quadScene.userData.extract=extractMat; quadScene.userData.blur=blurMat;
    active=true;
  } catch { active=false; }
  function setDetail(value){level=THREE.MathUtils.clamp(Number(value)||0,0,2);}
  function resize(w,h,pixelRatio=1){width=Math.max(1,w|0);height=Math.max(1,h|0);dpr=Math.max(.1,pixelRatio||1);
    if(!sceneTarget)return; const W=Math.max(1,Math.floor(width*dpr)),H=Math.max(1,Math.floor(height*dpr));
    try{sceneTarget.setSize(W,H);halfTarget.setSize(Math.max(1,W>>1),Math.max(1,H>>1));quarterTarget.setSize(Math.max(1,W>>2),Math.max(1,H>>2));blurA.setSize(Math.max(1,W>>1),Math.max(1,H>>1));blurB.setSize(Math.max(1,W>>1),Math.max(1,H>>1));}catch{active=false;}
  }
  function pass(material,input,target,dir,w,h){material.uniforms.tSource.value=input; if(dir)material.uniforms.direction.value.set(dir[0],dir[1]); if(material.uniforms.texel)material.uniforms.texel.value.set(1/w,1/h); quadScene.userData.quad.material=material; renderer.setRenderTarget(target);renderer.render(quadScene,quadCamera);}
  function render(scene,camera,opts={}){
    const use=active&&!disposed&&level>0&&opts.reducedEffects!==true;
    if(!use){const prev=renderer.toneMapping;renderer.toneMapping=oldTone;renderer.setRenderTarget?.(null);renderer.render(scene,camera);renderer.toneMapping=prev;return;}
    const prevTone=renderer.toneMapping, prevColor=renderer.outputColorSpace;
    renderer.toneMapping=THREE.NoToneMapping;renderer.setRenderTarget(sceneTarget);renderer.render(scene,camera);
    const W=Math.max(1,Math.floor(width*dpr)),H=Math.max(1,Math.floor(height*dpr));
    const ex=quadScene.userData.extract, bm=quadScene.userData.blur;
    ex.uniforms.tSource.value=sceneTarget.texture;ex.uniforms.threshold.value=.88;ex.uniforms.knee.value=.35;
    pass(ex,sceneTarget.texture,halfTarget,null,W>>1,H>>1);pass(bm,halfTarget.texture,blurA,[1,0],W>>1,H>>1);pass(bm,blurA.texture,blurB,[0,1],W>>1,H>>1);pass(bm,blurB.texture,quarterTarget,[1,1],W>>2,H>>2);
    const q=quadScene.userData.quad; q.material=quadScene.userData.composite; q.material.uniforms.tScene.value=sceneTarget.texture;q.material.uniforms.tBloom.value=quarterTarget.texture;
    q.material.uniforms.bloomStrength.value=night?(level===2?.42:.42):(.16);q.material.uniforms.vignette.value=night?.16:.08;q.material.uniforms.night.value=night?1:0;
    renderer.setRenderTarget(null); if('outputColorSpace' in renderer)renderer.outputColorSpace=THREE.LinearSRGBColorSpace;renderer.toneMapping=THREE.NoToneMapping;renderer.render(quadScene,quadCamera);
    renderer.outputColorSpace=prevColor;renderer.toneMapping=prevTone;
  }
  function dispose(){if(disposed)return;disposed=true;[sceneTarget,halfTarget,quarterTarget,blurA,blurB].forEach(r=>r?.dispose());quadScene?.traverse(o=>o.material?.dispose?.());}
  resize(1,1,1);
  return {render,resize,setDetail,setNight(value){night=!!value;},dispose,get active(){return active&&!disposed&&level>0;}};
}
