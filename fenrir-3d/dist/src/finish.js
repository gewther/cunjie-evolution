// Keep the rig and geometry shared across all graphics presets.
export function finish(){
  const parts=new Map();
  // Grazing light follows the skinned surface, not the screen outline.
  // Share one linear RGB value across the tail and the carapace.
  const rim={value:new Float32Array(3)};
  function skyEdge(shader){
    shader.uniforms.skyEdge=rim;
    shader.fragmentShader='uniform vec3 skyEdge;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
        float grazing=1.-clamp(dot(nonPerturbedNormal,geometryViewDir),0.,1.);
        float upLight=dot(nonPerturbedNormal,viewMatrix[1].xyz);
        outgoingLight+=skyEdge*grazing*grazing*smoothstep(-.5,.65,upLight);
        #include <opaque_fragment>`);
  }
  let core=null,wetness=0,clock=0;
  function add(m){
    if(parts.has(m))return;
    const sole=m.name==='MAT_Fenrir_Sole_HD';
    if(m.emissiveMap)core=m;
    parts.set(m,{sole,original:m.onBeforeCompile,normal:m.normalMap,glow:m.emissiveMap,base:m.color?.clone(),emission:m.emissive?.clone()});
  }
  function detail(level){
    for(const [m,part] of parts){
      if(!part.sole&&m.isMeshStandardMaterial){
        const paint=level?skyEdge:part.original;
        if(m.onBeforeCompile!==paint){m.onBeforeCompile=paint;m.needsUpdate=true;}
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
    const blue=night?.34:.22;
    rim.value[0]=(night?.026:.105)*(1-solar)+.83*solar;
    rim.value[1]=(night?.19:.155)*(1-solar)+.26*solar;
    rim.value[2]=blue*(1-solar)+.038*solar;
    wetness+=((rain?1:0)-wetness)*(1-Math.exp(-dt*(rain?.74:.24)));
    for(const [m,{sole,base,emission,glow}] of parts){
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
      m.roughness=1-wetness*(sole?.08:.24)-(sole?0:.16*solar);
      m.envMapIntensity=(sole?.95:1.09)+.19*wetness;
    }
    const pulse=Math.sin(clock*2.5);
    if(core)core.emissiveIntensity=core.emissiveMap?1.12+.19*pulse+(running?.33:0)+1.7*solar:0;
    return 15+2.2*pulse+(running?3:0)+solar*(26+5*Math.sin(clock*4));
  }
  return {add,detail,update};
}
