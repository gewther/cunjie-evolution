// Incremental device rotations in screen space. No compass lock, no camera
// roll, no absolute angles retained across pause, screen rotation or tracking.
export function tiltInput(T){
  const current=new T.Quaternion(),prior=new T.Quaternion(),delta=new T.Quaternion();
  const axes=new T.Euler(),screen=new T.Quaternion(),z=new T.Vector3(0,0,1);
  const rad=Math.PI/180;
  const device=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2);
  let orientation=null,yaw=0,pitch=0;
  return {
    reset(){orientation=null;yaw=pitch=0;},
    sample({alpha,beta,gamma},angle){
      if(!Number.isFinite(beta)||!Number.isFinite(gamma))return false;
      axes.set(beta*rad,(alpha||0)*rad,-gamma*rad,'YXZ');
      current.setFromEuler(axes).multiply(device).multiply(screen.setFromAxisAngle(z,-angle*rad));
      if(orientation===angle){
        delta.copy(prior).invert().multiply(current);
        // Discard abrupt compass recalibrations.
        if(Math.abs(delta.w)>.96){
          yaw+=2*delta.y*Math.sign(delta.w);
          pitch+=2*delta.x*Math.sign(delta.w);
        }
      }
      prior.copy(current);orientation=angle;
      return true;
    },
    consume(dt){
      const k=1-Math.exp(-dt*19);
      const x=k*yaw,y=k*pitch;
      yaw-=x;pitch-=y;
      return {yaw:x,pitch:y};
    }
  };
}

export function phoneControls(T,run,el,host=window){
  const tilt=tiltInput(T),gyro=el('runGyro'),buzz=el('runBuzz');
  const api=host.DeviceOrientationEvent,nav=host.navigator;
  let enabled=false,waiting,received=false,vibrating=false;
  function disable(text){
    clearTimeout(waiting);
    enabled=false;received=false;
    host.removeEventListener('deviceorientation',sample);
    tilt.reset();run.touch.tilt=null;
    gyro.textContent=text;gyro.setAttribute('aria-pressed','false');
  }
  function sample(e){
    if(!enabled)return;
    const angle=host.screen?.orientation?.angle??host.orientation??0;
    if(!tilt.sample(e,angle))return;
    if(!received){
      received=true;clearTimeout(waiting);
      gyro.textContent='体感微调 · 开';gyro.setAttribute('aria-pressed','true');
      run.touch.tilt=tilt;
    }
    if(run.locked||run.contact.ending||run.touch.track||run.touch.snap>0)tilt.reset();
  }
  if(!api||host.isSecureContext===false){
    gyro.disabled=true;
    gyro.textContent=host.isSecureContext===false?'体感需 HTTPS · 请拖动环顾':'体感不可用 · 请拖动环顾';
  }
  gyro.onclick=async()=>{
    if(enabled)return disable('体感微调 · 关');
    gyro.disabled=true;
    try{
      if(api.requestPermission&&await api.requestPermission()!=='granted'){
        disable('未授权 · 点按重试');return;
      }
      enabled=true;
      gyro.textContent='等待体感 · 轻转手机';
      host.addEventListener('deviceorientation',sample);
      waiting=setTimeout(()=>disable('无体感数据 · 点按重试'),4000);
    }catch{disable('授权失败 · 点按重试');}
    finally{gyro.disabled=false;}
  };
  function vibrate(pattern){
    try{return nav.vibrate(pattern)!==false;}catch{return false;}
  }
  if(typeof nav?.vibrate!=='function'){
    buzz.disabled=true;buzz.textContent='此浏览器不支持振动';
  }
  buzz.onclick=()=>{
    const active=!vibrating;
    vibrating=active&&vibrate(18);
    if(!active)vibrate(0);
    buzz.textContent=vibrating?'触觉反馈 · 开':active?'振动受限 · 点按重试':'触觉反馈 · 关';
    buzz.setAttribute('aria-pressed',String(vibrating));
  };
  let prev,stage=0;
  return {
    reset(){
      tilt.reset();if(vibrating)vibrate(0);
      if(run.contact.ending||run.result)disable('体感微调 · 关');
    },
    tick(){
      const h=run.hunt,a=h.attack;
      if(a!==prev){prev=a;stage=0;}
      if(!a||a.retract||run.locked)return;
      const phase=a.hit?3:a.remaining<=.8?2:h.inside?1:0;
      if(phase<=stage)return;
      stage=phase;
      if(vibrating){
        if(stage===3)vibrate(h.caught||run.contact.ending?[65,35,100]:h.stagger?45:15);
        else if(h.inside)vibrate(stage===1?18:[22,45,22]);
      }
    }
  };
}
