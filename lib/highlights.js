const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { once } = require('events');
const { drawReplay } = require('./replay-draw');
async function renderHighlights(match, target, options = {}) {
  if (!match.goalTraces?.length) throw new Error('This match has no physics replay traces');
  if (fs.existsSync(target)) return target;
  const { createCanvas } = require('@napi-rs/canvas');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = target.replace(/\.mp4$/, '.' + require('crypto').randomUUID() + '.tmp.mp4');
  const width = 960, height = 540, fps = 20, framesPerGoal = 40;
  const canvas = createCanvas(width, height), ctx = canvas.getContext('2d');
  const run = async codec => {
    const child = spawn(options.ffmpeg || process.env.LFA_FFMPEG || 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-r', String(fps), '-i', '-', '-an', '-c:v', codec, '-preset', codec === 'h264_nvenc' ? 'p1' : 'ultrafast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', tmp], { windowsHide: true, signal: require('./store').currentSignal(), stdio: ['pipe', 'ignore', 'pipe'] });
    let stderr = '', failed;
    const finished = new Promise((resolve, reject) => { child.once('error', error => { failed = error; reject(error); }); child.once('close', code => code === 0 ? resolve() : reject(new Error(stderr || 'Video encoder exited ' + code))); });
    finished.catch(() => {});
    child.stderr.on('data', chunk => { stderr = (stderr + chunk).slice(-4000); });
    child.stdin.on('error', error => { failed = error; });
    const timer = setTimeout(() => child.kill(), 120000);
    try {
      for (const trace of match.goalTraces) for (let i = 0; i < framesPerGoal; i++) {
        require('./store').currentSignal()?.throwIfAborted();
        if (failed) throw failed;
        drawReplay(ctx, width, height, match, trace, i / (framesPerGoal - 1) * (trace.frames.length - 1));
        const buffer = Buffer.from(ctx.getImageData(0, 0, width, height).data);
        if (!child.stdin.write(buffer)) await Promise.race([once(child.stdin, 'drain'), finished.then(() => { throw new Error('Encoder closed early'); })]);
      }
      child.stdin.end(); await finished;
    } catch (error) { child.kill(); await finished.catch(() => {}); throw error; }
    finally { clearTimeout(timer); }
  };
  try {
    try { await run('h264_nvenc'); } catch { require('./store').currentSignal()?.throwIfAborted(); await run('libx264'); }
    fs.renameSync(tmp, target); return target;
  } finally { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); }
}
module.exports = { renderHighlights };
