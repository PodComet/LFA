// Recoverable multi-file transactions. The durable journal is the commit point.
// A restart finishes committed writes; incomplete computations never touch live data.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const { writeJSON } = require('./persistence');
const context = new AsyncLocalStorage();
const digest = (value) =>
  crypto
    .createHash('sha256')
    .update(value ?? '<missing>')
    .digest('hex');
function createStore(root, options = {}) {
  root = path.resolve(root);
  if (options.exclusive) {
    const lock = path.join(root, '.writer.lock');
    if (fs.existsSync(lock)) {
      const owner = JSON.parse(fs.readFileSync(lock, 'utf8'));
      let alive = true;
      try {
        process.kill(owner.pid, 0);
      } catch (e) {
        alive = e.code !== 'ESRCH';
      }
      if (alive) throw new Error('This league is already open in another server (process ' + owner.pid + ')');
      fs.unlinkSync(lock);
    }
    fs.writeFileSync(lock, JSON.stringify({ pid: process.pid }), { flag: 'wx' });
    process.once('exit', () => {
      try {
        if (JSON.parse(fs.readFileSync(lock, 'utf8')).pid === process.pid) fs.unlinkSync(lock);
      } catch {
        /* Removed already. */
      }
    });
  }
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
