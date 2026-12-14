// Spatial cues are evaluated at contact, including when the listener is
// walking independently of Fenrir. Keep close-up gain and panning bounded.
export function listener(camera,p){
  const {x,y,z,w}=camera.quaternion;
  const dx=p.x-camera.position.x,dy=-camera.position.y,dz=p.z-camera.position.z;
  const distance=Math.hypot(dx,dy,dz);
  const side=dx*(1-2*(y*y+z*z))+dy*2*(x*y+w*z)+dz*2*(x*z-w*y);
  return {
    gain:1/(1+distance/27),
    delay:Math.min(.45,distance/343),
    pan:Math.max(-.9,Math.min(.9,side/Math.max(5,distance))),
    cutoff:Math.max(800,9600/(1+distance/20)),
    vibration:1/(1+distance/17)
  };
}

export function foley(btn){
  let ctx,noise,enabled=false,street;
  // Fixed-size ambience, created only after the player enables audio in
  // the blackout chapter. Keep the rain when the last machine stops.
  function streetSound(){
    const levels=[.055,.035,.023,.036];
    const gains=levels.map((_,i)=>{
      const source=i?ctx.createOscillator():ctx.createBufferSource();
      const out=ctx.createGain();
      out.gain.value=0;
      if(i){
        source.frequency.value=[0,98,147,73.4][i];
        source.connect(out);
      }else{
        source.buffer=noise;source.loop=true;
        const rain=ctx.createBiquadFilter();
        rain.type='bandpass';rain.frequency.value=1850;rain.Q.value=.62;
        source.connect(rain).connect(out);
      }
      out.connect(ctx.destination);source.start(ctx.currentTime);
      return out.gain;
    });
    let last=-1;
    return mask=>{
      if(last===mask)return;
      last=mask;
      gains.forEach((gain,i)=>gain.setTargetAtTime(mask&(1<<i)?levels[i]:0,ctx.currentTime,.075));
    };
  }
  btn.onclick=async()=>{
    try{
      if(!ctx){
        ctx=new AudioContext();
        noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
        const data=noise.getChannelData(0);
        for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      }
      enabled=!enabled;
      if(enabled)await ctx.resume();else await ctx.suspend();
      btn.textContent=enabled?'机械音 · 开':'机械音 · 关';
      btn.setAttribute('aria-pressed',String(enabled));
    }catch{enabled=false;btn.textContent='声音不可用';}
  };
  return function sound(spatial,power,{slide=false,pull=false,landing=false,incoming=false,wet=false,broken=false,plaza=false,note,bonus=false,outage=false,corona=false,ferry,streetMask}={}){
    if(!enabled||ctx.state!=='running')return;
    if(streetMask!==undefined){
      if(!street)street=streetSound();
      street(streetMask);return;
    }
    const t=ctx.currentTime+spatial.delay;
    const output=ctx.createGain(),air=ctx.createBiquadFilter();
    air.type='lowpass';air.frequency.value=spatial.cutoff;
    output.gain.value=spatial.gain*Math.pow(power,.8);
    output.connect(air);
    if(ctx.createStereoPanner){
      const pan=ctx.createStereoPanner();pan.pan.value=spatial.pan;
      air.connect(pan).connect(ctx.destination);
    }else air.connect(ctx.destination);
    function layer(type,hz,endHz,volume,duration,offset=0){
      const start=t+offset,end=start+duration;
      const gain=ctx.createGain(),tone=type==='tone';
      const src=tone?ctx.createOscillator():ctx.createBufferSource();
      const freq=tone?src:ctx.createBiquadFilter();
      if(!tone){
        src.buffer=noise;
        freq.type=type;freq.Q.value=1.15;
        src.connect(freq);
      }
      freq.frequency.setValueAtTime(hz,start);
      freq.frequency.exponentialRampToValueAtTime(endHz,end);
      freq.connect(gain).connect(output);
      gain.gain.setValueAtTime(0,start);
      gain.gain.linearRampToValueAtTime(volume,start+.009);
      gain.gain.exponentialRampToValueAtTime(.0001,end);
      src.start(start);src.stop(end+.01);
    }
    if(incoming){
      layer('bandpass',2700,380,.27,1.56);
      layer('tone',470,89,.14,1.5);
      layer('lowpass',1170,90,.43,.71,.84);
      return;
    }
    if(ferry){
      if(ferry==='horn'){
        layer('tone',104,103,.19,1.15);
        layer('tone',155,154,.097,1.18,.04);
        layer('bandpass',280,150,.031,.85,.05);
      }else if(ferry==='bell'){
        layer('tone',830,830,.095,.78);
        layer('tone',622,622,.11,1.12,.19);
      }else if(ferry==='hum'){
        // The two notes of the shop bell, at half speed and two octaves down.
        layer('tone',196,207.5,.16,.75);
        layer('tone',157,155.5,.14,1.1,.42);
      }else if(ferry==='click'){
        layer('highpass',2900,1400,.084,.039);
        layer('tone',420,130,.11,.09,.016);
      }else{
        layer('bandpass',ferry==='radio'?940:2600,620,.1,ferry==='radio'?.17:.36);
      }
      return;
    }
    if(outage){
      layer('tone',410,68,.24,.46);
      layer('bandpass',2150,340,.15,.16);
      layer('lowpass',135,47,.21,1.35,.09);
      return;
    }
    if(corona){
      layer('tone',124,248,.25,.65);
      [330,494,660,988].forEach((hz,i)=>layer('tone',hz*.96,hz,.12,.88,.063*i));
      return;
    }
    if(note!==undefined){
      const hz=[330,440,554.37][note];
      layer('tone',hz,hz,.21,.85);
      if(bonus)layer('tone',hz*1.5,hz*1.5,.17,.68,.12);
      layer('tone',hz*2,hz*2,.09,.54,.008);
      layer('tone',hz*3.01,hz*3,.032,.32);
      return;
    }
    if(slide){
      const span=pull?.7+.78*power:.34+.36*power;
      layer('bandpass',wet?1350:690,pull?128:235,.3,span);
      layer('lowpass',pull?440:260,85,.21,span*.79,.075);
      if(pull)layer('bandpass',wet?1610:770,260,.15,span*.5,span*.42);
      return;
    }
    if(landing){
      layer('tone',78,26,.27,.81,.055);
      layer('bandpass',460,920,.14,.31,.17);
    }
    const pitch=(1.15-.25*power)*(.95+Math.random()*.1);
    layer('tone',118*pitch,33,.34,.45+.34*power);
    layer('lowpass',540,66,.72,.51);
    layer('bandpass',plaza?2080:1150,340,.23,.28,.026);
    if(wet)layer('highpass',1750,700,.14,.68,.04);
    if(broken)layer('highpass',3150,2300,.14,.68,.12);
    if(!plaza&&power>=.5)layer('lowpass',680,130,.24,.52,.105);
  };
}
