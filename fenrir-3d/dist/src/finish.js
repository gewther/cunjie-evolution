import * as THREE from '../vendor/three/three.module.js';

const bindVaryings=`
  varying vec3 vArmorBindPos;
  varying vec3 vArmorBindNormal;
`;
const armorFragment=bindVaryings+`
  uniform vec3 skyEdge;
  uniform float wetCoat, armorMicroOn, armorClock, armorRain;
  uniform sampler2D armorMicroNormal, armorMicroDetail;

  vec3 sampleTri(sampler2D tex, vec3 p, vec3 w, float scale) {
    p *= scale;
    return texture2D(tex, p.yz).rgb * w.x
         + texture2D(tex, p.zx).rgb * w.y
         + texture2D(tex, p.xy).rgb * w.z;
  }

  // Differentiate the deformed view position against each undeformed UV.
  // Use centimetres and texels so the epsilon only affects collapsed frames.
  vec3 triPerturb(vec3 viewPos, vec3 n, vec2 uv, vec3 mapN, float strength) {
    vec3 dx = -dFdx(viewPos) * 100.0;
    vec3 dy = -dFdy(viewPos) * 100.0;
    vec2 du = dFdx(uv) * 1024.0;
    vec2 dv = dFdy(uv) * 1024.0;
    vec3 a = cross(dy, n), b = cross(n, dx);
    vec3 T = a * du.x + b * dv.x;
    vec3 B = a * du.y + b * dv.y;
    float invLen = inversesqrt(max(dot(T,T), dot(B,B)) + 1e-6);
    return n + (T * mapN.x + B * mapN.y) * (strength * invLen / max(mapN.z, 0.1));
  }

  float rainStreak(vec3 p) {
    float column = (p.x + p.z) * 7.0;
    float flow = p.y * 0.42 + armorClock * 1.45;
    float lane = floor(column);
    float seed = fract(sin(lane * 17.13 + 4.7) * 437.58);
    float center = 0.25 + 0.5 * seed + 0.045 * sin(flow + lane);
    float trail = 1.0 - smoothstep(0.0, 0.18, abs(fract(column) - center));
    float pulse = smoothstep(0.25, 1.0, sin(flow * (1.0 + seed) + 31.0 * seed));
    return trail * pulse * (1.0 - smoothstep(0.12, 0.6, fwidth(column)));
  }
`;

// Include vertex colours in the linear albedo for the hydraulic and tread skins.
const armorAlbedo=`
  float maxC = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
  float minC = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
  float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  float isGold = smoothstep(0.12, 0.28, diffuseColor.r)
               * smoothstep(1.22, 1.65, diffuseColor.r / max(diffuseColor.b, 0.02))
               * smoothstep(1.05, 1.35, diffuseColor.g / max(diffuseColor.b, 0.02));
  float isWhite = (1.0 - isGold) * smoothstep(0.24, 0.42, luma)
                * (1.0 - smoothstep(0.10, 0.22, maxC - minC));
  float isDark = (1.0 - isGold) * (1.0 - smoothstep(0.08, 0.20, luma));

  vec3 w = pow(abs(normalize(vArmorBindNormal)), vec3(6.0));
  w /= max(w.x + w.y + w.z, 1e-4);
  float detailFade = 1.0 - smoothstep(0.012, 0.065, length(fwidth(vArmorBindPos * 0.28)));
  float micro = armorMicroOn * detailFade;
  vec3 detail = vec3(0.5, 1.0, 0.0);
  if (armorMicroOn > 0.5) detail = sampleTri(armorMicroDetail, vArmorBindPos, w, 0.28);
  float microRough = detail.r, cavityAO = detail.g, edgeWear = detail.b;
  diffuseColor.rgb *= mix(1.0, 0.58, (1.0 - cavityAO)
                    * (0.72 * isWhite + 0.55 * isGold + 0.45 * isDark) * micro);
  diffuseColor.rgb += edgeWear * micro * (vec3(0.055) * isWhite
                    + vec3(0.09, 0.075, 0.03) * isGold + vec3(0.07, 0.08, 0.095) * isDark);
`;

const armorFinish=`
  metalnessFactor = mix(metalnessFactor, max(metalnessFactor, 0.90), 0.72 * isGold);
  metalnessFactor = mix(metalnessFactor, max(metalnessFactor, 0.62), 0.65 * isDark);
  // Blend the three finishes once so their grain and roughness floors don't stack.
  float grain = (microRough - 0.5) * micro;
  float goldRough = clamp(roughnessFactor - 0.12 + grain * 0.24, 0.12, 0.95);
  float paintRough = clamp(roughnessFactor + grain * 0.18 - edgeWear * 0.06 * micro, 0.14, 0.96);
  float frameRough = clamp(roughnessFactor + 0.06 + grain * 0.22, 0.18, 0.96);
  roughnessFactor = roughnessFactor * (1.0 - isGold - isWhite - isDark)
                  + goldRough * isGold + paintRough * isWhite + frameRough * isDark;

  float drip = 0.0;
  if (armorRain > 0.01) {
    float sideMask = 1.0 - smoothstep(0.45, 0.85, abs(vArmorBindNormal.y));
    float film = smoothstep(0.45, 0.88, vArmorBindNormal.y);
    drip = armorRain * sideMask * rainStreak(vArmorBindPos);
    roughnessFactor = max(0.08, roughnessFactor - 0.22 * drip - 0.09 * armorRain * film);
  }
`;

const armorNormals=`
  if (armorMicroOn > 0.5) {
    vec3 p = vArmorBindPos * 0.28;
    float strength = micro * (0.42 * isWhite + 0.34 * isGold + 0.48 * isDark);
    vec3 nx = texture2D(armorMicroNormal, p.yz).xyz * 2.0 - 1.0;
    vec3 ny = texture2D(armorMicroNormal, p.zx).xyz * 2.0 - 1.0;
    vec3 nz = texture2D(armorMicroNormal, p.xy).xyz * 2.0 - 1.0;
    normal = normalize(w.x * triPerturb(vViewPosition, normal, p.yz, nx, strength)
                     + w.y * triPerturb(vViewPosition, normal, p.zx, ny, strength)
                     + w.z * triPerturb(vViewPosition, normal, p.xy, nz, strength));
  }
`;

// Keep the rig and geometry shared across all graphics presets.
export function finish(){
  const parts=new Map();
  // Grazing light follows the skinned surface, not the screen outline.
  // Share one linear RGB value across the tail and the carapace.
  const rim={value:new Float32Array(3)};
  const wetCoat = {value:0};
  const armorMicroNormal={value:null},armorMicroDetail={value:null};
  const armorMicroOn={value:0},armorRain={value:0},armorClock={value:0};
  let enabled=false,ready=false,raining=false;
  if(typeof Image !== 'undefined'){
    const loader=new THREE.TextureLoader();
    async function load(file,uniform){
      const tex=await loader.loadAsync(new URL('../assets/'+file,import.meta.url).href);
      tex.colorSpace=THREE.NoColorSpace;
      tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
      tex.anisotropy=4;
      uniform.value=tex;
    }
    const ours=Promise.allSettled([
      load('armor-micro-normal.jpg',armorMicroNormal),
      load('armor-micro-detail.jpg',armorMicroDetail)
    ]).then(results=>{
      ready=results.every(r=>r.status==='fulfilled');
      armorMicroOn.value=enabled&&ready?1:0;
    });
    if(typeof window!=='undefined'){
      const prev=window.__V72_ASSETS_PROMISE__;
      window.__V72_ASSETS_PROMISE__=Promise.allSettled([prev,ours]);
    }
  }
  function skyEdge(shader){
    Object.assign(shader.uniforms,{skyEdge:rim,wetCoat,armorMicroNormal,armorMicroDetail,
      armorMicroOn,armorClock,armorRain});
    shader.vertexShader=bindVaryings+shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      vArmorBindPos = position;
      vArmorBindNormal = normalize(objectNormal);`);
    shader.fragmentShader=armorFragment+shader.fragmentShader
      .replace('#include <color_fragment>','$&'+armorAlbedo)
      .replace('#include <metalnessmap_fragment>','$&'+armorFinish)
      .replace('#include <normal_fragment_maps>','$&'+armorNormals)
      .replace('#include <emissivemap_fragment>',`$&
        if (armorMicroOn > 0.5) totalEmissiveRadiance *= mix(0.84, 1.12, cavityAO);`)
      .replace('#include <opaque_fragment>',`
        float grazing=1.-clamp(dot(nonPerturbedNormal,geometryViewDir),0.,1.);
        float upLight=dot(nonPerturbedNormal,viewMatrix[1].xyz);
        outgoingLight+=skyEdge*grazing*grazing*smoothstep(-.5,.65,upLight);
        // A narrow sky strip follows the reflected view direction on painted
        // metal. The rig's packed metallic map keeps rubber and seams dark.
        vec3 reflectedSky = reflect(-geometryViewDir, normal);
        float elevation = dot(reflectedSky, viewMatrix[1].xyz);
        // Broaden and dim the sky reflection on rough painted panels.
        float spread = mix(.095, .245, roughnessFactor);
        float strip = (1.0 - smoothstep(.015, spread, abs(elevation - .18)))
                    * (.15 / spread);
        float metal = smoothstep(.12, .85, metalnessFactor);
        outgoingLight += skyEdge * strip * metal * wetCoat * (.32 + .78 * grazing);
        outgoingLight += skyEdge * drip * (0.08 + 0.32 * strip + 0.18 * grazing);
        #include <opaque_fragment>`);
  }
  let core=null,wetness=0,clock=0;
  function add(m){
    if(parts.has(m))return;
    const sole=m.name==='MAT_Fenrir_Sole_HD';
    if(m.emissiveMap)core=m;
    parts.set(m,{sole,original:m.onBeforeCompile,normal:m.normalMap,glow:m.emissiveMap,
      roughness:m.roughness??1,base:m.color?.clone(),emission:m.emissive?.clone()});
  }
  function detail(level){
    enabled=level>0;
    armorMicroOn.value=enabled&&ready?1:0;
    armorRain.value=enabled&&raining?wetness:0;
    for(const [m,part] of parts){
      if(!part.sole&&m.isMeshStandardMaterial){
        const paint=enabled?skyEdge:part.original;
        if(m.onBeforeCompile!==paint){
          // r187 caches programs per variant but shares one uniform table per
          // material. Release the patched programs before the plain table replaces it.
          if(m.onBeforeCompile===skyEdge)m.dispose();
          m.onBeforeCompile=paint;
          m.needsUpdate=true;
        }
      }
      const normal=part.sole&&!level?null:part.normal;
      const glow=level?part.glow:null;
      if(m.normalMap!==normal||m.emissiveMap!==glow){
        m.normalMap=normal;m.emissiveMap=glow;
        // A removed emissive map would otherwise tint the entire hull.
        if(part.glow)m.emissiveIntensity=glow?1:0;
        m.needsUpdate=true;
      }
    }
  }
  function update(dt,rain,running,solar=0,night=rain){
    clock+=dt;
    armorClock.value=clock;
    const blue=night?.34:.22;
    rim.value[0]=(night?.026:.105)*(1-solar)+.83*solar;
    rim.value[1]=(night?.19:.155)*(1-solar)+.26*solar;
    rim.value[2]=blue*(1-solar)+.038*solar;
    wetness+=((rain?1:0)-wetness)*(1-Math.exp(-dt*(rain?.74:.24)));
    wetCoat.value = night ? wetness : 0;
    raining=night&&rain;
    armorRain.value=enabled&&raining?wetness:0;
    for(const [m,{sole,base,emission,glow,roughness}] of parts){
      if(base&&!sole){
        m.color.copy(base);
        m.color.g*=1-.19*solar;
        m.color.b*=1-.40*solar;
      }
      if(glow&&emission){
        m.emissive.copy(emission);
        m.emissive.r+=(10-emission.r)*solar;
        m.emissive.g+=(.38-emission.g)*solar;
        m.emissive.b+=(.02-emission.b)*solar;
      }
      const polish = sole ? .08 : (night ? .39 : .24);
      m.roughness = roughness * (1 - wetness * polish - (sole ? 0 : .16 * solar));
      m.envMapIntensity=(sole?.95:1.09)+.19*wetness;
    }
    const pulse=Math.sin(clock*2.5);
    if(core)core.emissiveIntensity=core.emissiveMap?1.12+.19*pulse+(running?.33:0)+1.7*solar:0;
    return 22+2.2*pulse+(running?3:0)+solar*(26+5*Math.sin(clock*4));
  }
  return {add,detail,update};
}
