// ---------------------------------------------------------------------------
// lib/faces.js — one appearance record, one head renderer.
// Pure CommonJS, no DOM, no requires: build-site.js inlines this file into the
// SPA as FACES; serve-cards.js and cards.js require() it.
// ---------------------------------------------------------------------------

// Same algorithm as the historical cards.js hashStr — keep it byte-for-byte.
function hashStr(str) {
  let h = 0
  for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0
  return Math.abs(h)
}

// Deterministic PRNG: rnd() in [0, 1), same sequence for the same seed.
function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── Diverse appearance palettes (moved from serve-cards.js generateMatchStill) ──
// Broad realistic skin-tone spectrum (pale → deep)
const SKINS = [
  '#f6d9bd', '#ecc6a4', '#e4b088', '#d9a377', '#cc9064',
  '#b97b4e', '#a4683d', '#8a5230', '#6e3e22', '#553018',
  '#3d2210', '#f4c7a0', '#d4a373', '#c68642', '#8d5524'
]
// Hair colors: black/brown spectrum plus blondes, reds, greys
const HAIR_COLORS = [
  '#0a0605', '#14090a', '#1a0e05', '#2b1b0f', '#3d2410',
  '#4a2d17', '#6b3e1a', '#8b5a2b', '#a67342', '#c79b52',
  '#d4a574', '#e8c67a', '#f0d89c', '#9c3424', '#b84040',
  '#4a4a4a', '#6c6c6c', '#9a9a9a', '#d4d4d4'
]
// Hairstyles (bald is weighted 2x by appearing twice)
const HAIR_STYLES = ['buzz', 'short', 'fade', 'medium', 'long', 'ponytail', 'curly', 'afro', 'bald', 'bald', 'bun', 'locks']
// Build multipliers (thickness of body and limbs)
const BUILDS = [0.82, 0.88, 0.94, 1.0, 1.0, 1.06, 1.12, 1.2]
// Face-shape subtle variants
const FACE_SHAPES = ['oval', 'oval', 'round', 'square', 'long']
const EYE_COLORS = ['#2a1808', '#3d2410', '#5b3a1a', '#2a5a8a', '#3a7050', '#555']

// Roll a full appearance from a rnd() source. kind: 'player' (all fields) | 'coach' (head-only subset).
function rollAppearance(rnd, kind) {
  const pick = a => a[Math.floor(rnd() * a.length)]
  if (kind === 'coach') {
    return { skin: pick(SKINS), hair: pick(HAIR_COLORS), style: pick(HAIR_STYLES), face: pick(FACE_SHAPES), eyeColor: pick(EYE_COLORS) }
  }
  return {
    skin: pick(SKINS),
    hair: pick(HAIR_COLORS),
    style: pick(HAIR_STYLES),
    build: pick(BUILDS),
    beard: rnd() < 0.22,
    stubble: rnd() < 0.18,
    face: pick(FACE_SHAPES),
    heightMod: Math.round((0.91 + rnd() * 0.18) * 1000) / 1000,  // ±9% height variance
    eyeColor: pick(EYE_COLORS),
    number: 1 + Math.floor(rnd() * 98)
  }
}

// Persist-on-miss: a person keeps the first appearance ever rolled for them.
// seed = hashStr(name + '|' + salt) so the same name on two teams gets two faces.
function ensureAppearance(person, kind, salt) {
  kind = kind || 'player'
  salt = salt || ''
  if (!person.appearance) {
    const seed = hashStr(person.name + '|' + salt)
    person.appearance = Object.assign({ seed }, rollAppearance(mulberry32(seed), kind))
  }
  return person.appearance
}

// Render a head with facial features + hair + optional beard/stubble
// cx/cy = head center, r = head radius, app = appearance object, tilt = optional rotation
function renderHead(cx, cy, r, app, tilt) {
  const skin = app.skin
  const hair = app.hair
  const style = app.style || 'short'
  const face = app.face || 'oval'
  const eye = app.eyeColor || '#2a1808'

  // Face geometry varies with shape
  let rx = r, ry = r
  if (face === 'long') { ry = r * 1.12; rx = r * 0.92 }
  else if (face === 'round') { rx = r * 1.05; ry = r * 0.98 }
  else if (face === 'square') { rx = r * 1.0; ry = r * 1.02 }

  let svg = ''
  const wrap = s => tilt ? `<g transform="rotate(${tilt} ${cx} ${cy})">${s}</g>` : s

  // Head base
  svg += `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${skin}"/>`
  // Subtle side shading (light from top-left)
  svg += `<ellipse cx="${cx + rx * 0.35}" cy="${cy + ry * 0.1}" rx="${rx * 0.55}" ry="${ry * 0.75}" fill="rgba(0,0,0,0.12)"/>`
  svg += `<ellipse cx="${cx - rx * 0.35}" cy="${cy - ry * 0.35}" rx="${rx * 0.4}" ry="${ry * 0.3}" fill="rgba(255,255,255,0.08)"/>`
  // Neck shading at bottom
  svg += `<ellipse cx="${cx}" cy="${cy + ry * 0.95}" rx="${rx * 0.55}" ry="${ry * 0.18}" fill="rgba(0,0,0,0.18)"/>`

  // Eyebrows (small darker hair strokes)
  if (r >= 4.5) {
    svg += `<rect x="${cx - rx * 0.6}" y="${cy - ry * 0.05}" width="${rx * 0.35}" height="${Math.max(1, r * 0.1)}" fill="${hair}" rx="0.5" opacity="0.9"/>`
    svg += `<rect x="${cx + rx * 0.25}" y="${cy - ry * 0.05}" width="${rx * 0.35}" height="${Math.max(1, r * 0.1)}" fill="${hair}" rx="0.5" opacity="0.9"/>`
  }

  // Eyes (only if head big enough to draw)
  if (r >= 4) {
    svg += `<circle cx="${cx - rx * 0.38}" cy="${cy + ry * 0.08}" r="${Math.max(0.7, r * 0.11)}" fill="${eye}"/>`
    svg += `<circle cx="${cx + rx * 0.38}" cy="${cy + ry * 0.08}" r="${Math.max(0.7, r * 0.11)}" fill="${eye}"/>`
    // Eye highlights (tiny white dot)
    if (r >= 5) {
      svg += `<circle cx="${cx - rx * 0.38 + 0.6}" cy="${cy + ry * 0.08 - 0.4}" r="${r * 0.04}" fill="rgba(255,255,255,0.8)"/>`
      svg += `<circle cx="${cx + rx * 0.38 + 0.6}" cy="${cy + ry * 0.08 - 0.4}" r="${r * 0.04}" fill="rgba(255,255,255,0.8)"/>`
    }
  }

  // Nose hint
  if (r >= 5) {
    svg += `<path d="M${cx - rx * 0.08} ${cy + ry * 0.2} Q${cx} ${cy + ry * 0.45} ${cx + rx * 0.08} ${cy + ry * 0.35}" stroke="rgba(0,0,0,0.25)" stroke-width="${r * 0.06}" fill="none" stroke-linecap="round"/>`
  }

  // Mouth
  if (r >= 4.5) {
    svg += `<path d="M${cx - rx * 0.22} ${cy + ry * 0.55} Q${cx} ${cy + ry * 0.62} ${cx + rx * 0.22} ${cy + ry * 0.55}" stroke="rgba(70,25,25,0.55)" stroke-width="${Math.max(0.6, r * 0.07)}" fill="none" stroke-linecap="round"/>`
  }

  // Ears (small, subtle)
  if (r >= 5 && style !== 'long' && style !== 'bun' && style !== 'curly' && style !== 'afro') {
    svg += `<ellipse cx="${cx - rx * 1.0}" cy="${cy + ry * 0.15}" rx="${rx * 0.12}" ry="${ry * 0.22}" fill="${skin}"/>`
    svg += `<ellipse cx="${cx + rx * 1.0}" cy="${cy + ry * 0.15}" rx="${rx * 0.12}" ry="${ry * 0.22}" fill="${skin}"/>`
    svg += `<ellipse cx="${cx - rx * 1.0}" cy="${cy + ry * 0.2}" rx="${rx * 0.06}" ry="${ry * 0.1}" fill="rgba(0,0,0,0.2)"/>`
    svg += `<ellipse cx="${cx + rx * 1.0}" cy="${cy + ry * 0.2}" rx="${rx * 0.06}" ry="${ry * 0.1}" fill="rgba(0,0,0,0.2)"/>`
  }

  // Stubble / beard
  if (app.beard) {
    svg += `<path d="M ${cx - rx * 0.78} ${cy + ry * 0.3} Q ${cx - rx * 0.55} ${cy + ry * 1.05} ${cx} ${cy + ry * 1.1} Q ${cx + rx * 0.55} ${cy + ry * 1.05} ${cx + rx * 0.78} ${cy + ry * 0.3} Q ${cx + rx * 0.45} ${cy + ry * 0.55} ${cx} ${cy + ry * 0.6} Q ${cx - rx * 0.45} ${cy + ry * 0.55} ${cx - rx * 0.78} ${cy + ry * 0.3} Z" fill="${hair}" opacity="0.88"/>`
    // Moustache
    svg += `<path d="M ${cx - rx * 0.3} ${cy + ry * 0.48} Q ${cx} ${cy + ry * 0.55} ${cx + rx * 0.3} ${cy + ry * 0.48}" stroke="${hair}" stroke-width="${Math.max(1, r * 0.14)}" fill="none" stroke-linecap="round" opacity="0.9"/>`
  } else if (app.stubble && r >= 4.5) {
    svg += `<ellipse cx="${cx}" cy="${cy + ry * 0.65}" rx="${rx * 0.7}" ry="${ry * 0.28}" fill="${hair}" opacity="0.22"/>`
  }

  // Hair — style-dependent
  if (style === 'bald') {
    // No hair — slight scalp highlight
    svg += `<ellipse cx="${cx}" cy="${cy - ry * 0.45}" rx="${rx * 0.45}" ry="${ry * 0.15}" fill="rgba(255,255,255,0.12)"/>`
  } else if (style === 'buzz') {
    svg += `<path d="M ${cx - rx * 0.95} ${cy - ry * 0.1} Q ${cx} ${cy - ry * 1.0} ${cx + rx * 0.95} ${cy - ry * 0.1} L ${cx + rx * 0.85} ${cy - ry * 0.25} Q ${cx} ${cy - ry * 0.55} ${cx - rx * 0.85} ${cy - ry * 0.25} Z" fill="${hair}" opacity="0.82"/>`
  } else if (style === 'fade') {
    svg += `<path d="M ${cx - rx * 0.95} ${cy - ry * 0.15} Q ${cx} ${cy - ry * 1.1} ${cx + rx * 0.95} ${cy - ry * 0.15} L ${cx + rx * 0.9} ${cy - ry * 0.3} Q ${cx} ${cy - ry * 0.6} ${cx - rx * 0.9} ${cy - ry * 0.3} Z" fill="${hair}"/>`
    // Tapered sides (fade)
    svg += `<path d="M ${cx - rx * 0.95} ${cy - ry * 0.15} L ${cx - rx * 0.85} ${cy + ry * 0.15}" stroke="${hair}" stroke-width="${r * 0.2}" opacity="0.3"/>`
    svg += `<path d="M ${cx + rx * 0.95} ${cy - ry * 0.15} L ${cx + rx * 0.85} ${cy + ry * 0.15}" stroke="${hair}" stroke-width="${r * 0.2}" opacity="0.3"/>`
  } else if (style === 'short') {
    svg += `<path d="M ${cx - rx * 1.02} ${cy - ry * 0.05} Q ${cx} ${cy - ry * 1.15} ${cx + rx * 1.02} ${cy - ry * 0.05} L ${cx + rx * 0.88} ${cy - ry * 0.35} Q ${cx} ${cy - ry * 0.55} ${cx - rx * 0.88} ${cy - ry * 0.35} Z" fill="${hair}"/>`
  } else if (style === 'medium') {
    svg += `<path d="M ${cx - rx * 1.1} ${cy + ry * 0.15} Q ${cx - rx * 1.2} ${cy - ry * 0.8} ${cx} ${cy - ry * 1.15} Q ${cx + rx * 1.2} ${cy - ry * 0.8} ${cx + rx * 1.1} ${cy + ry * 0.15} L ${cx + rx * 0.85} ${cy - ry * 0.15} Q ${cx} ${cy - ry * 0.4} ${cx - rx * 0.85} ${cy - ry * 0.15} Z" fill="${hair}"/>`
  } else if (style === 'long') {
    svg += `<path d="M ${cx - rx * 1.15} ${cy - ry * 0.3} Q ${cx - rx * 1.3} ${cy + ry * 0.9} ${cx - rx * 0.8} ${cy + ry * 1.1} L ${cx - rx * 0.55} ${cy - ry * 0.2} L ${cx + rx * 0.55} ${cy - ry * 0.2} L ${cx + rx * 0.8} ${cy + ry * 1.1} Q ${cx + rx * 1.3} ${cy + ry * 0.9} ${cx + rx * 1.15} ${cy - ry * 0.3} Q ${cx} ${cy - ry * 1.2} ${cx - rx * 1.15} ${cy - ry * 0.3} Z" fill="${hair}"/>`
  } else if (style === 'ponytail') {
    svg += `<path d="M ${cx - rx * 1.0} ${cy - ry * 0.1} Q ${cx} ${cy - ry * 1.1} ${cx + rx * 1.0} ${cy - ry * 0.1} L ${cx + rx * 0.88} ${cy - ry * 0.35} Q ${cx} ${cy - ry * 0.55} ${cx - rx * 0.88} ${cy - ry * 0.35} Z" fill="${hair}"/>`
    // Ponytail hanging at back-right
    svg += `<ellipse cx="${cx + rx * 0.95}" cy="${cy + ry * 0.35}" rx="${rx * 0.28}" ry="${ry * 0.55}" fill="${hair}"/>`
  } else if (style === 'bun') {
    svg += `<path d="M ${cx - rx * 1.0} ${cy - ry * 0.1} Q ${cx} ${cy - ry * 1.0} ${cx + rx * 1.0} ${cy - ry * 0.1} L ${cx + rx * 0.88} ${cy - ry * 0.3} Q ${cx} ${cy - ry * 0.5} ${cx - rx * 0.88} ${cy - ry * 0.3} Z" fill="${hair}"/>`
    // Bun on top
    svg += `<circle cx="${cx}" cy="${cy - ry * 1.25}" r="${rx * 0.45}" fill="${hair}"/>`
    svg += `<circle cx="${cx - rx * 0.12}" cy="${cy - ry * 1.35}" r="${rx * 0.08}" fill="rgba(255,255,255,0.15)"/>`
  } else if (style === 'curly') {
    // Cluster of circles for textured hair
    svg += `<circle cx="${cx}" cy="${cy - ry * 0.65}" r="${rx * 0.7}" fill="${hair}"/>`
    svg += `<circle cx="${cx - rx * 0.7}" cy="${cy - ry * 0.35}" r="${rx * 0.35}" fill="${hair}"/>`
    svg += `<circle cx="${cx + rx * 0.7}" cy="${cy - ry * 0.35}" r="${rx * 0.35}" fill="${hair}"/>`
    svg += `<circle cx="${cx - rx * 0.4}" cy="${cy - ry * 0.85}" r="${rx * 0.3}" fill="${hair}"/>`
    svg += `<circle cx="${cx + rx * 0.4}" cy="${cy - ry * 0.85}" r="${rx * 0.3}" fill="${hair}"/>`
  } else if (style === 'afro') {
    svg += `<circle cx="${cx}" cy="${cy - ry * 0.45}" r="${rx * 1.15}" fill="${hair}"/>`
    svg += `<circle cx="${cx - rx * 0.75}" cy="${cy - ry * 0.15}" r="${rx * 0.55}" fill="${hair}"/>`
    svg += `<circle cx="${cx + rx * 0.75}" cy="${cy - ry * 0.15}" r="${rx * 0.55}" fill="${hair}"/>`
    svg += `<circle cx="${cx}" cy="${cy - ry * 1.1}" r="${rx * 0.65}" fill="${hair}"/>`
    // Subtle texture highlights
    svg += `<circle cx="${cx - rx * 0.3}" cy="${cy - ry * 0.8}" r="${rx * 0.18}" fill="rgba(255,255,255,0.06)"/>`
  } else if (style === 'locks') {
    // Dreadlocks / braids
    svg += `<path d="M ${cx - rx * 1.0} ${cy - ry * 0.1} Q ${cx} ${cy - ry * 1.1} ${cx + rx * 1.0} ${cy - ry * 0.1} L ${cx + rx * 0.88} ${cy - ry * 0.35} Q ${cx} ${cy - ry * 0.55} ${cx - rx * 0.88} ${cy - ry * 0.35} Z" fill="${hair}"/>`
    // Individual locks hanging
    for (let li = -2; li <= 2; li++) {
      const lx = cx + li * rx * 0.4
      svg += `<rect x="${lx - rx * 0.12}" y="${cy - ry * 0.3}" width="${rx * 0.24}" height="${ry * 1.3}" rx="${rx * 0.12}" fill="${hair}" opacity="0.9"/>`
    }
  }

  return wrap(svg)
}

module.exports = { hashStr, mulberry32, SKINS, HAIR_COLORS, HAIR_STYLES, BUILDS, FACE_SHAPES, EYE_COLORS, rollAppearance, ensureAppearance, renderHead }
