'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function buildFenrirRuntime(root) {
 const read = name => fs.readFileSync(path.join(root, 'src', name), 'utf8').replace(/\r\n/g, '\n');
 const openingDefs = read('fenrir-scene-v1.js').match(/<defs>[\s\S]*?<\/defs>/)?.[0];
 if (!openingDefs || !openingDefs.includes('id="fenrir-unit-body"')) throw new Error('Opening shot figure is required');
 const runtime = 'const fenrirCombatDefs=' + JSON.stringify(openingDefs) + ';\n' +
  ['fenrir-dialogue-v4.js', 'fenrir-mechanical-presence.js', 'fenrir-mechanical-art.js', 'fenrir-overdrive.js', 'fenrir-gameplay.js'].map(read).join('\n');
 new vm.Script(runtime, {filename: 'Fenrir gameplay'});
 return runtime;
}

// Serialized into the host by build_fenrir_scene.cjs and called only for Fenrir.
function installFenrirRuntime(html, runtime, anchor) {
 const marker = '/* FENRIR_GAMEPLAY_BEGIN */';
 const end = '/* FENRIR_GAMEPLAY_END */\n';
 const startAt = html.indexOf(marker);
 if (startAt >= 0) {
  const endAt = html.indexOf(end, startAt);
  if (endAt < 0) throw new Error('Missing Fenrir gameplay end marker');
  html = html.slice(0, startAt) + runtime + '\n' + html.slice(endAt + end.length);
 } else {
  html = html.replace(anchor, () => runtime + '\n' + anchor);
 }
 const walking = '\t\t// walking around';
 if (!html.includes(walking)) throw new Error('Missing enemy walking anchor');
 html = html.replace(walking, '\t\tif (window.xlFenrirState?.isSuppressed(b)) continue;\n' + walking);
 const bugPose = '\tif (b.knocked) {\n\t\t// shaking under pressure';
 if (!html.includes(bugPose)) throw new Error('Missing enemy pose anchor');
 html = html.replace(bugPose, '\tif (b.knocked || window.xlFenrirState?.isSuppressed(b)) {\n\t\t// shaking under pressure');
 const stompLoop = '\t\t\tfor (let i=0; i<bugs.length; i++) {\n\t\t\t\tconst b = bugs[i];\n\t\t\t\tif (b && b.under_paw() && b.knocked)\n\t\t\t\t\thurt_bug(b, floor(damage / (1+b.strength*2)), i);\n\t\t\t}';
 if (html.split(stompLoop).length !== 2) throw new Error('Missing or ambiguous Fenrir stomp damage loop');
 html = html.replace(stompLoop, `            let fenrirStompHit = false;
            for (let i=0; i<bugs.length; i++) {
                const b = bugs[i];
                if (b && b.under_paw() && b.knocked) {
                    const amount = floor(damage / (1+b.strength*2));
                    if (amount > 0 && b.alive()) fenrirStompHit = true;
                    hurt_bug(b, amount, i);
                }
            }
            window.xlFenrirState?.recordStomp?.(fenrirStompHit);`);
 // Keep weather overrides local to the Fenrir iframe.
 html=html.replaceAll('(fState&&fState.rainMul)||1','(fState?.rainMul??1)');
 const patches = [
  ['paw_y_diff = paw_y_velo * delta;', 'if(paw_y_velo<0 && !attached_strands) paw_y_velo *= window.xlFenrirState?.adhesion?.lift ?? 1;\n paw_y_diff = paw_y_velo * delta;'],
  ['paw_x_diff = x_velo * delta;', 'paw_x_diff = x_velo * delta * (attached_strands ? 1 : window.xlFenrirState?.adhesion?.slide ?? 1);'],
  ['const nextX = freeTouch.stepX(delta, prevX,', 'const nextX = freeTouch.stepX(delta * (window.xlFenrirState?.adhesion?.slide ?? 1), prevX,'],
  ['wet:true,warm:Math.random()>.55', 'wet:window.fenrirZone?.wet!==false,warm:Math.random()>.55'],
  ['wet:freeIsFenrir,warm:', 'wet:freeIsFenrir&&window.fenrirZone?.wet!==false,warm:'],
  ['l1Freq=1550+rainMul*180;', 'l1Freq=rainMul ? 1550+rainMul*180 : 320;'],
  ['thunderTimer-=step*(0.8+rainMul*0.45);','if (!rainMul){l1Gain=.008;l2Gain=.017;}else thunderTimer-=step*(0.8+rainMul*0.45);'],
  ['function atlasFrame(sprite, sx, sy, sw, sh) {', 'function atlasFrame(sprite, sx, sy, sw, sh) {\n  if (!isBackFoot && sprite[0] === "fenrirToeLift") return sy ? sy / 256 + 2 : 0;'],
  // The shared impact renderer otherwise widens the atlas quad at contact.
  ['const squash=freeContact.squash()*(freeIsFenrir?.72:1),extra=', 'const squash=freeIsFenrir ? 0 : freeContact.squash(),extra='],
  ['function draw_bug(b) {', 'function draw_bug(b) {\n if (window.xlFenrirState?.drawMechanicalEnemy?.(b)) return;'],
  ['b.x += movement * b.dir;', 'b.x += movement * b.dir * (b.fenrirKind === "polymer" ? .64 : b.fenrirKind === "robot" ? .84 : 1);'],
  ['if (b.health == 0) {\n\t\tif (b.sticky)', 'if (b.health == 0 && !b.fenrirKind) {\n\t\tif (b.sticky)'],
  ['b.hurt(dead);', 'window.xlFenrirState?.mechanicalHit?.(b,dead);\n if (!b.fenrirKind) b.hurt(dead);']
 ];
 for (const [from,to] of patches) {
  if (html.split(from).length !== 2) throw new Error('Missing or ambiguous P9 engine hook: ' + from);
  html = html.replace(from,to);
 }
 return html.replace('if(stamp!==lastHUD){lastHUD=stamp;', 'if(stamp!==lastHUD&&!window.__xlFenrirOwnsHud){lastHUD=stamp;');
}

module.exports = {buildFenrirRuntime, installFenrirRuntime};
