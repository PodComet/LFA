const fs = require('fs');
const path = require('path');
const { randomUUID, createHash } = require('crypto');
const { writeJSON } = require('./persistence');
function createJobs({ dataDir, execute }) {
  const file = path.join(dataDir, 'jobs.json'),
    active = new Map();
  const jobs = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
  const receipt = (id) => path.join(dataDir, 'receipts', id + '.json');
  for (const job of jobs)
    if (['running', 'queued', 'cancelling'].includes(job.status)) {
      job.status = fs.existsSync(receipt(job.id)) ? 'completed' : 'interrupted';
      job.message =
        job.status === 'completed'
          ? 'Saved before restart'
          : 'Server restarted. Review before retrying; external requests are never retried automatically.';
    }
  const save = () => writeJSON(file, jobs);
  save();
  const publicJob = (j) => ({
    ...j,
    body: undefined,
    seconds: j.startedAt
      ? Math.round(((j.finishedAt ? Date.parse(j.finishedAt) : Date.now()) - Date.parse(j.startedAt)) / 1000)
      : 0,
  });
  function pump() {
    for (const lane of ['match', 'media', 'report']) {
      if ([...active.values()].some((a) => a.lane === lane)) continue;
      const job = jobs.find((j) => j.status === 'queued' && j.lane === lane);
      if (!job) continue;
      const controller = new AbortController();
      active.set(job.id, { lane, controller });
      job.status = 'running';
      job.startedAt = new Date().toISOString();
      job.message = 'Working';
      save();
      require('./store')
        .detached(() => execute(job, controller.signal))
        .then(() => {
          job.status = 'completed';
          job.message = 'Saved successfully';
        })
        .catch((error) => {
          job.status = controller.signal.aborted ? 'cancelled' : 'failed';
          job.message = error.message;
        })
        .finally(() => {
          job.finishedAt = new Date().toISOString();
          active.delete(job.id);
          save();
          pump();
        });
    }
  }
  function enqueue(endpoint, body, season, nonce) {
    if (
      !/^\/api\/(?:simulate\/\d+\/\d+|simulate-playoff\/(?:qf|sf|final)(?:\/\d+)?|highlights\/\d+\/\d+|portrait|portrait-candidate|generate-report\/\d+)$/.test(
        endpoint
      )
    )
      throw new Error('Unsupported background operation');
    const key = createHash('sha256').update(JSON.stringify({ endpoint, body, season, nonce })).digest('hex');
    const prior = jobs.find(
      (j) =>
        j.key === key &&
        (['queued', 'running', 'cancelling'].includes(j.status) || (nonce && j.status === 'completed'))
    );
    if (prior) return publicJob(prior);
    const job = {
      id: randomUUID(),
      key,
      endpoint,
      body,
      season,
      lane: /simulate/.test(endpoint) ? 'match' : /generate-report/.test(endpoint) ? 'report' : 'media',
      status: 'queued',
      message: 'Waiting',
      createdAt: new Date().toISOString(),
    };
    jobs.push(job);
    save();
    setImmediate(pump);
    return publicJob(job);
  }
  function get(id) {
    const job = jobs.find((j) => j.id === id);
    if (!job) return null;
    return {
      ...publicJob(job),
      ...(job.status === 'completed' && fs.existsSync(receipt(id))
        ? { result: JSON.parse(fs.readFileSync(receipt(id), 'utf8')) }
        : {}),
    };
  }
  function cancel(id) {
    const job = jobs.find((j) => j.id === id);
    if (!job) throw new Error('Job not found');
    if (job.status === 'queued') {
      job.status = 'cancelled';
      job.message = 'Cancelled before starting';
    }
    if (job.status === 'running') {
      job.status = 'cancelling';
      job.message = 'Stopping worker';
      active.get(id)?.controller.abort(new Error('Cancelled by user'));
    }
    save();
    return publicJob(job);
  }
  function retry(id, season) {
    const job = jobs.find((j) => j.id === id);
    if (!job || !['failed', 'cancelled', 'interrupted'].includes(job.status))
      throw new Error('Only failed, cancelled or interrupted jobs can be retried');
    if (job.season !== season) throw new Error('This job belongs to an earlier season');
    return enqueue(job.endpoint, job.body, season, randomUUID());
  }
  return {
    enqueue,
    get,
    cancel,
    retry,
    list: () => jobs.slice(-100).reverse().map(publicJob),
    hasActive: () => active.size > 0 || jobs.some((j) => j.status === 'queued'),
  };
}
module.exports = { createJobs };
