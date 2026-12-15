// Asks the server recorded in <root>/.server.json whether it is the owner of this data directory.
// Synchronous on purpose: createStore runs at module load, before any event loop work.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

function samePath(a, b) {
  const [x, y] = [a, b].map((p) => path.resolve(String(p)));
  return process.platform === 'win32' ? x.toLowerCase() === y.toLowerCase() : x === y;
}

// Exit 0 = an HTTP answer (body on stdout); 3 = nothing listens there; 4 = anything else (no answer in time, other errors).
// {agent:false}: never route the probe through a proxy named in the environment (a proxy's page would read as another owner).
const PROBE =
  'const t=setTimeout(()=>process.exit(4),Number(process.env.LFA_PROBE_TIMEOUT));' +
  "require('http').get(process.env.LFA_PROBE_URL,{agent:false},r=>{let b='';r.setEncoding('utf8');r.on('data',c=>{b+=c});" +
  "r.on('end',()=>{clearTimeout(t);process.stdout.write(b,()=>process.exit(0))})})" +
  ".on('error',e=>process.exit(e.code==='ECONNREFUSED'||e.code==='ECONNRESET'?3:4))";

function probeOwner(root, { ownerPid = null, timeoutMs = 1000 } = {}) {
  let info;
  try {
    info = JSON.parse(fs.readFileSync(path.join(root, '.server.json'), 'utf8'));
  } catch {
    return { status: 'none' };
  }
  if (!Number.isInteger(info?.port) || info.port <= 0) return { status: 'none' };
  const run = spawnSync(process.execPath, ['-e', PROBE], {
    env: {
      ...process.env,
      LFA_PROBE_URL: 'http://127.0.0.1:' + info.port + '/api/health',
      LFA_PROBE_TIMEOUT: String(timeoutMs),
    },
    encoding: 'utf8',
    timeout: timeoutMs + 2000,
    windowsHide: true,
  });
  if (run.status === 3) return { status: 'closed', port: info.port };
  if (run.status !== 0) return { status: 'timeout', port: info.port };
  let health;
  try {
    health = JSON.parse(run.stdout);
  } catch {
    return { status: 'mismatch', port: info.port };
  }
  const ours =
    (ownerPid !== null && health?.pid === ownerPid) ||
    (typeof health?.dataDir === 'string' && samePath(health.dataDir, root));
  return ours
    ? { status: 'confirmed', port: info.port, pid: health.pid }
    : { status: 'mismatch', port: info.port };
}

module.exports = { samePath, probeOwner };
