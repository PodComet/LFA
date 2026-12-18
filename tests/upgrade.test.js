const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path'),
  os = require('os');
const { spawnSync } = require('child_process');
const { createStore } = require('../lib/store');
const { writeJSON } = require('../lib/persistence');
const { startServer } = require('./helpers/server');
const gameplay = require('../lib/gameplay');
const { performSubstitutions, prepareTeam } = require('../simulate');
const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const post = async (srv, url, body = {}) => {
  const r = await fetch(srv.baseUrl + url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: r.status, body: await r.json() };
};
const get = async (srv, url) => (await fetch(srv.baseUrl + url)).json();
async function okay(srv, url, body) {
  const r = await post(srv, url, body);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
}
async function jobDone(srv, id) {
  for (let i = 0; i < 150; i++) {
    const j = await get(srv, '/api/jobs/' + id);
    if (!['queued', 'running', 'cancelling'].includes(j.status)) return j;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error('Job did not complete');
}

test('recovery journal completes every committed file after termination at each write', () => {
  for (let stop = 0; stop < 3; stop++) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-crash-'));
    try {
      for (const f of ['league.json', 'schedule.json', 'history.json'])
        writeJSON(path.join(dir, f), { version: 1 });
      const code = `const {createStore}=require(${JSON.stringify(path.resolve(__dirname, '../lib/store'))});const s=createStore(${JSON.stringify(dir)},{afterWrite:i=>{if(i===${stop})process.exit(91)}});s.transaction(()=>{for(const n of ['league.json','schedule.json','history.json'])s.write(n,{version:2})});`;
      const result = spawnSync(process.execPath, ['-e', code], { windowsHide: true });
      assert.equal(result.status, 91);
      const store = createStore(dir);
      for (const f of ['league.json', 'schedule.json', 'history.json'])
        assert.equal(store.read(f).version, 2);
      assert.ok(!fs.existsSync(path.join(dir, '.transaction.json')));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});
test('failed computations roll back; concurrent stale writes are rejected', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-conflict-'));
  try {
    writeJSON(path.join(dir, 'league.json'), { v: 1 });
    const s = createStore(dir);
    await assert.rejects(
      s.transaction(() => {
        s.write('league.json', { v: 9 });
        throw new Error('failure');
      })
    );
    assert.equal(s.read('league.json').v, 1);
    let resume, started;
    const ready = new Promise((r) => (started = r));
    const slow = s.transaction(async () => {
      s.read('league.json');
      started();
      await new Promise((r) => (resume = r));
      s.write('league.json', { v: 3 });
    });
    await ready;
    await s.transaction(() => s.write('league.json', { v: 2 }));
    resume();
    await assert.rejects(slow, /League changed/);
    assert.equal(s.read('league.json').v, 2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('identities survive renamed results and two transfers without merging duplicate names', async () => {
  const srv = await startServer();
  try {
    const schedule = await get(srv, '/api/schedule'),
      fixture = schedule.matchdays[0].matches[0];
    await okay(srv, '/api/simulate/' + schedule.matchdays[0].number + '/0');
    const league = await get(srv, '/api/league'),
      team = league.teams.find((t) => t.name === fixture.home),
      player = team.players[0];
    const before = await get(srv, '/api/career?id=' + player.id);
    assert.ok(before.appearances > 0);
    const other = league.teams.find((t) => t !== team),
      original = team.name;
    team.originalName = team.name;
    team.name += ' Renamed';
    player.name = other.players[0].name;
    await okay(srv, '/api/season-editor/save', { teams: [team] });
    const updated = await get(srv, '/api/schedule');
    assert.equal(updated.matchdays[0].matches[0].home, team.name);
    assert.equal(updated.matchdays[0].matches[0].homeId, team.id);
    assert.ok(
      updated.matchdays[0].matches[0].playerStats.home.some(
        (p) => p.id === player.id && p.name === player.name
      )
    );
    const targets = league.teams
      .filter((t) => t !== team && !t.players.some((p) => p.name === player.name))
      .slice(0, 2);
    await okay(srv, '/api/transfer-player', {
      playerName: player.name,
      fromTeam: team.name,
      toTeam: targets[0].name,
    });
    await okay(srv, '/api/transfer-player', {
      playerName: player.name,
      fromTeam: targets[0].name,
      toTeam: targets[1].name,
    });
    const after = await get(srv, '/api/career?id=' + player.id);
    assert.equal(after.appearances, before.appearances);
    assert.equal(after.goals, before.goals);
    assert.equal(after.transfers.length, 2);
    assert.equal(after.transfers[0].fromId, team.id);
    assert.ok(!JSON.stringify(after.seasons).includes('"team":"' + original + '"'));
    assert.notEqual((await get(srv, '/api/career?id=' + other.players[0].id)).transfers.length, 2);
    const archive = await get(srv, '/api/archive');
    assert.equal(archive.seasons.length, 13);
  } finally {
    await srv.stop();
  }
});

test('durable jobs deduplicate requests, publish once, and cancel an engine worker without a result', async () => {
  const srv = await startServer();
  try {
    const payload = { endpoint: '/api/simulate/1/0', body: { method: 'model' }, nonce: 'same-click' };
    const [a, b] = await Promise.all([post(srv, '/api/jobs', payload), post(srv, '/api/jobs', payload)]);
    assert.equal(a.status, 202);
    assert.equal(a.body.id, b.body.id);
    const result = await jobDone(srv, a.body.id);
    assert.equal(result.status, 'completed', result.message);
    assert.ok(result.result.match.score);
    const h = await get(srv, '/api/history');
    assert.equal(h.seasons.find((s) => s.number === h.currentSeason).matchResults.length, 1);
    const j = await post(srv, '/api/jobs', { endpoint: '/api/simulate/1/1', body: { method: 'engine' } });
    assert.equal(j.status, 202);
    await okay(srv, '/api/jobs/' + j.body.id + '/cancel');
    assert.equal((await jobDone(srv, j.body.id)).status, 'cancelled');
    assert.equal((await get(srv, '/api/schedule')).matchdays[0].matches[1].status, 'pending');
    const retry = await post(srv, '/api/jobs/' + j.body.id + '/retry');
    assert.equal(retry.status, 202);
    await okay(srv, '/api/jobs/' + retry.body.id + '/cancel');
    await jobDone(srv, retry.body.id);
  } finally {
    await srv.stop();
  }
});

test('job recovery marks committed receipts complete and uncertain work interrupted', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-jobs-'));
  try {
    writeJSON(path.join(dir, 'jobs.json'), [
      { id: 'done', status: 'running', endpoint: '/api/portrait' },
      { id: 'unknown', status: 'running', endpoint: '/api/portrait' },
    ]);
    writeJSON(path.join(dir, 'receipts/done.json'), { success: true });
    const jobs = require('../lib/jobs').createJobs({
      dataDir: dir,
      execute: () => assert.fail('Must not automatically repeat an uncertain job'),
    });
    assert.equal(jobs.get('done').status, 'completed');
    assert.equal(jobs.get('unknown').status, 'interrupted');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

for (const size of [4, 7, 10, 15])
  test(`full ${size}-club season, awards, development, rollover and restore`, async () => {
    const srv = await startServer();
    try {
      const league = read(srv.dataDir, 'league.json');
      league.teams = league.teams.slice(0, size);
      for (const team of league.teams) {
        gameplay.youthIntake(team, 15);
        team.players.forEach((p, i) => (p.captain = i === 0));
        team.captain = team.players[0].name;
      }
      writeJSON(path.join(srv.dataDir, 'league.json'), league);
      const schedule = { season: 15, matchdays: gameplay.roundRobin(league.teams.map((t) => t.name)) };
      writeJSON(path.join(srv.dataDir, 'schedule.json'), schedule);
      const history = read(srv.dataDir, 'history.json');
      history.currentSeason = 15;
      history.seasons = history.seasons.filter((s) => s.number < 15);
      history.seasons.push({
        number: 15,
        standings: [],
        matchResults: [],
        playerSeasonStats: [],
        coachSeasonStats: [],
      });
      writeJSON(path.join(srv.dataDir, 'history.json'), history);
      const checkpoint = await okay(srv, '/api/checkpoints', { label: 'Season test start' });
      assert.equal((await post(srv, '/api/calculate-awards')).status, 400);
      for (const md of schedule.matchdays)
        for (let i = 0; i < md.matches.length; i++)
          await okay(srv, `/api/simulate/${md.number}/${i}`, { method: 'model' });
      assert.equal((await get(srv, '/api/schedule')).lifecycle.phase, 'qualifying');
      await okay(srv, '/api/init-playoffs');
      let po = (await get(srv, '/api/schedule')).playoffs;
      for (let i = 0; i < po.quarterFinals.length; i++)
        for (let game = 0; game < 3; game++) {
          po = (await get(srv, '/api/schedule')).playoffs;
          if (po.quarterFinals[i].winner) break;
          await okay(srv, '/api/simulate-playoff/qf/' + i);
        }
      for (let i = 0; i < po.semiFinals.length; i++) await okay(srv, '/api/simulate-playoff/sf/' + i);
      await okay(srv, '/api/simulate-playoff/final/0');
      const awards = await okay(srv, '/api/calculate-awards');
      assert.ok(awards.awards.mvp);
      assert.ok(awards.awards.goalkeeperOfSeason);
      let current = (await get(srv, '/api/history')).seasons.find((s) => s.number === 15);
      assert.ok(current.championRoster.every((p) => p.id));
      assert.equal((await post(srv, '/api/start-new-season')).status, 400, 'development is required');
      const before = (await get(srv, '/api/league')).teams[0].players[0];
      await okay(srv, '/api/develop-season');
      assert.equal((await post(srv, '/api/develop-season')).status, 400);
      assert.equal((await get(srv, '/api/league')).teams[0].players[0].age, before.age + 1);
      await okay(srv, '/api/start-new-season', { teams: league.teams.map((t) => t.name) });
      assert.equal((await get(srv, '/api/schedule')).season, 16);
      await okay(srv, '/api/checkpoints/restore', { id: checkpoint.id });
      assert.deepEqual(read(srv.dataDir, 'league.json'), league);
      assert.equal((await get(srv, '/api/schedule')).season, 15);
      assert.ok(
        !fs.existsSync(path.join(srv.dataDir, 'seasons/15.schedule.json')),
        'restore removes later archive'
      );
    } finally {
      await srv.stop();
    }
  });

test('goalkeeper substitution requires a goalkeeper; captain and fitness follow replacements', () => {
  const team = read(path.join(__dirname, 'fixtures/runtime'), 'league.json').teams[0],
    prep = prepareTeam(team),
    players = prep.engineTeam.players;
  players[0].fitness = 0;
  players[0].hasBall = false;
  players[0].originPOS = [200, 0];
  players[0].teamID = 1;
  const outfield = structuredClone(players.find((p) => p.position !== 'GK'));
  outfield.name = 'Replacement';
  outfield.fitness = 76;
  assert.equal(
    performSubstitutions([players[0]], { made: 0, max: 2, subs: [outfield], log: [] }, team.name, '0-0', []),
    0
  );
  const original = players.find((p) => p.position !== 'GK');
  original.fitness = 0;
  original.hasBall = false;
  original.originPOS = [200, 60];
  original.captain = true;
  original.teamID = 1;
  const lineup = [original];
  assert.equal(
    performSubstitutions(lineup, { made: 0, max: 2, subs: [outfield], log: [] }, team.name, '0-0', [
      { ...original },
    ]),
    1
  );
  assert.equal(lineup[0].captain, true);
  assert.equal(lineup[0].fitness, 76);
});

test('corrections reopen dependent playoffs and awards, invalidate narrative, and can be undone', async () => {
  const srv = await startServer();
  try {
    const result = await okay(srv, '/api/simulate/1/0', { method: 'model' }),
      match = result.match;
    await okay(srv, '/api/generate-report/1', { engine: 'local' });
    const schedule = read(srv.dataDir, 'schedule.json');
    schedule.playoffs = { champion: match.home };
    schedule.awards = { mvp: { name: match.playerStats.home[0].name } };
    writeJSON(path.join(srv.dataDir, 'schedule.json'), schedule);
    const history = read(srv.dataDir, 'history.json'),
      season = history.seasons.find((s) => s.number === schedule.season);
    season.champion = match.home;
    season.awards = schedule.awards;
    writeJSON(path.join(srv.dataDir, 'history.json'), history);
    const edit = Object.fromEntries(
      ['home', 'away'].map((side, index) => [
        side,
        match.playerStats[side].map((p, i) => ({ name: p.name, goals: i ? 0 : index ? 1 : 5, assists: 0 })),
      ])
    );
    assert.equal((await post(srv, '/api/edit-match-stats/1/0', edit)).status, 409);
    await okay(srv, '/api/edit-match-stats/1/0', { ...edit, reopen: true });
    assert.equal((await get(srv, '/api/schedule')).playoffs, undefined);
    assert.equal((await get(srv, '/api/history')).seasons.find((s) => s.number === 15).champion, undefined);
    assert.equal((await fetch(srv.baseUrl + '/api/report/1')).status, 404);
    const narrative = read(srv.dataDir, 'narrative.json');
    assert.ok(
      Object.values(narrative.personas).every((p) => p.quotes.every((q) => q.season !== 15 || q.md < 1))
    );
    const cp = (await get(srv, '/api/checkpoints')).checkpoints.find((c) =>
      c.label.includes('edit-match-stats')
    );
    await okay(srv, '/api/checkpoints/restore', { id: cp.id });
    assert.deepEqual((await get(srv, '/api/schedule')).matchdays[0].matches[0].score, match.score);
    assert.equal((await fetch(srv.baseUrl + '/api/report/1')).status, 200);
  } finally {
    await srv.stop();
  }
});
test('retirement and recall retain player and coach identities and portraits', async () => {
  const srv = await startServer();
  try {
    const league = await get(srv, '/api/league'),
      team = league.teams[0],
      player = team.players[1],
      coach = team.coach;
    await okay(srv, '/api/trade-player-away', {
      playerName: player.name,
      fromTeam: team.name,
      status: 'abroad',
    });
    await okay(srv, '/api/recall-player', { playerName: player.name, toTeam: team.name });
    await okay(srv, '/api/trade-coach-away', { teamName: team.name, status: 'abroad' });
    await okay(srv, '/api/recall-coach', { coachName: coach.name, toTeam: team.name });
    const next = (await get(srv, '/api/league')).teams[0];
    assert.equal(next.coach.id, coach.id);
    assert.deepEqual(next.coach.appearance, coach.appearance);
    assert.deepEqual(next.players.find((p) => p.id === player.id).appearance, player.appearance);
  } finally {
    await srv.stop();
  }
});
test('a chosen canonical portrait is reused after a name change without invoking Python', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lfa-canonical-'));
  try {
    fs.mkdirSync(path.join(dir, 'media/portraits'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'media/portraits/chosen.png'), 'fixture');
    const player = structuredClone(require('./fixtures/runtime/league.json').teams[0].players[0]);
    require('../lib/press-photos').ensureLook(player, { name: 'A' });
    player.appearance.look.portrait = '/media/portraits/chosen.png';
    player.name = 'Renamed';
    assert.equal(
      await require('../lib/press-photos').portrait(
        player,
        { name: 'B' },
        { root: dir, siteDir: dir, settings: { python: 'does-not-exist' } }
      ),
      '/media/portraits/chosen.png'
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('CLI match and editor use the same live transaction service', async () => {
  const srv = await startServer();
  try {
    const root = path.join(__dirname, '..'),
      env = {
        ...process.env,
        LFA_DATA_DIR: srv.dataDir,
        LFA_SITE_DIR: srv.siteDir,
        LFA_SIMULATION_METHOD: 'model',
      };
    const match = spawnSync(process.execPath, [path.join(root, 'simulate.js')], {
      env,
      cwd: root,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 15000,
    });
    assert.equal(match.status, 0, match.stderr);
    assert.match(match.stdout, /saved \(model\)/);
    const schedule = await get(srv, '/api/schedule');
    assert.equal(
      schedule.matchdays.flatMap((d) => d.matches).filter((m) => m.status === 'completed').length,
      1
    );
    const league = await get(srv, '/api/league');
    const edit = spawnSync(
      process.execPath,
      [path.join(root, 'manage.js'), 'edit', 'team', '0', 'name', 'CLI Renamed Club'],
      { env, cwd: root, encoding: 'utf8', windowsHide: true, timeout: 15000 }
    );
    assert.equal(edit.status, 0, edit.stderr);
    const next = await get(srv, '/api/league');
    assert.equal(next.teams[0].id, league.teams[0].id);
    assert.equal(next.teams[0].name, 'CLI Renamed Club');
  } finally {
    await srv.stop();
  }
});
