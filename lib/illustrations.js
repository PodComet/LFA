// ---------------------------------------------------------------------------
// Procedural SVG match illustration + "still photograph" generators.
// Moved verbatim out of serve-cards.js (Task 13), then made deterministic:
// every random draw comes from mulberry32(seedFor(seedKey)).
// ---------------------------------------------------------------------------
const fs = require('fs')
const path = require('path')
const FACES = require('./faces')
const CONFIG = JSON.parse(fs.readFileSync(path.join(process.env.LFA_DATA_DIR || path.join(__dirname, '..', 'data'), 'config.json'), 'utf8'))

const seedFor = (...parts) => FACES.hashStr(parts.join('|'))

// Perceived luminance 0..255 (copied from build-site.js hexLum)
function hexLum(hex) {
  hex = hex.replace('#','')
  if (hex.length===3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2]
  const r = parseInt(hex.substr(0,2),16), g = parseInt(hex.substr(2,2),16), b = parseInt(hex.substr(4,2),16)
  return (r*299+g*587+b*114)/1000
}

const MOMENT_TYPES = ['shot', 'celebration', 'tackle', 'save', 'header', 'dribble']

// Moment type from the match facts; rnd only breaks the tie when the facts say nothing.
function chooseMoment(match, rnd) {
  const s = match.score || [0, 0]
  const ev = match.goalEvents ? [...(match.goalEvents.home || []), ...(match.goalEvents.away || [])] : []
  if (ev.some(g => g.penalty && g.missed)) return 'save'
  if (ev.some(g => g.penalty)) return 'shot'
  if (s[0] + s[1] >= 8) return 'celebration'
  if (s[0] === 0 || s[1] === 0) return 'tackle'
  return MOMENT_TYPES[Math.floor(rnd() * MOMENT_TYPES.length)]
}

// ---------------------------------------------------------------------------
// Animated SVG match illustration generator
// ---------------------------------------------------------------------------
// Formation: GK - CB - 2CM - 2ST (6v6)
// Home attacks right, Away attacks left
const HOME_POS = [
  { x: 70, y: 200, role: 'GK' },
  { x: 150, y: 200, role: 'CB' },
  { x: 230, y: 155, role: 'CM' },
  { x: 230, y: 245, role: 'CM' },
  { x: 310, y: 155, role: 'ST' },
  { x: 310, y: 245, role: 'ST' }
]
const AWAY_POS = [
  { x: 530, y: 200, role: 'GK' },
  { x: 450, y: 200, role: 'CB' },
  { x: 370, y: 155, role: 'CM' },
  { x: 370, y: 245, role: 'CM' },
  { x: 290, y: 155, role: 'ST' },
  { x: 290, y: 245, role: 'ST' }
]

// Random goal scenario templates — each has 4+ passes before the shot
// 7 keyframe positions: 4 passes between outfield players, then shot in flight, then goal
// defShifts animates the defending GK diving the WRONG way (dy only, dx=0 so mirroring is irrelevant)
const GOAL_SCENES = [
  // Build-up: CB→CM1→ST1→CM2→ST2→shoot→GOAL  (GK dives up, ball goes low)
  { name: 'build-up',
    ball:  '150;230;310;230;310;440;560', ballY: '200;155;160;245;240;225;220',
    scorer: 5, assister: 3,
    shifts: {
      2:{dx:[0,10,30,40,50,55,55], dy:[0,0,5,10,15,15,15]},
      3:{dx:[0,10,20,20,30,35,35], dy:[0,0,-10,-10,-15,-15,-15]},
      4:{dx:[0,10,30,50,70,90,95], dy:[0,5,10,20,30,40,42]},
      5:{dx:[0,0,10,20,50,80,100], dy:[0,-5,-10,-20,-35,-25,-20]}
    },
    defShifts: {0:{dx:[0,0,0,0,0,0,0], dy:[0,0,0,0,0,-20,-48]}}
  },
  // Tiki-taka: GK→CB→CM2→CM1→ST1→shoot→GOAL  (GK dives down, ball goes high)
  { name: 'tiki-taka',
    ball:  '70;150;230;230;310;430;560', ballY: '200;200;245;155;155;178;180',
    scorer: 4, assister: 2,
    shifts: {
      1:{dx:[0,5,10,15,20,22,22], dy:[0,0,0,5,5,5,5]},
      2:{dx:[0,0,10,20,30,40,45], dy:[0,0,-10,-15,-10,-8,-5]},
      3:{dx:[0,0,5,10,15,18,18], dy:[0,0,-5,-10,-12,-12,-12]},
      4:{dx:[0,0,10,20,60,100,130], dy:[0,0,5,5,0,-15,-20]}
    },
    defShifts: {0:{dx:[0,0,0,0,0,0,0], dy:[0,0,0,0,0,22,50]}}
  },
  // Switch play: CB→CM1→CM2→ST2→ST1→shoot→GOAL  (GK dives down, ball goes up)
  { name: 'switch-play',
    ball:  '150;230;230;310;310;430;560', ballY: '200;155;245;240;155;168;170',
    scorer: 4, assister: 5,
    shifts: {
      2:{dx:[0,10,15,20,25,28,28], dy:[0,0,-5,-5,-8,-8,-8]},
      4:{dx:[0,0,10,20,50,85,115], dy:[0,0,5,10,5,-15,-30]},
      5:{dx:[0,0,10,20,40,50,55], dy:[0,-5,-10,-15,0,10,15]}
    },
    defShifts: {0:{dx:[0,0,0,0,0,0,0], dy:[0,0,0,0,0,20,45]}}
  },
  // Recycle: CM1→CB→CM2→ST2→CM1→shoot→GOAL  (GK dives up, ball centre)
  { name: 'recycle',
    ball:  '230;150;230;310;280;420;560', ballY: '155;200;245;240;165;195;200',
    scorer: 2, assister: 5,
    shifts: {
      2:{dx:[0,-30,-10,10,50,120,165], dy:[0,20,50,50,10,30,45]},
      3:{dx:[0,5,10,12,15,18,18], dy:[0,0,-5,-8,-10,-10,-10]},
      5:{dx:[0,0,10,20,30,35,40], dy:[0,5,-5,-10,-10,-12,-15]}
    },
    defShifts: {0:{dx:[0,0,0,0,0,0,0], dy:[0,0,0,0,0,-22,-46]}}
  },
  // Overload wing: CB→CM2→ST2→CM2→ST1→shoot→GOAL  (GK dives down, ball goes low-centre)
  { name: 'overload',
    ball:  '150;230;310;250;310;430;560', ballY: '200;245;240;230;155;195;210',
    scorer: 4, assister: 3,
    shifts: {
      3:{dx:[0,10,20,10,20,22,22], dy:[0,0,-5,0,-15,-15,-15]},
      4:{dx:[0,0,20,30,50,90,125], dy:[0,5,10,20,5,40,55]},
      5:{dx:[0,0,10,15,30,40,48], dy:[0,-5,-10,-20,-25,-28,-30]}
    },
    defShifts: {0:{dx:[0,0,0,0,0,0,0], dy:[0,0,0,0,0,18,42]}}
  },
  // Give-and-go: CM1→ST1→CM2→ST2→CM1→shoot→GOAL  (GK dives up, ball mid-low)
  { name: 'give-and-go',
    ball:  '230;310;230;310;280;420;560', ballY: '155;160;245;240;180;195;205',
    scorer: 2, assister: 5,
    shifts: {
      2:{dx:[0,20,10,30,50,130,180], dy:[0,5,30,40,25,35,45]},
      4:{dx:[0,10,20,25,28,30,30], dy:[0,5,10,15,15,15,15]},
      5:{dx:[0,0,10,20,30,35,40], dy:[0,-5,-10,-15,-15,-12,-10]}
    },
    defShifts: {0:{dx:[0,0,0,0,0,0,0], dy:[0,0,0,0,0,-18,-44]}}
  }
]

function generateMatchSVG(match, homeTeam, awayTeam, seedKey) {
  const rnd = FACES.mulberry32(seedFor(seedKey || 'x'))
  const hc = homeTeam ? homeTeam.colors.primary : '#4488ff'
  const hc2 = homeTeam ? homeTeam.colors.secondary : '#ffffff'
  const ac = awayTeam ? awayTeam.colors.primary : '#ff4444'
  const ac2 = awayTeam ? awayTeam.colors.secondary : '#ffffff'
  const s = match.score || [0, 0]
  const homeGoals = match.goalEvents ? match.goalEvents.home : []
  const awayGoals = match.goalEvents ? match.goalEvents.away : []
  const hName = match.home
  const aName = match.away
  const isDraw = s[0] === s[1]
  const isHighScoring = s[0] + s[1] >= 8
  const isShutout = s[0] === 0 || s[1] === 0
  const winner = s[0] > s[1] ? 'home' : s[1] > s[0] ? 'away' : null
  const scorerNames = [...homeGoals.map(g => g.scorer), ...awayGoals.map(g => g.scorer)].slice(0, 4)
  const uid = 'u' + (seedFor(seedKey || 'x') % 1000000).toString(36)

  // Pick a random goal scene
  const scene = GOAL_SCENES[Math.floor(rnd() * GOAL_SCENES.length)]
  // If away scored more, mirror the scene
  const attackHome = winner !== 'away'
  const dur = '8s'

  // Build player positions with goal animation shifts
  // Attacking team uses scene.shifts, defending team uses scene.defShifts (GK dive)
  function buildPlayers(positions, color, color2, isAttacking) {
    const activeShifts = isAttacking ? scene.shifts : (scene.defShifts || {})
    return positions.map((p, i) => {
      const shift = activeShifts[i]
      const r = p.role === 'GK' ? 10 : 8
      const gkExtra = p.role === 'GK' ? ` stroke-dasharray="2,2"` : ''
      if (shift) {
        const dxs = shift.dx, dys = shift.dy
        const cxVals = dxs.map(d => p.x + (attackHome ? d : -d)).join(';')
        const cyVals = dys.map(d => p.y + d).join(';')
        return `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${color}" stroke="${color2}" stroke-width="1.5"${gkExtra}>
          <animate attributeName="cx" values="${cxVals}" dur="${dur}" repeatCount="indefinite"/>
          <animate attributeName="cy" values="${cyVals}" dur="${dur}" repeatCount="indefinite"/>
        </circle>`
      }
      // Idle sway
      const sx = Math.floor(rnd() * 6) - 3
      const sy = Math.floor(rnd() * 6) - 3
      return `<circle cx="${p.x}" cy="${p.y}" r="${r}" fill="${color}" stroke="${color2}" stroke-width="1.5"${gkExtra}>
        <animate attributeName="cx" values="${p.x};${p.x + sx};${p.x}" dur="${2 + rnd()}s" repeatCount="indefinite"/>
        <animate attributeName="cy" values="${p.y};${p.y + sy};${p.y}" dur="${2.5 + rnd()}s" repeatCount="indefinite"/>
      </circle>`
    }).join('\n  ')
  }

  // Ball path
  const ballXraw = scene.ball.split(';').map(Number)
  const ballYraw = scene.ballY.split(';').map(Number)
  const ballX = attackHome ? ballXraw : ballXraw.map(x => 600 - x)
  const ballY = ballYraw

  // Goal net flash position
  const goalX = attackHome ? 520 : 40
  const flashColor = attackHome ? hc : ac

  // Scorer name for the "GOAL!" text
  const goalScorer = attackHome
    ? (homeGoals.length ? homeGoals[Math.floor(rnd() * homeGoals.length)].scorer : 'GOAL!')
    : (awayGoals.length ? awayGoals[Math.floor(rnd() * awayGoals.length)].scorer : 'GOAL!')

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 340" style="width:100%;border-radius:12px;overflow:hidden">
  <defs>
    <linearGradient id="p${uid}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#1a472a"/><stop offset="50%" stop-color="#2d6b3f"/><stop offset="100%" stop-color="#1a472a"/>
    </linearGradient>
    <linearGradient id="s${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0a1628"/><stop offset="100%" stop-color="#1a2d4a"/>
    </linearGradient>
    <filter id="g${uid}"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="bg${uid}"><feGaussianBlur stdDeviation="6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>

  <rect width="600" height="340" fill="url(#s${uid})"/>

  <!-- Stadium lights -->
  <circle cx="80" cy="30" r="4" fill="#ffe066" opacity="0.9"><animate attributeName="opacity" values="0.9;0.6;0.9" dur="2s" repeatCount="indefinite"/></circle>
  <circle cx="520" cy="30" r="4" fill="#ffe066" opacity="0.9"><animate attributeName="opacity" values="0.6;0.9;0.6" dur="2s" repeatCount="indefinite"/></circle>
  <line x1="80" y1="34" x2="80" y2="100" stroke="#555" stroke-width="2"/>
  <line x1="520" y1="34" x2="520" y2="100" stroke="#555" stroke-width="2"/>

  <!-- Pitch -->
  <rect x="40" y="100" width="520" height="200" rx="4" fill="url(#p${uid})" stroke="#3a8a52" stroke-width="1.5"/>
  <line x1="300" y1="100" x2="300" y2="300" stroke="rgba(255,255,255,0.25)" stroke-width="1"/>
  <circle cx="300" cy="200" r="40" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>
  <circle cx="300" cy="200" r="3" fill="rgba(255,255,255,0.3)"/>
  <!-- Penalty areas -->
  <rect x="40" y="150" width="70" height="100" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>
  <rect x="490" y="150" width="70" height="100" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1"/>
  <!-- Goal boxes -->
  <rect x="40" y="175" width="30" height="50" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="1"/>
  <rect x="530" y="175" width="30" height="50" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="1"/>

  <!-- Home players (GK-CB-2CM-2ST) -->
  ${buildPlayers(HOME_POS, hc, hc2, attackHome)}

  <!-- Away players (GK-CB-2CM-2ST) -->
  ${buildPlayers(AWAY_POS, ac, ac2, !attackHome)}

  <!-- Ball with goal animation -->
  <circle r="5" fill="white" filter="url(#g${uid})">
    <animate attributeName="cx" values="${ballX.join(';')}" dur="${dur}" repeatCount="indefinite"/>
    <animate attributeName="cy" values="${ballY.join(';')}" dur="${dur}" repeatCount="indefinite"/>
  </circle>

  <!-- Net ripple on goal -->
  <rect x="${goalX}" y="150" width="${attackHome ? 40 : 40}" height="100" rx="2" fill="${flashColor}" opacity="0">
    <animate attributeName="opacity" values="0;0;0;0;0;0.5;0.3" dur="${dur}" repeatCount="indefinite"/>
  </rect>

  <!-- GOAL! text flash -->
  <text x="300" y="88" text-anchor="middle" fill="${flashColor}" font-size="22" font-weight="900" font-family="system-ui" filter="url(#bg${uid})" opacity="0">
    \u26BD ${goalScorer.toUpperCase()}!
    <animate attributeName="opacity" values="0;0;0;0;0;1;0.8" dur="${dur}" repeatCount="indefinite"/>
  </text>

  <!-- Scoreboard -->
  <rect x="180" y="8" width="240" height="52" rx="8" fill="rgba(0,0,0,0.85)" stroke="rgba(255,255,255,0.15)" stroke-width="1"/>
  <rect x="180" y="8" width="120" height="52" rx="8" fill="${hc}22"/>
  <rect x="300" y="8" width="120" height="52" rx="8" fill="${ac}22"/>
  <text x="240" y="30" text-anchor="middle" fill="${hexLum(hc) < 60 ? '#ffffff' : hc}" font-size="11" font-weight="700" font-family="system-ui">${hName.length > 14 ? hName.slice(0, 12) + '..' : hName}</text>
  <text x="360" y="30" text-anchor="middle" fill="${hexLum(ac) < 60 ? '#ffffff' : ac}" font-size="11" font-weight="700" font-family="system-ui">${aName.length > 14 ? aName.slice(0, 12) + '..' : aName}</text>
  <text x="300" y="52" text-anchor="middle" fill="white" font-size="22" font-weight="800" font-family="system-ui">${s[0]}  -  ${s[1]}</text>

  <!-- Ticker -->
  <rect x="40" y="310" width="520" height="24" rx="4" fill="rgba(0,0,0,0.7)"/>
  <text x="300" y="326" text-anchor="middle" fill="rgba(255,255,255,0.8)" font-size="10" font-family="system-ui">${isHighScoring ? '\u26A1 GOAL FEST! ' : isShutout ? '\u{1F6E1} CLEAN SHEET! ' : isDraw ? '\u{1F91D} HONORS EVEN ' : ''}${scorerNames.length ? '\u26BD ' + scorerNames.join(' \u26BD ') : 'Full Time'}</text>

  <!-- Crowd -->
  ${Array.from({ length: 30 }, (_, i) => {
    const x = 50 + Math.floor(i * 17), y = 94 + Math.floor(rnd() * 6)
    const c = i % 3 === 0 ? hc : i % 3 === 1 ? ac : '#888'
    return `<rect x="${x}" y="${y}" width="3" height="5" rx="1" fill="${c}" opacity="0.5"><animate attributeName="y" values="${y};${y - 3};${y}" dur="${1 + rnd()}s" repeatCount="indefinite"/></rect>`
  }).join('')}
</svg>`
}

// Generate a ground-level action "photograph" SVG of a match moment
function generateMatchStill(match, homeTeam, awayTeam, momentType, seedKey) {
  const rnd = FACES.mulberry32(seedFor(seedKey || 'x'))
  const [seedSeason = '', seedMd = ''] = seedKey ? String(seedKey).split('-') : []
  const hc = homeTeam ? homeTeam.colors.primary : '#4488ff'
  const hc2 = homeTeam ? homeTeam.colors.secondary : '#ffffff'
  const ac = awayTeam ? awayTeam.colors.primary : '#ff4444'
  const ac2 = awayTeam ? awayTeam.colors.secondary : '#ffffff'
  const s = match.score || [0, 0]
  const hName = match.home
  const aName = match.away
  const uid = 'u' + (seedFor(seedKey || 'x') % 1000000).toString(36)
  const homeGoals = match.goalEvents ? match.goalEvents.home || [] : []
  const awayGoals = match.goalEvents ? match.goalEvents.away || [] : []
  const winner = s[0] > s[1] ? 'home' : s[1] > s[0] ? 'away' : null
  const type = momentType || chooseMoment(match, rnd)

  // ── The real people in this picture ──
  // keyEvent: the missed penalty for a 'save', the scored penalty for a 'shot',
  // otherwise the winning side's last goal (or the first goal of the match).
  const tagged = [...homeGoals.map(g => ({ ...g, side: 'home' })), ...awayGoals.map(g => ({ ...g, side: 'away' }))]
  const scored = tagged.filter(g => !g.missed)
  const missedPen = tagged.find(g => g.penalty && g.missed) || null
  const penGoal = scored.filter(g => g.penalty).pop() || null
  const winSide = winner || 'home'
  const keyEvent = type === 'save' && missedPen ? missedPen
    : type === 'shot' && penGoal ? penGoal
    : scored.filter(g => g.side === winSide).pop() || scored[0] || null
  const atkSide = keyEvent ? keyEvent.side : winSide
  const atkTeam = atkSide === 'home' ? homeTeam : awayTeam
  const defTeam = atkSide === 'home' ? awayTeam : homeTeam
  const [kc, kc2, dc, dc2] = atkSide === 'home' ? [hc, hc2, ac, ac2] : [ac, ac2, hc, hc2]
  const findPlayer = (team, name) => (team && team.players && name) ? team.players.find(p => p.name === name) || null : null
  const scorerP = keyEvent ? findPlayer(atkTeam, keyEvent.scorer) : null
  const assisterP = keyEvent ? findPlayer(atkTeam, keyEvent.assister) : null
  const gkP = defTeam && defTeam.players ? defTeam.players.find(p => p.position === 'GK') || null : null
  const scorerName = keyEvent ? keyEvent.scorer : null
  const assisterName = keyEvent ? keyEvent.assister : null
  const gkName = gkP ? gkP.name : 'GK'

  // Cinematic ground-level perspective constants
  const groundY = 240        // low camera: ground line pushed down
  const horizon = 95         // lower horizon = more sky/stadium visible
  const pitchH = 300 - horizon

  // Appearance: a named person keeps their persisted record (lib/faces.js);
  // an unnamed extra is rolled from this still's seed, so it never re-rolls either.
  function rAppearance(personObj) {
    return personObj ? FACES.ensureAppearance(personObj, 'player') : FACES.rollAppearance(rnd, 'player')
  }

  // Shadow helper (softer, elongated by depth)
  function groundShadow(cx, cy, h, depth) {
    // depth 0..1 — 0 = far, 1 = near. Shadows stretch more near the camera.
    const rx = h * (0.26 + depth * 0.06)
    const ry = h * (0.045 + depth * 0.015)
    const op = 0.28 + depth * 0.12
    return `<ellipse cx="${cx}" cy="${cy + 2}" rx="${rx}" ry="${ry}" fill="rgba(0,0,0,${op.toFixed(2)})"/>`
  }

  // Helper: draw a human figure — cinematic proportions with shadows and detail
  function person(x, gy, h, jersey, shorts, app, pose) {
    // Apply per-player height variance (diversity)
    h = h * (app && app.heightMod ? app.heightMod : 1)
    const build = app && app.build ? app.build : 1.0
    const headR = h * 0.115
    const torsoH = h * 0.34
    const legH = h * 0.40
    const armH = h * 0.28
    const headY = gy - h + headR
    const shoulderY = headY + headR * 2 + 1
    const hipY = shoulderY + torsoH
    const footY = gy
    const w = h * 0.2 * build  // shoulder width scales with build
    const sw = w * 0.65  // stroke width for limbs

    let arms, legs, torso, head, shadow

    // Ground shadow — depth proxy: figures with larger h (closer) get denser shadows
    const depth = Math.min(1, h / 110)
    shadow = groundShadow(x, footY, h, depth)

    // Head with full facial detail + hair (default upright pose)
    head = FACES.renderHead(x, headY, headR, app)

    // Torso — jersey with collar detail and highlight
    torso = `<rect x="${x - w}" y="${shoulderY}" width="${w * 2}" height="${torsoH}" rx="3" fill="${jersey}"/>`
    torso += `<rect x="${x - w}" y="${shoulderY}" width="${w * 2}" height="${torsoH * 0.15}" rx="2" fill="rgba(255,255,255,0.12)"/>`
    torso += `<rect x="${x - w * 0.5}" y="${shoulderY}" width="${w}" height="2" rx="1" fill="${shorts}" opacity="0.5"/>`
    // Jersey number
    torso += `<text x="${x}" y="${shoulderY + torsoH * 0.55}" text-anchor="middle" font-size="${h * 0.1}" font-weight="900" font-family="system-ui" fill="${shorts}" opacity="0.4">${app.number || Math.floor(rnd() * 20 + 1)}</text>`

    // Shorts
    torso += `<rect x="${x - w * 0.95}" y="${hipY - 1}" width="${w * 1.9}" height="${torsoH * 0.3}" rx="2" fill="${shorts}"/>`

    // Socks (mid-leg colored strip)
    const sockTop = hipY + legH * 0.55
    const sockBot = footY - headR * 0.5

    const skin = app.skin  // for limb fills
    if (pose === 'running') {
      legs = `<line x1="${x - 3}" y1="${hipY}" x2="${x - w - 5}" y2="${footY}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <line x1="${x - w - 5}" y1="${sockTop}" x2="${x - w - 5}" y2="${sockBot}" stroke="${jersey}" stroke-width="${sw + 1}" stroke-linecap="round" opacity="0.7"/>
              <line x1="${x + 3}" y1="${hipY}" x2="${x + w + 8}" y2="${footY - legH * 0.35}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <ellipse cx="${x - w - 5}" cy="${footY}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>
              <ellipse cx="${x + w + 8}" cy="${footY - legH * 0.35}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>`
      arms = `<line x1="${x - w}" y1="${shoulderY + 3}" x2="${x - w - 12}" y2="${shoulderY + armH}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>
              <line x1="${x + w}" y1="${shoulderY + 3}" x2="${x + w + 10}" y2="${shoulderY + armH * 0.5}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>`
    } else if (pose === 'kicking') {
      legs = `<line x1="${x - 2}" y1="${hipY}" x2="${x - w - 3}" y2="${footY}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <line x1="${x - w - 3}" y1="${sockTop}" x2="${x - w - 3}" y2="${sockBot}" stroke="${jersey}" stroke-width="${sw + 1}" stroke-linecap="round" opacity="0.7"/>
              <line x1="${x + 2}" y1="${hipY}" x2="${x + w + 20}" y2="${footY - legH * 0.65}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <ellipse cx="${x - w - 3}" cy="${footY}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>
              <ellipse cx="${x + w + 20}" cy="${footY - legH * 0.65}" rx="${headR * 0.8}" ry="${headR * 0.45}" fill="#111"/>`
      arms = `<line x1="${x - w}" y1="${shoulderY + 3}" x2="${x - w - 16}" y2="${shoulderY + armH * 0.4}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>
              <line x1="${x + w}" y1="${shoulderY + 3}" x2="${x + w + 8}" y2="${shoulderY + armH * 0.75}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>`
    } else if (pose === 'celebrating') {
      legs = `<line x1="${x - 4}" y1="${hipY}" x2="${x - 7}" y2="${footY}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <line x1="${x + 4}" y1="${hipY}" x2="${x + 7}" y2="${footY}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <ellipse cx="${x - 7}" cy="${footY}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>
              <ellipse cx="${x + 7}" cy="${footY}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>`
      arms = `<line x1="${x - w}" y1="${shoulderY + 2}" x2="${x - w - 12}" y2="${shoulderY - armH * 0.8}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>
              <line x1="${x + w}" y1="${shoulderY + 2}" x2="${x + w + 12}" y2="${shoulderY - armH * 0.8}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>`
    } else if (pose === 'diving') {
      const dy = gy - h * 0.38
      shadow = `<ellipse cx="${x}" cy="${gy + 2}" rx="${h * 0.42}" ry="${h * 0.045}" fill="rgba(0,0,0,${(0.28 + depth * 0.1).toFixed(2)})"/>`
      // Diving head (offset left, tilted)
      head = FACES.renderHead(x - h * 0.38, dy - 2, headR, app, -20)
      torso = `<rect x="${x - h * 0.28}" y="${dy}" width="${torsoH + 8}" height="${w * 2}" rx="3" fill="${jersey}"/>`
      torso += `<rect x="${x - h * 0.28}" y="${dy}" width="${torsoH + 8}" height="${w * 2}" rx="3" fill="rgba(255,255,255,0.06)"/>`
      legs = `<line x1="${x + torsoH * 0.35}" y1="${dy + w}" x2="${x + torsoH * 0.35 + legH}" y2="${dy + w + 8}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <line x1="${x + torsoH * 0.35}" y1="${dy + w}" x2="${x + torsoH * 0.35 + legH}" y2="${dy + w - 10}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>`
      arms = `<line x1="${x - h * 0.28}" y1="${dy + w * 0.4}" x2="${x - h * 0.28 - armH - 4}" y2="${dy - 12}" stroke="${skin}" stroke-width="${w * 0.5}" stroke-linecap="round"/>
              <circle cx="${x - h * 0.28 - armH - 4}" cy="${dy - 14}" r="${headR * 0.55}" fill="#ff6"/>
              <line x1="${x - h * 0.28}" y1="${dy + w * 1.2}" x2="${x - h * 0.28 - armH}" y2="${dy + w + 4}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>`
    } else if (pose === 'heading') {
      const jumpH = h * 0.18
      shadow = `<ellipse cx="${x}" cy="${footY + 2}" rx="${h * 0.2}" ry="${h * 0.035}" fill="rgba(0,0,0,0.2)"/>`
      legs = `<line x1="${x - 4}" y1="${hipY - jumpH}" x2="${x - 10}" y2="${footY - jumpH * 0.4}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <line x1="${x + 4}" y1="${hipY - jumpH}" x2="${x + 8}" y2="${footY - jumpH * 0.2}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <ellipse cx="${x - 10}" cy="${footY - jumpH * 0.4}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>
              <ellipse cx="${x + 8}" cy="${footY - jumpH * 0.2}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>`
      head = FACES.renderHead(x, headY - jumpH, headR, app, -5)
      torso = `<rect x="${x - w}" y="${shoulderY - jumpH}" width="${w * 2}" height="${torsoH}" rx="3" fill="${jersey}"/>`
      arms = `<line x1="${x - w}" y1="${shoulderY - jumpH + 3}" x2="${x - w - 10}" y2="${shoulderY - jumpH + armH * 0.5}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>
              <line x1="${x + w}" y1="${shoulderY - jumpH + 3}" x2="${x + w + 10}" y2="${shoulderY - jumpH + armH * 0.5}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>`
    } else if (pose === 'sliding') {
      // Sliding tackle: body low and horizontal
      const sy = gy - h * 0.18
      shadow = `<ellipse cx="${x + h * 0.15}" cy="${gy + 2}" rx="${h * 0.45}" ry="${h * 0.04}" fill="rgba(0,0,0,0.3)"/>`
      head = FACES.renderHead(x - h * 0.2, sy - headR, headR, app, -15)
      torso = `<rect x="${x - h * 0.15}" y="${sy}" width="${torsoH}" height="${w * 1.8}" rx="3" fill="${jersey}" transform="rotate(-15 ${x} ${sy})"/>`
      legs = `<line x1="${x + torsoH * 0.2}" y1="${sy + w}" x2="${x + torsoH * 0.2 + legH + 5}" y2="${sy + w + 2}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <line x1="${x + torsoH * 0.2}" y1="${sy + w * 0.5}" x2="${x + torsoH * 0.2 + legH}" y2="${sy - 4}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <ellipse cx="${x + torsoH * 0.2 + legH + 5}" cy="${sy + w + 2}" rx="${headR * 0.7}" ry="${headR * 0.35}" fill="#111"/>`
      arms = `<line x1="${x - h * 0.1}" y1="${sy + w * 0.3}" x2="${x - h * 0.1 - armH}" y2="${sy - 6}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>`
    } else {
      // Standing/default
      legs = `<line x1="${x - 4}" y1="${hipY}" x2="${x - 6}" y2="${footY}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <line x1="${x - 6}" y1="${sockTop}" x2="${x - 6}" y2="${sockBot}" stroke="${jersey}" stroke-width="${sw + 1}" stroke-linecap="round" opacity="0.7"/>
              <line x1="${x + 4}" y1="${hipY}" x2="${x + 6}" y2="${footY}" stroke="${shorts}" stroke-width="${sw}" stroke-linecap="round"/>
              <line x1="${x + 6}" y1="${sockTop}" x2="${x + 6}" y2="${sockBot}" stroke="${jersey}" stroke-width="${sw + 1}" stroke-linecap="round" opacity="0.7"/>
              <ellipse cx="${x - 6}" cy="${footY}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>
              <ellipse cx="${x + 6}" cy="${footY}" rx="${headR * 0.7}" ry="${headR * 0.4}" fill="#111"/>`
      arms = `<line x1="${x - w}" y1="${shoulderY + 3}" x2="${x - w - 7}" y2="${shoulderY + armH}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>
              <line x1="${x + w}" y1="${shoulderY + 3}" x2="${x + w + 7}" y2="${shoulderY + armH}" stroke="${skin}" stroke-width="${w * 0.45}" stroke-linecap="round"/>`
    }

    return `<g>${shadow}${legs}${torso}${arms}${head}</g>`
  }

  // Helper: goal posts + net (perspective, viewed from side)
  function goalPost(x, gy, facing) {
    // facing: 'right' = goal mouth faces right (away goal), 'left' = faces left (home goal)
    const postH = 72  // post height
    const crossW = facing === 'right' ? 55 : -55  // crossbar width
    const netD = facing === 'right' ? 30 : -30  // net depth
    const topY = gy - postH
    const pc = '#ddd'  // post color

    // Net mesh (subtle diagonal lines)
    let net = ''
    const meshSpacing = 6
    const netEndX = x + crossW + netD
    for (let ny = topY; ny <= gy; ny += meshSpacing) {
      net += `<line x1="${x + crossW}" y1="${ny}" x2="${netEndX}" y2="${ny + 4}" stroke="rgba(255,255,255,0.06)" stroke-width="0.5"/>`
    }
    for (let nx = 0; nx <= Math.abs(netD); nx += meshSpacing) {
      const nxp = facing === 'right' ? x + crossW + nx : x + crossW - nx
      net += `<line x1="${nxp}" y1="${topY}" x2="${nxp}" y2="${gy}" stroke="rgba(255,255,255,0.05)" stroke-width="0.5"/>`
    }
    // Net back vertical
    net += `<line x1="${netEndX}" y1="${topY}" x2="${netEndX}" y2="${gy}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>`
    // Net roof
    net += `<line x1="${x + crossW}" y1="${topY}" x2="${netEndX}" y2="${topY + 3}" stroke="rgba(255,255,255,0.06)" stroke-width="0.5"/>`

    // Posts and crossbar (white with subtle shadow)
    const posts = `
      <line x1="${x}" y1="${topY}" x2="${x}" y2="${gy}" stroke="${pc}" stroke-width="3" stroke-linecap="round"/>
      <line x1="${x + crossW}" y1="${topY}" x2="${x + crossW}" y2="${gy}" stroke="${pc}" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="${x}" y1="${topY}" x2="${x + crossW}" y2="${topY}" stroke="${pc}" stroke-width="3" stroke-linecap="round"/>
      <line x1="${x + 1}" y1="${topY + 1}" x2="${x + crossW + 1}" y2="${topY + 1}" stroke="rgba(0,0,0,0.2)" stroke-width="1"/>
    `
    return `<g>${net}${posts}</g>`
  }

  // Helper: detailed ball with pentagon pattern
  function ball(cx, cy, r) {
    r = r || 6
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="white" stroke="#bbb" stroke-width="0.5"/>
      <path d="M${cx} ${cy - r * 0.55} l${r * 0.35} ${r * 0.25} l${r * 0.12} ${r * 0.4} l-${r * 0.35} ${r * 0.18} l-${r * 0.35} -${r * 0.18} l${r * 0.12} -${r * 0.4}z" fill="#222" opacity="0.2"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(255,255,200,0.12)"/>
      <circle cx="${cx - r * 0.25}" cy="${cy - r * 0.3}" r="${r * 0.2}" fill="rgba(255,255,255,0.3)"/>`
  }

  // Helper: referee figure (black kit, smaller)
  function referee(x, gy, h) {
    return person(x, gy, h, '#111', '#111', rAppearance(), 'running')
  }

  // Helper: player name label (floating above figure)
  function nameLabel(x, gy, h, text) {
    if (!text) return ''
    const labelY = gy - h - 10
    return `<rect x="${x - 30}" y="${labelY - 8}" width="60" height="12" rx="3" fill="rgba(0,0,0,0.55)"/>
      <text x="${x}" y="${labelY}" text-anchor="middle" font-size="7" font-weight="700" font-family="system-ui" fill="white" letter-spacing="0.3">${text.length > 12 ? text.slice(0, 11) + '.' : text}</text>`
  }

  // Helper: corner flag
  function cornerFlag(x, gy) {
    return `<line x1="${x}" y1="${gy}" x2="${x}" y2="${gy - 20}" stroke="#ddd" stroke-width="1.2" stroke-linecap="round"/>
      <polygon points="${x},${gy - 20} ${x + 7},${gy - 17} ${x},${gy - 14}" fill="#f44" opacity="0.7"/>`
  }

  let figures = '', ballSvg, caption, extraElements = '', sceneElements = ''

  if (type === 'shot') {
    const sn = scorerName || 'Striker'
    caption = penGoal ? sn + ' slots the penalty home' : sn + ' unleashes a powerful shot'
    // Goal in background on the right
    sceneElements += goalPost(520, groundY, 'right')
    figures += person(200, groundY, 100, kc, kc2, rAppearance(scorerP), 'kicking')
    figures += nameLabel(200, groundY, 100, sn)
    figures += person(440, groundY - 15, 58, dc, dc2, rAppearance(gkP), 'diving')   // GK diving
    figures += nameLabel(440, groundY - 15, 58, gkName)
    figures += person(330, groundY - 5, 72, dc, dc2, rAppearance(), 'running')   // defender
    figures += person(120, groundY + 8, 50, kc, kc2, rAppearance(assisterP), 'running')   // support
    figures += nameLabel(120, groundY + 8, 50, assisterName)
    figures += referee(500, groundY + 6, 38)  // ref in background
    ballSvg = ball(270, groundY - 20, 6)
    // Motion blur trail
    extraElements = `<ellipse cx="248" cy="${groundY - 18}" rx="22" ry="3.5" fill="rgba(255,255,255,0.12)"/>
                     <ellipse cx="235" cy="${groundY - 17}" rx="12" ry="2" fill="rgba(255,255,255,0.07)"/>
                     <ellipse cx="225" cy="${groundY - 16}" rx="6" ry="1.5" fill="rgba(255,255,255,0.04)"/>`
  } else if (type === 'celebration') {
    const scorer = scorerName || 'Goal scorer'
    caption = scorer + ' celebrates with teammates!'
    // Goal visible in background
    sceneElements += goalPost(540, groundY + 3, 'right')
    figures += person(280, groundY, 140, kc, kc2, rAppearance(scorerP), 'celebrating')
    figures += nameLabel(280, groundY, 140, scorer)
    figures += person(170, groundY + 5, 78, kc, kc2, rAppearance(assisterP), 'running')
    figures += nameLabel(170, groundY + 5, 78, assisterName)
    figures += person(410, groundY + 3, 72, kc, kc2, rAppearance(), 'celebrating')
    figures += person(80, groundY + 10, 48, kc, kc2, rAppearance(), 'celebrating')
    figures += person(520, groundY - 8, 40, dc, dc2, rAppearance(), 'standing')  // dejected opponent
    ballSvg = ball(555, groundY - 2, 5)  // ball in net
  } else if (type === 'tackle') {
    caption = 'Crunching challenge in the midfield'
    sceneElements += cornerFlag(575, groundY - 5)  // corner flag in distance
    figures += person(240, groundY, 95, hc, hc2, rAppearance(), 'running')
    figures += person(300, groundY, 90, ac, ac2, rAppearance(), 'sliding')
    figures += person(140, groundY + 8, 52, hc, hc2, rAppearance(), 'running')
    figures += person(450, groundY + 5, 48, ac, ac2, rAppearance(), 'standing')
    figures += referee(480, groundY + 2, 42)  // ref watching
    ballSvg = ball(270, groundY - 8, 6)
    // Grass spray particles and dirt
    extraElements = Array.from({ length: 18 }, () => {
      const gx = 275 + rnd() * 60 - 15, gy2 = groundY - rnd() * 30
      const sz = 0.8 + rnd() * 1.8
      return `<circle cx="${gx}" cy="${gy2}" r="${sz}" fill="${rnd() > 0.4 ? '#4a8' : '#6b5'}" opacity="${0.15 + rnd() * 0.4}"/>`
    }).join('') + Array.from({ length: 8 }, () => {
      const dx = 280 + rnd() * 50, dy2 = groundY - 2 - rnd() * 12
      return `<rect x="${dx}" y="${dy2}" width="${1 + rnd() * 3}" height="1" fill="${rnd() > 0.5 ? '#5b5' : '#a87'}" opacity="0.3" transform="rotate(${rnd() * 360} ${dx} ${dy2})"/>`
    }).join('')
  } else if (type === 'save') {
    const sn = scorerName || 'the striker'
    caption = missedPen ? gkName + ' keeps out the penalty from ' + sn : 'Spectacular diving save denies ' + sn
    // Goal behind the goalkeeper
    sceneElements += goalPost(340, groundY, 'right')
    figures += person(290, groundY, 95, dc, dc2, rAppearance(gkP), 'diving')   // GK diving
    figures += nameLabel(290, groundY, 95, gkName)
    figures += person(160, groundY + 5, 80, kc, kc2, rAppearance(scorerP), 'kicking')
    figures += nameLabel(160, groundY + 5, 80, scorerName)
    figures += person(80, groundY + 10, 48, kc, kc2, rAppearance(assisterP), 'running')
    figures += person(450, groundY + 5, 40, dc, dc2, rAppearance(), 'standing')
    ballSvg = ball(230, groundY - 48, 6)
    // Ball trail + flash
    extraElements = `<ellipse cx="240" cy="${groundY - 46}" rx="14" ry="3.5" fill="rgba(255,255,100,0.1)"/>
                     <ellipse cx="210" cy="${groundY - 40}" rx="8" ry="2" fill="rgba(255,255,255,0.06)"/>`
  } else if (type === 'header') {
    const sn = scorerName || 'The attacker'
    caption = sn + ' rises highest to meet the cross'
    sceneElements += goalPost(530, groundY + 2, 'right')  // goal in distance
    figures += person(270, groundY, 100, kc, kc2, rAppearance(scorerP), 'heading')
    figures += nameLabel(270, groundY, 100, sn)
    figures += person(310, groundY, 92, dc, dc2, rAppearance(), 'heading')
    figures += person(160, groundY + 8, 52, kc, kc2, rAppearance(assisterP), 'standing')
    figures += person(450, groundY + 5, 44, dc, dc2, rAppearance(), 'running')
    figures += referee(110, groundY + 10, 36)
    ballSvg = ball(285, groundY - 100, 6)
  } else { // dribble
    const sn = scorerName || 'The midfielder'
    caption = sn + ' weaves past the defender'
    sceneElements += cornerFlag(18, groundY - 3)  // corner flag near camera
    figures += person(240, groundY, 98, kc, kc2, rAppearance(scorerP), 'running')
    figures += nameLabel(240, groundY, 98, sn)
    figures += person(320, groundY + 2, 82, dc, dc2, rAppearance(), 'running')
    figures += person(130, groundY + 8, 50, kc, kc2, rAppearance(assisterP), 'running')
    figures += person(460, groundY + 5, 42, dc, dc2, rAppearance(), 'standing')
    figures += person(400, groundY - 3, 50, dc, dc2, rAppearance(), 'running')
    ballSvg = ball(258, groundY - 5, 6)
    // Subtle speed lines near dribbler
    extraElements = `<line x1="210" y1="${groundY - 20}" x2="195" y2="${groundY - 18}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
                     <line x1="212" y1="${groundY - 10}" x2="198" y2="${groundY - 9}" stroke="rgba(255,255,255,0.06)" stroke-width="0.8"/>`
  }

  // ── Rich stadium crowd (multiple tiers, varied density) ──
  const crowdRows = []
  // Upper tier (distant, small, dense)
  for (let i = 0; i < 35; i++) {
    const cx = rnd() * 600
    const cy = 28 + rnd() * 22
    const c = rnd() > 0.4 ? hc : rnd() > 0.3 ? ac : ['#e55', '#55e', '#ee5', '#fff', '#f90', '#f5a', '#5df'][Math.floor(rnd() * 7)]
    crowdRows.push(`<rect x="${cx}" y="${cy}" width="${2.5 + rnd()}" height="${3 + rnd()}" fill="${c}" opacity="${0.2 + rnd() * 0.2}" rx="0.5"/>`)
  }
  // Lower tier (closer, bigger, more distinct)
  for (let i = 0; i < 30; i++) {
    const cx = rnd() * 600
    const cy = 52 + rnd() * 30
    const c = rnd() > 0.4 ? hc : rnd() > 0.3 ? ac : ['#e55', '#55e', '#ee5', '#fff', '#f90'][Math.floor(rnd() * 5)]
    const sz = 3 + rnd() * 2
    crowdRows.push(`<circle cx="${cx}" cy="${cy}" r="${sz}" fill="${c}" opacity="${0.25 + rnd() * 0.3}"/>`)
    // Occasional arm/scarf raised
    if (rnd() > 0.8) {
      crowdRows.push(`<line x1="${cx}" y1="${cy - sz}" x2="${cx + (rnd() > 0.5 ? 2 : -2)}" y2="${cy - sz - 4}" stroke="${c}" stroke-width="1" opacity="0.3"/>`)
    }
  }
  // Front row (near pitch, largest)
  for (let i = 0; i < 15; i++) {
    const cx = rnd() * 600
    const cy = 82 + rnd() * 12
    const c = rnd() > 0.4 ? hc : rnd() > 0.3 ? ac : '#ddd'
    crowdRows.push(`<circle cx="${cx}" cy="${cy}" r="${3.5 + rnd() * 2}" fill="${c}" opacity="${0.2 + rnd() * 0.25}"/>`)
  }

  // ── Floodlight positions with dramatic beams ──
  const floodlights = [
    { x: 40, y: 4 }, { x: 180, y: 2 }, { x: 420, y: 2 }, { x: 560, y: 4 }
  ]
  const floodSvg = floodlights.map((fl, fi) => {
    rnd() // Preserve the established deterministic sequence
    return `<rect x="${fl.x - 1.5}" y="${fl.y}" width="3" height="20" fill="#667" rx="1"/>
            <rect x="${fl.x - 4}" y="${fl.y}" width="8" height="4" fill="#889" rx="1"/>
            <circle cx="${fl.x}" cy="${fl.y}" r="3" fill="#ffe066"/>
            <circle cx="${fl.x}" cy="${fl.y}" r="6" fill="#ffe066" opacity="0.3"/>
            <circle cx="${fl.x}" cy="${fl.y}" r="12" fill="#ffe066" opacity="0.08"/>`
  }).join('')

  // ── Bokeh circles (out-of-focus light orbs) ──
  const bokeh = Array.from({ length: 18 }, () => {
    const bx = rnd() * 600
    const by = rnd() * 110
    const br = 3 + rnd() * 10
    const bop = 0.03 + rnd() * 0.06
    const bc = rnd() > 0.5 ? '#ffe066' : rnd() > 0.5 ? '#ffa040' : '#aaccff'
    return `<circle cx="${bx}" cy="${by}" r="${br}" fill="${bc}" opacity="${bop}"/>`
  }).join('')

  // ── Foreground grass blades (shallow depth of field) ──
  const fgGrass = Array.from({ length: 20 }, () => {
    const gx = rnd() * 600
    const gy2 = 270 + rnd() * 30
    const gh = 8 + rnd() * 18
    const gw = 1 + rnd() * 2
    const lean = -5 + rnd() * 10
    return `<line x1="${gx}" y1="${gy2}" x2="${gx + lean}" y2="${gy2 - gh}" stroke="#2a7a3a" stroke-width="${gw}" stroke-linecap="round" opacity="${0.15 + rnd() * 0.25}"/>`
  }).join('')

  // ── Atmospheric haze layer ──
  const hazeLayers = `
    <rect x="0" y="${horizon - 8}" width="600" height="20" fill="rgba(180,200,220,0.06)"/>
    <rect x="0" y="${horizon - 3}" width="600" height="10" fill="rgba(255,255,220,0.04)"/>`

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300" style="width:100%;border-radius:8px;overflow:hidden">
  <defs>
    <!-- Dramatic dusk sky gradient -->
    <linearGradient id="sky${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0a0e1a"/>
      <stop offset="30%" stop-color="#14203a"/>
      <stop offset="65%" stop-color="#1e3050"/>
      <stop offset="85%" stop-color="#2a4060"/>
      <stop offset="100%" stop-color="#3a4a55"/>
    </linearGradient>
    <!-- Lush pitch with warm/cool variation -->
    <linearGradient id="grass${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1f6b35"/>
      <stop offset="40%" stop-color="#237a3c"/>
      <stop offset="100%" stop-color="#1a5a28"/>
    </linearGradient>
    <!-- Heavy cinematic vignette -->
    <radialGradient id="vig${uid}" cx="50%" cy="48%" r="52%">
      <stop offset="0%" stop-color="transparent"/>
      <stop offset="65%" stop-color="rgba(0,0,0,0.15)"/>
      <stop offset="100%" stop-color="rgba(0,0,0,0.7)"/>
    </radialGradient>
    <!-- Warm spotlight from floodlights -->
    <radialGradient id="warm${uid}" cx="50%" cy="20%" r="60%">
      <stop offset="0%" stop-color="rgba(255,230,150,0.1)"/>
      <stop offset="50%" stop-color="rgba(255,200,100,0.03)"/>
      <stop offset="100%" stop-color="transparent"/>
    </radialGradient>
    <!-- Cool fill from sky -->
    <radialGradient id="cool${uid}" cx="50%" cy="90%" r="60%">
      <stop offset="0%" stop-color="rgba(100,150,220,0.05)"/>
      <stop offset="100%" stop-color="transparent"/>
    </radialGradient>
    <!-- Stadium roof shadow -->
    <linearGradient id="roofShade${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="rgba(0,0,0,0.4)"/>
      <stop offset="100%" stop-color="transparent"/>
    </linearGradient>
    <!-- Floodlight beam gradient -->
    <linearGradient id="beam${uid}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="rgba(255,240,180,0.12)"/>
      <stop offset="100%" stop-color="rgba(255,240,180,0)"/>
    </linearGradient>
    <filter id="blur${uid}"><feGaussianBlur stdDeviation="2"/></filter>
    <filter id="dof${uid}"><feGaussianBlur stdDeviation="0.4"/></filter>
    <filter id="fgblur${uid}"><feGaussianBlur stdDeviation="2.5"/></filter>
    <filter id="glow${uid}"><feGaussianBlur stdDeviation="4"/></filter>
    <filter id="haze${uid}"><feGaussianBlur stdDeviation="1.2"/></filter>
    <clipPath id="stadClip${uid}"><rect x="0" y="0" width="600" height="${horizon}"/></clipPath>
  </defs>

  <!-- Sky -->
  <rect width="600" height="300" fill="url(#sky${uid})"/>

  <!-- Stadium architecture -->
  <g clip-path="url(#stadClip${uid})">
    <!-- Stadium roof structure -->
    <polygon points="0,18 300,8 600,18 600,26 0,26" fill="#181828"/>
    <line x1="0" y1="26" x2="600" y2="26" stroke="#252540" stroke-width="2"/>
    <!-- Roof overhang shadow -->
    <rect x="0" y="26" width="600" height="8" fill="url(#roofShade${uid})"/>
    <!-- Upper deck (dark seats) -->
    <rect x="0" y="26" width="600" height="28" fill="#151525"/>
    <!-- Upper crowd -->
    <g filter="url(#blur${uid})">${crowdRows.slice(0, 35).join('')}</g>
    <!-- Tier divider / balcony -->
    <rect x="0" y="50" width="600" height="3" fill="#2a2a40"/>
    <rect x="0" y="53" width="600" height="1" fill="#3a3a55" opacity="0.5"/>
    <!-- Lower deck -->
    <rect x="0" y="53" width="600" height="32" fill="#121222"/>
    <!-- Lower crowd -->
    <g filter="url(#blur${uid})" opacity="0.9">${crowdRows.slice(35, 65).join('')}</g>
    <!-- Front row / advertising boards -->
    <rect x="0" y="84" width="600" height="4" fill="#222238"/>
    <rect x="0" y="84" width="600" height="4" fill="rgba(255,255,255,0.03)"/>
    <!-- Ad boards - subtle colored strips -->
    ${Array.from({ length: 12 }, (_, i) => {
      const ax = i * 52 + rnd() * 8
      const aclr = ['#c22', '#22c', '#2a2', '#cc2', '#c6c', '#2cc'][Math.floor(rnd() * 6)]
      return `<rect x="${ax}" y="84" width="${30 + rnd() * 15}" height="3.5" fill="${aclr}" opacity="0.15" rx="0.5"/>`
    }).join('')}
    <!-- Front row fans (closest) -->
    <g filter="url(#haze${uid})">${crowdRows.slice(65).join('')}</g>
  </g>

  <!-- Floodlights with glow halos -->
  ${floodSvg}

  <!-- Floodlight beams (dramatic light shafts) -->
  <polygon points="36,8 -20,${horizon + 40} 100,${horizon + 40}" fill="url(#beam${uid})" opacity="0.6"/>
  <polygon points="180,6 130,${horizon + 40} 230,${horizon + 40}" fill="url(#beam${uid})" opacity="0.4"/>
  <polygon points="420,6 370,${horizon + 40} 470,${horizon + 40}" fill="url(#beam${uid})" opacity="0.4"/>
  <polygon points="564,8 500,${horizon + 40} 620,${horizon + 40}" fill="url(#beam${uid})" opacity="0.6"/>

  <!-- Bokeh circles (lens effects) -->
  ${bokeh}

  <!-- Pitch surface -->
  <rect x="0" y="${horizon}" width="600" height="${pitchH}" fill="url(#grass${uid})"/>
  <!-- Mow stripes (perspective) -->
  ${Array.from({ length: 10 }, (_, i) => {
    const sx = i * 65 - 15
    return `<polygon points="${sx},${horizon} ${sx + 32},${horizon} ${sx + 28 + i * 2},300 ${sx - 4 + i * 2},300" fill="rgba(255,255,255,0.018)"/>`
  }).join('')}
  <!-- Pitch line markings -->
  <line x1="0" y1="${horizon + 3}" x2="600" y2="${horizon + 3}" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
  <!-- Touchline (sideline) -->
  <line x1="0" y1="${groundY + 20}" x2="600" y2="${groundY + 20}" stroke="rgba(255,255,255,0.045)" stroke-width="0.8"/>
  <!-- Halfway line (perspective) -->
  <line x1="300" y1="${horizon + 3}" x2="300" y2="${groundY + 20}" stroke="rgba(255,255,255,0.04)" stroke-width="0.7"/>
  <!-- Center circle (perspective: ellipse) -->
  <ellipse cx="300" cy="${horizon + (groundY + 20 - horizon) * 0.5}" rx="40" ry="${(groundY + 20 - horizon) * 0.18}" fill="none" stroke="rgba(255,255,255,0.035)" stroke-width="0.7"/>
  <!-- Left penalty box (perspective trapezoid) -->
  <polygon points="0,${horizon + 8} 95,${horizon + 10} 80,${groundY + 14} 0,${groundY + 16}" fill="none" stroke="rgba(255,255,255,0.035)" stroke-width="0.6"/>
  <!-- Right penalty box (perspective trapezoid) -->
  <polygon points="600,${horizon + 8} 505,${horizon + 10} 520,${groundY + 14} 600,${groundY + 16}" fill="none" stroke="rgba(255,255,255,0.035)" stroke-width="0.6"/>

  <!-- Scene elements (goal posts, corner flags, etc.) -->
  ${sceneElements}

  <!-- Atmospheric haze at pitch-crowd boundary -->
  ${hazeLayers}

  <!-- Warm floodlight wash -->
  <rect width="600" height="300" fill="url(#warm${uid})"/>
  <!-- Cool ambient fill -->
  <rect width="600" height="300" fill="url(#cool${uid})"/>

  <!-- Player figures with slight DOF -->
  <g filter="url(#dof${uid})">
  ${figures}
  </g>

  <!-- Ball -->
  ${ballSvg}

  <!-- Extra effects (motion blur, particles) -->
  ${extraElements}

  <!-- Foreground out-of-focus grass blades (shallow DOF) -->
  <g filter="url(#fgblur${uid})">${fgGrass}</g>

  <!-- Heavy cinematic vignette -->
  <rect width="600" height="300" fill="url(#vig${uid})"/>

  <!-- Cinematic caption bar with gradient -->
  <rect x="0" y="252" width="600" height="48" fill="rgba(0,0,0,0.85)"/>
  <rect x="0" y="250" width="600" height="4" fill="rgba(0,0,0,0.4)"/>
  <text x="18" y="274" fill="white" font-size="12" font-weight="800" font-family="system-ui" letter-spacing="0.5">${hName} ${s[0]} \u2013 ${s[1]} ${aName}</text>
  <text x="582" y="274" text-anchor="end" fill="rgba(255,255,255,0.45)" font-size="10" font-style="italic" font-family="system-ui">${caption}</text>
  <text x="18" y="291" fill="rgba(255,255,255,0.2)" font-size="7.5" font-family="monospace" letter-spacing="1">${CONFIG.league.shortName} SEASON ${seedSeason} \u2022 MATCHDAY ${seedMd} \u2022 \u{1F4F7} ${CONFIG.league.shortName} MEDIA</text>
</svg>`
}


// Two "photographs" per match: the fact-driven moment, then a different one.
function matchStills(match, homeTeam, awayTeam, seedKey) {
  const t1 = chooseMoment(match, FACES.mulberry32(seedFor(seedKey || 'x', 'moment')))
  const others = MOMENT_TYPES.filter(t => t !== t1)
  const t2 = others[seedFor(seedKey || 'x', 'second') % others.length]
  return [generateMatchStill(match, homeTeam, awayTeam, t1, seedKey), generateMatchStill(match, homeTeam, awayTeam, t2, seedKey + '-2')]
}

module.exports = { generateMatchSVG, generateMatchStill, matchStills, chooseMoment, MOMENT_TYPES, seedFor }
