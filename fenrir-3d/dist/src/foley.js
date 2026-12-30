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

// Seconds in the mono atlas. Gaps isolate adjacent attacks when pitching down.
const clips={
  drive:[0,.465],open:[.565,.586],grip:[1.251,.347],lock:[1.6983,.452],
  rattle:[2.2508,.773],thud:[3.124,.308],chip:[3.532,.214],bell:[3.8461,.985],
  gasp:[4.932,.249],cry:[5.2817,.175]
};
export function foley(btn,reactions){
  let atlas,loading,people=true,alternate=false,nextVoice=0;
  const active=new Set();
  if(reactions)reactions.onclick=()=>{
    people=!people;
    reactions.setAttribute('aria-pressed',String(people));
    reactions.textContent=people?'人声反应 · 开':'人声反应 · 关';
    if(!people)for(const src of active)if(src.reaction)src.stop();
  };
  function load(){
    if(atlas||loading||!ctx.decodeAudioData)return;
    loading=fetch(new URL('../assets/foley.mp3',import.meta.url))
      .then(r=>{if(!r.ok)throw Error('Missing audio');return r.arrayBuffer();})
      .then(data=>ctx.decodeAudioData(data))
      .then(buffer=>{atlas=buffer;})
      .catch(()=>{loading=null;}); // Keep procedural layers if decoding fails.
  }
  let ctx,noise,enabled=false,street,roofFilter;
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
        roofFilter=ctx.createBiquadFilter();
        roofFilter.type='lowpass';roofFilter.frequency.value=8800;
        roofFilter.last=8800;
        source.connect(rain).connect(roofFilter).connect(out);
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
      if(enabled){load();await ctx.resume();}
      else{
        for(const src of active)src.stop();
        active.clear();nextVoice=0;
        await ctx.suspend();
      }
      btn.textContent=enabled?'机械音 · 开':'机械音 · 关';
      btn.setAttribute('aria-pressed',String(enabled));
    }catch{enabled=false;btn.textContent='声音不可用';}
  };
  return function sound(spatial,power,{cue,hits=0,slide=false,pull=false,landing=false,incoming=false,wet=false,broken=false,plaza=false,note,bonus=false,outage=false,corona=false,ferry,streetMask,roof=0}={}){
    if(!enabled||ctx.state!=='running')return;
    if(streetMask!==undefined){
      if(!street)street=streetSound();
      street(streetMask);
      const cutoff=8800-8260*roof;
      if(roofFilter.last!==cutoff){
        roofFilter.frequency.setTargetAtTime(cutoff,ctx.currentTime,.085);
        roofFilter.last=cutoff;
      }
      return;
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
      return src;
    }
    function sample(key,level,rate,offset=0,reaction=false){
      if(!atlas||active.size>=8)return;
      const [start,length]=clips[key];
      const src=ctx.createBufferSource(),amp=ctx.createGain();
      src.buffer=atlas;src.playbackRate.value=rate;
      src.reaction=reaction;
      amp.gain.value=level;
      src.connect(amp).connect(output);
      active.add(src);
      src.onended=()=>active.delete(src);
      src.start(t+offset,start,length);
    }
    if(cue==='sceneAlarm'||cue==='phoneRing'){
      const sources=Array.from({length:cue==='sceneAlarm'?8:2},(_,i)=>
        layer('tone',cue==='sceneAlarm'?690:910,cue==='sceneAlarm'?1120:970,.095,.31,i*.36));
      return ()=>{for(const source of sources){try{source.stop(ctx.currentTime);}catch{}}};
    }
    if(cue==='alarm'){
      for(const offset of [0,.35,.84,1.19])layer('tone',690,1120,.095,.23,offset);
      return;
    }
    if(cue==='breath'){
      layer('bandpass',480,860+620*power,.085,.52);
      layer('bandpass',1150,410,.105,.64,.36);
      return;
    }
    if(cue==='tinnitus'){
      if(roofFilter){
        const hz=roofFilter.frequency;
        hz.cancelScheduledValues(t);hz.setValueAtTime(410,t);
        hz.exponentialRampToValueAtTime(roofFilter.last,t+1.4);
      }
      layer('lowpass',540,94,.27,.8);
      layer('tone',3280,3010,.018,1.4);
      return;
    }
    if(cue==='ptt'){
      layer('tone',1070,1060,.079,.122);
      layer('bandpass',2850,910,.133,.26,.062);
      return;
    }
    if(cue==='servoGrip'){
      layer('highpass',3100,1360,.24,.082);
      layer('tone',213,67,.17,.14,.046);
      layer('bandpass',270,1710,.24,.98,.07);
      layer('tone',196,704,.065,.93,.11);
      return;
    }
    if(cue==='windFall'){
      layer('bandpass',240+power*940,520+power*1750,.42,.69);
      layer('lowpass',620,350,.26,.6);
      return;
    }
    if(cue==='tailWhip'){
      layer('bandpass',1800,320,.42,.38);
      layer('lowpass',480,68,.38,.55,.32);
      layer('highpass',2600,1100,.24,.18,.34);
      return;
    }
    if(cue==='carRoll'){
      layer('bandpass',940,220,.34,.75);
      layer('lowpass',360,54,.44,.85,.25);
      layer('tone',880,660,.11,.18,.12);
      layer('tone',880,660,.11,.18,.52);
      return;
    }
    if(cue==='reactorOverload'){
      layer('tone',92,286,.26,1.6);
      layer('tone',184,572,.14,1.5,.1);
      layer('bandpass',620,2400,.24,1.55);
      return;
    }
    if(cue==='asphaltDrag'){
      layer('bandpass',1450,580,.36,1.35);
      layer('lowpass',420,160,.28,1.35);
      return;
    }
    if(cue==='hydraulicKneel'){
      layer('bandpass',1850,230,.28,1.32);
      layer('tone',164,61,.2,1.18);
      layer('lowpass',320,62,.38,.32,1.17);
      return;
    }
    if(cue==='reactorHum'){
      layer('tone',78,126,.18,1.85);
      layer('tone',158,255,.09,1.74,.06);
      layer('bandpass',350,1160,.17,1.24,.12);
      return;
    }
    if(cue==='clawPress'){
      layer('bandpass',2700,730,.21,.28);
      layer('lowpass',470,115,.31,.46,.08);
      layer('tone',122,48,.18,.38,.11);
      return;
    }
    if(cue==='hydraulicRelease'){
      layer('highpass',2400,720,.32,.72);
      layer('bandpass',1450,380,.24,.68,.06);
      layer('tone',190,112,.14,.42);
      return;
    }
    if(cue==='soleThud'){
      layer('lowpass',340,72,.38,.34);
      layer('tone',108,52,.22,.26);
      return;
    }
    if(cue==='mudSlip'){
      layer('bandpass',1950,640,.22,.24);
      layer('lowpass',520,180,.18,.22,.03);
      return;
    }
    if(cue==='shoe'){
      layer('tone',154,68,.068,.085);
      layer('bandpass',wet?1950:880,420,.09,wet?.16:.085,.018);
      return;
    }
    if(cue==='pressure'){
      layer('bandpass',2500,380,.18,.72);
      layer('tone',154,72,.09,.56);
      return;
    }
    if(cue==='heart'){
      layer('tone',103,53,.19,.19);
      layer('tone',84,45,.12,.16,.125);
      return;
    }
    if(cue==='signal'){
      layer('tone',740,740,.065,1.15);
      layer('bandpass',2450,480,.16,.27);
      return;
    }
    if(cue){
      if(!clips[cue])return;
      if(atlas)sample(cue,.77,cue==='lock'?.74:cue==='open'?1:.83);
      else layer('bandpass',cue==='open'?490:1350,270,.16,.24);
      return;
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
      sample('rattle',.48,pull?.72:1.05);
      const span=pull?.7+.78*power:.34+.36*power;
      layer('bandpass',wet?1350:690,pull?128:235,.3,span);
      layer('lowpass',pull?440:260,85,.21,span*.79,.075);
      if(pull)layer('bandpass',wet?1610:770,260,.15,span*.5,span*.42);
      return;
    }
    if(hits&&people&&t>=nextVoice){
      nextVoice=t+1.45;
      alternate=!alternate;
      sample(alternate?'gasp':'cry',.48,1,.045,true);
    }
    if(landing)sample('bell',.32,.61,.08);
    else if(power>=.5)sample('thud',.75,.88-.14*Math.min(power,1.3));
    if(broken)sample('chip',.35,1.06,.13);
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
