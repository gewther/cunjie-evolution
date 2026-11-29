function fenrirToeLoadFrame(pressure, force, age) {
 const impact = force * .78 * Math.exp(-Math.max(0, age) / .11);
 return Math.round(8 * Math.max(0, Math.min(1, pressure * .85 + impact)));
}

function fenrirToeLiftFrame(y, stageHeight) {
 if (stageHeight <= 0) return 0;
 const lift = Math.max(0, Math.min(1, (.5 - y / stageHeight) / .24));
 return Math.round(8 * lift * lift * (3 - 2 * lift));
}

/* Fenrir-only visual timing, rigid atlas registration and world-space materials. */
function fenrirFootRegistration(back, frame, offset, floor, depth) {
 return {
  dx: back ? 0 : [16, 10, 2, 0, 0, 0][frame] || 0,
  dy: back ? floor - depth + offset : null,
  scale: 1
 };
}

function createFenrirDirector() {
 let intro = 0, bay = 0, impact = 0, heat = 0, core = .32;
 const flash = [0, 0];
 function tick(dt, charge, overdrive, reduced) {
  intro = reduced ? 0 : Math.max(0, intro - dt);
  bay = Math.max(0, bay - dt);
  impact = Math.max(0, impact - dt);
  flash[0] = Math.max(0, flash[0] - dt);
  flash[1] = Math.max(0, flash[1] - dt);
  const target = overdrive ? .84 : .32 + .34 * charge / 100;
  core += (target - core) * Math.min(1, dt * 7);
  heat = Math.max(0, heat - dt);
 }
 return {
  tick,
  start(reduced) { intro = reduced ? 0 : .64; core = 1; },
  openBay(reduced) { bay = reduced ? 0 : .66; },
  launch(index) { flash[index % 2] = .14; },
  land(force, reduced) { impact = reduced ? 0 : .16 * force; },
  vent(reduced) { heat = reduced ? 0 : .62; },
  reset() { intro = bay = impact = heat = flash[0] = flash[1] = 0; core = .32; },
  get intro() { return intro; },
  get bay() { return bay; },
  get impact() { return impact; },
  get heat() { return heat; },
  get core() { return core; },
  flash
 };
}

function createFenrirRoadMaterials() {
 const marks = [];
 function deposit(kind, x, y, camera, at, force = 1) {
  const worldX = x + camera;
  const near = marks.find(mark => mark.kind === kind && Math.abs(mark.worldX - worldX) < 13 && Math.abs(mark.y-y)<5);
  if (near) {
   near.force = Math.min(1.6, Math.max(near.force, force) + .19);
   near.at = at;
   return near;
  }
  if (marks.length >= 18) marks.splice(marks.indexOf(marks.reduce((a,b) => a.at<b.at?a:b)), 1);
  const mark = {kind, worldX, y, at, force};
  marks.push(mark);
  return mark;
 }
 function decay(now) {
  for (let i = marks.length - 1; i >= 0; i--) {
   if (now - marks[i].at >= (marks[i].kind === 'crack' ? 6.5 : 8)) marks.splice(i, 1);
  }
 }
 return {marks, deposit, decay, clear: () => { marks.length = 0; }};
}

function fenrirEnemyKind(index, wave, endless) {
 if (index % 8 === 2) return 'polymer';
 if ((wave > 0 || endless) && index % 8 === 5) return 'robot';
 return null;
}

function fenrirEnemyPose(b, suppressed, now) {
 if (!b.alive()) return 5;
 if (b.rolling || b.knocked || b.supporting) return 4;
 if (suppressed) return 3;
 if (b.agitated) return 2;
 return 0 + (Math.floor(now * (b.fenrirMechanical ? 6 : 10) + b.z) & 1);
}

if (typeof module !== 'undefined') module.exports = {
 fenrirToeLoadFrame, fenrirToeLiftFrame, createFenrirDirector, createFenrirRoadMaterials, fenrirEnemyKind, fenrirEnemyPose, fenrirFootRegistration
};
