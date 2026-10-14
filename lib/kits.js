// Shared kit artwork for the website, downloads and photographic references.
// Designs follow stable club IDs; legacy saves can still resolve by name.
const CLUBS = [
  ['club_4eb0c508-42e8-475c-8071-1166011f7a5c', 'Concinia Girr', 'pinstripes', 'chevron', 'sash', '#f3efe5'],
  ['club_c6b92166-0781-49c1-9013-8257e6d8fc89', 'Puzi Rell', 'stripes', 'centre', 'sash', '#f3efe5'],
  ['club_c5ac5e20-c49e-45c3-9c89-f2b72554caaf', 'O Girr', 'shoulders', 'sash', 'pinstripes', '#142443'],
  ['club_5c7caec5-d8f7-4214-b793-d4b6047b5a17', 'Kiel Torn', 'pinstripes', 'chevron', 'twin', '#f5f0e5'],
  ['club_6cec8ef6-8af2-4916-919c-007146360792', 'O Torn', 'centre', 'shoulders', 'sash', '#253344'],
  ['club_ce650bdd-8c41-44d9-b733-07894266a5e8', 'A C Π Labornis City', 'twin', 'sash', 'chevron', '#172f29'],
  ['club_308a4b79-3f7e-4337-959d-21879fef7713', 'O Labornis City', 'hoops', 'pinstripes', 'centre', '#f2e8d5'],
  ['club_650ea488-6d6d-4499-8107-563fdddfe661', 'Red Digg', 'pinstripes', 'band', 'sash', '#eee6d8'],
  ['club_e17dcb30-43dc-49ba-8fc9-92876ed1c4d4', 'A C Π Rell', 'stripes', 'twin', 'chevron', '#708dba', '#f3efe5'],
  ['club_76c2a968-b068-483c-ba80-54d563bca17f', 'Verayet Olympus', 'chevron', 'pinstripes', 'sash', '#142e35'],
  ['club_58f0ca0d-85a6-46de-9063-d885e4a92251', 'A C Π Qued', 'sash', 'centre', 'twin', '#f4efe8'],
  ['club_3fc17079-47f7-4524-b557-845633558aa7', 'L. B. Rann', 'hoops', 'twin', 'pinstripes', '#18352a'],
  ['club_e3d98d19-4a84-4c3e-9bb5-7849f888f8d7', 'O Rell', 'centre', 'chevron', 'sash', '#f1f0e8'],
  ['club_a174f338-cb67-4d7a-91f4-31856e1bb51f', 'Puzi Rann', 'diagonal', 'band', 'twin', '#faf3e7', '#143c47'],
  ['club_2e2910d3-21cf-49b9-b899-4ac9ef905cf0', 'Kvarianus Bogues', 'twin', 'chevron', 'sash', '#eceee2'],
];
const PATTERNS = { pinstripes: 'Fine pinstripes', stripes: 'Classic stripes', shoulders: 'Contrast shoulders', sash: 'Diagonal sash', centre: 'Central stripe', twin: 'Twin stripes', hoops: 'Heritage hoops', chevron: 'Chest chevron', band: 'Chest band', diagonal: 'Diagonal rhythm' };
const VARIANTS = ['home', 'away', 'third'];
const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
function color(value, fallback = '#243b53') {
  if (!/^#(?:[a-f0-9]{3}|[a-f0-9]{6})$/i.test(value || '')) return fallback;
  return (value.length === 4 ? '#' + [...value.slice(1)].map(c => c + c).join('') : value).toLowerCase();
}
function hash(value) { let n = 2166136261; for (const c of String(value)) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return n >>> 0; }
function luminance(hex) {
  const rgb = color(hex).slice(1).match(/../g).map(n => parseInt(n, 16) / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4);
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}
function contrast(a, b) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
function ink(base) { return contrast(base, '#ffffff') >= contrast(base, '#000000') ? '#ffffff' : '#000000'; }
function getKit(team = {}, variant = 'home') {
  if (!VARIANTS.includes(variant)) variant = 'home';
  const primary = color(team.colors?.primary), secondary = color(team.colors?.secondary, '#e7e9ed');
  const seed = hash(team.id || team.name || 'club');
  const profile = CLUBS.find(p => p[0] === team.id) || (!team.id && CLUBS.find(p => p[1] === team.name));
  const patterns = Object.keys(PATTERNS);
  const pattern = profile ? profile[2 + VARIANTS.indexOf(variant)] : patterns[(seed + VARIANTS.indexOf(variant) * 3) % patterns.length];
  // A light/dark alternative is essential when a club's two colours are similar.
  const alternate = contrast(primary, secondary) < 2 ? (luminance(primary) < .3 ? '#f3efe5' : '#18313c') : secondary;
  const base = variant === 'home' ? primary : variant === 'away' ? (profile ? profile[6] || secondary : alternate) : (profile?.[5] || (luminance(primary) < .3 ? '#e6e9df' : '#172d40'));
  const trim = variant === 'home' ? secondary : primary;
  const accent = variant === 'third' ? secondary : ink(base);
  const shorts = variant === 'home' ? (luminance(secondary) > .7 ? secondary : primary) : variant === 'away' ? base : primary;
  const abbreviation = String(team.abbreviation || (team.name || 'Club').split(/\s+/).map(n => n[0]).join('')).slice(0, 4).toUpperCase();
  return { variant, label: variant[0].toUpperCase() + variant.slice(1), pattern, design: PATTERNS[pattern], base: color(base), trim, accent, sleeves: variant === 'home' ? secondary : color(base), shorts, socks: variant === 'third' ? color(base) : shorts, ink: ink(base), abbreviation, name: String(team.name || 'Club').slice(0, 100) };
}
// Pattern coordinates use the same 200 × 150 shirt canvas in every output.
function patternSvg(kit) {
  const c = kit.trim, a = kit.accent;
  switch (kit.pattern) {
    case 'stripes': return [58, 88, 118].map(x => `<path d="M${x} 18v125" stroke="${c}" stroke-width="14"/>`).join('');
    case 'pinstripes': return [65, 79, 93, 107, 121, 135].map(x => `<path d="M${x} 18v125" stroke="${c}" stroke-width="1.5"/>`).join('');
    case 'sash': return `<path d="M49 28l104 99" stroke="${a}" stroke-width="26"/><path d="M49 28l104 99" stroke="${c}" stroke-width="19"/>`;
    case 'centre': return `<path d="M100 18v125" stroke="${a}" stroke-width="28"/><path d="M100 18v125" stroke="${c}" stroke-width="20"/>`;
    case 'twin': return `<path d="M76 18v125m11-125v125" stroke="${c}" stroke-width="5"/><path d="M94 18v125" stroke="${a}" stroke-width="1.5"/>`;
    case 'hoops': return [56, 84, 112].map(y => `<path d="M50 ${y}h100" stroke="${c}" stroke-width="10"/>`).join('');
    case 'chevron': return `<path d="M50 39l50 28 50-28" fill="none" stroke="${a}" stroke-width="18"/><path d="M50 35l50 28 50-28" fill="none" stroke="${c}" stroke-width="12"/>`;
    case 'band': return `<path d="M50 63h100" stroke="${a}" stroke-width="28"/><path d="M50 63h100" stroke="${c}" stroke-width="20"/>`;
    case 'diagonal': return [0, 22, 44, 66, 88, 110].map(y => `<path d="M50 ${y}l100 44" stroke="${c}" stroke-width="4" opacity=".8"/>`).join('');
    default: return `<path d="M52 28l24 8m48 0 24-8" stroke="${c}" stroke-width="12"/>`;
  }
}
let instance = 0;
function renderKit(team, variant = 'home', options = {}) {
  const k = getKit(team, variant), back = options.view === 'back', full = options.full !== false;
  const width = Math.max(24, Math.min(2400, Number(options.width) || 200));
  const id = 'lfa-kit-' + (++instance);
  const height = full ? 286 : 150;
  const outline = 'M79 17Q100 25 121 17L144 26 163 40 177 68 153 81 143 64 145 137Q100 145 55 137L57 64 47 81 23 68 37 40 56 26Z';
  const body = 'M62 24L79 17Q100 25 121 17L138 24 143 64 145 137Q100 145 55 137L57 64Z';
  const number = Math.max(1, Math.min(99, Math.round(Number(options.number) || 6)));
  const label = `${k.name} — ${k.label} kit, ${back ? 'back' : 'front'}. ${k.design}.`;
  const crest = `<path d="M117 42h15v10q0 7-7.5 10-7.5-3-7.5-10Z" fill="${k.trim}" stroke="${ink(k.trim)}" stroke-width=".8"/><text x="124.5" y="53" text-anchor="middle" font-size="4.2" font-weight="800" fill="${ink(k.trim)}">${escape(k.abbreviation)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 ${height}" width="${width}" height="${width * height / 200}" role="img" aria-labelledby="${id}-title" font-family="Arial, sans-serif"><title id="${id}-title">${escape(label)}</title>
  <defs><clipPath id="${id}-body"><path d="${body}"/></clipPath><clipPath id="${id}-shirt"><path d="${outline}"/></clipPath>
  <linearGradient id="${id}-light" x1="0" x2="1"><stop stop-color="#000" stop-opacity=".2"/><stop offset=".2" stop-color="#fff" stop-opacity=".09"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#fff" stop-opacity=".06"/><stop offset="1" stop-color="#000" stop-opacity=".2"/></linearGradient>
  <pattern id="${id}-weave" width="4" height="4" patternUnits="userSpaceOnUse"><path d="M0 1h4M1 0v4" stroke="#fff" stroke-opacity=".055" stroke-width=".5"/></pattern></defs>
  <path d="${outline}" transform="translate(0 2)" fill="#000" opacity=".14"/>
  <path d="${outline}" fill="${k.base}" stroke="#172334" stroke-opacity=".35" stroke-width=".8"/>
  <path d="M62 24L56 26 37 40 23 68 47 81 57 64ZM138 24L144 26 163 40 177 68 153 81 143 64Z" fill="${k.sleeves}"/>
  <g clip-path="url(#${id}-body)">${back ? '' : patternSvg(k)}</g>
  <g clip-path="url(#${id}-shirt)"><path d="M24 64l25 13m102 0 25-13" fill="none" stroke="${k.trim}" stroke-width="7"/><path d="M24 64l25 13m102 0 25-13" fill="none" stroke="${k.accent}" stroke-width="1.4"/><path d="M58 65l5 65m79-65-5 65" stroke="${k.trim}" stroke-width="3" opacity=".75"/><path d="${outline}" fill="url(#${id}-weave)"/><path d="${outline}" fill="url(#${id}-light)"/></g>
  <path d="M79 17Q100 ${back ? 28 : 46} 121 17" fill="#172334" stroke="${k.trim}" stroke-width="5"/><path d="M80 18Q100 ${back ? 26 : 39} 120 18" fill="none" stroke="${k.accent}" stroke-width="1.3"/>
  <path d="M60 132q40 6 80 0M62 26l-5 38m81-38 5 38" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".6"/>
  ${back ? `<text x="100" y="52" fill="${k.ink}" font-size="8" text-anchor="middle" letter-spacing="2" font-weight="700">${escape(k.abbreviation)}</text><text x="100" y="108" fill="${k.ink}" font-size="54" text-anchor="middle" font-weight="800">${number}</text><path d="M93 120h14" stroke="${k.trim}" stroke-width="2"/>` : `${crest}<path d="M69 48l5-4 5 4-5 4Z" fill="${k.ink}"/><rect x="80" y="76" width="40" height="16" rx="3" fill="${k.base}" fill-opacity=".92"/><text x="100" y="86.5" fill="${k.ink}" font-size="9" font-weight="800" text-anchor="middle" letter-spacing="1.3">${escape(k.abbreviation)}</text><path d="M72 126h8" stroke="${k.accent}" stroke-width="2"/>`}
  ${full ? `<path d="M59 153q41 5 82 0l7 52-41 2-7-30-7 30-41-2Z" fill="${k.shorts}" stroke="#172334" stroke-opacity=".35" stroke-width=".8"/><path d="M60 155q40 5 80 0" fill="none" stroke="${k.trim}" stroke-width="4"/><path d="M60 160l-5 40m85-40 5 40" stroke="${k.trim}" stroke-width="4"/><path d="M57 200l33 2m20 0 33-2" stroke="${k.accent}" stroke-width="1.4"/><path d="M59 153q41 5 82 0l7 52-41 2-7-30-7 30-41-2Z" fill="url(#${id}-light)"/><text x="126" y="185" fill="${ink(k.shorts)}" text-anchor="middle" font-size="10" font-weight="800">${number}</text><path d="M71 161l-2 11m4-11 2 11" stroke="${ink(k.shorts)}" stroke-width="1"/>
  ${[61, 119].map(x => `<path d="M${x} 221h20l-2 42 7 8q3 7-4 7h-24q-4-5 2-10Z" fill="${k.socks}" stroke="#172334" stroke-opacity=".35" stroke-width=".8"/><path d="M${x} 225h20m-20 6h20" stroke="${k.trim}" stroke-width="3"/><path d="M${x + 7} 242h6" stroke="${ink(k.socks)}" stroke-width="2"/>`).join('')}` : ''}</svg>`;
}
function describeKit(team, variant = 'home') {
  const k = getKit(team, variant);
  return `${k.label} kit: ${k.base} shirt, ${k.design.toLowerCase()} in ${k.trim}, ${k.shorts} shorts and ${k.socks} socks`;
}
module.exports = { VARIANTS, getKit, renderKit, describeKit, contrast };
