// tests/store-lock.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net');
const { spawn } = require('child_process');
const STORE = path.join(__dirname, '..', 'lib', 'store.js');
const { createStore } = require(STORE);
const { samePath } = require('../lib/owner-probe');
const { startServer } = require('./helpers/server');

const made = [];
const tmp = () => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-lock-')); made.push(dir); return dir; };
test.after(() => { for (const dir of made) fs.rmSync(dir, { recursive: true, force: true }); });
const lockFile = (dir) => path.join(dir, '.writer.lock');
const serverFile = (dir) => path.join(dir, '.server.json');
const lockOf = (dir) => JSON.parse(fs.readFileSync(lockFile(dir), 'utf8'));
const OLD = new Date(Date.now() - 10 * 60 * 1000).toISOString();
const now = () => new Date().toISOString();
const writeLock = (dir, lock) => fs.writeFileSync(lockFile(dir), typeof lock === 'string' ? lock : JSON.stringify(lock));
const writeServer = (dir, info) => fs.writeFileSync(serverFile(dir), JSON.stringify(info));
const backdate = (file) => { const t = new Date(Date.now() - 10 * 60 * 1000); fs.utimesSync(file, t, t); };
const closedPort = () => new Promise((resolve) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); });
const claimed = (dir) => {
  createStore(dir, { exclusive: true });
  assert.equal(lockOf(dir).pid, process.pid);
  assert.match(lockOf(dir).startedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.ok(Date.now() - Date.parse(lockOf(dir).startedAt) < 10000, 'the lock carries the new owner\'s own start time');
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.claim')), [], 'no claim marker is left');
};
const refused = (dir) => assert.throws(() => createStore(dir, { exclusive: true }), /already open/);
const child = (script, env) => new Promise((resolve) => {
  let text = '';
  const c = spawn(process.execPath, ['-e', script], { env: { ...process.env, STORE, ...env }, stdio: ['ignore', 'pipe', 'inherit'] });
  c.stdout.on('data', (chunk) => { text += chunk; });
  c.once('close', () => resolve(text.trim()));
});

test('a dead pid (ESRCH) is reclaimed, whether the lock is old or fresh', () => {
  for (const startedAt of [OLD, now()]) { const dir = tmp(); writeLock(dir, { pid: 999999, startedAt }); claimed(dir); }
});

test('a lock without startedAt (the shape before 2.5) uses the file time', () => {
  const old = tmp(); writeLock(old, { pid: process.pid }); backdate(lockFile(old)); claimed(old);
  const fresh = tmp(); writeLock(fresh, { pid: process.pid }); refused(fresh);
});

test('an EPERM pid is reclaimed, with or without a .server.json on a closed port', async () => {
  const bare = tmp(); writeLock(bare, { pid: 4, startedAt: OLD }); claimed(bare);   // pid 4 = System on Windows
  const dir = tmp(); writeLock(dir, { pid: 4, startedAt: OLD }); writeServer(dir, { pid: 4, port: await closedPort() });
  claimed(dir);
  assert.equal(fs.existsSync(serverFile(dir)), false, 'the stale .server.json is removed');
});

test('a live pid with an old lock is reclaimed when nothing listens on its recorded port (Windows reused the pid)', async () => {
  const dir = tmp(); writeLock(dir, { pid: process.pid, startedAt: OLD }); writeServer(dir, { pid: process.pid, port: await closedPort() });
  claimed(dir);
  const bare = tmp(); writeLock(bare, { pid: process.pid, startedAt: OLD }); claimed(bare);
});

test('a live pid whose recorded port accepts but never answers is refused (a busy owner keeps its lock)', async () => {
  const dir = tmp();
  const silent = net.createServer(() => {});
  await new Promise((resolve) => silent.listen(0, '127.0.0.1', resolve));
  try {
    writeLock(dir, { pid: process.pid, startedAt: OLD }); writeServer(dir, { pid: process.pid, port: silent.address().port });
    let error;
    try { createStore(dir, { exclusive: true }); } catch (e) { error = e; }
    assert.match(error?.message || '', /already open/);
    assert.ok(error.message.includes('delete ' + lockFile(dir)), error.message);
    assert.deepEqual(lockOf(dir), { pid: process.pid, startedAt: OLD }, 'the lock is untouched');
    assert.equal(fs.existsSync(serverFile(dir)), true);
  } finally { silent.close(); }
});

test('a live pid with a fresh lock is refused while its server is still starting', async () => {
  const dir = tmp(); writeLock(dir, { pid: process.pid, startedAt: now() }); refused(dir);
  const mid = tmp(); writeLock(mid, { pid: process.pid, startedAt: new Date(Date.now() - 20000).toISOString() }); refused(mid);
  // A .server.json left by an earlier run points at a closed port: it is still the new owner's startup window.
  const stale = tmp(); writeLock(stale, { pid: process.pid, startedAt: now() }); writeServer(stale, { pid: 999999, port: await closedPort() });
  refused(stale);
  assert.equal(fs.existsSync(serverFile(stale)), true);
});

test('an unreadable lock is judged by its file time', () => {
  for (const content of ['', '{"pid":', { pid: 0 }, { pid: 'x' }]) {
    const dir = tmp(); writeLock(dir, content); backdate(lockFile(dir)); claimed(dir);
  }
  const fresh = tmp(); writeLock(fresh, ''); refused(fresh);
});

test('a running server keeps its lock, and a server for another league does not', async () => {
  const srv = await startServer();
  try {
    refused(srv.dataDir);
    assert.throws(() => createStore(srv.dataDir, { exclusive: true }), (e) => !/delete/.test(e.message));
    const info = JSON.parse(fs.readFileSync(serverFile(srv.dataDir), 'utf8'));
    assert.match(info.startedAt, /^\d{4}-\d{2}-\d{2}T/);
    assert.equal(lockOf(srv.dataDir).pid, info.pid);
    // Past the startup window the health answer alone must keep it: first by pid, then by directory.
    writeLock(srv.dataDir, { pid: info.pid, startedAt: OLD }); refused(srv.dataDir);
    writeLock(srv.dataDir, { pid: process.pid, startedAt: OLD }); refused(srv.dataDir);
    if (process.platform === 'win32') {
      const d = srv.dataDir;
      refused(d[0] === d[0].toUpperCase() ? d[0].toLowerCase() + d.slice(1) : d[0].toUpperCase() + d.slice(1));
    }
    // The same live server recorded in ANOTHER league's .server.json confirms nothing there.
    const other = tmp(); writeLock(other, { pid: process.pid, startedAt: OLD }); writeServer(other, { pid: info.pid, port: info.port });
    claimed(other);
  } finally { await srv.stop(); }
});

test('six servers claiming one stale lock at the same instant: exactly one wins', async () => {
  // The old .server.json on a closed port makes every claimant spend the probe time between judging the lock and
  // replacing it, so the claimants overlap; without it each one is done in about 1 ms and they rarely meet.
  const dir = tmp(); writeLock(dir, { pid: 999999, startedAt: OLD }); writeServer(dir, { pid: 999999, port: await closedPort() });
  const script = "try{require(process.env.STORE).createStore(process.env.DIR,{exclusive:true});console.log('WON');setTimeout(()=>{},1500)}catch(e){console.log('LOST '+e.message)}";
  const outputs = await Promise.all(Array.from({ length: 6 }, () => new Promise((resolve) => {
    let out = '';
    const child = spawn(process.execPath, ['-e', script], { env: { ...process.env, STORE, DIR: dir }, stdio: ['ignore', 'pipe', 'inherit'] });
    child.stdout.on('data', (chunk) => { out += chunk; });
    child.once('close', () => resolve(out.trim()));
  })));
  assert.equal(outputs.filter((o) => o === 'WON').length, 1, outputs.join(' | '));
  for (const o of outputs.filter((o) => o !== 'WON')) assert.match(o, /^LOST .*already open/, o);
});

test('a lock that changes while it is being judged is not overwritten', async () => {
  const dir = tmp();
  const theirs = JSON.stringify({ pid: process.pid, startedAt: now() });
  // The recorded port drops every connection after swapping the lock: another server took it over meanwhile.
  const swap = net.createServer((socket) => { fs.writeFileSync(lockFile(dir), theirs); socket.destroy(); });
  await new Promise((resolve) => swap.listen(0, '127.0.0.1', resolve));
  try {
    writeLock(dir, { pid: 999999, startedAt: OLD }); writeServer(dir, { pid: 999999, port: swap.address().port });
    const script = "try{require(process.env.STORE).createStore(process.env.DIR,{exclusive:true});console.log('WON')}catch(e){console.log('LOST '+e.message)}";
    const out = await new Promise((resolve) => {
      let text = '';
      const child = spawn(process.execPath, ['-e', script], { env: { ...process.env, STORE, DIR: dir }, stdio: ['ignore', 'pipe', 'inherit'] });
      child.stdout.on('data', (chunk) => { text += chunk; });
      child.once('close', () => resolve(text.trim()));
    });
    assert.match(out, /^LOST .*already open/);
    assert.equal(fs.readFileSync(lockFile(dir), 'utf8'), theirs, 'the other server keeps its lock');
    assert.deepEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.claim')), [], 'no claim marker is left');
  } finally { swap.close(); }
});

test('an EPERM pid whose recorded port accepts but never answers is refused', async () => {
  const dir = tmp();
  const silent = net.createServer(() => {});
  await new Promise((resolve) => silent.listen(0, '127.0.0.1', resolve));
  try {
    writeLock(dir, { pid: 4, startedAt: OLD }); writeServer(dir, { pid: 4, port: silent.address().port });
    refused(dir);
    assert.deepEqual(lockOf(dir), { pid: 4, startedAt: OLD }, 'the lock is untouched');
  } finally { silent.close(); }
});

test('a claim marker for the stale lock blocks the takeover', () => {
  const dir = tmp(); writeLock(dir, { pid: 999999, startedAt: OLD });
  const raw = fs.readFileSync(lockFile(dir), 'utf8');
  const hash = require('crypto').createHash('sha256').update(raw + fs.statSync(lockFile(dir)).mtimeMs).digest('hex').slice(0, 12);
  fs.writeFileSync(lockFile(dir) + '.' + hash + '.claim', '1');
  let error;
  try { createStore(dir, { exclusive: true }); } catch (e) { error = e; }
  assert.match(error?.message || '', /already open/);
  assert.ok(error.message.includes('delete ' + lockFile(dir)), error.message);
  assert.deepEqual(lockOf(dir), { pid: 999999, startedAt: OLD }, 'the lock is untouched');
});

test('a server that answers with the lock pid keeps the lock even when it names its directory differently', async () => {
  const dir = tmp();
  const fake = require('http').createServer((req, res) => res.end(JSON.stringify({ pid: process.pid, dataDir: path.join(dir, 'elsewhere') })));
  await new Promise((resolve) => fake.listen(0, '127.0.0.1', resolve));
  try {
    writeLock(dir, { pid: process.pid, startedAt: OLD }); writeServer(dir, { pid: process.pid, port: fake.address().port });
    // The claimant runs in a child: the synchronous probe would block this process, and the fake could not answer.
    const script = "try{require(process.env.STORE).createStore(process.env.DIR,{exclusive:true});console.log('WON')}catch(e){console.log('LOST '+e.message)}";
    const out = await new Promise((resolve) => {
      let text = '';
      const child = spawn(process.execPath, ['-e', script], { env: { ...process.env, STORE, DIR: dir }, stdio: ['ignore', 'pipe', 'inherit'] });
      child.stdout.on('data', (chunk) => { text += chunk; });
      child.once('close', () => resolve(text.trim()));
    });
    assert.match(out, /^LOST .*already open.*port \d+\)\.$/, out);
    assert.deepEqual(lockOf(dir), { pid: process.pid, startedAt: OLD }, 'the lock is untouched');
  } finally { fake.close(); }
});

test('a lock that appears between the look and the first create is not overwritten', () => {
  const dir = tmp();
  const theirs = JSON.stringify({ pid: process.pid, startedAt: now() });
  const read = fs.readFileSync;
  // The first look finds no lock; another server creates one before this one does.
  fs.readFileSync = (file, ...rest) => {
    try { return read(file, ...rest); } catch (e) { if (file === lockFile(dir)) fs.writeFileSync(file, theirs); throw e; }
  };
  try { refused(dir); } finally { fs.readFileSync = read; }
  assert.equal(read(lockFile(dir), 'utf8'), theirs, 'the other server keeps its lock');
});

test('another program that answers on the recorded port does not keep a stale lock', async () => {
  const dir = tmp();
  const other = require('http').createServer((req, res) => res.end('<html>not LFA</html>'));
  await new Promise((resolve) => other.listen(0, '127.0.0.1', resolve));
  try {
    writeLock(dir, { pid: process.pid, startedAt: OLD }); writeServer(dir, { pid: process.pid, port: other.address().port });
    // The claimant runs in a child: the synchronous probe would block this process, and the other program could not answer.
    const script = "try{require(process.env.STORE).createStore(process.env.DIR,{exclusive:true});console.log('WON '+require('fs').readFileSync(require('path').join(process.env.DIR,'.writer.lock'),'utf8'))}catch(e){console.log('LOST '+e.message)}";
    const out = await child(script, { DIR: dir });
    assert.match(out, /^WON \{"pid":\d+,"startedAt":"/, out);
    assert.equal(fs.existsSync(serverFile(dir)), false, 'the stale .server.json is removed');
  } finally { other.close(); }
});

test('at exit a server leaves its lock in place, and never touches a lock another server has taken over', async () => {
  const own = tmp();
  const pid = Number(await child("require(process.env.STORE).createStore(process.env.DIR,{exclusive:true});console.log(process.pid)", { DIR: own }));
  assert.equal(lockOf(own).pid, pid, 'the lock is still there and names the server that exited');
  claimed(own);   // a dead pid is taken over at once, although the lock is seconds old
  const taken = tmp();
  const theirs = JSON.stringify({ pid: process.pid, startedAt: now() });
  await child("require(process.env.STORE).createStore(process.env.DIR,{exclusive:true});require('fs').writeFileSync(require('path').join(process.env.DIR,'.writer.lock'),process.env.THEIRS)", { DIR: taken, THEIRS: theirs });
  assert.equal(fs.readFileSync(lockFile(taken), 'utf8'), theirs, 'the new owner keeps its lock');
});

test('a running server keeps its league when the lock file was deleted', async () => {
  const srv = await startServer();
  try {
    fs.rmSync(lockFile(srv.dataDir));
    let error;
    try { createStore(srv.dataDir, { exclusive: true }); } catch (e) { error = e; }
    assert.match(error?.message || '', /already open/);
    assert.ok(!/delete/.test(error.message), error.message);
    assert.equal(fs.existsSync(lockFile(srv.dataDir)), false, 'the claimant created no lock');
  } finally { await srv.stop(); }
});

test('without a lock, a recorded port that accepts but never answers refuses and names .server.json', async () => {
  const dir = tmp();
  const silent = net.createServer(() => {});
  await new Promise((resolve) => silent.listen(0, '127.0.0.1', resolve));
  try {
    writeServer(dir, { pid: 999999, port: silent.address().port });
    let error;
    try { createStore(dir, { exclusive: true }); } catch (e) { error = e; }
    assert.match(error?.message || '', /already open/);
    assert.ok(error.message.includes('delete ' + serverFile(dir)), error.message);
    assert.equal(fs.existsSync(lockFile(dir)), false, 'no lock is created');
    assert.equal(fs.existsSync(serverFile(dir)), true);
  } finally { silent.close(); }
});

test('a fresh create removes the .server.json of the previous owner', async () => {
  const dir = tmp(); writeServer(dir, { pid: 999999, port: await closedPort() });
  claimed(dir);
  assert.equal(fs.existsSync(serverFile(dir)), false, 'the old .server.json is removed');
});

test('a lock dated in the future is judged by its owner, not as starting', () => {
  const dir = tmp(); writeLock(dir, { pid: process.pid, startedAt: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
  claimed(dir);
});

test('the probe asks the recorded port itself, not a proxy named in the environment', async () => {
  const dir = tmp();
  let asked = 0;
  const proxy = require('http').createServer((req, res) => { asked++; res.writeHead(502); res.end('<html>Bad gateway</html>'); });
  const live = require('http').createServer((req, res) => res.end(JSON.stringify({ pid: process.pid, dataDir: dir })));
  await Promise.all([proxy, live].map((server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))));
  try {
    writeLock(dir, { pid: process.pid, startedAt: OLD }); writeServer(dir, { pid: process.pid, port: live.address().port });
    const script = "try{require(process.env.STORE).createStore(process.env.DIR,{exclusive:true});console.log('WON')}catch(e){console.log('LOST '+e.message)}";
    const out = await child(script, { DIR: dir, NODE_USE_ENV_PROXY: '1', HTTP_PROXY: 'http://127.0.0.1:' + proxy.address().port });
    assert.match(out, /^LOST .*already open.*port \d+\)\.$/, out);
    assert.equal(asked, 0, 'the proxy was not asked');
    assert.deepEqual(lockOf(dir), { pid: process.pid, startedAt: OLD }, 'the lock is untouched');
  } finally { proxy.close(); live.close(); }
});

test('samePath ignores case and slash direction on Windows only', () => {
  assert.equal(samePath(os.tmpdir(), os.tmpdir() + path.sep), true);
  assert.equal(samePath(os.tmpdir(), path.join(os.tmpdir(), 'x')), false);
  if (process.platform === 'win32') assert.equal(samePath('C:\\Leagues\\Data', 'c:/leagues/data'), true);
  else assert.equal(samePath('/Leagues/Data', '/leagues/data'), false);
});

test('only the two deliberate sweeps read the live league', () => {
  const LIVE = /\.\.\/data\b|'\.\.',\s*'data'|ROOT,\s*'data'/;
  const offenders = fs.readdirSync(__dirname).filter((f) => f.endsWith('.test.js'))
    .filter((f) => LIVE.test(fs.readFileSync(path.join(__dirname, f), 'utf8')));
  assert.deepEqual(offenders, ['rules.test.js', 'stills.test.js']);
});
