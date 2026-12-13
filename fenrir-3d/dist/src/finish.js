// Keep the rig and geometry shared across all graphics presets.
export function finish(){
  const parts=new Map();
  let core=null,wetness=0,clock=0;
  function add(m){
    if(parts.has(m))return;
    const sole=m.name==='MAT_Fenrir_Sole_HD';
    if(m.emissiveMap)core=m;
    parts.set(m,{sole,normal:m.normalMap,glow:m.emissiveMap});
  }
  function detail(level){
    for(const [m,part] of parts){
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
  function update(dt,rain,running){
    clock+=dt;
    wetness+=((rain?1:0)-wetness)*(1-Math.exp(-dt*(rain?.74:.24)));
    for(const [m,{sole}] of parts){
      m.roughness=1-wetness*(sole?.08:.24);
      m.envMapIntensity=(sole?.95:1.09)+.19*wetness;
    }
    const pulse=Math.sin(clock*2.5);
    if(core)core.emissiveIntensity=core.emissiveMap?1.12+.19*pulse+(running?.33:0):0;
    return 15+2.2*pulse+(running?3:0);
  }
  return {add,detail,update};
}
