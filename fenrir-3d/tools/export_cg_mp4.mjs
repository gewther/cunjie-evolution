// Zero-dependency Node 24 deterministic 1080p MP4 exporter for Last Bus CG.
// Usage: node tools/export_cg_mp4.mjs [--fps 30] [--duration 180] [--out path.mp4] [--ffmpeg path]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const FPS = Number(arg('--fps', '30'));
const DURATION = Number(arg('--duration', '180'));
const WIDTH = Number(arg('--width', '1920'));
const HEIGHT = Number(arg('--height', '1080'));
const SAMPLE = arg('--sample', '');
const OUT_MP4 = path.resolve(arg('--out', path.join('D:\\Documents', 'Cunjie_Fenrir_LastBus_1080p.mp4')));
const FFMPEG = arg('--ffmpeg',
  'C:\\Users\\gewangzhengba\\AppData\\Local\\Programs\\Python\\Python312\\Lib\\site-packages\\imageio_ffmpeg\\binaries\\ffmpeg-win-x86_64-v9.0.2.exe');
const EDGE = arg('--browser', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
const PYTHON = arg('--python', 'C:\\Users\\gewangzhengba\\AppData\\Local\\Programs\\Python\\Python312\\python.exe');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.bin': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function startStaticServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const cleanUrl = (req.url || '/').split('?')[0];
      const rel = cleanUrl === '/' ? 'index.html' : cleanUrl.replace(/^\/+/, '');
      const full = path.resolve(distDir, rel);
      if (!full.startsWith(distDir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404); res.end('Not found'); return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = () => resolve();
      this.ws.onerror = err => reject(err);
      this.ws.onmessage = evt => {
        const msg = JSON.parse(evt.data);
        if (msg.id && this.pending.has(msg.id)) {
          const { res, rej } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        }
      };
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() { try { this.ws?.close(); } catch {} }
}

async function waitForDebugger(debugPort) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  throw new Error('Timed out waiting for Edge remote debugging');
}

async function main() {
  const totalFrames = Math.round(DURATION * FPS);
  const dt = 1 / FPS;
  const tempDir = path.join(rootDir, '.cg_export_tmp');
  const profileDir = path.join(tempDir, 'edge_profile');
  fs.mkdirSync(profileDir, { recursive: true });
  const wavPath = path.join(tempDir, 'lastbus_audio.wav');

  // 1. Render synchronized 180s soundscape WAV (skip in quick frame-sample mode)
  if (!SAMPLE) {
    console.log('[1/3] Synthesizing synchronized rainy-night soundscape WAV...');
    const audioRes = spawnSync(PYTHON, [
      path.join(rootDir, 'tools', 'render_cg_audio.py'),
      wavPath,
      path.join(distDir, 'assets', 'foley.mp3'),
    ], { stdio: 'inherit' });
    if (audioRes.status !== 0) throw new Error('Audio synthesis failed');
  }

  // 2. Start local server & hardware-accelerated headless Edge
  const { server, port } = await startStaticServer();
  const debugPort = 9222 + Math.floor(Math.random() * 500);
  const url = `http://127.0.0.1:${port}/?map=night&cg=lastbus&export=1`;
  console.log(`[2/3] Launching Edge WebGL 2 (${WIDTH}x${HEIGHT} @ ${FPS}fps, ${totalFrames} frames)...`);

  const browser = spawn(EDGE, [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profileDir}`,
    `--window-size=${WIDTH},${HEIGHT}`,
    '--force-device-scale-factor=1',
    '--use-gl=angle',
    '--use-angle=d3d11',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--no-first-run',
    '--no-default-browser-check',
    url,
  ], { stdio: 'ignore' });

  let cdp = null;
  let ff = null;
  try {
    const wsUrl = await waitForDebugger(debugPort);
    cdp = new CDPClient(wsUrl);
    await cdp.connect();
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false,
    });

    // Wait for __CG_READY__ and GLB models (Fenrir + linkage + courier)
    const loadDeadline = Date.now() + 60000;
    let ready = false;
    while (Date.now() < loadDeadline) {
      const check = await cdp.send('Runtime.evaluate', {
        expression: 'Boolean(window.__CG_READY__ && window.__CG_RENDER_FRAME__)',
        returnByValue: true,
      });
      ready = check?.result?.value === true;
      if (ready) break;
      await new Promise(r => setTimeout(r, 250));
    }
    if (!ready) throw new Error('CG scene was not ready after 60 seconds');
    await cdp.send('Runtime.evaluate', {
      expression: 'Promise.race([window.__V72_ASSETS_PROMISE__ || Promise.resolve(), new Promise(r => setTimeout(r, 5000))])',
      awaitPromise: true,
      returnByValue: true,
    });
    // Give async linkage.glb & courier07.glb 1.5s to attach cleanly before frame 0
    await new Promise(r => setTimeout(r, 1500));

    if (SAMPLE) {
      const sampleDir = path.dirname(OUT_MP4);
      fs.mkdirSync(sampleDir, { recursive: true });
      for (const s of SAMPLE.split(',').map(Number).filter(Number.isFinite)) {
        await cdp.send('Runtime.evaluate', {
          expression: `(() => { window.__CG_DIRECTOR__.seek(${s}); window.__CG_RENDER_FRAME__(0); return new Promise(r => requestAnimationFrame(() => r(true))); })()`,
          awaitPromise: true,
          returnByValue: true,
        });
        const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 92, fromSurface: true });
        const out = path.join(sampleDir, `cg_sample_${String(s).replace('.', '_')}.jpg`);
        fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
        console.log(`SAMPLE_OK t=${s} -> ${out}`);
      }
      return;
    }

    // Spawn FFmpeg receiving piped MJPEG frames + WAV audio -> crisp H.264 yuv420p MP4
    fs.mkdirSync(path.dirname(OUT_MP4), { recursive: true });
    ff = spawn(FFMPEG, [
      '-y',
      '-v', 'warning',
      '-f', 'image2pipe',
      '-framerate', String(FPS),
      '-vcodec', 'mjpeg',
      '-i', 'pipe:0',
      '-i', wavPath,
      '-t', String(DURATION),
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '17',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      '-movflags', '+faststart',
      OUT_MP4,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const t0 = Date.now();
    for (let i = 0; i < totalFrames; i++) {
      const stepDt = i === 0 ? 0 : dt;
      await cdp.send('Runtime.evaluate', {
        expression: `(() => { window.__CG_RENDER_FRAME__(${stepDt}); return new Promise(r => requestAnimationFrame(() => r(true))); })()`,
        awaitPromise: true,
        returnByValue: true,
      });
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 94,
        fromSurface: true,
      });
      const buf = Buffer.from(shot.data, 'base64');
      if (!ff.stdin.write(buf)) {
        await new Promise(r => ff.stdin.once('drain', r));
      }
      if ((i + 1) % (FPS * 10) === 0 || i === totalFrames - 1) {
        const sec = ((i + 1) / FPS).toFixed(1);
        const wall = ((Date.now() - t0) / 1000).toFixed(1);
        const msPerFrame = ((Date.now() - t0) / (i + 1)).toFixed(1);
        console.log(`[3/3] Frame ${i + 1}/${totalFrames} (${sec}s / ${DURATION}s) | wall ${wall}s | ${msPerFrame} ms/frame`);
      }
    }

    ff.stdin.end();
    const exitCode = await new Promise(res => ff.once('close', res));
    if (exitCode !== 0) throw new Error(`ffmpeg exited with code ${exitCode}`);
    const stat = fs.statSync(OUT_MP4);
    console.log(`EXPORT_DONE ${OUT_MP4} (${(stat.size / 1048576).toFixed(2)} MB)`);
  } finally {
    cdp?.close();
    try { browser.kill(); } catch {}
    server.close();
    try { fs.rmSync(tempDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch(err => { console.error(err); process.exit(1); });
