// Read-only verification: all matches run against the test helper's throwaway league.
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const { startServer } = require('../tests/helpers/server');
const { engineChild } = require('../lib/web-simulation');
const { isLegalFinal } = require('../rules');
;(async () => {
  const srv = await startServer({ env: { LFA_SIMULATION_METHOD: 'engine' } });
  const rows = [];
  try {
    const schedule = await (await fetch(srv.baseUrl + '/api/schedule')).json();
    const pending = schedule.matchdays.flatMap(md => md.matches.map((m, i) => ({ md: md.number, i, m }))).filter(f => f.m.status !== 'completed').slice(0, Number(process.argv[2] || 20));
    for (const fixture of pending) {
      const started = Date.now();
      const response = await fetch(srv.baseUrl + `/api/simulate/${fixture.md}/${fixture.i}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"method":"engine"}' });
      const data = await response.json(); assert.equal(response.status, 200, JSON.stringify(data));
      const m = data.match; assert.equal(m.method, 'engine', m.fallbackReason); assert.ok(isLegalFinal(...m.score));
      for (const [side, i] of [['home', 0], ['away', 1]]) {
        const goals = m.goalEvents[side].filter(g => !g.missed);
        assert.equal(goals.length, m.score[i]);
        assert.equal(m.playerStats[side].reduce((n, p) => n + p.goals, 0), goals.filter(g => !g.og).length);
        assert.ok(goals.every(g => g.og || m.simulationInput[side].players.some(p => p.name === g.scorer)));
      }
      assert.equal(m.goalTraces.length, m.score[0] + m.score[1]);
      rows.push({ home: m.home, away: m.away, score: m.score, method: m.method, seed: m.seed, iterations: m.iterations, traces: m.goalTraces.length, seconds: (Date.now() - started) / 1000 });
      if (rows.length === 1) {
        const replay = await engineChild(m.simulationInput, { root: path.join(__dirname, '..') });
        assert.deepEqual(replay.score, m.score); assert.deepEqual(replay.goalEvents, m.goalEvents); assert.deepEqual(replay.goalTraces, m.goalTraces);
        if (process.env.LFA_VERIFY_OUTPUT) fs.writeFileSync(path.join(process.env.LFA_VERIFY_OUTPUT, 'verified-match.json'), JSON.stringify(m));
      }
      console.log(JSON.stringify(rows.at(-1)));
    }
    if (process.env.LFA_VERIFY_OUTPUT) fs.writeFileSync(path.join(process.env.LFA_VERIFY_OUTPUT, 'engine-verification.json'), JSON.stringify({ count: rows.length, deterministicReplay: true, rows }, null, 2));
    console.log('Verified ' + rows.length + ' web-engine matches and identical seeded replay');
  } finally { await srv.stop(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
