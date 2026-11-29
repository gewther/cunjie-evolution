'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function buildFenrirRuntime(root) {
 const read = name => fs.readFileSync(path.join(root, 'src', name), 'utf8').replace(/\r\n/g, '\n');
 const runtime = read('fenrir-overdrive.js') + '\n' + read('fenrir-gameplay.js');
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
 return html.replace('if(stamp!==lastHUD){lastHUD=stamp;', 'if(stamp!==lastHUD&&!window.__xlFenrirOwnsHud){lastHUD=stamp;');
}

module.exports = {buildFenrirRuntime, installFenrirRuntime};
