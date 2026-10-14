const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { ensureAppearance, hashStr, SKINS, HAIR_COLORS } = require('./faces');
const KITS = require('./kits');
const { writeJSON } = require('./persistence');
function ensureLook(person, team) {
  const a = ensureAppearance(person, person.position ? 'player' : 'coach', team?.name || '');
  const skinIndex = SKINS.indexOf(a.skin), hairIndex = HAIR_COLORS.indexOf(a.hair);
  const skin = skinIndex < 4 ? 'light skin' : skinIndex < 7 ? 'warm brown skin' : skinIndex < 11 ? 'deep brown skin' : 'medium brown skin';
  const hair = hairIndex < 4 ? 'black' : hairIndex < 9 ? 'brown' : hairIndex < 13 ? 'blond' : hairIndex < 15 ? 'red' : 'grey';
  if (!a.look) a.look = { seed: a.seed, prompt: `${person.age || 28}-year-old fictional football ${person.position ? 'player' : 'coach'}, ${skin}, ${a.style === 'bald' ? 'bald head' : a.style + ' ' + hair + ' hair'}, ${a.build > 1.1 ? 'stocky' : a.build < 0.9 ? 'slim' : 'athletic'} build${a.beard ? ', beard' : ''}`, portrait: null };
  return a.look;
}
const slug = person => `${String(person.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}-${person.appearance.seed}`;
let photoQueue = Promise.resolve();
function executeJob(job, settings, root) {
  const signal = require('./store').currentSignal();
  const run = () => { signal?.throwIfAborted(); return executeJobNow(job, settings, root); };
  photoQueue = photoQueue.then(run, run);
  return photoQueue;
}
function executeJobNow(job, settings, root) {
  if(settings.backend==='fal')return require('./cloud-photos').executeCloudJob(job);
  if(settings.backend && settings.backend!=='local')throw new Error('Unknown photo backend');
  const jobDir = path.join(process.env.LFA_DATA_DIR || path.join(root, 'data'), 'photo-jobs');
  fs.mkdirSync(jobDir, { recursive: true });
  const jobFile = path.join(jobDir, `job-${Date.now()}-${process.pid}.json`);
  writeJSON(jobFile, { ...job, cacheDir: settings.cacheDir, model: settings.model || 'black-forest-labs/FLUX.2-klein-4B', allowDownload: false });
  return new Promise((resolve, reject) => {
    execFile(settings.python || process.env.LFA_IMAGE_PYTHON || 'python', [path.join(root, 'scripts/press-images.py'), '--job', jobFile], { windowsHide: true, signal: require('./store').currentSignal(), timeout: 900000, maxBuffer: 2 << 20 }, (error, stdout, stderr) => {
      try { fs.unlinkSync(jobFile); } catch { /* Already removed. */ }
      if (error) reject(new Error((stderr || error.message).slice(-1200)));
      else { const metrics=String(stdout).split(/\r?\n/).filter(line=>line.startsWith('{')).map(line=>{try{return JSON.parse(line)}catch{return null}}).filter(Boolean);resolve(metrics); }
    });
  });
}
async function portrait(person, team, { root, siteDir, settings }) {
  const look = ensureLook(person, team);
  const canonical = /^\/media\/portraits\/[a-zA-Z0-9_.-]+\.png$/.test(look.portrait || '') && fs.existsSync(path.join(siteDir, look.portrait.slice(1)));
  const url = canonical ? look.portrait : '/media/portraits/' + (person.id || slug(person)) + '.png';
  const output = path.join(siteDir, url.slice(1));
  if (!fs.existsSync(output)) await executeJob({ images: [{ output, seed: look.seed, prompt: `Professional sports portrait of a ${look.prompt}. Head and shoulders, looking at camera, wearing an unbranded football shirt. ${KITS.describeKit(team)}. Stadium background softly blurred, natural daylight, realistic sports photography. No logos, no writing or watermark.` }] }, settings, root);
  look.portrait = url; return url;
}
async function pressPhoto(match, league, context, { root, siteDir, settings }) {
  const event = [...(match.goalEvents?.home || []), ...(match.goalEvents?.away || [])].filter(e => !e.missed && !e.og).sort((a,b)=>(a.iteration||0)-(b.iteration||0)).at(-1);
  if (!event) return null;
  const side = (match.goalEvents.home || []).includes(event) ? 'home' : 'away';
  const team = league.teams.find(t => t.name === match[side]);
  const player = team?.players.find(p => p.name === event.scorer);
  if (!player) return null;
  const reference = await portrait(player, team, { root, siteDir, settings });
  const seed = hashStr(`${context.season}|${context.md}|${match.home}|${match.away}|press`);
  const url = `/media/press/s${context.season}-md${context.md}-${seed}.png`;
  const output = path.join(siteDir, url.slice(1));
  if (!fs.existsSync(output)) {
    const { createCanvas, loadImage } = require('@napi-rs/canvas');
    const canvas = createCanvas(600, 858), ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f2f0eb'; ctx.fillRect(0, 0, 600, 858);
    ctx.drawImage(await loadImage(Buffer.from(KITS.renderKit(team, 'home', { width: 600 }))), 0, 0, 600, 858);
    const kit = path.join(siteDir, 'media', 'press', `kit-${hashStr(team.name)}.png`); fs.mkdirSync(path.dirname(kit), { recursive: true }); fs.writeFileSync(kit, canvas.toBuffer('image/png'));
    await executeJob({ images: [{ output, seed, width: 1024, height: 768, references: [path.join(siteDir, reference.slice(1)), kit], prompt: `Sports press photograph. Preserve the face and identity of the footballer in reference one, wearing the shirt pattern, colours and matching shorts from reference two. This same player celebrates a goal on a small six-a-side football pitch, teammates in the background, authentic athletic pose, stadium light. ${player.appearance.look.prompt}. No text, no scoreboard, no watermark.` }] }, settings, root);
  }
  return { url, caption: `${player.name} after scoring for ${team.name}`, player: player.name, generated: true, seed };
}
module.exports = { ensureLook, portrait, pressPhoto, executeJob };
