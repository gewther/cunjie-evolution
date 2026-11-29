/* Battle state for Fenrir only. All time is simulation time. */
function createFenrirOverdrive(state, hooks) {
 const suppressed = new Map();
 const missiles = [];
 const cracks = [];
 const bursts = [];
 let previous;
 let cooldown = 0;
 let clock = 0;
 let emp = null;

 function start() {
  if (state.overdrive || state.finished || cooldown > 0 || state.thrill < 100) return false;
  previous = hooks.boost();
  state.overdrive = true;
  state.overdriveLeft = 7;
  state.empUsed = state.salvoUsed = false;
  return true;
 }

 function stop(natural = false) {
  if (state.overdrive) hooks.restore(previous);
  state.overdrive = false;
  state.overdriveLeft = 0;
  state.empUsed = state.salvoUsed = false;
  cooldown = natural ? 1.25 : 0;
  suppressed.clear();
  missiles.length = 0;
  bursts.length = 0;
  emp = null;
  if (!natural) cracks.length = 0;
 }

 function pressEmp(x, width, targets) {
  if (!state.overdrive || state.empUsed) return false;
  state.empUsed = true;
  for (const target of targets) {
   if (target?.alive() && Math.abs(target.x - x) <= width * .75) suppressed.set(target, clock + 1.2);
  }
  emp = {x, radius: width * .75, at: clock};
  return true;
 }

 function isSuppressed(target) {
  return (suppressed.get(target) || 0) > clock && target.alive() && !target.knocked;
 }

 function landing(worldX, width, force) {
  if (!state.overdrive) return;
  if (cracks.length === 6) cracks.shift();
  cracks.push({worldX, width, force, at: clock});
 }

 function pressSalvo(x, y, targets) {
  if (!state.overdrive || state.salvoUsed || !targets.length) return false;
  state.salvoUsed = true;
  for (let i = 0; i < 3; i++) {
   const offset = i === 1 ? 11 : -11;
   missiles.push({x: x + offset, y, vx: offset * 6, vy: y < 0 ? 220 : -105, age: 0,
    delay: i * .09, index:i, launched:false, target: targets[i % targets.length], trail: []});
  }
  return true;
 }

 function tick(dt, holdOverdrive = 0) {
  clock += dt;
  cooldown = Math.max(0, cooldown - dt);
  if (state.overdrive) {
   state.overdriveLeft = Math.max(0, state.overdriveLeft - Math.max(0, dt - holdOverdrive));
   if (state.overdriveLeft <= 1e-8) {
    stop(true);
    hooks.expired();
   }
  }
  for (const [target, until] of suppressed) {
   if (until <= clock + 1e-8 || !target.alive()) suppressed.delete(target);
  }
  if (emp && clock - emp.at > .48) emp = null;
  while (cracks.length && clock - cracks[0].at > 3.6) cracks.shift();
  while (bursts.length && clock - bursts[0].at > .42) bursts.shift();
  for (let i = missiles.length - 1; i >= 0; i--) {
   const m = missiles[i];
   m.age += dt;
   if (m.age < m.delay) continue;
   if (!m.launched) { m.launched = true; hooks.launch?.(m.index); }
   if (!hooks.valid(m.target)) m.target = hooks.retarget(m.x);
   if (!m.target || m.age > 2.2) {
    missiles.splice(i, 1);
    continue;
   }
   const dx = m.target.x - m.x, dy = hooks.targetY(m.target) - m.y;
   const dist = Math.hypot(dx, dy);
   const speed = 225 + m.age * 85;
   if (m.age > m.delay + .16 && dist <= speed * dt + 5) {
    hooks.hit(m.target);
    bursts.push({x: m.target.x, y: hooks.targetY(m.target), at: clock});
    missiles.splice(i, 1);
    continue;
   }
   if (m.age > m.delay + .16) {
    const blend = Math.min(1, dt * 14);
    m.vx += (dx / Math.max(1, dist) * speed - m.vx) * blend;
    m.vy += (dy / Math.max(1, dist) * speed - m.vy) * blend;
   }
   m.x += m.vx * dt;
   m.y += m.vy * dt;
   if (hooks.fullEffects() && (!m.trail.length || m.age - m.trail[0].at >= .035)) {
    if (m.trail.length === 6) m.trail.pop();
    m.trail.unshift({x: m.x, y: m.y, at: m.age});
   }
  }
 }

 return {start, stop, tick, pressEmp, isSuppressed, landing, pressSalvo, missiles, cracks, bursts,
  get emp() { return emp; }, get clock() { return clock; }, get cooldown() { return cooldown; }};
}

if (typeof module !== 'undefined') module.exports = {createFenrirOverdrive};
