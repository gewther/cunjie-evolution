
import * as T from 'three';
import {partsBatch} from './handRig.js';
import {gravity} from './pickupPlayer.js';

const clamp=T.MathUtils.clamp,smooth=T.MathUtils.smoothstep;
const coat=0x31535b,rubber=0x131c24,trim=0x66878c,brass=0xe39842;
const V=T.Vector3,Q=T.Quaternion;
function sleeves(camera){
  const {root,joint,box,build}=partsBatch('Gevi · gloves',.18);
  const wrists=[-1,1].map(side=>{
    const wrist=joint(root),sleeve=joint(wrist);
    box(sleeve,coat,0,-.23,0,.114,.38,.108,.82);
    box(sleeve,trim,0,-.112,0,.112,.017,.106);
    box(sleeve,0x172f37,0,-.075,0,.11,.045,.102);
    box(sleeve,brass,side*.031,-.074,.054,.03,.02,.007);
    box(wrist,rubber,0,.008,0,.074,.106,.044,1.08);
    box(wrist,0x34434c,0,.018,.024,.068,.048,.014);
    const digits=[],lengths=[.056,.071,.067,.051];
    for(let i=0;i<4;i++){
      const finger=joint(wrist,(i-1.5)*.0185,.054,0);
      const len=lengths[i];
      box(finger,rubber,0,len*.48,0,.0155,len,.022,.72);
      box(finger,0x2a3841,0,len*.3,.011,.014,.018,.006);
      digits.push(finger);
    }
    box(wrist,rubber,-side*.043,.022,.005,.024,.06,.03,.76).rotation.z=side*.46;
    return {side,wrist,sleeve,digits};
  });
  const radio=joint(wrists[0].wrist,.006,.056,.034);
  radio.rotation.y=.31;
  box(radio,0x0a1016,0,.034,0,.084,.172,.048,.96);
  box(radio,0x32454a,0,.072,.025,.072,.045,.008);
  box(radio,0x66bc9c,0,.079,.03,.058,.019,.005);
  for(let i=0;i<4;i++)box(radio,0x43515a,0,.034-.009*i,.027,.058,.004,.006);
  box(radio,0x111c22,-.023,.192,0,.011,.152,.011,.65);
  box(radio,0x455561,-.023,.132,0,.02,.032,.02);
  box(radio,brass,.043,.05,0,.008,.036,.031);
  const led=box(radio,0x44ff8c,.023,.122,.015,.018,.011,.016);
  return {...build(camera),radio,led,wrists};
}
function boots(scene){
  const {root,joint,box,build}=partsBatch('Gevi · raincoat',.26);
  const hem=joint(root);
  const feet=[-1,1].map(s=>{
    const foot=joint(root,s*.142);
    // Rain trousers & tall waterproof boots clearly visible when looking down.
    box(foot,0x213740,0,.42,.04,.13,.46,.138,1.15);
    box(foot,0x192a32,0,.225,.01,.142,.075,.156);
    box(foot,rubber,0,.135,-.062,.152,.175,.315,.82);
    box(foot,0x293841,0,.095,-.195,.158,.098,.168,.78);
    box(foot,0x0c1114,0,.034,-.095,.166,.056,.395);
    box(foot,brass,0,.056,-.275,.118,.024,.034);
    for(let i=0;i<3;i++)box(foot,trim,0,.158+i*.022,-.168+i*.022,.104,.011,.014);
    // Slim rear coat hem behind calves so it frames without hiding the boots.
    box(hem,coat,.11*s,.58,.185,.195,.28,.115,.88).rotation.z=s*.11;
    box(hem,trim,.12*s,.445,.185,.19,.018,.12);
    return foot;
  });
  return {...build(scene),feet,hem};
}

export function embodiment(camera,scene,emit=()=>{},visor){
  const arms=sleeves(camera),legs=boots(scene),axis=new V(0,1,0),dir=new V(),inv=new Q();
  let clock=0,stride=0,breath=0,actionId=0,splash=0,down=false,lastStage='',wind=0,click=-1;
  function update(dt,run,reduced=false,snapshot=false){
    const c=run.contact,st=c.stroll,p=c.pickup,pin=c.pinned,intm=c.intimate,stage=p?.stage||'',fall=c.fall||0;
    const air=!!st||!!p&&!['stoop','miss','withdraw'].includes(stage);
    const tension=intm?.85+.1*Math.max(intm.heat,intm.toeDepth):pin?.92:air?.81:Math.max(fall,clamp((.45-run.energy)*2.2,0,1));
    if(snapshot){clock=.36;stride=0;splash=pin?.75:fall;down=!!(fall||pin);}
    clock+=dt;if(run.moving)stride+=dt*(run.running?12:7);
    const swing=run.moving?Math.sin(stride):0;
    const factor=reduced?.15:1;
    const bob=.0115*tension*factor*Math.sin(clock*5.6);
    if(!intm)camera.position.y+=bob;
    if(c.stumble){
      camera.rotation.z+=factor*.114*c.stumble*Math.sin(10*c.stumble);
      camera.position.y-=factor*.18*Math.sin(Math.PI*c.stumble/.72);
    }
    if(dt&&!snapshot){
      if(c.actionId!==actionId&&c.action!=='wave')emit('ptt',.8);
      actionId=c.actionId;
      if(tension&&(breath-=dt)<=0){emit('breath',.36+.55*tension);breath=pin?1.15:1.92-.92*tension;}
      if(stage!==lastStage){
        if(stage==='withdraw')emit('shoe',1);
        if(['stoop','lift','crush','devour'].includes(stage))emit('servoGrip',stage==='crush'?1:.66);
        wind=0;click=-1;lastStage=stage;
      }
      if(air&&(wind-=dt)<=0){emit('windFall',stage==='drop'?.36+p.time*.32:.17);wind=.29;}
      if(stage==='hold'&&p.temper==='bold'&&Math.floor((p.time-.55)/2.4)>click){
        click++;emit('servoGrip',.96);
      }
      const hit=!!(c.down||run.hunt.stagger||pin);
      if(hit&&!down){splash=1;emit('tinnitus',.78);}
      down=hit;
      if(c.death&&!c.impact){c.impact=true;emit('impact',1);emit('tinnitus',1);}
    }
    splash=Math.max(0,splash-dt*.63);
    const squeeze=p?.pose?.squeeze||0,off=!!c.ending;
    if(visor){
      const pinCrush=intm?.stage==='crush'?smooth(intm.time,.4,1.9):pin?.stage==='crush'?smooth(pin.time,.5,1.85):0;
      const crack=off?Math.max(0,1-c.post*2.5):Math.max(smooth(squeeze,.36,.94),pinCrush);
      const fog=st?.08+.2*st.grip:intm?.mode==='inspect'?.28+.5*intm.heat:stage==='devour'?p.pose.offer:pin?.armPose==='break'?.52:pin?.stage==='crush'?.35:0;
      if(intm)visor.style.setProperty('--overheat',(.34*intm.heat).toFixed(2));
      for(const [key,value] of [['splash',intm?.mode==='toe'?Math.max(splash,.7*intm.toeDepth):pin?Math.max(splash,.52):splash],['crack',crack],['steam',fog]])
        visor.style.setProperty('--'+key,value.toFixed(2));
    }
    const action=c.actionTime||0,show=action>0&&!fall&&!off&&!pin&&!intm;
    const pinRadio=st?.armPose==='talk_bond'&&st.armTime>0||(intm||pin)?.armPose==='radio'&&(intm||pin).armTime>0;
    const radio=(show&&c.action!=='wave')||pinRadio;
    const fatigue=run.running&&run.energy<.45;
    arms.mesh.visible=!off&&!!(air||fall||show||fatigue||pin||intm);
    legs.mesh.visible=!off&&!fall&&!pin&&!intm&&(air||camera.rotation.x<-.48);
    if(legs.mesh.visible){
      legs.hem.scale.setScalar(st&&st.lookDown>.2?0:1);
      legs.mesh.position.copy(camera.position);
      legs.mesh.position.y-=st?1.58:air?1.52:1.7+bob;
      legs.mesh.rotation.y=camera.rotation.y;
      legs.mesh.translateZ(st?-.52-.32*st.lookDown:air?-.48:-.22);
      for(const [i,f] of legs.feet.entries()){
        const cycle=(i?1:-1)*(air?Math.sin(clock*3)*.56*factor:swing);
        f.position.z=.215*cycle;f.position.y=.112*Math.max(0,cycle);
        f.rotation.x=air?.31+.2*cycle:.1*cycle;f.rotation.y=i?-.13:.13;
      }
      legs.refresh();
    }
    if(arms.mesh.visible){
      const width=Math.min(1,camera.aspect/.92);
      const lift=smooth(1.2-action,0,.21)*smooth(action,0,.23);
      for(const {wrist,sleeve,side:s,digits} of arms.wrists){
        const call=(show&&(radio?s<0:s>0))?lift:pinRadio&&s<0?1:0;
        const cross=smooth(fall,.38,1);
        let x=.3*width,y=-.51,z=-.43,angle=.21,rx=-.28;
        if(st){
          const lean=st.armPose==='lean_in',shake=st.grip*factor*Math.sin(clock*32+s);
          x=width*(lean?.21:.31+.022*shake);
          y=-.32+.07*st.lookDown+.09*st.grip+.024*shake;
          z=-.44-.16*st.lookDown-.08*st.grip;
          angle=lean?.62:.29;rx-=lean?.5:0;
        }else if(intm){
          const pose=intm.armPose,shake=factor*Math.sin(clock*31+s);
          const reach=pose==='reach'&&s>0?smooth(1.5-intm.armTime,0,.62):0;
          x=.3*width;y=-.26;z=-.48;angle=.32;
          if(reach){
            x-=.084*width*reach;y+=.16*reach+.004*shake;
            z-=.18*reach;rx=-.38;angle=.14;
          }else if(pose==='chest_hold'){
            x=.265*width+.005*shake;y=-.22+.007*shake;z=-.39;angle=.83;rx=.18;
          }else if(pose==='submissive'){
            x=.17*width;y=-.29+.006*shake;z=-.49;angle=1.18;rx=-1.18;
          }else if(pose==='freeze'){
            x=.23*width;y=-.37+.0015*shake;z=-.46;angle=.18;
          }else if(pose==='crawl'){
            y+=.06*s*Math.sin(10*clock)*factor;angle=.72;
          }
          // Keep wrists in frame at narrow FOVs and on portrait displays.
          const half=-z*Math.tan(camera.fov*Math.PI/360)/camera.zoom;
          x=Math.min(x,.84*half*camera.aspect);
          y=Math.max(y,-half*(pose==='freeze'?1.08:.91));
        }else if(pin){
          const pose=pin.armPose||'brace';
          const shake=factor*Math.sin(clock*32+s)*.012;
          if(pose==='push'){
            // Both arms straining straight upward against the descending metallic sole
            x=.22*width+shake;y=-.08+.025*factor*Math.sin(clock*22);
            z=-.38;angle=.16;rx=.38;
          }else if(pose==='break'){
            // Total breakdown: hands drop inward, trembling palms turned up in desperate plea
            x=.115*width+shake*.8;y=-.235+shake*.6;
            z=-.37;angle=-.24;rx=-.46;
          }else if(pose==='crawl'){
            const alt=Math.sin(clock*14+s*1.5)*factor;
            x=.27*width;y=-.29+.06*alt;z=-.44-.06*alt;angle=.32;rx=-.14;
          }else{
            // Default pinned brace framing the lower edges while keeping sole visible
            x=.28*width+shake*.4;y=-.25;z=-.42;angle=.52;rx=-.08;
          }
        }else if(air){
          const fight=Math.sin(26*p.push)*p.push*factor;
          x=(.29-.072*p.grip+.04*fight)*width;y=-.34+.062*p.grip+.05*fight;
          z=-.43-.085*p.push;angle=.48-.3*p.push;
        }else if(fall){
          // Keep forearms framing the lower-left and lower-right edges so the
          // descending 30 m claws dominate the centre 70 % of the viewport.
          x=(.34-.065*cross)*width;y=-.46+.18*smooth(fall,0,.44)+.17*cross;
          z=-.46+.04*cross+s*.02;angle=.26+.44*cross;
        }else if(fatigue)y=-.395+.042*swing*s*factor;
        x+=(.225*width-x)*call;
        y+=(-.135-y)*call;z+=(-.405-z)*call;
        angle+=(radio?-.13:factor*.46*Math.sin(12*clock))*call;
        wrist.position.set(s*x,y,z);
        wrist.rotation.set(rx-.5*(p?.grip||0)+(fall?.22*cross:0),s*-.22,s*angle,'ZXY');
        dir.set(s*.38*width,-.49,-.12).sub(wrist.position).negate().normalize()
          .applyQuaternion(inv.copy(wrist.quaternion).invert());
        sleeve.quaternion.setFromUnitVectors(axis,dir);
        const fCurl=intm?(intm.armPose==='reach'&&s>0?-.06:intm.armPose==='freeze'?-.84:-.35):pin?(pin.armPose==='push'?-.08:pin.armPose==='break'?-.58:-.42):
          st?-.78+.64*st.grip:air?-.72-.75*p.grip+.46*p.push:radio&&s<0?-1.22:-.32;
        for(let i=0;i<digits.length;i++){
          const finger=digits[i];
          finger.rotation.x=fCurl;
          finger.rotation.z=intm?.armPose==='reach'&&s>0?(.12*(1.5-i)):0;
        }
      }
      arms.radio.scale.setScalar(radio?1:0);
      const lit=reduced||Math.sin((pin?clock:action)*14)>-.26;
      arms.tint(arms.led,lit?.2:3.8,lit?6:1.28,.23);
      arms.refresh();
    }
    return {bob,radio,brace:fall>.6||!!pin||!!intm,air,pin:!!pin};
  }
  return {arms,legs,update};
}

// Late camera pass. Navigation owns the angles, IK owns translation.
export function pickupCamera(unit,hands){
  const head=unit.getObjectByName('Head'),rot=new Q(),anchor=new V(),eye=new V(),mouth=new V();
  const aim=new Q(),start=new Q(),matrix=new T.Matrix4(),up=new V(0,1,0);
  const look=(from,to)=>aim.setFromRotationMatrix(matrix.lookAt(from,to,up));
  return (camera,run,canvas,reduced)=>{
    const p=run.contact.pickup;
    if(!p||['stoop','miss','withdraw'].includes(p.stage))return;
    const {stage,time:t,pose}=p,sign=p.side==='L'?1:-1;
    const pos=camera.position;
    hands.palmAnchor(p.side,anchor,rot);
    const groundBlend=smooth(pose.up,0,.15);
    pos.lerp(anchor,groundBlend);
    eye.set(0,.18,3.36).applyMatrix4(head.matrixWorld);
    // Hold a natural horizon with the visor in the upper third.
    const basis=unit.rotation.y+sign*.095;
    if(stage==='lift'||stage==='putdown'){
      const lift=pose.up;
      const weight=stage==='lift'?smooth(lift,0,.82):smooth(lift,0,1);
      start.setFromEuler(new T.Euler(.87-.53*lift,basis,0,'YXZ'));
      camera.quaternion.slerp(start,weight);
      if(stage==='putdown'&&p.escape&&!reduced)camera.rotation.z+=.43*Math.sin(Math.PI*lift);
    }else{
      camera.rotation.set(run.pitch??.34,run.yaw??basis,0,'YXZ');
      if(stage==='hold'){
        camera.rotation.z=(reduced?.05:.48)*sign*pose.tilt;
        if(p.look)camera.quaternion.slerp(look(pos,eye),smooth(p.look,0,.68));
      }
      if(stage==='crush'){
        const a=smooth(t,0,1.58);
        // Face the inner knuckles as they sweep from the distal edge.
        mouth.set(0,3.25,-3.87).applyMatrix4(hands.hands[p.side].hand.matrixWorld);
        camera.quaternion.slerp(look(pos,mouth),a);
        canvas.style.opacity=String(1-smooth(pose.squeeze,.84,1));
      }
      if(stage==='devour'){
        mouth.set(0,-.63,4.48).applyMatrix4(head.matrixWorld);
        pos.lerp(mouth,smooth(t,1.1,3.15));
        eye.set(0,-.27,2.94).applyMatrix4(head.matrixWorld);
        camera.quaternion.slerp(look(pos,eye),smooth(t,0,2.18));
        canvas.style.opacity=String(1-smooth(t,3.04,3.73));
      }
      if(stage==='drop'){
        pos.set(sign*.55,23,7.78).applyMatrix4(unit.matrixWorld);
        pos.y=Math.max(.24,pos.y-.5*gravity*t*t);
        eye.set(0,28,0).applyMatrix4(unit.matrixWorld);
        camera.quaternion.slerp(look(pos,eye),smooth(t,0,.66));
        if(!reduced)camera.rotateZ(sign*.44*Math.sin(1.75*t));
      }
    }
  };
}

// One-draw-call overturning sedan shell used only during the 'car' fatality.
// Completely separate from traffic.js InstancedMesh fleet.
export function buildCrashCar(scene){
  const {root,joint,box,build}=partsBatch('OverturningSedan',.58);
  const body=joint(root,0,.62,0);
  // High-contrast rain-slick silver-slate sedan silhouette (~192 tris, 1 draw call).
  box(body,0x6e8598,0,.04,0,1.92,.62,4.46,.96);
  box(body,0x52697d,0,.56,-.16,1.64,.54,2.28,.76);
  box(body,0x274d66,0,.55,.98,1.52,.42,.18,.86);
  box(body,0x213f54,0,.55,-1.32,1.48,.38,.18,.86);
  box(body,0x243b4e,.84,.54,-.16,.08,.38,1.95,.9);
  box(body,0x243b4e,-.84,.54,-.16,.08,.38,1.95,.9);
  box(body,0x1a232c,0,-.33,0,1.76,.14,4.1);
  for(const sx of [-.88,.88])for(const sz of [-1.35,1.35])
    box(body,0x181f26,sx,-.24,sz,.3,.56,.56);
  const hlL=box(body,0xfff6d8,-.64,.1,2.26,.42,.18,.1);
  const hlR=box(body,0xfff6d8,.64,.1,2.26,.42,.18,.1);
  box(body,0xffaa2b,-.84,.06,2.22,.2,.16,.12);
  box(body,0xffaa2b,.84,.06,2.22,.2,.16,.12);
  box(body,0xff3b44,-.64,.1,-2.26,.42,.16,.1);
  box(body,0xff3b44,.64,.1,-2.26,.42,.16,.1);
  const built=build(scene);
  built.mesh.visible=false;
  return {...built,body,hlL,hlR};
}

// Late camera + crash-car + visor-effect controller for the 6 new V75.2 fatalities.
export function hazardCamera(unit,scene,visor,emit=()=>{}){
  const easeH=x=>{const u=clamp(x,0,1);return u*u*(3-2*u);};
  const car=buildCrashCar(scene);
  const head=unit.getObjectByName('Head');
  const chest=unit.getObjectByName('Chest');
  const tails=[1,2,3,4,5].map(i=>unit.getObjectByName('Tail_0'+i)).filter(Boolean);
  const aim=new V(),pos=new V(),fwd=new V(),up=new V(0,1,0);
  const mat=new T.Matrix4();
  let lastStage='',sounded=false;

  function render(camera,run,canvas,reduced){
    const c=run.contact,hz=c.hazard;
    if(!hz){
      car.mesh.visible=false;
      if(visor)visor.style.setProperty('--overheat','0');
      lastStage='';sounded=false;
      return false;
    }
    const key=hz.kind+':'+hz.stage;
    if(key!==lastStage){lastStage=key;sounded=false;}
    if(hz.stage==='impact'&&!sounded){
      sounded=true;
      if(hz.kind==='tail')emit('tailWhip',1);
      if(hz.kind==='kick')emit('windFall',.9);
      if(hz.kind==='car')emit('carRoll',1);
      if(hz.kind==='reactor')emit('reactorOverload',1);
      if(hz.kind==='drag')emit('asphaltDrag',1);
      if(hz.kind==='betray')emit('tinnitus',.9);
    }
    const s=Math.max(.25,unit.scale.x||1),side=hz.side||1,t=hz.time;
    car.mesh.visible=hz.kind==='car';
    if(visor)visor.style.setProperty('--overheat',hz.kind==='reactor'&&hz.stage==='impact'?
      ((reduced?.65:1)*easeH(t/2.1)).toFixed(2):'0');

    if(hz.stage==='windup'){
      if(hz.kind==='car'){
        const u=easeH(t/Math.max(.01,hz.windup));
        car.body.position.set(hz.carPos.x,.62+.22*u,hz.carPos.z);
        car.body.rotation.set(0,hz.heading,-side*.28*u,'YXZ');
        car.refresh();
      }
      return false;
    }

    if(hz.kind==='tail'){
      const hit=easeH(t/.38),fly=easeH((t-.32)/.92),land=easeH((t-1.25)/.45);
      const tailTip=(tails.at(-1)||unit).getWorldPosition(pos);
      const wallX=clamp(hz.start.x+side*11.5,-14.6,14.6);
      const wallZ=clamp(hz.start.z+2.8,-32,32);
      const x=hz.start.x+(wallX-hz.start.x)*fly;
      const z=hz.start.z+(wallZ-hz.start.z)*fly;
      const arc=3.1*Math.sin(Math.PI*clamp((t-.32)/.95,0,1));
      const y=Math.max(.28,1.7*(1-land)+.28*land+arc);
      camera.position.set(x,y,z);
      aim.copy(t<.42?tailTip:unit.position.clone().add(new V(0,14*s,0)));
      camera.quaternion.setFromRotationMatrix(mat.lookAt(camera.position,aim,up));
      const roll=(reduced?.24:1)*(side*(.35*hit+1.05*land)+(!reduced?.45*Math.sin(Math.PI*fly):0));
      camera.rotateZ(roll);
      if(visor){
        visor.style.setProperty('--splash',String(Math.min(1,fly*1.2)));
        visor.style.setProperty('--crack',String(easeH((t-1.15)/.4)));
      }
      canvas.style.opacity=String(1-easeH((t-1.85)/.38));
      return true;
    }

    if(hz.kind==='kick'){
      const u=clamp((t-.25)/1.65,0,1);
      fwd.set(Math.sin(hz.heading),0,Math.cos(hz.heading));
      const travel=22*u;
      const x=clamp(hz.start.x+fwd.x*travel,-14.8,14.8);
      const z=clamp(hz.start.z+fwd.z*travel,-33,33);
      const y=Math.max(.26,1.65*(1-u)+.26*u+9.4*4*u*(1-u));
      camera.position.set(x,y,z);
      aim.copy(unit.position).add(new V(0,(11+8*u)*s,0));
      camera.quaternion.setFromRotationMatrix(mat.lookAt(camera.position,aim,up));
      if(!reduced)camera.rotateZ(side*(.68*Math.sin(u*Math.PI*1.6)));
      if(visor)visor.style.setProperty('--crack',String(easeH((t-1.72)/.32)));
      canvas.style.opacity=String(1-easeH((t-1.85)/.28));
      return true;
    }

    if(hz.kind==='car'){
      const u=easeH(t/1.88);
      // Keep the overturning sedan angled front-three-quarter toward the lens
      // so headlights, windshield, hazard lamps and tumbling roof clearly read.
      const dx=hz.carPos.x-hz.start.x,dz=hz.carPos.z-hz.start.z;
      const len=Math.max(.5,Math.hypot(dx,dz));
      const ux=dx/len,uz=dz/len;
      const startDist=Math.max(5.8,len),endDist=1.9;
      const curDist=startDist+(endDist-startDist)*u;
      const cx=hz.start.x+ux*curDist,cz=hz.start.z+uz*curDist;
      const lift=1.05*Math.sin(Math.PI*clamp(u*1.05,0,1));
      const faceYaw=Math.atan2(hz.start.x-cx,hz.start.z-cz)-side*.48;
      car.body.position.set(cx,.72+lift,cz);
      car.body.rotation.set(.18*u,faceYaw,-side*(.22+.92*u),'YXZ');
      const blink=Math.sin(t*18)>0?3.2:.3;
      car.tint(car.hlL,blink,blink*.94,blink*.72);
      car.tint(car.hlR,blink,blink*.94,blink*.72);
      car.refresh();
      camera.position.set(hz.start.x,Math.max(.55,1.65-.95*easeH((t-1.05)/.75)),hz.start.z);
      aim.set(cx,.95+lift*.55,cz);
      camera.quaternion.setFromRotationMatrix(mat.lookAt(camera.position,aim,up));
      if(!reduced)camera.rotateZ(side*.22*u);
      if(visor){
        visor.style.setProperty('--splash',String(easeH(t/.65)));
        visor.style.setProperty('--crack',String(easeH((t-1.48)/.42)));
      }
      canvas.style.opacity=String(1-easeH((t-1.82)/.4));
      return true;
    }

    if(hz.kind==='reactor'){
      const u=easeH(t/2.15);
      chest.getWorldPosition(pos);
      fwd.set(0,0,1).applyQuaternion(unit.quaternion);
      fwd.y=0;if(fwd.lengthSq()<1e-6)fwd.set(0,0,1);else fwd.normalize();
      // Outer octagonal chest reactor sits at local z ~4.62; keep camera strictly
      // clear (>= 6.65*s from Chest origin, i.e. >= 2.0m clear of reactor face).
      const dist=(9.6-2.9*u)*s;
      camera.position.set(clamp(pos.x+fwd.x*dist,-15.5,15.5),pos.y+.15*s,pos.z+fwd.z*dist);
      aim.set(pos.x,pos.y+.55*s,pos.z);
      camera.quaternion.setFromRotationMatrix(mat.lookAt(camera.position,aim,up));
      if(!reduced){
        const tremble=.035*u*Math.sin(t*42);
        camera.position.x+=tremble;camera.position.y+=tremble*.7;
      }
      if(visor)visor.style.setProperty('--crack',String(easeH((t-1.25)/.9)));
      canvas.style.opacity=String(1-easeH((t-2.28)/.36));
      return true;
    }

    if(hz.kind==='drag'){
      const u=easeH(t/1.95);
      fwd.set(Math.sin(hz.heading),0,Math.cos(hz.heading));
      const slide=10.5*u;
      const x=clamp(hz.start.x-fwd.x*slide,-14.8,14.8);
      const z=clamp(hz.start.z-fwd.z*slide,-33,33);
      const buzz=reduced?0:.035*Math.sin(t*52)*u;
      camera.position.set(x,.36+Math.abs(buzz),z);
      aim.set(unit.position.x,Math.max(2.2,6.5*s*(1-.35*u)),unit.position.z);
      camera.quaternion.setFromRotationMatrix(mat.lookAt(camera.position,aim,up));
      camera.rotateZ((reduced?.12:.36)*side+buzz*3);
      if(visor){
        visor.style.setProperty('--splash',String(Math.min(1,.45+u)));
        visor.style.setProperty('--crack',String(easeH((t-1.1)/.7)));
      }
      canvas.style.opacity=String(1-easeH((t-1.82)/.36));
      return true;
    }

    if(hz.kind==='betray'){
      head.getWorldPosition(pos);
      camera.position.set(hz.start.x,Math.max(.34,1.7-1.32*easeH((t-.95)/.9)),hz.start.z);
      aim.lerpVectors(pos,unit.position.clone().add(new V(0,2.4*s,0)),easeH((t-1.0)/.8));
      camera.quaternion.setFromRotationMatrix(mat.lookAt(camera.position,aim,up));
      if(!reduced)camera.rotateZ(.24*easeH((t-1.1)/.8));
      if(visor)visor.style.setProperty('--crack',String(easeH((t-1.65)/.45)));
      canvas.style.opacity=String(1-easeH((t-1.92)/.38));
      return true;
    }
    return false;
  }

  return {car,render};
}

export function intimateCamera(unit,emit=()=>{}){
  const head=unit.getObjectByName('Head');
  const feet={},toes={};
  for(const side of ['L','R']){
    feet[side]=unit.getObjectByName('Foot'+side);
    toes[side]=unit.getObjectByName('Toes'+side);
  }
  const face=new V(),toe=new V(),ankle=new V(),fwd=new V(),aim=new V(),pos=new V(),tip=new V(),tipWorld=new V(),toTip=new V(),toFace=new V();
  const skeleton=unit.getObjectByName('Fenrir_30m_Mesh')?.skeleton;
  const binds={};
  if(skeleton)for(const side of ['L','R'])binds[side]=skeleton.boneInverses[skeleton.bones.indexOf(toes[side])];
  let previous=null,lastCue=0;
  function frame(anchor,distance,min){
    pos.copy(anchor).addScaledVector(fwd,distance);
    pos.x=clamp(pos.x,-15.2,15.2);pos.z=clamp(pos.z,-33.5,33.5);
    // At the street edge, slide along the wall instead of clipping into armour.
    const x=pos.x-anchor.x,z=pos.z-anchor.z;
    if(x*x+z*z<min*min){
      const dx=Math.sqrt(Math.max(0,min*min-z*z)),dz=Math.sqrt(Math.max(0,min*min-x*x));
      const ax=anchor.x+(anchor.x>0?-dx:dx),az=anchor.z+(anchor.z>0?-dz:dz);
      if(Math.abs(ax-pos.x)<Math.abs(az-pos.z))pos.x=clamp(ax,-15.2,15.2);
      else pos.z=clamp(az,-33.5,33.5);
    }
  }
  return (camera,run,canvas,reduced)=>{
    const st=run.contact.intimate;
    if(!st)return false;
    if(previous!==st){previous=st;lastCue=0;}
    if(st.cueId!==lastCue){lastCue=st.cueId;emit(st.lastCue,1);}
    const s=unit.scale.x,t=st.elapsed,shake=reduced?0:st.movePulse*Math.sin(36*t);
    head.getWorldPosition(face);
    fwd.set(0,0,1).applyQuaternion(unit.quaternion);fwd.y=0;fwd.normalize();
    if(st.mode==='inspect'){
      const portrait=camera.aspect<.85?clamp(.82/Math.max(.42,camera.aspect),1.12,1.52):1;
      const close=st.touched?smooth(1.5-st.armTime,0,.65):0;
      frame(face,(6.85-1.05*st.lean-.22*close)*s*portrait,4.6*s);
      pos.y=clamp(face.y-.35*s,1.35,Math.max(1.85,face.y-.15*s));
      aim.copy(face).addScaledVector(fwd,.65*s);
      aim.y+=s*(-.48-(st.submitted?.38:0)+(reduced?0:.018*close*Math.sin(5*t)));
    }else{
      feet[st.side].getWorldPosition(ankle);
      toes[st.side].getWorldPosition(toe);
      // Keep real surface clearance ahead of the gleaming gold center claw tip
      // so the full three-claw foot reads sharply without ever clipping first-person hands.
      const minTipClear=(camera.aspect<.85?2.05:1.65)*s;
      let rollOut=0;
      tipWorld.copy(toe);
      if(binds[st.side]){
        tip.set(st.side==='L'?6.03:-6.03,.35,4.42)
          .applyMatrix4(binds[st.side]).applyMatrix4(toes[st.side].matrixWorld);
        tipWorld.copy(tip);
        const eyeY=.32+.10*(1-st.toeDepth);
        const slope=Math.hypot(tip.x-face.x,tip.z-face.z)/Math.max(1,face.y-eyeY);
        const clearance=Math.max(minTipClear,(slope+.12)*(tip.y-eyeY));
        rollOut=tip.sub(toe).dot(fwd)+clearance-2.55*s;
      }else rollOut=Math.max(0,ankle.distanceTo(toe)-3.32*s)+minTipClear;
      if(st.outcome==='release')rollOut+=smooth(st.time,0,1.4)*3;
      frame(toe,2.55*s+rollOut,3.2*s);
      pos.y=clamp(.32+.10*(1-st.toeDepth),.28,.44);
      toTip.copy(tipWorld).sub(pos).normalize();
      toFace.copy(face).sub(pos).normalize();
      aim.copy(pos).add(toTip.multiplyScalar(.92-.05*(1-st.toeDepth)).add(toFace));
      if(st.stage==='crush')canvas.style.opacity=String(1-smooth(st.time,1.08,2.04));
    }
    camera.position.copy(pos);
    camera.lookAt(aim);
    camera.rotateZ(.034*shake*st.moveX);
    camera.rotateX(.024*shake*st.moveZ+(reduced?0:.0025*Math.sin(5.6*t)));
    return true;
  };
}

// Late camera pass for V75.3 "Pinned Underfoot": supine 0.34 m wet-asphalt view
// looking directly up under the ten-joint sole, gold claws and looming visor.
export function pinnedCamera(unit,emit=()=>{}){
  const feet={L:unit.getObjectByName('FootL'),R:unit.getObjectByName('FootR')};
  const head=unit.getObjectByName('Head');
  const ankle=new V(),fwd=new V(),aim=new V(),headPos=new V(),up=new V(0,1,0);
  const mat=new T.Matrix4();
  let lastCueId=0;

  return (camera,run,canvas,reduced)=>{
    const pin=run.contact.pinned;
    if(!pin)return false;
    if(pin.cueId&&pin.cueId!==lastCueId){
      lastCueId=pin.cueId;
      emit(pin.lastCue,1);
    }
    const s=Math.max(.25,unit.scale.x||1);
    const foot=feet[pin.side]||feet.L;
    foot.getWorldPosition(ankle);
    head.getWorldPosition(headPos);
    fwd.set(0,0,1).applyQuaternion(unit.quaternion);
    fwd.y=0;if(fwd.lengthSq()<1e-6)fwd.set(0,0,1);else fwd.normalize();
    // Place camera supine just forward-beneath the raised gold claws so the sole
    // dominates the upper 65 % without ever clipping into the foot geometry.
    const crawlOut=pin.stage==='escape'&&pin.outcome==='escape'?smooth(pin.time,0,1.2)*3.8:0;
    const nudge=pin.strugglePulse*.045;
    const cx=clamp(ankle.x+fwd.x*(3.35*s+crawlOut)+pin.struggleX*nudge,-15.2,15.2);
    const cz=clamp(ankle.z+fwd.z*(3.35*s+crawlOut)+pin.struggleZ*nudge,-33.5,33.5);
    const cy=Math.max(.26,Math.min(.42,pin.height*.38+.08));
    camera.position.set(cx,cy,cz);
    // Aim straight into the looming sole & claws, blending toward Fenrir's head
    // when the hydraulic gap widens or during escape.
    const gapMix=clamp((pin.height-.68)/.65,0,.52);
    aim.set(ankle.x+fwd.x*1.1*s,Math.max(.65,ankle.y-.55*s),ankle.z+fwd.z*1.1*s);
    aim.lerp(headPos,gapMix);
    camera.quaternion.setFromRotationMatrix(mat.lookAt(camera.position,aim,up));
    const tremor=reduced?0:(pin.armPose==='push'?.032:pin.armPose==='break'?.022:.008)*Math.sin(pin.time*34);
    const roll=(reduced?.08:.24)*(pin.side==='L'?1:-1)+tremor;
    camera.rotateZ(roll);
    if(pin.stage==='crush'){
      canvas.style.opacity=String(1-smooth(pin.time,1.15,2.02));
    }
    return true;
  };
}

export function strollCamera(unit,hands,emit=()=>{}){
  const head=unit.getObjectByName('Head'),anchor=new V(),rot=new Q(),eye=new V();
  const view=new Q(),angles=new T.Euler(0,0,0,'YXZ'),up=new V(0,1,0),matrix=new T.Matrix4();
  let active,cue=0,steps=0;
  return (camera,run,canvas,reduced=false)=>{
    const s=run.contact.stroll;
    if(!s)return false;
    if(active!==s){active=s;cue=steps=0;}
    if(s.cueId!==cue){cue=s.cueId;if(!run.snapshot)emit(s.lastCue,1);}
    while(steps<s.stepCount){steps++;if(!run.snapshot)emit('soleThud',.45);}
    hands.palmAnchor(s.side,anchor,rot);
    camera.rotation.order='YXZ';
    const pose=s.pose,sign=s.side==='L'?1:-1;
    const down=s.lookDown,base=s.walkYaw+sign*.48;
    const target=s.walkYaw+sign*2.79;
    const delta=target-(run.snapshot?base:s.watchYaw??base);
    const yaw=(run.snapshot?base:run.yaw??base)+Math.atan2(Math.sin(delta),Math.cos(delta))*down;
    const pitch=run.snapshot?.14:clamp(run.pitch??.14,-1.45,1.35);
    const roll=reduced?0:sign*(.31*s.grip+.035*s.sway);
    // Lean over the outer rail. Keep the suspended boots in front of the palm.
    anchor.z+=s.dir*1.2*down*unit.scale.x;
    const mix=smooth(pose.up,0,.28);
    if(s.landing)camera.position.set(s.landing.x,1.7,s.landing.z);
    camera.position.lerp(anchor,mix);
    const initial=run.snapshot?.14:s.watchPitch??.14;
    view.setFromEuler(angles.set(clamp(pitch+(-.78-initial)*down,-1.48,1.38),yaw,roll,'YXZ'));
    if(pose.perch){
      eye.set(0,-1.24,3.18).applyMatrix4(head.matrixWorld);
      rot.setFromRotationMatrix(matrix.lookAt(camera.position,eye,up));
      view.slerp(rot,pose.perch);
    }
    camera.quaternion.slerp(view,mix);
    return true;
  };
}
