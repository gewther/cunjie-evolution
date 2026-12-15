// Distances in metres at the 30 m rig's neutral scale. The stroke is an
// extra interval of planted time, never a stretch of the falling motion.
export const levels=[
  {label:'轻踏',power:.32,seconds:1.08,height:2.15,apex:2.05,land:1.65,toe:.13,drop:.455,curve:1.32,width:.84,pull:1.85,hold:.68},
  {label:'中踏',power:.66,seconds:1.59,height:5.35,apex:4.25,land:2.55,toe:.36,drop:.495,curve:1.8,width:1.5,pull:3.05,hold:1.02},
  {label:'重踏',power:1,seconds:2.24,height:9.6,apex:6.65,land:3.2,toe:.62,drop:.54,curve:2.35,width:2.08,pull:4.35,hold:1.35}
];
export const full=levels[2];
// Initial plant, two short rebounds, then a delayed high finish.
export const fury=[
  {...full,seconds:1.33,height:7.6,power:.94,drop:.485},
  {...full,seconds:.65,height:3.8,power:.86,apex:3.75,toe:.16,drop:.45},
  {...full,seconds:.56,height:4.65,power:1.08,apex:4,toe:.21,drop:.45},
  {...full,seconds:1.77,height:10.3,power:1.32,apex:5.35,toe:.52,drop:.55}
];
export function stampControls(container,command){
  const buttons=container.querySelectorAll('[data-force]');
  const quick=container.querySelectorAll('[data-motion="heavy"]');
  const actions=container.querySelectorAll('[data-motion]');
  let level=2,active=null;
  function choose(n){
    level=n;
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===n)));
    for(const button of quick)button.textContent=levels[level].label;
  }
  buttons.forEach((button,i)=>button.onclick=()=>choose(i));
  for(const button of container.querySelectorAll('[data-motion]'))
    button.onclick=()=>command(button.dataset.motion);
  return {
    get level(){return level;},
    show(stroke){
      if(active===stroke)return;
      active=stroke;
      for(const b of actions)b.classList.toggle('executing',b.dataset.motion===stroke);
    },
    key(code){
      if(/^Digit[123]$/.test(code))choose(Number(code[5])-1);
      else if(code==='KeyH')command('devour');
      else if(code==='KeyT')command('about');
      else if(code==='KeyJ')command('leap');
      else if(code==='KeyF')command('rage');
      else if(code==='KeyG')command('roll');
      else if(code==='KeyB')command('pull');
      else return false;
      return true;
    }
  };
}
