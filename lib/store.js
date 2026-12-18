// Recoverable multi-file transactions. The durable journal is the commit point.
// A restart finishes committed writes; incomplete computations never touch live data.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const { writeJSON } = require('./persistence');
const { probeOwner } = require('./owner-probe');
const context = new AsyncLocalStorage();
const digest = (value) =>
  crypto
    .createHash('sha256')
    .update(value ?? '<missing>')
    .digest('hex');
// A server writes .server.json 72 to 284 ms after taking the lock (measured). An exclusive owner that needed longer
// than this window to listen would lose its lock to the next start.
const STARTUP_WINDOW_MS = 30000;
function pidState(pid) {
  try {
    process.kill(pid, 0);
    return 'alive';
  } catch (e) {
    return e.code === 'ESRCH' ? 'dead' : 'unknown'; // EPERM: a process we may not signal, ours or not
  }
}
function busy(detail, lock) {
  const hint = lock ? ' If no LFA server is running, delete ' + lock + ' and start again.' : '';
  return new Error('This league is already open in another server (' + detail + ').' + hint);
}
function readOrNull(file) {
  try {
    return fs.readFileSync(file, 'utf8');
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    return null;
  }
}
function claimWriterLock(root) {
  const lock = path.join(root, '.writer.lock');
  let raw;
  let fileTime = 0;
  try {
    raw = fs.readFileSync(lock, 'utf8');
    fileTime = fs.statSync(lock).mtimeMs;
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
    raw = null; // no lock, or it vanished while we looked: go on to the exclusive create
  }
  let owner = null;
  try {
    owner = JSON.parse(raw); // no lock (null) parses to null: no owner
  } catch {
    /* A truncated lock is judged by its file time below. */
  }
  const pid = Number.isInteger(owner?.pid) && owner.pid > 0 ? owner.pid : null;
  const probe = probeOwner(root, { ownerPid: pid });
  // 1. A server that answers for this league always keeps it, even when its lock file is missing.
  if (probe.status === 'confirmed') throw busy('process ' + probe.pid + ', port ' + probe.port);
  if (raw !== null) {
    const since = Date.parse(owner?.startedAt) || fileTime;
    const fresh = Math.abs(Date.now() - since) < STARTUP_WINDOW_MS; // a lock dated in the future is not "starting"
    const state = pid === null ? 'unknown' : pidState(pid);
    if (state !== 'dead') {
      // 2. An owner that may exist and took the lock moments ago is still starting.
      if (fresh) throw busy('process ' + (pid ?? 'unknown') + ', still starting', lock);
      // 3. An owner that may exist and whose port accepts connections is busy, not gone. This holds for a pid we
      //    may not signal too (EPERM): a server started as administrator looks like that to a normal process.
      if (probe.status === 'timeout') throw busy('process ' + (pid ?? 'unknown') + ', not answering', lock);
    }
    // 4. Stale. Only one claimant can create the claim marker of this stale lock, and no code path ever removes a
    //    lock (not even at exit), so a later claimant finds either the marker or a lock that is no longer the one
    //    it judged. A lock can only go missing when a person deletes it.
    const claim = lock + '.' + digest(raw + fileTime).slice(0, 12) + '.claim';
    try {
      fs.writeFileSync(claim, String(process.pid), { flag: 'wx' });
    } catch {
      // Any failure counts as "someone else holds it". On Windows a marker that another claimant is removing at
      // this instant fails with EPERM, not EEXIST, so the code is deliberately not inspected.
      throw busy('another server is starting', lock);
    }
    try {
      // Under the marker the lock must still be the one that was judged; then it is replaced in place.
      if (readOrNull(lock) !== raw) throw busy('another server is starting', lock);
      fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
      fs.rmSync(path.join(root, '.server.json'), { force: true });
    } finally {
      fs.rmSync(claim, { force: true, recursive: true, maxRetries: 4 }); // maxRetries only applies with recursive
    }
    return lock;
  }
  // 3 without a lock: a recorded port that accepts but does not answer is a busy server whose lock was deleted.
  if (probe.status === 'timeout') {
    throw busy('port ' + probe.port + ', not answering', path.join(root, '.server.json'));
  }
  try {
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }), {
      flag: 'wx',
    });
  } catch (e) {
    if (e.code === 'EEXIST') throw busy('another server is starting', lock);
    throw e;
  }
  fs.rmSync(path.join(root, '.server.json'), { force: true }); // left by the previous owner, as in the takeover
  return lock;
}
function createStore(root, options = {}) {
  root = path.resolve(root);
  // The lock is never removed by this program, not at exit either: a lock whose owner is gone is taken over by the
  // next start, and an exit handler that unlinks can interleave with a takeover so that two servers hold the lock.
  if (options.exclusive) claimWriterLock(root);
  let failedCommit = false;
  const journal = path.join(root, '.transaction.json');
  const revisionFile = path.join(root, '.revision.json');
  function target(name) {
    const file = path.resolve(root, name),
      rel = path.relative(root, file);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Invalid data path');
    return file;
  }
  function raw(name) {
    try {
      return fs.readFileSync(target(name), 'utf8');
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw e;
    }
  }
  function apply(tx) {
    for (const [i, [name, value]] of tx.writes.entries()) {
      if (value === null) fs.rmSync(target(name), { force: true });
      else writeJSON(target(name), value);
      options.afterWrite?.(i);
    }
    writeJSON(revisionFile, { revision: tx.revision });
    fs.unlinkSync(journal);
  }
  if (fs.existsSync(journal)) apply(JSON.parse(fs.readFileSync(journal, 'utf8')));
  const revision = () => Number(JSON.parse(raw('.revision.json') || '{"revision":0}').revision);
  function read(name) {
    if (failedCommit) {
      const e = new Error('A save was interrupted. Restart the server to recover the committed transaction.');
      e.status = 503;
      throw e;
    }
    const tx = context.getStore();
    if (tx?.store === api) {
      if (tx.writes.has(name)) return structuredClone(tx.writes.get(name));
      if (!tx.reads.has(name)) tx.reads.set(name, raw(name));
      const value = tx.reads.get(name);
      if (value === null) {
        const e = new Error('Missing data: ' + name);
        e.code = 'ENOENT';
        throw e;
      }
      return JSON.parse(value);
    }
    return JSON.parse(fs.readFileSync(target(name), 'utf8'));
  }
  function write(name, value) {
    const tx = context.getStore();
    if (tx?.store !== api) throw new Error('Data writes require a transaction');
    target(name);
    if (!tx.reads.has(name)) tx.reads.set(name, raw(name));
    tx.writes.set(name, structuredClone(value));
  }
  async function transaction(fn, { signal, checkpoint } = {}) {
    if (context.getStore()?.store === api) return fn();
    const tx = { store: api, reads: new Map(), writes: new Map(), signal, version: revision() };
    return context.run(tx, async () => {
      const snapshot = checkpoint ? capture(checkpoint) : null;
      const result = await fn();
      signal?.throwIfAborted();
      if (!tx.writes.size) return result;
      if ([...tx.reads].some(([name, value]) => digest(raw(name)) !== digest(value))) {
        const e = new Error('League changed while this job was running. Review and retry the job.');
        e.status = 409;
        throw e;
      }
      if (snapshot) tx.writes.set('checkpoints/' + snapshot.id + '.json', snapshot);
      const committed = { revision: revision() + 1, writes: [...tx.writes] };
      writeJSON(journal, committed);
      try {
        apply(committed);
      } catch (e) {
        failedCommit = true;
        throw e;
      } // synchronous: readers never observe a partial commit
      return result;
    });
  }
  function capture(label) {
    const files = {};
    function visit(dir) {
      for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        const name = path.join(dir, entry.name);
        if (entry.isDirectory() && ['reports', 'seasons'].includes(entry.name)) visit(name);
        else if (entry.isDirectory() && dir.startsWith('reports')) visit(name);
        else if (
          entry.isFile() &&
          entry.name.endsWith('.json') &&
          !entry.name.startsWith('.') &&
          entry.name !== 'jobs.json'
        )
          files[name] = read(name);
      }
    }
    visit('');
    return { id: crypto.randomUUID(), label, createdAt: new Date().toISOString(), files };
  }
  function checkpoints() {
    const dir = path.join(root, 'checkpoints');
    return fs.existsSync(dir)
      ? fs
          .readdirSync(dir)
          .filter((n) => n.endsWith('.json'))
          .map((n) => {
            const { id, label, createdAt } = JSON.parse(fs.readFileSync(path.join(dir, n), 'utf8'));
            return { id, label, createdAt };
          })
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : [];
  }
  function restore(id) {
    if (!checkpoints().some((c) => c.id === id)) throw new Error('Checkpoint not found');
    const saved = read('checkpoints/' + id + '.json');
    for (const name of Object.keys(capture('current').files)) if (!(name in saved.files)) write(name, null);
    for (const [name, value] of Object.entries(saved.files)) write(name, value);
    return { success: true, label: saved.label };
  }
  const api = {
    read,
    write,
    remove: (name) => write(name, null),
    transaction,
    revision,
    checkpoints,
    restore,
    capture,
  };
  return api;
}
module.exports = {
  createStore,
  detached: (fn) => context.exit(fn),
  currentSignal: () => context.getStore()?.signal,
};
