import * as T from 'three';
const fields=[
  ['height','机体高度',10,100],['shoulder','肩宽',80,140],['chest','胸甲厚度',80,150],
  ['waist','腰宽',80,130],['thigh','大腿粗细',80,150],['shin','小腿粗细',80,150],
  ['leg','腿长',85,130],['foot','脚掌大小',70,180],['toe','趾爪长度',80,150],['tail','尾长',70,150]
];
export const profiles={
  标准:[30,100,100,100,100,100,100,100,100,100],
  重装:[30,122,135,115,125,132,95,124,105,95],
  高速:[30,92,92,85,90,88,118,90,108,112],
  兽化:[30,110,112,90,115,123,105,142,135,135],
  泰坦:[60,128,140,122,135,138,100,150,115,110]
};
export function validate(values){
  return fields.map(([, ,min,max],i)=>Number.isFinite(values?.[i])?
    T.MathUtils.clamp(Math.round(values[i]),min,max):profiles.标准[i]);
}
export function bodyRig(root){
  const originals=new Map(), rest=[];
  root.updateMatrixWorld(true);
  root.traverse(b=>{
    if(b.isBone)rest.push([b,b.position.clone(),b.quaternion.clone()]);
    if(b.isSkinnedMesh&&!originals.has(b.skeleton))
      originals.set(b.skeleton,b.skeleton.boneInverses.map(m=>m.clone()));
  });
  const V=T.Vector3, M=T.Matrix4;
  const edits=[];
  let saved=[];
  function restore(){
    for(const [bone,p,q] of saved){bone.position.copy(p);bone.quaternion.copy(q);}
    saved=[];
  }
  function apply(){
    for(const [b,offset,angle] of edits){
      saved.push([b,b.position.clone(),b.quaternion.clone()]);
      b.position.add(offset);
      if(angle)b.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(new V(1,0,0),angle));
    }
  }
  function resize(values,calibrate){
    restore();
    const [height,shoulder,chest,waist,thigh,shin,leg,foot,toe,tail]=validate(values).map((v,i)=>i?v/100:v);
    const rise=13.45*(leg-1);
    const scale=height/(30+rise);
    const current=rest.map(([b])=>[b,b.position.clone(),b.quaternion.clone()]);
    for(const [b,p,q] of rest){b.position.copy(p);b.quaternion.copy(q);}
    root.scale.setScalar(scale);
    edits.length=0;
    const local=new Map();
    // Scale armor in bind space without propagating thickness to child joints.
    for(const [b,p] of rest){
      const name=b.name;
      const offset=new V();
      let angle=0;
      const mat=new M();
      if(name==='Pelvis'){offset.y=rise;mat.makeScale(waist,1,1);}
      if(name==='Spine')mat.makeScale(waist,1,chest);
      if(name==='Chest')mat.makeScale(shoulder,1,chest);
      if(name.startsWith('Shoulder'))offset.x=p.x*(shoulder-1);
      if(name.startsWith('Thigh'))mat.makeScale(thigh,leg,thigh);
      if(name.startsWith('Shin'))mat.makeScale(shin,leg,shin);
      if(/^(Shin|Foot)/.test(name))offset.copy(p).multiplyScalar(leg-1);
      if(name.startsWith('Tail_')){
        mat.makeScale(1,tail,1);
        if(name!=='Tail_01')offset.copy(p).multiplyScalar(tail-1);
        else angle=Math.max(0,Math.acos(Math.min(1,(15.41+rise)/(15.65*tail)))-.18);
      }
      if(offset.lengthSq()||angle)edits.push([b,offset,angle]);
      local.set(b,mat);
    }
    for(const [s,inverses] of originals){
      s.bones.forEach((b,i)=>{
        const inv=inverses[i], mat=local.get(b);
        if(/^(Foot|Toes)/.test(b.name)){
          // Stretch in the horizontal plane, leaving sole clearance unchanged.
          const bind=inv.clone().invert(), r=new M().extractRotation(bind);
          const plane=new M().makeScale(foot,1,foot*(b.name.startsWith('Toes')?toe:1));
          mat.copy(r).transpose().multiply(plane).multiply(r);
          if(b.name.startsWith('Toes')){
            const parentInv=inverses[s.bones.indexOf(b.parent)];
            const d=new V().setFromMatrixPosition(bind).sub(new V().setFromMatrixPosition(parentInv.clone().invert()));
            d.y=0;
            d.multiplyScalar(foot-1).applyMatrix4(new M().extractRotation(parentInv));
            if(d.lengthSq())edits.push([b,d,0]);
          }
        }
        s.boneInverses[i].multiplyMatrices(mat,inv);
      });
    }
    apply();
    root.updateMatrixWorld(true);
    calibrate({height,scale,foot,toe,leg,rise});
    restore();
    for(const [b,p,q] of current){b.position.copy(p);b.quaternion.copy(q);}
  }
  return {resize,restore,apply};
}
export function installPanel(change){
  const panel=document.querySelector('#bodyPanel'), open=document.querySelector('#tune');
  const key='fenrir.body.v1';
  let values=profiles.标准;
  try{values=validate(JSON.parse(localStorage.getItem(key)));}catch{}
  const controls=fields.map(([id,title,min,max],i)=>{
    const label=document.createElement('label');
    label.innerHTML='<span>'+title+'</span><input type="range" min="'+min+'" max="'+max+'"><output></output>';
    const range=label.querySelector('input');
    range.oninput=()=>{const next=values.slice();next[i]=Number(range.value);render(next);};
    panel.querySelector('.sliders').append(label);
    return label;
  });
  const buttons=Object.entries(profiles).map(([name,list])=>{
    const b=document.createElement('button');
    b.textContent=name;b.onclick=()=>render(list);
    panel.querySelector('.profiles').append(b);return b;
  });
  function render(next){
    values=validate(next);
    controls.forEach((label,i)=>{
      label.querySelector('input').value=values[i];
      label.querySelector('output').value=values[i]+(i?'%':' m');
    });
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(profiles[b.textContent].every((v,i)=>v===values[i]))));
    panel.querySelector('small').textContent=values[0]>50?'超大机体可能穿过建筑 · 本机自动保存':'标准型 30 米 · 比例以标准型为基准 · 本机自动保存';
    change(values);
    try{localStorage.setItem(key,JSON.stringify(values));}catch{}
  }
  function show(on){
    if(on&&open.parentNode.querySelector('#views').getAttribute('aria-expanded')==='true')document.querySelector('#views').click();
    document.getElementById('viewportShell').classList.toggle('tuning',on);
    panel.hidden=!on;open.setAttribute('aria-expanded',String(on));
  }
  open.onclick=()=>show(panel.hidden);
  panel.querySelector('.done').onclick=()=>show(false);
  document.addEventListener('pointerdown',e=>{if(!panel.hidden&&!panel.contains(e.target)&&e.target!==open&&e.target.id!=='sceneCanvas')show(false);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')show(false);});
  render(values);
}
