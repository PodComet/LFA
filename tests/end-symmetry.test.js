const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const common = require('../engine/lib/common');
const { mulberry32 } = require('../lib/faces');
const { startMatch, mirrorCase } = require('../scripts/mirror-lockstep');
const league = require('./fixtures/runtime/league.json');
const pitch = require('./fixtures/runtime/pitch.json');
const goalkeeper = require('../engine/lib/goalkeeper');
const playerMovement = require('../engine/lib/playerMovement');
const ballMovement = require('../engine/lib/ballMovement');
const { scatter } = require('./helpers/end-symmetry');

const { roundY, getRandomNumberY, getRandomNumber, chance } = common;

function gridFractions(n) {
  const r = mulberry32(99500);
  const out = [];
  for (let i = 0; i < n; i++) out.push(Math.floor(r() * 600 * 1048576) / 1048576);
  return out;
}

// Runs fn with Math.random returning u, returns the result and the call count; always restores Math.random.
function withDie(u, fn) {
  const saved = Math.random;
  let calls = 0;
  Math.random = () => {
    calls++;
    return u;
  };
  try {
    return { result: fn(), calls };
  } finally {
    Math.random = saved;
  }
}

test('check 1: roundY is the same from both ends of a 600 pitch, halves go to even, never -0', () => {
  for (let k = -400; k <= 5200; k++) {
    const y = k / 8;
    assert.equal(roundY(600 - y), 600 - roundY(y), `y ${y}`);
  }
  for (const y of gridFractions(10000)) assert.equal(roundY(600 - y), 600 - roundY(y), `y ${y}`);
  assert.deepEqual([roundY(2.5), roundY(3.5), roundY(-2.5), roundY(56.99999999999999)], [2, 4, -2, 57]);
  assert.ok(!Object.is(roundY(-0.4), -0) && !Object.is(roundY(-0.5), -0));
});

test('check 2: getRandomNumberY draws roundY(min) + floor(u * n), one Math.random call', () => {
  const ranges = [
    [-16.7, 16.7],
    [-16.4, 16.4],
    [0, 120],
    [480, 600],
    [2, 2],
    [-3, 3],
    [0.3, 0.4],
  ];
  for (const [min, max] of ranges) {
    for (const u of [0, 0.2, 0.5, 0.999999]) {
      const { result, calls } = withDie(u, () => getRandomNumberY(min, max));
      assert.equal(
        result,
        roundY(min) + Math.floor(u * (roundY(max) - roundY(min) + 1)),
        `${min}..${max} u ${u}`
      );
      assert.equal(calls, 1);
    }
  }
  for (const [min, max] of [
    [0, 120],
    [2, 2],
    [-3, 3],
    [5, 1],
  ]) {
    for (const u of [0, 0.2, 0.5, 0.999999]) {
      assert.equal(
        withDie(u, () => getRandomNumberY(min, max)).result,
        withDie(u, () => getRandomNumber(min, max)).result,
        `whole ${min}..${max} u ${u}`
      );
    }
  }
});

test('chance(p) is u < p with one Math.random call', () => {
  for (const [p, want] of [
    [0.3, false],
    [0.31, true],
  ]) {
    const { result, calls } = withDie(0.3, () => chance(p));
    assert.equal(result, want, `p ${p}`);
    assert.equal(calls, 1);
  }
});

test('check 13: the engine draws only through common', () => {
  const dir = path.join(__dirname, '..', 'engine');
  const files = [
    path.join(dir, 'engine.js'),
    ...fs
      .readdirSync(path.join(dir, 'lib'))
      .filter((f) => f.endsWith('.js') && f !== 'common.js')
      .map((f) => path.join(dir, 'lib', f)),
  ];
  assert.ok(files.length >= 10, `${files.length} files`);
  for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const name = path.basename(f);
    assert.ok(!/Math\.random/.test(src), `${name} calls Math.random`);
    assert.ok(
      !/\{[^}]*\b(getRandomNumber|getRandomNumberY|chance)\b[^}]*\}\s*=\s*(common|require\(\s*[`'"]\.{1,2}\/(lib\/)?common[`'"]\s*\))/.test(
        src
      ),
      `${name} destructures a draw helper out of common`
    );
  }
});

// A grid fraction in [lo, hi): a multiple of 2^-20, so both ends hold it exactly.
const frac = (r, lo, hi) => Math.floor((lo + r() * (hi - lo)) * 1048576) / 1048576;

test('check 11: the keeper moves on the grid and decides saves alike from both ends', async () => {
  const base = await startMatch(99500, { league, pitch });
  const [width, height] = base.pitchSize;
  const r = mulberry32(99501);
  const keeperOf = (m, k) => (k ? m.secondTeam : m.kickOffTeam).players.find((p) => p.position === 'GK');
  const setSkills = (kp) => {
    kp.skill.agility = String(1 + Math.floor(r() * 99));
    kp.skill.saving = String(1 + Math.floor(r() * 99));
    kp.skill.jumping = String(1 + Math.floor(r() * 99));
  };
  for (const k of [0, 1]) setSkills(keeperOf(base, k));
  const sameNumber = (a, b, what) => assert.ok(a === b, what + ': ' + a + ' against ' + b);

  // movement
  const counts = { cases: 0, moved: 0, threat: 0, intercept: 0, top: 0, bottom: 0 };
  for (let i = 0; i < 1000; i++) {
    const k = i % 2;
    const kp = keeperOf(base, k);
    setSkills(kp);
    const topPlain = kp.originPOS[1] < height / 2;
    const own = (d) => (topPlain ? d : height - d);
    const keeperD = frac(r, 0, 33);
    const ballD = i % 5 === 0 ? frac(r, -3, 0) : frac(r, 0, height);
    const endD = i % 3 === 0 ? frac(r, -10, 0) : frac(r, 0, height);
    const bx = frac(r, 0, width);
    const ex = frac(r, width / 2 - 20, width / 2 + 20);
    const kx = frac(r, width / 2 - 15, width / 2 + 15);
    const shot = i % 4 !== 3;
    const info = {};
    const { difference, returned } = mirrorCase(base, 99600 + i, (m, w) => {
      const kk = keeperOf(m, k);
      kk.currentPOS = [kx, w.y(own(keeperD))];
      m.ball.position = [bx, w.y(own(ballD)), 0];
      m.ball.kickType = shot ? 'shot' : 'pass';
      m.ball.ballOverIterations = [[ex, w.y(own(endD)), 0]];
      info.threat = goalkeeper.isGoalThreat(m, kk);
      const move = goalkeeper.movement(m, kk);
      kk.currentPOS = [kk.currentPOS[0] + move[0], kk.currentPOS[1] + move[1]];
      return move;
    });
    assert.equal(difference, null, 'movement case ' + i + ': ' + difference);
    sameNumber(returned[0][0], returned[1][0], 'dx case ' + i);
    sameNumber(returned[0][1], -returned[1][1], 'dy case ' + i);
    counts.cases++;
    if (returned[0][1] !== 0) counts.moved++;
    if (info.threat) counts.threat++;
    counts[topPlain ? 'top' : 'bottom']++;
  }
  assert.ok(counts.cases === 1000 && counts.moved >= 800 && counts.threat >= 300, JSON.stringify(counts));
  assert.ok(counts.top >= 400 && counts.bottom >= 400, JSON.stringify(counts));

  // trySave: the shot passes the keeper inside one step
  const rolls = { cases: 0, reached: 0, saved: 0, missed: 0 };
  for (let i = 0; i < 1200; i++) {
    const k = i % 2;
    const team = k ? base.secondTeam : base.kickOffTeam;
    const kp = keeperOf(base, k);
    setSkills(kp);
    const topPlain = kp.originPOS[1] < height / 2;
    const s = topPlain ? 1 : -1;
    const keeperY = topPlain ? frac(r, 2, 30) : height - frac(r, 2, 30);
    const kx = frac(r, width / 2 - 10, width / 2 + 10);
    const a = frac(r, 0.01, 2);
    const b = frac(r, 0.01, 2);
    const fx = frac(r, kx - 3, kx + 3);
    const tx = frac(r, kx - 3, kx + 3);
    const power = 20 + Math.floor(r() * 80);
    let seen = [];
    const { difference, returned } = mirrorCase(base, 99700 + i, (m, w) => {
      const kk = keeperOf(m, k);
      const tm = k ? m.secondTeam : m.kickOffTeam;
      kk.currentPOS = [kx, w.y(keeperY)];
      m.ball.kickType = 'shot';
      m.ball.power = power;
      m.ball.saveAttempts = [];
      m.ball.lastTouch.teamID = (k ? m.kickOffTeam : m.secondTeam).teamID;
      const from = [fx, w.y(keeperY + s * a), 1];
      const to = [tx, w.y(keeperY - s * b), 2];
      seen = [];
      const wrapped = common.chance;
      common.chance = (p) => {
        const got = wrapped(p);
        seen.push([p, got]);
        return got;
      };
      try {
        return goalkeeper.trySave(m, kk, tm, from, to);
      } finally {
        common.chance = wrapped;
      }
    });
    assert.equal(difference, null, 'trySave case ' + i + ': ' + difference);
    assert.equal(returned[0], returned[1], 'save decision case ' + i);
    assert.ok(team);
    rolls.cases++;
    if (seen.length === 1) {
      rolls.reached++;
      if (seen[0][1]) rolls.saved++;
      else rolls.missed++;
    }
  }
  assert.ok(rolls.reached >= 500 && rolls.saved >= 50 && rolls.missed >= 50, JSON.stringify(rolls));
});

test('check 3: ball trajectories mirror point by point', () => {
  const H = 600;
  const r = mulberry32(99510);
  const types = ['pass', 'through', 'shot', 'cross', 'kick', 'other'];
  const ys = (i) => {
    const kind = i % 4;
    if (kind === 0) return Math.floor(r() * (H + 1));
    if (kind === 1) return frac(r, 0, H);
    return Math.floor(r() * (H + 1)) + (kind === 2 ? 0 : 1) * (r() < 0.5 ? 0 : 1);
  };
  let halves = 0;
  const pairs = [[[200, 100], [200, 101], 40, 'pass']];
  for (let i = 0; i < 2000; i++) {
    pairs.push([
      [Math.floor(r() * 401), ys(i)],
      [Math.floor(r() * 401), ys(i + 1)],
      5 + r() * 240,
      types[i % 6],
    ]);
  }
  for (const [from, to, power, type] of pairs) {
    const plain = common.getBallTrajectory(from, to, power, type, H);
    const mirrored = common.getBallTrajectory([from[0], H - from[1]], [to[0], H - to[1]], power, type, H);
    assert.equal(plain.length, mirrored.length);
    const steps = plain.length - 1;
    for (let i = 0; i <= steps; i++) {
      const y = from[1] + (to[1] - from[1]) * (i / steps);
      if (Math.abs(y * 2 - Math.round(y * 2)) < 1e-9 && Math.round(y * 2) % 2 !== 0) halves++;
      assert.deepEqual(
        [plain[i][0], plain[i][1], plain[i][2]],
        [mirrored[i][0], H - mirrored[i][1], mirrored[i][2]],
        `${from} to ${to} point ${i}`
      );
    }
  }
  assert.ok(halves >= 20, 'exact halves ' + halves);
});

function sign(v) {
  return v < 0 ? '-' : v > 0 ? '+' : '0';
}

test('check 9: run and sprint moves mirror at speeds 30, 50, 70 and 90', async () => {
  const base = await startMatch(99502, { league, pitch });
  const [, height] = base.pitchSize;
  const r = mulberry32(99503);
  const offsets = [-90, -75, -61, -60, -59, -30, -1, 0, 1, 30, 59, 60, 61, 75, 90];
  const seen = { getRunMovement: new Set(), getSprintMovement: new Set() };
  const speeds = new Set();
  let cases = 0;
  for (let i = 0; i < 4000; i++) {
    const fn = i % 2 ? 'getSprintMovement' : 'getRunMovement';
    const speed = [30, 50, 70, 90][Math.floor(r() * 4)];
    const carrier = r() < 0.2;
    const top = r() < 0.5;
    const bx = offsets[Math.floor(r() * offsets.length)];
    const by = offsets[Math.floor(r() * offsets.length)];
    const fx = [-5, 0, 5][Math.floor(r() * 3)];
    const fy = [-5, 0, 5][Math.floor(r() * 3)];
    const { difference, returned } = mirrorCase(base, 99800 + i, (m, w) => {
      const p = m.kickOffTeam.players[3];
      p.originPOS = [200, w.y(top ? 100 : height - 100)];
      p.currentPOS = [200, w.y(300)];
      p.intentPOS = [200 + fx, w.y(300 + fy)];
      p.hasBall = carrier;
      p.fitness = 70;
      p.skill.speed = String(speed);
      return playerMovement[fn](m, p, bx, w.mirrored ? -by : by);
    });
    assert.equal(difference, null, `${fn} case ${i}: ${difference}`);
    assert.ok(returned[0][0] === returned[1][0], `dx case ${i}`);
    assert.ok(returned[0][1] === -returned[1][1], `dy case ${i}: ${returned[0]} against ${returned[1]}`);
    // The branch the inputs select, read from the two functions.
    const inner = Math.abs(bx) < 60 && Math.abs(by) < 60;
    seen[fn].add(
      carrier
        ? 'carrier ' + (top ? 'top' : 'bottom')
        : inner
          ? `inner x${sign(bx)} y${sign(by)}`
          : `form x${sign(fx)} y${sign(fy)}`
    );
    speeds.add(speed);
    cases++;
  }
  // 2 carrier branches + 9 inner (x and y each negative, positive, or zero) + 9 formation per function
  for (const fn of Object.keys(seen))
    assert.equal(seen[fn].size, 20, fn + ' branches ' + [...seen[fn]].sort());
  assert.equal(speeds.size, 4);
  assert.equal(cases, 4000);
});

test('check 10: intercept steps and ball reach mirror', async () => {
  const base = await startMatch(99504, { league, pitch });
  const H = base.pitchSize[1];
  const edges = [-4, -3, -3 + 1 / 1048576, -2, 0, 2, 3 - 1 / 1048576, 3, 4];
  const counts = { cases: 0, fractions: 0, reached: 0, missed: 0, edge: 0, up: 0, down: 0 };
  for (let i = 0; i < 600; i++) {
    const fractions = i % 2 === 1;
    const { difference, returned } = mirrorCase(base, 99950 + i, (m, w) => {
      const rng = mulberry32(99900 + i);
      scatter(m, w, rng, { fractions });
      const pick = (n) => Math.floor(rng() * n);
      const [mine, other] = pick(2) ? [m.secondTeam, m.kickOffTeam] : [m.kickOffTeam, m.secondTeam];
      const p = mine.players.filter((q) => q.position !== 'GK')[pick(mine.players.length - 1)];
      // Plain-world values are drawn first and reflected after.
      const ballPOS = [pick(401), w.y(fractions ? frac(rng, 0, H) : pick(H + 1)), 0];
      const dx = pick(9) - 4;
      const dy = edges[pick(edges.length)];
      const thisPos = [p.currentPOS[0] + dx, p.currentPOS[1] + (w.mirrored ? -dy : dy), 1];
      const thisPOS = [thisPos[0] - 1, thisPos[1], 1];
      m.ball.position = ballPOS;
      m.ball.lastTouch.playerID = other.players[1].playerID;
      m.ball.lastTouch.teamID = other.teamID;
      m.ball.lastTouch.iterations = 9;
      return {
        move: playerMovement.getMovement(p, 'intercept', other, 0, 0, m),
        reach: ballMovement.thisPlayerIsInProximity(m, p, thisPOS, thisPos, 120, mine),
        edge: Math.abs(dy) === 3,
      };
    });
    assert.equal(difference, null, 'intercept case ' + i + ': ' + difference);
    const [a, b] = returned;
    assert.deepEqual(a.move, [b.move[0], 0 - b.move[1]], 'move case ' + i);
    // The return value is rounded to 2 decimals (and no caller reads it); the stored state was compared above.
    assert.ok(
      a.reach === undefined
        ? b.reach === undefined
        : a.reach[0] === b.reach[0] && Math.abs(a.reach[1] - (H - b.reach[1])) < 1e-9,
      'reach case ' + i
    );
    counts.cases++;
    if (fractions) counts.fractions++;
    if (a.reach !== undefined) counts.reached++;
    else counts.missed++;
    if (a.edge) counts.edge++;
    if (a.move[1] > 0) counts.up++;
    if (a.move[1] < 0) counts.down++;
  }
  assert.ok(counts.cases === 600 && counts.fractions === 300, JSON.stringify(counts));
  assert.ok(counts.reached >= 100 && counts.missed >= 100 && counts.edge >= 100, JSON.stringify(counts));
  assert.ok(counts.up >= 100 && counts.down >= 100, JSON.stringify(counts));
});

const sp = require('../engine/lib/setPositions');
const restarts = require('../engine/lib/restarts');

// What world A's log gained while fn ran (world B's log is not compared, so counts come from A).
function logged(m, w, fn) {
  const before = m.iterationLog.length;
  const value = fn();
  return { value, lines: w.mirrored ? [] : m.iterationLog.slice(before) };
}

test('check 4: throw-in layouts mirror along both touchlines, for both slots, at every place', async () => {
  const base = await startMatch(99505, { league, pitch });
  const setters = [
    ['setLeftKickOffTeamThrowIn', 0],
    ['setLeftSecondTeamThrowIn', 0],
    ['setRightKickOffTeamThrowIn', base.pitchSize[0]],
    ['setRightSecondTeamThrowIn', base.pitchSize[0]],
  ];
  let cases = 0;
  const spots = new Set();
  for (const [setter, x] of setters) {
    for (let place = 0; place <= 600; place++) {
      const { difference } = mirrorCase(base, 99506, (m, w) => {
        sp[setter](m, [x, w.y(place)]);
        if (!w.mirrored) spots.add(m.ball.position[1]);
      });
      assert.equal(difference, null, `${setter} place ${place}: ${difference}`);
      cases++;
    }
  }
  assert.equal(cases, 2404);
  // The spot is held to 30..570 whichever way it is read.
  assert.ok(spots.has(30) && spots.has(570) && spots.size > 500, 'spots ' + spots.size);
});

test('check 5: end-line exits mirror: corners, goal kicks and goals', async () => {
  const base = await startMatch(99507, { league, pitch });
  const [width, height] = base.pitchSize;
  const seen = { corner: 0, goalKick: 0, goal: 0, cases: 0 };
  for (const end of [-5, height + 5]) {
    for (const slot of ['kickOffTeam', 'secondTeam']) {
      for (let x = 0; x <= width; x += 5) {
        const { difference, returned } = mirrorCase(base, 99508, (m, w) => {
          m.half = 1;
          const y = w.y(end);
          m.ball.position = [x, y, 0];
          const { lines } = logged(m, w, () => sp.keepInBoundaries(m, m[slot].teamID, [x, y]));
          return lines;
        });
        const line = returned[0][returned[0].length - 1] || '';
        if (/^Corner to/.test(line)) seen.corner++;
        if (/^Goal Kick to/.test(line)) seen.goalKick++;
        if (/^Goal Scored/.test(line)) seen.goal++;
        assert.equal(difference, null, `end ${end} ${slot} x ${x}: ${difference}`);
        seen.cases++;
      }
    }
  }
  assert.equal(seen.cases, 324);
  assert.ok(seen.corner > 0 && seen.goalKick > 0 && seen.goal > 0, JSON.stringify(seen));
});

test('check 6: free kicks and penalties mirror, both outcomes of every roll', async () => {
  const base = await startMatch(99509, { league, pitch });
  const [width, height] = base.pitchSize;
  const r = mulberry32(99511);
  let freeKicks = 0;
  for (let i = 0; i < 400; i++) {
    const attacksDown = i % 2 === 0;
    const y = i % 4 < 2 ? Math.floor(r() * (height + 1)) : frac(r, 0, height);
    const x = Math.floor(r() * (width + 1));
    const { difference } = mirrorCase(base, 99600 + i, (m, w) => {
      m.ball.position = [x, w.y(y), 0];
      return restarts.freeKick(m, w.mirrored ? !attacksDown : attacksDown);
    });
    assert.equal(difference, null, `free kick ${i}: ${difference}`);
    freeKicks++;
  }
  assert.equal(freeKicks, 400);

  const dice = [];
  for (let u = 0.0125; u < 1; u += 0.025) dice.push(u);
  assert.equal(dice.length, 40);
  const taken = { n: 0, on: 0, off: 0, left: 0, right: 0, awarded: 0, refused: 0 };
  const take = (m, w) => {
    m.half = 1;
    for (const t of [m.kickOffTeam, m.secondTeam]) for (const p of t.players) p.skill.penalty_taking = '50';
    const team = [m.kickOffTeam, m.secondTeam].find((t) => t.players.some((p) => p.action === 'penalty'));
    if (!team) return null;
    const taker = team.players.find((p) => p.action === 'penalty');
    const { lines } = logged(m, w, () => ballMovement.penaltyTaken(m, team, taker));
    return lines;
  };
  const count = (lines) => {
    if (!lines) return;
    taken.n++;
    const shot = lines.find((l) => /^Shot (On|Off) Target/.test(l));
    if (/On Target/.test(shot)) taken.on++;
    else {
      taken.off++;
      if (Number(shot.split('Position ')[1]) < 200) taken.left++;
      else taken.right++;
    }
  };
  for (const u of dice) {
    // A top penalty in world A against a bottom penalty in world B, then the kick.
    const { difference, returned } = mirrorCase(
      base,
      () => () => u,
      (m, w) => {
        common.removeBallFromAllPlayers(m);
        if (w.mirrored) sp.setBottomPenalty(m);
        else sp.setTopPenalty(m);
        return take(m, w);
      }
    );
    assert.equal(difference, null, `penalty u ${u}: ${difference}`);
    count(returned[0]);
  }
  // The routing from a foul in the box: one penalty in five, the same from both ends.
  for (const u of dice) {
    for (const slot of ['kickOffTeam', 'secondTeam']) {
      const { difference, returned } = mirrorCase(
        base,
        () => () => u,
        (m, w) => {
          const top = m[slot].players[0].originPOS[1] > height / 2;
          m.ball.position = [width / 2, top ? 30 : height - 30, 0];
          const stats = slot === 'kickOffTeam' ? m.kickOffTeamStatistics : m.secondTeamStatistics;
          const before = stats.penalties;
          if (slot === 'kickOffTeam') sp.setSetpieceKickOffTeam(m);
          else sp.setSetpieceSecondTeam(m);
          return [stats.penalties - before, take(m, w)];
        }
      );
      assert.equal(difference, null, `set piece ${slot} u ${u}: ${difference}`);
      assert.equal(returned[0][0], returned[1][0], `awarded ${slot} u ${u}`);
      if (returned[0][0]) taken.awarded++;
      else taken.refused++;
      count(returned[0][1]);
    }
  }
  assert.ok(
    taken.n >= 20 && taken.on > 0 && taken.off > 0 && taken.left > 0 && taken.right > 0,
    JSON.stringify(taken)
  );
  assert.ok(taken.awarded === 16 && taken.refused === 64, JSON.stringify(taken));
});

const KICKS = ['shotMade', 'ballPassed', 'throughBall', 'ballCrossed', 'penaltyTaken'];

// Puts every outfield player but the holder on an exact half (plain-world y n + 0.5). A half is the one grid
// value where a rounding other than roundY rounds differently from the two ends, so a pass aimed at a
// teammate standing there tests the target's rounding.
function onHalves(m, w) {
  const height = m.pitchSize[1];
  for (const p of [...m.kickOffTeam.players, ...m.secondTeam.players]) {
    if (p.position === 'GK' || p.hasBall) continue;
    p.currentPOS[1] = w.y(Math.min(height - 0.5, Math.floor(w.y(p.currentPOS[1])) + 0.5));
  }
}

// Lines the holder's teammates up straight ahead of him at odd whole-number distances, with the holder (and the
// ball) on a whole number. A through ball leads its target by half the distance while that is under 0.4 of the
// power, so it is aimed at a whole number plus a half: an exact half, as onHalves arranges for passes.
function aheadAtOddDistances(m, w) {
  const height = m.pitchSize[1];
  const team = m.ball.withTeam === m.kickOffTeam.teamID ? m.kickOffTeam : m.secondTeam;
  const holder = team.players.find((p) => p.hasBall);
  const up = w.y(holder.originPOS[1]) > height / 2; // attacks toward plain-world y 0
  const y = Math.min(height - 60, Math.max(60, Math.floor(w.y(holder.currentPOS[1]))));
  holder.currentPOS[1] = w.y(y);
  m.ball.position = [holder.currentPOS[0], holder.currentPOS[1], 0];
  let d = 11;
  for (const p of team.players) {
    if (p === holder) continue;
    p.currentPOS = [holder.currentPOS[0], w.y(up ? y - d : y + d)];
    d += 12;
  }
}

// The name a kick logged for its target (`Target selected: ...` or `through ball target: ...`), or undefined.
const loggedTarget = (lines, pattern) => lines.map((line) => line.match(pattern)?.[1]).find(Boolean);

test('check 7: shot, pass, through ball, cross and penalty kicks mirror from scattered states', async () => {
  const base = await startMatch(99512, { league, pitch });
  const done = Object.fromEntries(KICKS.map((k) => [k, 0]));
  let fractions = 0;
  let passesAtHalves = 0;
  let throughBallsAtHalves = 0;
  for (let i = 0; i < 300; i++) {
    const frac = i % 2 === 1;
    const halves = i % 4 === 3;
    const ahead = i % 4 === 1;
    for (const kick of KICKS) {
      const { difference } = mirrorCase(base, 98000 + i, (m, w) => {
        m.half = 1;
        scatter(m, w, mulberry32(98000 + i), { fractions: frac });
        if (halves) onHalves(m, w);
        if (ahead) aheadAtOddDistances(m, w);
        const team = m.ball.withTeam === m.kickOffTeam.teamID ? m.kickOffTeam : m.secondTeam;
        const holder = team.players.find((p) => p.hasBall);
        const ball = m.ball.position.slice();
        const before = m.iterationLog.length;
        const value = ballMovement[kick](m, team, holder);
        const lines = m.iterationLog.slice(before);
        const byName = (name) => name && team.players.find((p) => p.name === name);
        const target = byName(loggedTarget(lines, /^Target selected: (.+)$/));
        if (halves && !w.mirrored && target && target.currentPOS[1] % 1 === 0.5) passesAtHalves++;
        const runner = byName(loggedTarget(lines, /^through ball target: (.+)$/));
        if (runner && !w.mirrored) {
          // throughBall's aim before its whole-number spread: the target's y plus the lead toward goal.
          const lead = Math.min(m.ball.power * 0.4, common.distance(ball, runner.currentPOS) * 0.5);
          const aTop = holder.originPOS[1] > m.pitchSize[1] / 2;
          if (Math.abs((runner.currentPOS[1] + (aTop ? -lead : lead)) % 1) === 0.5) throughBallsAtHalves++;
        }
        return value;
      });
      assert.equal(difference, null, `${kick} state ${i}: ${difference}`);
      done[kick]++;
    }
    if (frac) fractions++;
  }
  for (const kick of KICKS) assert.equal(done[kick], 300, kick);
  assert.equal(fractions, 150);
  assert.ok(passesAtHalves >= 75, `passes aimed at a teammate on a half: ${passesAtHalves}`);
  assert.ok(throughBallsAtHalves >= 60, `through balls aimed at an exact half: ${throughBallsAtHalves}`);
});

test('check 8: the attacking third has the same depth at both ends', async () => {
  const base = await startMatch(99513, { league, pitch });
  const [, height] = base.pitchSize;
  const seen = { cases: 0, kick: 0, pass: 0, early: 0 };
  for (let y = 0; y <= height; y++) {
    for (const u of [0.2, 0.8]) {
      const { difference, returned } = mirrorCase(
        base,
        () => () => u,
        (m, w) => {
          m.half = 1;
          const team = m.kickOffTeam;
          const carrier = team.players[3];
          common.removeBallFromAllPlayers(m);
          team.players.forEach((p, i) => (p.currentPOS = [150 + 10 * i, w.y(y)]));
          m.secondTeam.players.forEach((p) => (p.currentPOS = [390, w.y(300)]));
          carrier.currentPOS = [200, w.y(y)];
          carrier.hasBall = true;
          m.ball.position = [200, w.y(y), 0];
          m.ball.Player = carrier.playerID;
          m.ball.withPlayer = true;
          m.ball.withTeam = team.teamID;
          return logged(m, w, () => ballMovement.throughBall(m, team, carrier)).lines;
        }
      );
      assert.equal(difference, null, `through ball y ${y} u ${u}: ${difference}`);
      seen.cases++;
      const lines = returned[0];
      if (lines.some((l) => /^ball kicked by/.test(l))) seen.kick++;
      if (lines.some((l) => /^ball passed by/.test(l))) seen.pass++;
      if (!lines.some((l) => /^ball (kicked|passed) by/.test(l))) seen.early++;
    }
  }
  assert.equal(seen.cases, 1202);
  assert.equal(seen.early, 0, JSON.stringify(seen));
  assert.ok(seen.kick >= 100 && seen.pass >= 600, JSON.stringify(seen));
});

test('check 12: shotMade decides alike from both ends, at the known tie too', async () => {
  const base = await startMatch(99514, { league, pitch });
  let states = 0;
  for (let i = 0; i < 200; i++) {
    const { difference } = mirrorCase(base, 98200 + i, (m, w) => {
      m.half = 1;
      scatter(m, w, mulberry32(98200 + i), { fractions: i % 2 === 1 });
      const team = m.ball.withTeam === m.kickOffTeam.teamID ? m.kickOffTeam : m.secondTeam;
      return ballMovement.shotMade(
        m,
        team,
        team.players.find((p) => p.hasBall)
      );
    });
    assert.equal(difference, null, `shot state ${i}: ${difference}`);
    states++;
  }
  assert.equal(states, 200);

  // The tie: a header whose power is 57 or 114 less one step in the last digit, taken exactly that far from
  // the goal line he attacks. The roll for the power reads 95. In the variant the shooting roll then reads
  // 0, so the goal-line test decides between on and off target.
  const ties = { strength: [16, 64], power: [56.99999999999999, 113.99999999999999], reach: [57, 114] };
  const seen = { cases: 0, reachedOn: 0, notReached: 0 };
  for (const slot of ['kickOffTeam', 'secondTeam']) {
    for (const k of [0, 1]) {
      for (const lowRoll of [false, true]) {
        const dice = () => {
          let n = 0;
          return () => (lowRoll && n++ > 0 ? 0 : 0.65);
        };
        const { difference, returned } = mirrorCase(base, dice, (m, w) => {
          m.half = 1;
          const shooter = m[slot].players[3];
          shooter.height = '180';
          shooter.skill.jumping = '0';
          shooter.skill.head_game = '25';
          shooter.skill.strength = String(ties.strength[k]);
          const attacksUp = shooter.originPOS[1] > height(m) / 2;
          shooter.currentPOS = [200, attacksUp ? ties.reach[k] : height(m) - ties.reach[k]];
          m.ball.position = [200, shooter.currentPOS[1], 12];
          const { lines } = logged(m, w, () => ballMovement.shotMade(m, m[slot], shooter));
          return { power: m.ball.power, lines };
        });
        assert.equal(difference, null, `tie ${slot} ${ties.reach[k]} low ${lowRoll}: ${difference}`);
        assert.equal(returned[0].power, ties.power[k], 'power in A');
        assert.equal(returned[1].power, ties.power[k], 'power in B');
        seen.cases++;
        const on = returned[0].lines.some((l) => /Shot On Target/.test(l));
        if (on) seen.reachedOn++;
        else seen.notReached++;
      }
    }
  }
  assert.equal(seen.cases, 8);
  // One step short of the goal line: the shot does not reach it, in both worlds.
  assert.equal(seen.reachedOn, 0, JSON.stringify(seen));
});

function height(m) {
  return m.pitchSize[1];
}
