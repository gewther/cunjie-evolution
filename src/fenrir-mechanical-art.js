/* Original P9 side-view enemy and material sprites, rasterized once per arena. */
function buildFenrirMechanicalAtlas(document) {
 const sheet = document.createElement('canvas');
 sheet.width = 384;
 sheet.height = 192;
 const c = sheet.getContext('2d');
 const path = (d, fill, edge) => {
  const shape = new Path2D(d);
  c.fillStyle = fill; c.fill(shape);
  if (edge) { c.strokeStyle = edge; c.stroke(shape); }
 };
 for (let i = 0; i < 6; i++) {
  c.save(); c.translate(i*64,0);
  const wobble = i === 1 ? 2 : 0;
  if(i>=4){c.translate(0,13);c.scale(1,.74);}
  path('M3 52L12 43L19 53L25 46L29 54L39 46L45 53L58 48L61 56Z','#0a1015','#435762');
  path('M5 47Q9 32 21 36Q28 26 38 35Q47 29 55 37L62 44L58 51L39 53L21 52Z','#121a22','#687982');
  path(`M8 44Q15 ${31+wobble} 23 42Q30 ${26+wobble} 39 39Q47 31 55 39L46 41L33 44L19 46Z`,'#44555d');
  path('M15 46L23 39L30 44L39 38L46 42L51 45L39 48L25 50Z','#19262a');
  c.fillStyle=i===3?'#5de8ff':i===2?'#ff6658':i===5?'#562f31':'#a43338'; c.fillRect(52,40,7,3);
  c.restore();

  c.save(); c.translate(i*64,64);
  if(i>=4){c.translate(24,54);c.rotate(-1.36);c.translate(-28,-55);}
  const leg = i === 1 ? 5 : -3;
  path(`M31 34L40 39L${44+leg} 56L53 60L47 62L${36+leg} 55L32 47L24 55L19 61L10 60L17 54L23 38Z`,'#3e4954','#9baeb8');
  path('M19 20L27 17L42 19L46 31L40 40L27 38L21 32Z','#435361','#a7b8c0');
  path('M25 20L40 21L38 32L26 33Z','#515f6a');
  path(i===3?'M27 23L18 30L21 41L27 38L24 30L31 27Z':'M27 22L19 21L12 34L18 36L25 29L29 27Z','#687582','#9ba5ab');
  path('M32 7L43 10L45 15L39 20L30 17L28 12Z','#465764','#a6b2b9');
  c.fillStyle=i===3?'#55dcfa':i===5?'#503337':'#ff9562'; c.fillRect(36,10,10,4);
  if(i===2||i>=4)path('M30 26L38 28L33 31L38 36L29 32L33 29Z','#ffb35f');
  c.restore();
 }
 c.save(); c.translate(0,128);
 path('M3 38L12 32L29 33L43 28L61 35L54 40L34 41L18 44Z','#080d12','#415368');
 path('M12 34L18 35L34 34L44 31L54 35L34 37Z','#475861');
 c.translate(64,0);
 path('M8 40L19 33L26 39L42 32L58 40L33 44Z','#171e25','#42505e');
 path('M19 34L21 30L28 32L26 37ZM40 34L45 28L49 31L46 36ZM50 39L55 35L60 39L56 43Z','#60717e','#9fadb5');
 c.fillStyle='#bc6842';c.fillRect(45,30,4,2);
 c.translate(64,0);
 path('M2 35L12 28L30 32L49 26L62 34L45 41L26 42L11 39Z','rgba(6,12,17,.66)','#6a7a84');
 c.strokeStyle='#10171d'; c.lineWidth=1.5;
 for(const d of ['M2 33L21 35L32 30L47 34L62 28','M27 35L19 28L9 25','M33 33L43 26L56 24','M31 34L29 39L12 45','M42 35L48 42L61 44','M48 33L56 37L63 37']){
  c.stroke(new Path2D(d));
 }
 c.restore();
 return sheet;
}

function mountFenrirCombatInset(host, defs, director) {
 if (!host) return () => {};
 const card = host.ownerDocument.createElement('div');
 card.className = 'fn-p9-inset';
 card.hidden = true;
 card.setAttribute('aria-hidden','true');
 card.style.cssText = 'position:absolute;left:10px;top:25%;width:clamp(86px,26%,230px);aspect-ratio:1.1;z-index:10;pointer-events:none;overflow:hidden;background:linear-gradient(145deg,#081825ed,#132935ba);border:1px solid #7095a2b0;border-radius:5px';
 card.innerHTML = `<svg viewBox="0 0 500 470" width="100%" height="100%" style="display:block">${defs}
 <use href="#fenrir-unit-body"/>
 <g fill="none" stroke-linecap="round">
  <path class="fn-p9-core" d="M248 205L251 234" stroke="#e4ffff" stroke-width="15" filter="url(#fe-glow)"/>
  <path class="fn-p9-heat" d="M149 178l16-15m170 0l16 15m-144 91l13 14m60 0l13-14" stroke="#ff985d" stroke-width="5"/>
  <path class="fn-p9-vent" d="M114 69Q78 58 64 38m322 31q36-11 50-31" stroke="#c7e6eb" stroke-width="12"/>
 </g>
 <g class="fn-p9-bays" fill="#0a1a23" stroke="#8eb0bf" stroke-width="3">
  <path d="M106 70l15-11 29 8-11 17-25 1Z"/><path d="M394 70l-15-11-29 8 11 17 25 1Z"/>
 </g>
 <path class="fn-p9-flash-a" d="M124 70L82 21L114 31L128 60Z" fill="#adf9ff"/>
 <path class="fn-p9-flash-b" d="M376 70L418 21L386 31L372 60Z" fill="#adf9ff"/>
 </svg>`;
 const core=card.querySelector('.fn-p9-core'), heat=card.querySelector('.fn-p9-heat');
 const vent=card.querySelector('.fn-p9-vent'), bays=card.querySelector('.fn-p9-bays');
 const svg=card.querySelector('svg');
 // Avoid ID collisions while the established opening shot is still mounted.
 for(const el of svg.querySelectorAll('[id]'))el.id='p9-'+el.id;
 for(const el of svg.querySelectorAll('*'))for(const attr of ['href','fill','stroke','filter']){
  const val=el.getAttribute(attr);
  if(val?.startsWith('url(#'))el.setAttribute(attr,val.replace('url(#','url(#p9-'));
  else if(attr==='href'&&val?.startsWith('#'))el.setAttribute(attr,'#p9-'+val.slice(1));
 }
 const flashA=card.querySelector('.fn-p9-flash-a'), flashB=card.querySelector('.fn-p9-flash-b');
 host.appendChild(card);
 return (reduced,now) => {
  const visible=!reduced && (director.intro>0 || director.bay>0 || director.heat>0);
  if(card.hidden===visible)card.hidden=!visible;
  if(!visible)return;
  core.style.opacity=director.core*(.92+.08*Math.sin(now*14));
  heat.style.opacity=director.intro>0?.9:director.heat;
  vent.style.opacity=director.heat>0?director.heat:director.intro*.7;
  bays.style.opacity=Math.min(1,director.bay*4);
  flashA.style.opacity=director.flash[0]*7;
  flashB.style.opacity=director.flash[1]*7;
 };
}
