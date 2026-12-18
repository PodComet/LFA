// States for the end-symmetry checks. scatter() puts every player of both slots somewhere valid: inside the
// pitch, keepers inside their own box, exactly one holder with the ball at his feet. The plain-world values are
// drawn from rng, so the same rng seed gives the same state in both worlds; every y goes through world.y.
// restarts() lists the thirty restarts the lockstep test replays.
const common = require('../../engine/lib/common');
const setPositions = require('../../engine/lib/setPositions');
const { freeKick } = require('../../engine/lib/restarts');

const SPEEDS = [30, 50, 70, 90];
const GRID = 1048576;

function scatter(match, world, rng, { fractions = false } = {}) {
  const [width, height] = match.pitchSize;
  const pick = (n) => Math.floor(rng() * n);
  const plainY = (lo, hi) => {
    const n = lo + pick(hi - lo + 1);
    return fractions && rng() < 1 / 3 ? Math.min(hi, n + (1 + pick(GRID - 1)) / GRID) : n;
  };
  const teams = [match.kickOffTeam, match.secondTeam];
  const all = [];
  for (const team of teams) {
    for (const p of team.players) {
      // A keeper's own goal line is the one his plain-world origin lies on.
      const top = world.y(p.originPOS[1]) < height / 2;
      const box = Math.floor(height / 20) + 5;
      const y = p.position === 'GK' ? (top ? plainY(0, box) : height - plainY(0, box)) : plainY(0, height);
      const iy = p.position === 'GK' ? (top ? plainY(0, box) : height - plainY(0, box)) : plainY(0, height);
      p.currentPOS = [pick(width + 1), world.y(y)];
      p.intentPOS = [pick(width + 1), world.y(iy)];
      p.skill.speed = String(SPEEDS[pick(SPEEDS.length)]);
      p.hasBall = false;
      all.push([team, p]);
    }
  }
  common.removeBallFromAllPlayers(match);
  const [team, holder] = all[pick(all.length)];
  holder.hasBall = true;
  match.ball.position = [holder.currentPOS[0], holder.currentPOS[1], 0];
  match.ball.Player = holder.playerID;
  match.ball.withPlayer = true;
  match.ball.withTeam = team.teamID;
  match.ball.ballOverIterations = [];
  match.ball.lastTouch.playerName = holder.name;
  match.ball.lastTouch.playerID = holder.playerID;
  match.ball.lastTouch.teamID = team.teamID;
}

// For each slot, the restarts awarded to it: a penalty, three throw-ins along each touchline, a corner at each
// flag of the end it attacks, a goal kick from each side of its own posts, and four free kicks. Each setup
// builds the restart with the engine's own rule in its own world, after the reflection (reflecting a finished
// restart would hide a one-sided setter). Every place is a plain-world value through world.y, the slot's ends
// read from its keeper's plain-world origin as in scatter(); which penalty or free-kick direction applies is the
// engine's own routing, read in the world. Names read `<slot>: <kind>, <where>`.
function restarts() {
  const list = [];
  for (const slot of ['kickOffTeam', 'secondTeam']) {
    const other = slot === 'kickOffTeam' ? 'secondTeam' : 'kickOffTeam';
    const add = (name, build) => {
      list.push({ name: `${slot}: ${name}`, setup: (m, w) => void build(m, w) });
    };
    // Plain-world y at depth d from the slot's own goal line (d < 0 is behind it, d > height behind the other).
    const depth = (m, w, d) => {
      const height = m.pitchSize[1];
      return w.y(m[slot].players[0].originPOS[1]) < height / 2 ? d : height - d;
    };
    // The ball leaves the pitch at x and plain-world y, last touched by the other slot.
    const out = (m, w, x, y) => setPositions.keepInBoundaries(m, m[other].teamID, [x, w.y(y), 0]);

    // setSetpiece's routing without its one-in-five roll: the slot attacking the top end takes the top penalty.
    add('penalty', (m) => {
      if (m[slot].players[0].originPOS[1] > m.pitchSize[1] / 2) setPositions.setTopPenalty(m);
      else setPositions.setBottomPenalty(m);
    });
    // Near each end (held to 30 and 570 by the throw-in rule) and in between.
    for (const side of ['left', 'right']) {
      for (const y of [8, 247, 589]) {
        add(`throw-in, ${side} touchline at y ${y}`, (m, w) =>
          out(m, w, side === 'left' ? -3 : m.pitchSize[0] + 3, y)
        );
      }
    }
    const far = (m, w) => depth(m, w, m.pitchSize[1] + 4); // behind the line the slot attacks
    add('corner, left flag', (m, w) => out(m, w, 25, far(m, w)));
    add('corner, right flag', (m, w) => out(m, w, m.pitchSize[0] - 25, far(m, w)));
    add('goal kick, out left of the posts', (m, w) => out(m, w, 25, depth(m, w, -4)));
    add('goal kick, out right of the posts', (m, w) => out(m, w, m.pitchSize[0] - 25, depth(m, w, -4)));
    // Depths from the slot's own goal line that reach each kicker (keeper, 3, 5), the wall and the shot.
    for (const [d, x] of [
      [60, 90],
      [200, 310],
      [380, 170],
      [520, 245],
    ]) {
      add(`free kick, ${d} from its own goal line`, (m, w) => {
        m.ball.position = [x, w.y(depth(m, w, d)), 0];
        freeKick(m, m[slot].players[0].originPOS[1] < m.pitchSize[1] / 2);
      });
    }
  }
  return list;
}

module.exports = { scatter, restarts };
