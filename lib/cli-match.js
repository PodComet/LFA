// CLI and browser mutations use the same server, transaction rules and identities.
const fs = require('fs'),
  path = require('path');
const { spawn } = require('child_process');
async function withServer(fn) {
  const root = path.join(__dirname, '..'),
    dataDir = process.env.LFA_DATA_DIR || path.join(root, 'data');
  let base, child;
  const infoFile = path.join(dataDir, '.server.json');
  if (fs.existsSync(infoFile)) {
    const info = JSON.parse(fs.readFileSync(infoFile, 'utf8'));
    try {
      const response = await fetch('http://127.0.0.1:' + info.port + '/api/health', {
          signal: AbortSignal.timeout(1000),
        }),
        health = await response.json();
      if (health.dataDir === dataDir) base = 'http://127.0.0.1:' + info.port;
    } catch {
      /* Start our own server if no live owner remains. */
    }
  }
  if (!base) {
    child = spawn(process.execPath, [path.join(root, 'serve-cards.js')], {
      cwd: root,
      env: { ...process.env, LFA_PORT: '0' },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server did not start')), 15000);
      child.once('error', reject);
      child.once('exit', (code) => {
        clearTimeout(timer);
        reject(new Error('Server exited ' + code));
      });
      child.stdout.on('data', (chunk) => {
        const m = String(chunk).match(/server: http:\/\/localhost:(\d+)/);
        if (m) {
          base = 'http://127.0.0.1:' + m[1];
          clearTimeout(timer);
          resolve();
        }
      });
    });
  }
  const api = async (url, body) => {
    const response = await fetch(
        base + url,
        body === undefined
          ? {}
          : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      ),
      data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Request failed');
    return data;
  };
  try {
    return await fn(api);
  } finally {
    if (child) {
      const exited = new Promise((r) => child.once('exit', r));
      child.kill();
      await exited;
    }
  }
}
async function run(args) {
  return withServer(async (api) => {
    const schedule = await api('/api/schedule'),
      league = await api('/api/league');
    const names = args.length ? args.slice(0, 2).map((i) => league.teams[Number(i)]?.name) : null;
    if (names && (names.length !== 2 || names.some((n) => !n) || names[0] === names[1]))
      throw new Error('Choose two different valid club indices');
    const fixture = schedule.matchdays
      .flatMap((md) => md.matches.map((m, i) => ({ m, i, md: md.number })))
      .find(
        ({ m }) => m.status !== 'completed' && (!names || (names.includes(m.home) && names.includes(m.away)))
      );
    if (!fixture)
      throw new Error(
        'No pending scheduled fixture for those clubs. Use --exhibition for an unsaved friendly.'
      );
    console.log(fixture.m.home + ' vs ' + fixture.m.away + ' · matchday ' + fixture.md);
    const job = await api('/api/jobs', { endpoint: `/api/simulate/${fixture.md}/${fixture.i}`, body: {} });
    for (;;) {
      await new Promise((r) => setTimeout(r, 500));
      const state = await api('/api/jobs/' + job.id);
      if (state.status === 'completed') {
        const m = state.result.match;
        console.log(m.home + ' ' + m.score.join('–') + ' ' + m.away + ' · saved (' + m.method + ')');
        return m;
      }
      if (['failed', 'interrupted', 'cancelled'].includes(state.status)) throw new Error(state.message);
    }
  });
}
async function edit(args) {
  return withServer(async (api) => {
    const league = await api('/api/league'),
      kind = args[1],
      field = args[3],
      value = args.slice(4).join(' ');
    let team, person;
    if (['team', 'coach'].includes(kind)) {
      team = league.teams[Number(args[2])];
      person = kind === 'coach' ? team?.coach : team;
    } else {
      const found = league.teams.flatMap((t) =>
        t.players.filter((p) => p.name === args[2] || p.id === args[2]).map((p) => ({ team: t, person: p }))
      );
      if (found.length !== 1) throw new Error('Use a unique player name or permanent player ID');
      ({ team, person } = found[0]);
    }
    if (!person || !team) throw new Error('Club or person not found');
    if (kind === 'skill') {
      await api('/api/skill-shop/update', {
        playerName: person.name,
        teamName: team.name,
        skills: { [field]: value },
      });
    } else {
      const allowed =
        {
          team: ['name', 'rating', 'colors.primary', 'colors.secondary'],
          coach: ['name', 'rating', 'style'],
          player: ['name', 'position', 'rating'],
        }[kind] || [];
      if (!allowed.includes(field)) throw new Error('Unsupported field');
      team.originalName = team.name;
      if (field.startsWith('colors.')) person.colors[field.split('.')[1]] = value;
      else person[field] = value;
      await api('/api/season-editor/save', { teams: [team] });
    }
    console.log('Saved with a recovery checkpoint.');
  });
}
module.exports = { run, edit, withServer };
