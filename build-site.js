#!/usr/bin/env node
// ---------------------------------------------------------------------------
// LFA Site Builder — generates a complete SPA from league + history data
// Run: node build-site.js
// ---------------------------------------------------------------------------
const fs = require('fs')
const path = require('path')

const league = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'league.json'), 'utf8'))
const history = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'history.json'), 'utf8'))
const siteDir = path.join(__dirname, 'site')
if (!fs.existsSync(siteDir)) fs.mkdirSync(siteDir, { recursive: true })

// Embed data as JS
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'config.json'), 'utf8'))
const prefs = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'preferences.json'), 'utf8'))
const hallOfFame = league.hallOfFame || { players: [], coaches: [] }
const dataJS = `const LEAGUE=${JSON.stringify(league)};const HISTORY=${JSON.stringify(history)};const CONFIG=${JSON.stringify(config)};const PREFS=${JSON.stringify(prefs)};const HOF=${JSON.stringify(hallOfFame)};`

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${config.league.shortName} — ${config.league.name}</title>
<style>
${CSS()}
</style>
</head>
<body>
<div id="app">
  <nav id="nav"></nav>
  <main id="main"></main>
</div>
<script>
${dataJS}
${APP_JS()}
</script>
</body>
</html>`

fs.writeFileSync(path.join(siteDir, 'index.html'), html)
const sizeMB = (fs.statSync(path.join(siteDir, 'index.html')).size / (1024 * 1024)).toFixed(2)
console.log(`Built site/index.html (${sizeMB} MB)`)

// =========================================================================
function CSS() {
  return `
*{margin:0;padding:0;box-sizing:border-box}
:root{--bg:#0b1220;--card:#131d2e;--card2:#1a2738;--border:rgba(255,255,255,.07);--text:#c8d6e5;--text2:#7f8fa6;--white:#f5f6fa;--accent:#3b82f6;--gold:#fbbf24;--green:#10b981;--red:#ef4444;--purple:#8b5cf6;--cyan:#06b6d4;--orange:#f59e0b}
body{font-family:'Segoe UI',system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--text);min-height:100vh}
a{color:var(--accent);text-decoration:none}a:hover{text-decoration:underline}
#nav{background:#0d1829;border-bottom:1px solid var(--border);padding:0 24px;display:flex;align-items:center;height:56px;position:sticky;top:0;z-index:100}
.nav-logo{font-size:20px;font-weight:800;color:var(--white);margin-right:32px;cursor:pointer;letter-spacing:-0.5px}
.nav-logo span{color:var(--gold)}
.nav-links{display:flex;gap:4px}
.nav-link{padding:8px 16px;border-radius:8px;font-size:14px;font-weight:600;color:var(--text2);cursor:pointer;transition:all .15s}
.nav-link:hover,.nav-link.active{background:rgba(255,255,255,.06);color:var(--white)}
.nav-link.active{background:var(--accent);color:#fff}
#main{max-width:1100px;margin:0 auto;padding:24px}
.page-title{font-size:28px;font-weight:800;color:var(--white);margin-bottom:6px}
.page-sub{font-size:14px;color:var(--text2);margin-bottom:24px}
.breadcrumb{font-size:13px;color:var(--text2);margin-bottom:20px}
.breadcrumb span{cursor:pointer;color:var(--accent)}
.breadcrumb span:hover{text-decoration:underline}

/* Opening Screen */
.os-wrap{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:24px;position:relative;overflow:hidden}
.os-bg{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 30%,#162a4a 0%,#0b1220 70%);z-index:0}
.os-bg::after{content:'';position:absolute;inset:0;background:url("data:image/svg+xml,%3Csvg width='60' height='60' xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle cx='30' cy='30' r='1' fill='%23ffffff08'/%3E%3C/svg%3E") repeat;opacity:.5}
.os-card{position:relative;z-index:1;background:var(--card);border:1px solid var(--border);border-radius:20px;padding:48px 40px;max-width:480px;width:100%;text-align:center;box-shadow:0 24px 80px rgba(0,0,0,.5)}
.os-logo{font-size:48px;font-weight:900;color:var(--white);letter-spacing:-2px;margin-bottom:4px}
.os-logo span{color:var(--gold)}
.os-subtitle{font-size:14px;color:var(--text2);margin-bottom:36px;letter-spacing:1px;text-transform:uppercase}
.os-divider{height:1px;background:var(--border);margin:28px 0}
.os-btn{display:block;width:100%;padding:14px 24px;border-radius:12px;font-size:16px;font-weight:700;cursor:pointer;border:none;font-family:inherit;transition:all .15s;margin-bottom:12px}
.os-btn-primary{background:var(--green);color:#fff}
.os-btn-primary:hover{opacity:.9;transform:translateY(-1px)}
.os-btn-secondary{background:transparent;color:var(--white);border:1px solid var(--border)}
.os-btn-secondary:hover{background:rgba(255,255,255,.05);transform:translateY(-1px)}
.os-btn:disabled{opacity:.4;cursor:not-allowed;transform:none}
.os-season-info{font-size:13px;color:var(--text2);margin-top:4px}
.os-new-section{text-align:left;margin-top:0}
.os-new-section h4{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text2);margin:0 0 10px}
.os-input-row{display:flex;align-items:center;gap:12px;margin-bottom:16px}
.os-input-row label{font-size:13px;color:var(--text);white-space:nowrap}
.os-input-row input{width:80px;padding:8px 10px;background:var(--bg);border:1px solid var(--border);border-radius:8px;color:var(--white);font-size:15px;font-weight:700;text-align:center;font-family:inherit}
.os-back{font-size:13px;color:var(--text2);cursor:pointer;margin-top:8px;display:inline-block}
.os-back:hover{color:var(--white)}

/* Grid */
.grid{display:grid;gap:16px}
.grid-2{grid-template-columns:repeat(auto-fill,minmax(320px,1fr))}
.grid-3{grid-template-columns:repeat(auto-fill,minmax(240px,1fr))}
.grid-4{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}

/* Cards */
.card{background:var(--card);border:1px solid var(--border);border-radius:14px;overflow:hidden;cursor:pointer;transition:transform .15s,box-shadow .15s}
.card:hover{transform:translateY(-3px);box-shadow:0 8px 24px rgba(0,0,0,.3)}
.card-body{padding:18px}
.card-header-bar{padding:14px 18px;display:flex;align-items:center;gap:14px}
.mini-avatar{width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;color:#fff;flex-shrink:0}
.card-name{font-size:16px;font-weight:700;color:var(--white)}
.card-detail{font-size:12px;color:var(--text2);margin-top:2px}
.card-stat-row{display:flex;justify-content:space-between;padding:6px 0;border-top:1px solid var(--border);font-size:13px}
.card-stat-row .label{color:var(--text2)}.card-stat-row .value{color:var(--white);font-weight:600}

/* Player/Coach full card */
.profile{max-width:750px;margin:0 auto}
.profile-header{display:flex;align-items:center;gap:24px;padding:28px;background:var(--card);border-radius:16px;border:1px solid var(--border);margin-bottom:20px;position:relative;overflow:hidden}
.profile-avatar{width:130px;height:130px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:44px;color:#fff;flex-shrink:0;border:3px solid rgba(255,255,255,.15);box-shadow:0 4px 16px rgba(0,0,0,.3)}
.profile-info{flex:1;z-index:1}
.profile-name{font-size:28px;font-weight:800;color:var(--white);margin-bottom:2px}
.profile-team{font-size:15px;color:var(--text2);margin-bottom:8px}
.profile-meta{display:flex;gap:16px;flex-wrap:wrap;font-size:13px;color:var(--text2)}
.profile-meta b{color:var(--text);font-weight:600}
.profile-trophies{font-size:20px;letter-spacing:2px;margin:2px 0 4px;line-height:1.2}
.team-card-trophies{font-size:14px;letter-spacing:1px;vertical-align:middle;margin-left:4px}
.rating-circle{width:64px;height:64px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:800;color:#fff;flex-shrink:0;z-index:1}
.r-high{background:linear-gradient(135deg,#059669,#10b981)}.r-mid{background:linear-gradient(135deg,#d97706,#f59e0b)}.r-low{background:linear-gradient(135deg,#dc2626,#ef4444)}
.captain-badge{display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:700;color:var(--gold);background:rgba(251,191,36,.12);border:1px solid rgba(251,191,36,.25);margin-left:8px;vertical-align:middle}
.section{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px 24px;margin-bottom:16px}
.section-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:var(--text2);margin-bottom:14px}
.skills-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
.skill-item{text-align:center;padding:8px;background:rgba(255,255,255,.02);border-radius:8px}
.skill-val{font-size:20px;font-weight:700}.skill-lbl{font-size:10px;color:var(--text2);text-transform:uppercase;margin-top:2px}
.sk-h{color:var(--green)}.sk-m{color:var(--orange)}.sk-l{color:var(--red)}
.badge{display:inline-flex;padding:5px 12px;border-radius:20px;font-size:12px;font-weight:600;color:#fff;margin:3px}
.champ-badge{display:inline-flex;padding:5px 12px;border-radius:8px;font-size:12px;font-weight:600;color:var(--gold);background:rgba(251,191,36,.1);border:1px solid rgba(251,191,36,.2);margin:3px}
table.stats{width:100%;border-collapse:collapse;font-size:13px}
table.stats th{text-align:center;padding:8px 6px;color:var(--text2);font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.5px;border-bottom:1px solid var(--border)}
table.stats th:first-child{text-align:left}
table.stats td{text-align:center;padding:7px 6px;border-bottom:1px solid rgba(255,255,255,.03)}
table.stats td:first-child{text-align:left;color:var(--text2);font-weight:600}
table.stats tr:hover td{background:rgba(255,255,255,.02)}
table.stats .totals td{font-weight:700;color:var(--white);border-top:2px solid rgba(255,255,255,.1);background:rgba(255,255,255,.02)}

/* Team card */
.team-card{border-radius:14px;overflow:hidden;cursor:pointer;transition:transform .15s,box-shadow .15s;border:1px solid var(--border)}
.team-card:hover{transform:translateY(-3px);box-shadow:0 8px 24px rgba(0,0,0,.3)}
.team-card-header{padding:20px;display:flex;align-items:center;gap:16px;position:relative}
.team-crest{width:56px;height:56px;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:22px;color:#fff;border:2px solid rgba(255,255,255,.2)}
.team-card-name{font-size:18px;font-weight:700;color:#fff}
.team-card-rating{font-size:13px;color:rgba(255,255,255,.7)}
.team-card-stadium{font-size:11px;color:rgba(255,255,255,.5);margin-top:2px}
.profile-stadium{font-size:13px;color:var(--text2);margin-top:2px;display:inline-flex;align-items:center;gap:4px}
.profile-stadium:hover{color:var(--white)}
.stadium-edit-icon{font-size:11px;opacity:.4;transition:opacity .15s}
.profile-stadium:hover .stadium-edit-icon{opacity:1}
.team-card-body{padding:0 20px 16px;display:flex;gap:20px;flex-wrap:wrap}
.team-mini-stat{text-align:center}.team-mini-stat .tv{font-size:18px;font-weight:700;color:#fff}.team-mini-stat .tl{font-size:10px;color:rgba(255,255,255,.5);text-transform:uppercase}

/* Season card */
.season-card{background:var(--card);border:1px solid var(--border);border-radius:14px;overflow:hidden;cursor:pointer;transition:transform .15s,box-shadow .15s}
.season-card:hover{transform:translateY(-3px);box-shadow:0 8px 24px rgba(0,0,0,.3)}
.season-card-header{padding:20px;text-align:center;position:relative;min-height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center}
.season-num{font-size:32px;font-weight:900;color:#fff;position:relative;z-index:1}
.season-champ{font-size:13px;color:rgba(255,255,255,.8);z-index:1;margin-top:4px}
.season-decal{position:absolute;top:0;left:0;right:0;bottom:0;opacity:.12;display:flex;align-items:center;justify-content:center}
.season-card-body{padding:12px 20px 16px;font-size:12px;color:var(--text2)}

/* Results */
.match-row{display:flex;align-items:center;padding:10px 16px;border-bottom:1px solid var(--border);font-size:14px;transition:background .1s}
.match-row:hover{background:rgba(255,255,255,.03)}
.match-home{flex:1;text-align:right;font-weight:600;color:var(--text)}
.match-score{width:70px;text-align:center;font-weight:800;color:var(--white);font-size:15px}
.match-away{flex:1;text-align:left;font-weight:600;color:var(--text)}
.match-win{color:var(--white)}.match-loss{color:var(--text2)}
.match-draw{color:var(--orange)}

/* Awards */
.award-row{display:flex;align-items:center;gap:16px;padding:16px 20px;background:rgba(255,255,255,.02);border-radius:12px;margin-bottom:10px}
.award-icon{font-size:28px;flex-shrink:0}
.award-label{font-size:11px;color:var(--text2);text-transform:uppercase;letter-spacing:1px;font-weight:700}
.award-name{font-size:18px;font-weight:700;color:var(--white)}
.award-detail{font-size:13px;color:var(--text2)}
.champion-banner{display:flex;align-items:center;gap:20px;padding:24px;margin-bottom:20px;background:linear-gradient(135deg,rgba(251,191,36,.08),rgba(245,158,11,.04));border:1px solid rgba(251,191,36,.15);border-radius:16px}
.champion-trophy{font-size:44px}
.champion-title{font-size:12px;color:var(--gold);text-transform:uppercase;letter-spacing:1.5px;font-weight:700}
.champion-team-name{font-size:24px;color:var(--white);font-weight:800}
.champion-captain{font-size:14px;color:var(--text2);margin-top:4px}

/* Coach record */
.record-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;text-align:center}
.record-val{font-size:28px;font-weight:800;color:var(--white)}
.record-lbl{font-size:11px;color:var(--text2);text-transform:uppercase;letter-spacing:1px;margin-top:4px}

/* Sub-navigation tabs */
.tabs{display:flex;gap:6px;margin-bottom:20px;flex-wrap:wrap}
.tab{padding:8px 18px;border-radius:8px;font-size:13px;font-weight:600;color:var(--text2);cursor:pointer;background:rgba(255,255,255,.04);border:1px solid var(--border);transition:all .15s}
.tab:hover{background:rgba(255,255,255,.08);color:var(--white)}
.tab.active{background:var(--accent);color:#fff;border-color:var(--accent)}

/* Playoff bracket */
.bracket-round{margin-bottom:24px}
.bracket-title{font-size:13px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text2);margin-bottom:12px}
.bracket-series{background:rgba(255,255,255,.03);border-radius:10px;padding:14px 18px;margin-bottom:10px;border-left:3px solid var(--accent)}
.bracket-teams{font-size:15px;font-weight:700;color:var(--white);margin-bottom:6px}
.bracket-games{font-size:12px;color:var(--text2)}
.pens{font-size:11px;color:var(--text2);margin-left:6px}
.bracket-winner{color:var(--green);font-weight:600}

.empty-state{text-align:center;padding:60px 20px;color:var(--text2);font-size:15px}

/* Current Season */
.matchday-nav{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:20px}
.md-btn{width:42px;height:42px;border-radius:10px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px;cursor:pointer;border:1px solid var(--border);background:var(--card);color:var(--text2);transition:all .15s}
.md-btn:hover{background:rgba(255,255,255,.08);color:var(--white)}
.md-btn.active{background:var(--accent);color:#fff;border-color:var(--accent)}
.md-btn.completed{border-color:var(--green);color:var(--green)}
.md-btn.partial{border-color:var(--orange);color:var(--orange)}
.match-card{background:var(--card);border:1px solid var(--border);border-radius:14px;overflow:hidden;margin-bottom:14px}
.match-card.completed{border-color:rgba(16,185,129,.2)}
.mc-header{display:flex;align-items:center;padding:16px 20px;gap:12px}
.mc-team{flex:1;display:flex;align-items:center;gap:10px}
.mc-team.away{flex-direction:row-reverse;text-align:right}
.mc-team-name{font-size:15px;font-weight:700;color:var(--white)}
.mc-score{text-align:center;min-width:80px}
.mc-score-value{font-size:24px;font-weight:800;color:var(--white)}
.mc-score-label{font-size:11px;color:var(--text2);margin-top:2px}
.mc-pending{display:flex;gap:8px;justify-content:center}
.mc-btn{padding:8px 16px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:none;transition:all .15s}
.mc-btn.simulate{background:var(--accent);color:#fff}
.mc-btn.simulate:hover{background:#2563eb}
.mc-btn.enter{background:rgba(255,255,255,.08);color:var(--text);border:1px solid var(--border)}
.mc-btn.enter:hover{background:rgba(255,255,255,.12)}
.mc-btn:disabled{opacity:.5;cursor:not-allowed}
.mc-goal-events{display:grid;grid-template-columns:1fr 1fr;gap:0;border-top:1px solid var(--border);padding:12px 20px}
.mc-goals-col{display:flex;flex-direction:column;gap:4px}
.mc-goals-col.away{text-align:right}
.mc-goal-ev{font-size:12px;color:var(--text);line-height:1.6}
.mc-goal-ev.missed{color:var(--red);opacity:.7;text-decoration:line-through;text-decoration-color:var(--red)}
.mc-assist{color:var(--text2);font-size:11px}
.mc-pen-label{font-size:10px;font-weight:700;color:var(--orange);letter-spacing:.5px}
.mc-details{border-top:1px solid var(--border);padding:16px 20px}
.mc-roster{display:grid;grid-template-columns:1fr 1fr;gap:20px}
.mc-roster-team{font-size:12px}
.mc-roster-title{font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;font-size:11px}
.mc-player{display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid rgba(255,255,255,.03)}
.mc-player-name{flex:1;font-size:13px;color:var(--text)}
.mc-player-stats{font-size:11px;color:var(--text2)}
.mc-player-grade{display:flex;gap:1px}
.star{color:var(--gold);font-size:11px}
.star.empty{color:#333}
.score-input{display:flex;align-items:center;gap:8px;justify-content:center;padding:12px}
.score-input input{width:50px;height:40px;text-align:center;font-size:20px;font-weight:700;background:var(--card2);border:1px solid var(--border);border-radius:8px;color:var(--white);outline:none}
.score-input input:focus{border-color:var(--accent)}
.score-input .vs{color:var(--text2);font-weight:700}
.score-submit{padding:8px 20px;border-radius:8px;background:var(--green);color:#fff;font-weight:600;border:none;cursor:pointer;font-size:13px}
.score-submit:hover{background:#059669}
.score-cancel{padding:8px 16px;border-radius:8px;background:rgba(255,255,255,.08);color:var(--text);border:1px solid var(--border);cursor:pointer;font-size:13px}
.loading{text-align:center;padding:20px;color:var(--text2);font-size:14px}
.leader-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px;margin-top:20px}
.leader-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px}
.leader-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1.5px;color:var(--text2);margin-bottom:14px;display:flex;align-items:center;gap:8px}
.leader-title .icon{font-size:16px}
.leader-row{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.03)}
.leader-rank{width:22px;text-align:center;font-weight:700;font-size:13px;color:var(--text2)}
.leader-rank.top{color:var(--gold)}
.leader-name{flex:1;font-size:13px;color:var(--white)}
.leader-team{font-size:11px;color:var(--text2)}
.leader-value{font-weight:700;font-size:15px;color:var(--white);min-width:45px;text-align:right}
.stats-btn{background:rgba(251,191,36,.1) !important;border-color:rgba(251,191,36,.3) !important;color:var(--gold) !important}
.stats-btn.active{background:var(--gold) !important;color:#000 !important;border-color:var(--gold) !important}
.coach-btn{background:rgba(99,102,241,.1) !important;border-color:rgba(99,102,241,.3) !important;color:var(--purple) !important}
.coach-btn.active{background:var(--purple) !important;color:#fff !important;border-color:var(--purple) !important}
.coach-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px;margin-bottom:14px}
.coach-card-header{display:flex;align-items:center;gap:16px;margin-bottom:16px}
.coach-info{flex:1}
.style-picker{display:flex;gap:6px;flex-wrap:wrap}
.style-opt{padding:8px 14px;border-radius:8px;font-size:12px;font-weight:600;cursor:pointer;border:2px solid var(--border);background:var(--card2);color:var(--text2);transition:all .15s}
.style-opt:hover{border-color:rgba(255,255,255,.2);color:var(--white)}
.style-opt.active{border-color:var(--accent);background:rgba(59,130,246,.15);color:var(--accent)}
.style-desc{font-size:11px;color:var(--text2);margin-top:4px}
.style-boost{display:inline-block;padding:2px 6px;border-radius:4px;font-size:10px;font-weight:600;margin:2px}
.style-boost.pos{background:rgba(16,185,129,.12);color:var(--green)}
.style-boost.neg{background:rgba(239,68,68,.12);color:var(--red)}
.eos-btn{background:rgba(16,185,129,.1) !important;border-color:rgba(16,185,129,.3) !important;color:var(--green) !important}
.eos-btn.active{background:var(--green) !important;color:#fff !important;border-color:var(--green) !important}
.dev-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px 20px;display:flex;align-items:center;gap:14px}
.dev-delta{font-size:20px;font-weight:800;min-width:50px;text-align:center}
.dev-delta.up{color:var(--green)}.dev-delta.down{color:var(--red)}.dev-delta.same{color:var(--text2)}
.dev-name{font-size:15px;font-weight:700;color:var(--white)}
.dev-meta{font-size:12px;color:var(--text2)}
.dev-skills{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}
.dev-skill{font-size:11px;padding:2px 6px;border-radius:4px}
.dev-skill.up{background:rgba(16,185,129,.12);color:var(--green)}
.dev-skill.down{background:rgba(239,68,68,.12);color:var(--red)}
.pot-bar{height:4px;border-radius:2px;background:rgba(255,255,255,.08);width:60px;display:inline-block;vertical-align:middle;margin-left:6px}
.pot-fill{height:100%;border-radius:2px}

/* Season Editor */
.se-container{max-width:900px;margin:0 auto}
.se-team-panel{background:var(--card);border:1px solid var(--border);border-radius:14px;margin-bottom:12px;overflow:hidden}
.se-team-header{padding:14px 20px;display:flex;align-items:center;gap:12px;cursor:pointer;user-select:none;transition:background .15s}
.se-team-header:hover{background:var(--card2)}
.se-team-header .se-arrow{color:var(--text2);font-size:12px;transition:transform .2s;margin-left:auto}
.se-team-header.open .se-arrow{transform:rotate(90deg)}
.se-team-name-h{font-size:16px;font-weight:700;color:var(--white)}
.se-team-rating{font-size:13px;color:var(--text2)}
.se-team-body{display:none;padding:0 20px 20px}
.se-team-body.open{display:block}
.se-section{margin-top:16px}
.se-section-title{font-size:12px;font-weight:700;color:var(--text2);text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px}
.se-row{display:flex;gap:10px;align-items:center;margin-bottom:8px;flex-wrap:wrap}
.se-label{font-size:12px;color:var(--text2);min-width:70px}
.se-input{background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:6px 10px;color:var(--white);font-size:13px;font-family:inherit;outline:none;transition:border-color .15s}
.se-input:focus{border-color:var(--accent)}
.se-input.sm{width:70px}.se-input.md{width:140px}.se-input.lg{width:220px}
.se-color{width:36px;height:28px;border:1px solid var(--border);border-radius:6px;padding:1px;cursor:pointer;background:var(--bg)}
.se-player-row{display:grid;grid-template-columns:30px 1fr 60px 60px 60px 36px;gap:8px;align-items:center;padding:4px 0;border-bottom:1px solid var(--border)}
.se-player-row:last-child{border-bottom:none}
.se-player-idx{font-size:11px;color:var(--text2);text-align:center}
.se-player-starter{font-size:10px;font-weight:700;color:var(--green)}
.se-btn{padding:6px 16px;border:none;border-radius:8px;cursor:pointer;font-size:13px;font-weight:600;font-family:inherit;transition:opacity .15s}
.se-btn:hover{opacity:.85}
.se-btn.primary{background:var(--accent);color:#fff}
.se-btn.success{background:var(--green);color:#fff}
.se-btn.danger{background:var(--red);color:#fff}
.se-btn.small{padding:4px 10px;font-size:11px}
.se-actions{display:flex;gap:10px;margin-top:20px;justify-content:flex-end}
.se-status{padding:8px 16px;border-radius:8px;font-size:13px;margin-top:12px;display:none}
.se-status.show{display:block}
.se-status.ok{background:rgba(16,185,129,.12);color:var(--green)}
.se-status.err{background:rgba(239,68,68,.12);color:var(--red)}
.se-transfer-modal{position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;z-index:100}
.se-transfer-box{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:24px;min-width:340px;max-width:460px}
.se-transfer-box h3{color:var(--white);margin-bottom:16px;font-size:16px}
.se-transfer-box .se-trade-options{display:flex;flex-direction:column;gap:8px;margin-bottom:16px}
.se-trade-opt{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:8px;cursor:pointer;border:1px solid var(--border);transition:all .15s;font-size:13px;color:var(--text)}
.se-trade-opt:hover{border-color:var(--accent);background:rgba(59,130,246,.08)}
.se-trade-opt.selected{border-color:var(--accent);background:rgba(59,130,246,.12);color:var(--white)}
.se-trade-opt .trade-icon{font-size:18px;flex-shrink:0;width:28px;text-align:center}
.se-trade-opt .trade-lbl{font-weight:600}
.se-trade-opt .trade-desc{font-size:11px;color:var(--text2)}
.se-add-player-form{display:grid;grid-template-columns:1fr 80px 70px 70px;gap:8px;align-items:end;margin-top:12px;padding:12px;background:rgba(255,255,255,.03);border:1px dashed var(--border);border-radius:8px}
.se-add-player-form label{font-size:10px;color:var(--text2);text-transform:uppercase;display:block;margin-bottom:3px}
.se-coach-actions{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
.se-coach-actions button{font-size:11px;padding:4px 12px;border-radius:6px;cursor:pointer;border:1px solid var(--border);font-family:inherit;transition:all .15s}
.se-coach-actions .trade-away{background:transparent;color:#f87171;border-color:#f8717140}
.se-coach-actions .trade-away:hover{background:rgba(248,113,113,.1);border-color:#f87171}
.se-coach-actions .new-coach{background:transparent;color:var(--green);border-color:rgba(74,222,128,.4)}
.se-coach-actions .new-coach:hover{background:rgba(74,222,128,.1);border-color:var(--green)}

/* Hall of Fame */
.hof-container{max-width:900px;margin:0 auto}
.hof-tabs{display:flex;gap:4px;margin-bottom:20px}
.hof-tab{padding:8px 20px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;border:1px solid var(--border);background:transparent;color:var(--text2);font-family:inherit;transition:all .15s}
.hof-tab:hover{border-color:var(--accent);color:var(--white)}
.hof-tab.active{background:var(--accent);border-color:var(--accent);color:#fff}
.hof-card{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px;margin-bottom:12px;display:flex;gap:16px;align-items:flex-start;transition:border-color .15s}
.hof-card:hover{border-color:var(--accent)}
.hof-avatar{width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;color:#fff;flex-shrink:0}
.hof-info{flex:1;min-width:0}
.hof-name{font-size:16px;font-weight:700;color:var(--white);margin-bottom:2px}
.hof-meta{font-size:12px;color:var(--text2);margin-bottom:8px}
.hof-status{display:inline-block;font-size:10px;font-weight:700;padding:2px 8px;border-radius:4px;text-transform:uppercase;letter-spacing:.5px}
.hof-status.retired{background:rgba(248,113,113,.15);color:#f87171}
.hof-status.abroad{background:rgba(59,130,246,.15);color:#60a5fa}
.hof-status.non-lfa{background:rgba(251,191,36,.15);color:#fbbf24}
.hof-achievements{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px}
.hof-achv{font-size:10px;padding:2px 8px;border-radius:4px;font-weight:600;background:rgba(255,255,255,.06);color:var(--text2)}
.hof-achv.gold{background:rgba(251,191,36,.15);color:var(--gold)}
.hof-rating{font-size:22px;font-weight:800;padding:4px 12px;border-radius:8px;color:#fff;flex-shrink:0}
.hof-recall-btn{font-size:11px;padding:4px 12px;border-radius:6px;cursor:pointer;border:1px solid rgba(74,222,128,.4);background:transparent;color:var(--green);font-family:inherit;margin-top:6px;transition:all .15s}
.hof-recall-btn:hover{background:rgba(74,222,128,.1);border-color:var(--green)}
.hof-career-stat{display:flex;align-items:center;gap:8px;margin:6px 0;padding:6px 10px;background:rgba(255,255,255,.03);border-radius:8px;border:1px solid rgba(255,255,255,.06)}
.hof-career-label{font-size:11px;color:var(--text2);font-weight:600;text-transform:uppercase;letter-spacing:.3px}
.hof-career-value{font-size:16px;font-weight:800;padding:2px 8px;border-radius:6px}
.hof-career-detail{font-size:10px;color:var(--text2);margin-left:auto}
.hof-pct-elite{background:rgba(74,222,128,.15);color:#4ade80}
.hof-pct-good{background:rgba(59,130,246,.15);color:#60a5fa}
.hof-pct-avg{background:rgba(251,191,36,.15);color:#fbbf24}
.hof-pct-low{background:rgba(248,113,113,.15);color:#f87171}
.hof-empty{text-align:center;padding:48px 20px;color:var(--text2);font-size:14px}
.se-select{background:var(--bg);border:1px solid var(--border);border-radius:8px;padding:6px 10px;color:var(--white);font-size:13px;font-family:inherit;width:100%}
.new-season-card{background:linear-gradient(135deg,var(--accent)15,var(--green)15);border:2px dashed var(--accent);border-radius:14px;padding:24px;text-align:center;cursor:pointer;transition:border-color .15s,transform .15s}
.new-season-card:hover{border-color:var(--green);transform:translateY(-2px)}

/* New Season Modal */
.nsm-overlay{position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.7);z-index:100;display:flex;align-items:center;justify-content:center;overflow-y:auto;padding:20px}
.nsm-panel{background:var(--card);border:1px solid var(--border);border-radius:14px;width:100%;max-width:600px;max-height:90vh;overflow-y:auto;padding:28px}
.nsm-title{font-size:20px;font-weight:800;color:var(--white);margin-bottom:6px}
.nsm-sub{font-size:13px;color:var(--text2);margin-bottom:20px}
.nsm-section{margin-bottom:18px}
.nsm-section h4{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text2);margin:0 0 8px}
.nsm-count{display:flex;align-items:center;gap:12px;margin-bottom:6px}
.nsm-count input{width:60px;padding:6px 8px;background:var(--bg);border:1px solid var(--border);border-radius:6px;color:var(--white);font-size:15px;font-weight:700;text-align:center;font-family:inherit}
.nsm-count span{font-size:13px;color:var(--text)}
.nsm-team-list{display:grid;grid-template-columns:1fr 1fr;gap:6px;max-height:300px;overflow-y:auto;padding:4px 0}
.nsm-team-row{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:8px;cursor:pointer;transition:background .1s;font-size:13px;color:var(--text)}
.nsm-team-row:hover{background:rgba(255,255,255,.04)}
.nsm-team-row.selected{background:rgba(74,222,128,.1);color:var(--white)}
.nsm-team-row.selected .nsm-check{background:var(--green);border-color:var(--green)}
.nsm-check{width:18px;height:18px;border-radius:4px;border:2px solid var(--border);display:flex;align-items:center;justify-content:center;font-size:11px;color:var(--white);flex-shrink:0;transition:background .1s,border-color .1s}
.nsm-team-dot{width:10px;height:10px;border-radius:50%;flex-shrink:0}
.nsm-team-name{flex:1;font-weight:600}
.nsm-team-ovr{font-size:11px;color:var(--text2)}
.nsm-footer{display:flex;justify-content:flex-end;gap:10px;margin-top:20px;padding-top:16px;border-top:1px solid var(--border)}
.nsm-footer button{padding:8px 20px;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;border:none;font-family:inherit}
.nsm-btn-cancel{background:transparent;color:var(--text2);border:1px solid var(--border) !important}
.nsm-btn-cancel:hover{background:rgba(255,255,255,.05)}
.nsm-btn-start{background:var(--green);color:#fff}
.nsm-btn-start:hover{opacity:.9}
.nsm-btn-start:disabled{opacity:.4;cursor:not-allowed}
.nsm-info{font-size:12px;color:var(--text2);margin-top:6px;font-style:italic}
.nsm-add-form{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;padding:10px;background:rgba(255,255,255,.03);border:1px dashed var(--border);border-radius:8px}
.nsm-add-form input[type="text"]{flex:1;min-width:120px;padding:6px 10px;background:var(--bg);border:1px solid var(--border);border-radius:6px;color:var(--white);font-size:13px;font-family:inherit}
.nsm-add-form input[type="color"]{width:32px;height:28px;border:1px solid var(--border);border-radius:4px;background:var(--bg);cursor:pointer;padding:1px}
.nsm-add-form label{font-size:11px;color:var(--text2);display:flex;align-items:center;gap:4px}
.nsm-add-btn{padding:5px 14px;border-radius:6px;font-size:12px;font-weight:700;cursor:pointer;border:none;background:var(--green);color:#fff;font-family:inherit;white-space:nowrap}
.nsm-add-btn:hover{opacity:.9}
.nsm-add-btn:disabled{opacity:.4;cursor:not-allowed}
.nsm-new-badge{font-size:9px;background:var(--green);color:#fff;padding:1px 5px;border-radius:3px;font-weight:700;margin-left:4px}
.nsm-remove-new{font-size:11px;color:#f87171;cursor:pointer;margin-left:auto;padding:2px 6px;border-radius:4px}
.nsm-remove-new:hover{background:rgba(248,113,113,.15)}

/* Match Stats Editor */
.mse-overlay{position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.65);z-index:100;display:flex;align-items:center;justify-content:center;overflow-y:auto;padding:20px}
.mse-panel{background:var(--card);border:1px solid var(--border);border-radius:14px;width:100%;max-width:720px;max-height:90vh;overflow-y:auto;padding:24px}
.mse-title{font-size:18px;font-weight:800;color:var(--white);margin-bottom:4px}
.mse-sub{font-size:13px;color:var(--text2);margin-bottom:16px}
.mse-team-section{margin-bottom:20px}
.mse-team-label{font-size:13px;font-weight:700;color:var(--white);margin-bottom:8px;display:flex;align-items:center;gap:8px}
.mse-player-grid{display:grid;grid-template-columns:1fr 50px 50px 50px 50px 50px 50px;gap:4px 6px;align-items:center;font-size:12px}
.mse-player-grid.header{font-weight:700;color:var(--text2);border-bottom:1px solid var(--border);padding-bottom:6px;margin-bottom:4px}
.mse-player-name{color:var(--white);font-size:13px;display:flex;align-items:center;gap:6px}
.mse-player-name .pos{color:var(--text2);font-size:11px}
.mse-input{background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:4px 6px;color:var(--white);font-size:12px;text-align:center;width:100%;font-family:inherit;outline:none}
.mse-input:focus{border-color:var(--accent)}
.mse-actions{display:flex;gap:10px;justify-content:flex-end;margin-top:16px;border-top:1px solid var(--border);padding-top:16px}
.mse-edit-btn{font-size:11px;padding:2px 8px;border:1px solid var(--border);border-radius:6px;background:var(--card2);color:var(--text2);cursor:pointer;font-family:inherit;transition:all .15s}
.mse-edit-btn:hover{border-color:var(--accent);color:var(--accent)}

/* International badge */
.intl-badge{display:inline-block;color:silver;font-size:11px;margin-left:4px;vertical-align:middle}

/* Preferences page */
.pref-container{max-width:700px;margin:0 auto}
.pref-section{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px 24px;margin-bottom:16px}
.pref-section h3{font-size:14px;font-weight:700;color:var(--white);margin:0 0 14px}
.pref-row{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.pref-row label{font-size:13px;color:var(--text2);min-width:200px}
.pref-input{background:var(--bg);border:1px solid var(--border);border-radius:6px;padding:6px 10px;color:var(--white);font-size:13px;font-family:inherit;outline:none;width:100px}
.pref-input:focus{border-color:var(--accent)}
.pref-table{width:100%;border-collapse:collapse;font-size:13px;margin-top:8px}
.pref-table th{text-align:left;padding:6px 8px;color:var(--text2);font-weight:600;font-size:11px;text-transform:uppercase;border-bottom:1px solid var(--border)}
.pref-table td{padding:6px 8px;border-bottom:1px solid rgba(255,255,255,.03)}
.pref-table td input{background:var(--bg);border:1px solid var(--border);border-radius:4px;padding:4px 6px;color:var(--white);font-size:12px;font-family:inherit;outline:none;width:70px}
.pref-add-btn{font-size:12px;padding:4px 12px;border:1px dashed var(--border);border-radius:6px;background:transparent;color:var(--text2);cursor:pointer;margin-top:8px;font-family:inherit}
.pref-add-btn:hover{border-color:var(--accent);color:var(--accent)}
.pref-del{color:var(--red);cursor:pointer;font-size:16px;padding:0 4px}
.pref-save-btn{padding:8px 24px;border:none;border-radius:8px;background:var(--accent);color:#fff;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit}
.pref-save-btn:hover{opacity:.9}

/* Skill Shop page */
.ss-container{max-width:900px;margin:0 auto}
.ss-filters{display:flex;gap:12px;margin-bottom:16px;flex-wrap:wrap}
.ss-select{background:var(--card);border:1px solid var(--border);border-radius:8px;padding:8px 12px;color:var(--white);font-size:13px;font-family:inherit;outline:none;min-width:160px}
.ss-search{background:var(--card);border:1px solid var(--border);border-radius:8px;padding:8px 12px;color:var(--white);font-size:13px;font-family:inherit;outline:none;flex:1;min-width:150px}
.ss-player-card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:16px;margin-bottom:10px;cursor:pointer;transition:border-color .15s}
.ss-player-card:hover{border-color:var(--accent)}
.ss-player-card.expanded{border-color:var(--accent)}
.ss-player-header{display:flex;align-items:center;gap:12px}
.ss-player-name{font-size:14px;font-weight:700;color:var(--white);flex:1}
.ss-player-team{font-size:12px;color:var(--text2)}
.ss-player-pos{font-size:11px;color:var(--text2);background:rgba(255,255,255,.05);padding:2px 8px;border-radius:4px}
.ss-player-rating{font-size:16px;font-weight:800;padding:2px 10px;border-radius:6px;color:#fff}
.ss-skills-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px;padding-top:12px;border-top:1px solid var(--border)}
.ss-skill-item{text-align:center}
.ss-skill-lbl{font-size:10px;color:var(--text2);text-transform:uppercase;margin-bottom:4px}
.ss-skill-input{background:var(--bg);border:1px solid var(--border);border-radius:4px;padding:4px;color:var(--white);font-size:13px;font-family:inherit;outline:none;width:50px;text-align:center}
.ss-skill-input:focus{border-color:var(--accent)}
.ss-intl-row{display:flex;align-items:center;gap:8px;margin-top:10px;padding-top:10px;border-top:1px solid var(--border)}
.ss-intl-row label{font-size:12px;color:var(--text2);cursor:pointer;display:flex;align-items:center;gap:6px}
.ss-intl-row input[type=checkbox]{accent-color:var(--accent)}
.ss-save-row{display:flex;gap:8px;margin-top:10px}
.ss-save-btn{padding:6px 16px;border:none;border-radius:6px;background:var(--accent);color:#fff;font-size:12px;font-weight:600;cursor:pointer;font-family:inherit}
.ss-save-btn:hover{opacity:.9}

/* Matchday Report */
.rpt-container{max-width:800px;margin:0 auto}
.rpt-hero{background:linear-gradient(135deg,#1a1a3e,#2d1b4e);border-radius:16px;padding:32px;margin-bottom:24px;border:1px solid rgba(124,58,237,.3);position:relative;overflow:hidden}
.rpt-hero::before{content:'';position:absolute;top:-50%;right:-20%;width:300px;height:300px;background:radial-gradient(circle,rgba(124,58,237,.15),transparent);pointer-events:none}
.rpt-headline{font-size:28px;font-weight:900;color:var(--white);line-height:1.2;margin-bottom:8px}
.rpt-subheadline{font-size:16px;color:var(--accent);font-weight:600;margin-bottom:16px;font-style:italic}
.rpt-lede{font-size:15px;color:var(--text);line-height:1.7}
.rpt-match{background:var(--card);border:1px solid var(--border);border-radius:14px;margin-bottom:20px;overflow:hidden}
.rpt-match-header{padding:16px 20px;display:flex;align-items:center;gap:12px;border-bottom:1px solid var(--border)}
.rpt-match-teams{flex:1}
.rpt-match-title{font-size:15px;font-weight:700;color:var(--white);margin-bottom:4px}
.rpt-match-venue{font-size:11px;color:var(--text2);margin-bottom:2px}
.rpt-match-score{font-size:22px;font-weight:900;color:var(--accent);white-space:nowrap}
.rpt-match-body{padding:20px;font-size:14px;color:var(--text);line-height:1.8}
.rpt-match-body p{margin:0 0 12px}
.rpt-illustration{width:100%;margin-bottom:16px;border-radius:8px;overflow:hidden}
.rpt-interview{margin:0 20px 16px;padding:18px 20px;background:rgba(255,255,255,0.03);border-left:3px solid #e6a817;border-radius:0 10px 10px 0}
.rpt-interview-header{display:flex;align-items:center;gap:8px;margin-bottom:10px}
.rpt-interview-icon{font-size:16px}
.rpt-interview-label{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:var(--text2)}
.rpt-interview-who{font-size:15px;font-weight:700;color:var(--text);margin-bottom:14px}
.rpt-interview-q{font-size:13px;font-weight:700;color:#e6a817;margin-bottom:4px;line-height:1.5}
.rpt-interview-q-icon{font-weight:900;margin-right:4px}
.rpt-interview-a{font-size:13px;color:var(--text);line-height:1.7;margin-bottom:14px;font-style:italic;padding-left:20px}
.rpt-interview-a-icon{font-weight:900;color:var(--text2);margin-right:4px;font-style:normal}
.rpt-stills{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:16px 0}
.rpt-still{border-radius:8px;overflow:hidden;border:1px solid var(--border)}
.rpt-sidebar{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-bottom:24px}
.rpt-card{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:16px}
.rpt-card-title{font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text2);margin-bottom:10px}
.rpt-motm{grid-column:1/-1;background:linear-gradient(135deg,rgba(251,191,36,.08),rgba(251,191,36,.02));border-color:rgba(251,191,36,.2)}
.rpt-motm-name{font-size:20px;font-weight:800;color:var(--gold);margin-bottom:4px}
.rpt-motm-team{font-size:13px;color:var(--text2);margin-bottom:8px}
.rpt-motm-reason{font-size:14px;color:var(--text);line-height:1.6}
.rpt-stat{font-size:13px;color:var(--text);padding:6px 0;border-bottom:1px solid rgba(255,255,255,.03)}
.rpt-stat:last-child{border:none}
.rpt-lookahead{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:20px;font-size:14px;color:var(--text);line-height:1.8;margin-bottom:24px}
.rpt-lookahead-title{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text2);margin-bottom:10px}
.rpt-back-btn{display:inline-block;padding:8px 20px;border:1px solid var(--border);border-radius:8px;color:var(--text2);font-size:13px;cursor:pointer;font-family:inherit;background:transparent;transition:all .15s}
.rpt-back-btn:hover{border-color:var(--accent);color:var(--accent)}

/* Responsive */
@media(max-width:600px){
  .profile-header{flex-direction:column;text-align:center}
  .profile-meta{justify-content:center}
  .skills-grid{grid-template-columns:repeat(3,1fr)}
  .nav-links{overflow-x:auto}
  .grid-2{grid-template-columns:1fr}
  .mc-roster{grid-template-columns:1fr}
}
`
}

// =========================================================================
function APP_JS() {
  return `
// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------
const $ = s => document.querySelector(s)
const h = (tag, cls, html) => { const e = document.createElement(tag); if(cls) e.className = cls; if(html!==undefined) e.innerHTML = html; return e }
// Penalty shoot-out suffix for any playoff game/SF/final object carrying shootout:[h,a]
const pens = g => g && g.shootout ? '<span class="pens">(' + g.shootout[0] + '-' + g.shootout[1] + ' pens)</span>' : ''
function rCls(r) { const n=parseInt(r,10); return n>=82?'r-high':n>=70?'r-mid':'r-low' }
function skCls(v) { const n=parseInt(v,10); return n>=75?'sk-h':n>=55?'sk-m':'sk-l' }
function pct(on,total) { return total>0?Math.round(on/total*100)+'%':'-' }
function teamByName(name) { return LEAGUE.teams.find(t=>t.name===name) }
function seasonByNum(n) { return HISTORY.seasons.find(s=>s.number===n) }
function teamOvr(t) { if (!t||!t.players||!t.players.length) return '-'; const sum = t.players.reduce((s,p)=>s+parseInt(p.rating||0,10),0); return Math.round(sum/t.players.length) }
function teamColor(t) { return (t&&t.colors)?t.colors.primary:'#555' }
function teamColor2(t) { return (t&&t.colors)?t.colors.secondary:'#333' }

// Mini avatar with initials and team colors
function teamAbbrev(team) {
  if (typeof team === 'string') { const t = teamByName(team); return t && t.abbreviation ? t.abbreviation : team.split(' ').map(n=>n[0]).join('').slice(0,3).toUpperCase() }
  return team.abbreviation || team.name.split(' ').map(w=>w[0]).join('').slice(0,3)
}

function miniAv(name,color) {
  const tc = hexLum(color) > 180 ? '#222' : '#fff'
  return '<div class="mini-avatar" style="background:'+color+';color:'+tc+'">'+teamAbbrev(name)+'</div>'
}

// Team crest SVG
function hexLum(hex) {
  hex = hex.replace('#','')
  if (hex.length===3) hex = hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2]
  const r = parseInt(hex.substr(0,2),16), g = parseInt(hex.substr(2,2),16), b = parseInt(hex.substr(4,2),16)
  return (r*299+g*587+b*114)/1000
}
function teamCrest(team, size) {
  size = size || 56
  const c1 = teamColor(team), c2 = teamColor2(team)
  const init = teamAbbrev(team)
  const fs = init.length > 2 ? 14 : 18
  const textColor = (hexLum(c1) + hexLum(c2)) / 2 > 180 ? '#222' : '#fff'
  return '<svg viewBox="0 0 60 60" width="'+size+'" height="'+size+'"><defs><linearGradient id="tg_'+team.name.replace(/[^a-zA-Z0-9]/g,'')+'" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="'+c1+'"/><stop offset="100%" stop-color="'+c2+'"/></linearGradient></defs><rect x="2" y="2" width="56" height="56" rx="12" fill="url(#tg_'+team.name.replace(/[^a-zA-Z0-9]/g,'')+')" stroke="rgba(255,255,255,.2)" stroke-width="2"/><text x="30" y="36" text-anchor="middle" fill="'+textColor+'" font-size="'+fs+'" font-weight="900" font-family="Arial">'+init+'</text></svg>'
}

// Team jersey SVG — shirt shape with team colors
function teamJersey(team, size) {
  size = size || 64
  const c1 = teamColor(team), c2 = teamColor2(team)
  const id = 'jrs_'+team.name.replace(/[^a-zA-Z0-9]/g,'')
  // Shirt outline: body is primary, sleeves are secondary, collar and trim in secondary
  return '<svg viewBox="0 0 100 110" width="'+size+'" height="'+(size*1.1)+'">' +
    '<defs><linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="'+c1+'"/><stop offset="100%" stop-color="'+c1+'dd"/></linearGradient></defs>' +
    // Sleeves (secondary color)
    '<path d="M10,18 L0,40 L8,42 L18,25 Z" fill="'+c2+'" stroke="rgba(255,255,255,.15)" stroke-width="1"/>' +
    '<path d="M90,18 L100,40 L92,42 L82,25 Z" fill="'+c2+'" stroke="rgba(255,255,255,.15)" stroke-width="1"/>' +
    // Body (primary color)
    '<path d="M18,18 L18,100 Q18,108 26,108 L74,108 Q82,108 82,100 L82,18 Q65,10 50,10 Q35,10 18,18 Z" fill="url(#'+id+')" stroke="rgba(255,255,255,.2)" stroke-width="1.5"/>' +
    // Collar (secondary)
    '<path d="M35,12 Q42,8 50,7 Q58,8 65,12 L62,18 Q55,14 50,13 Q45,14 38,18 Z" fill="'+c2+'"/>' +
    // Trim stripe across chest (secondary, subtle)
    '<rect x="22" y="38" width="56" height="4" rx="2" fill="'+c2+'" opacity=".35"/>' +
    '</svg>'
}

// Season champion decal SVG (large team-colored emblem)
function championDecal(teamName) {
  const team = teamByName(teamName)
  if (!team) return ''
  const c1 = teamColor(team), c2 = teamColor2(team)
  const init = teamAbbrev(teamName)
  return '<svg viewBox="0 0 200 200" width="200" height="200"><defs><linearGradient id="decal" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="'+c1+'"/><stop offset="100%" stop-color="'+c2+'"/></linearGradient></defs>'+
    '<polygon points="100,10 130,40 170,45 140,75 148,115 100,95 52,115 60,75 30,45 70,40" fill="url(#decal)" opacity=".9"/>'+
    '<polygon points="100,25 120,45 150,48 130,70 135,100 100,85 65,100 70,70 50,48 80,45" fill="url(#decal)" opacity=".5"/>'+
    '<circle cx="100" cy="140" r="40" fill="url(#decal)" opacity=".6"/>'+
    '<text x="100" y="68" text-anchor="middle" fill="#fff" font-size="22" font-weight="900" font-family="Arial">'+init+'</text>'+
    '<text x="100" y="148" text-anchor="middle" fill="#fff" font-size="16" font-weight="700" font-family="Arial">CHAMPION</text>'+
    '</svg>'
}

// Award color map
const AWARD_COLORS = {mvp:'#8b5cf6',lfaPromise:'#06b6d4',goalkeeperOfSeason:'#f59e0b',fieldPlayerOfYear:'#10b981',coachOfYear:'#6366f1',fichichi:'#ef4444',assistKing:'#3b82f6'}
const AWARD_ICONS = {mvp:'\\u{1F3C6}',lfaPromise:'\\u2B50',goalkeeperOfSeason:'\\u{1F9E4}',fieldPlayerOfYear:'\\u26BD',coachOfYear:'\\u{1F4CB}',fichichi:'\\u{1F525}',assistKing:'\\u{1F91D}'}
const AWARD_NAMES = CONFIG.awards

// Collect player awards across seasons
function getPlayerAwards(name, team) {
  const awards = []
  for (const s of HISTORY.seasons) {
    if (!s.awards) continue
    const a = s.awards
    for (const [key, val] of Object.entries(a)) {
      if (val && val.name === name && val.team === team) awards.push({season:s.number, key, label:AWARD_NAMES[key], color:AWARD_COLORS[key]})
    }
  }
  return awards
}
function getPlayerChamps(name, team) {
  const champs = []
  for (const s of HISTORY.seasons) {
    // Legacy trophy format
    if (s.guyKilneTrophy && s.guyKilneTrophy.team === team) {
      champs.push({season:s.number, lifted:s.guyKilneTrophy.captain===name})
    }
    // New champion format (from playoffs)
    else if (s.champion === team) {
      const liftedCap = s.playoffs && s.playoffs.final && s.playoffs.final.captain === name
      champs.push({season:s.number, lifted:liftedCap})
    }
  }
  return champs
}
function getCoachAwards(team) {
  const awards = []
  for (const s of HISTORY.seasons) {
    if (s.awards && s.awards.coachOfYear && s.awards.coachOfYear.team === team) awards.push({season:s.number})
  }
  return awards
}

// -------------------------------------------------------------------------
// New Season Modal
// -------------------------------------------------------------------------
function showNewSeasonModal(onConfirm) {
  const newSeasonNum = HISTORY.currentSeason + 1
  const allTeams = LEAGUE.teams.map(t => ({
    name: t.name,
    color: t.colors ? t.colors.primary : '#888',
    ovr: t.players && t.players.length ? Math.round(t.players.reduce((s,p) => s + parseInt(p.rating||0,10), 0) / t.players.length) : '-'
  }))

  // Track manually added new teams: { name, primary, secondary }
  const newTeams = []

  // Pre-select teams that played in the current season (from schedule)
  const prevTeams = new Set()
  if (typeof SCHEDULE !== 'undefined' && SCHEDULE.matchdays) {
    SCHEDULE.matchdays.forEach(md => md.matches.forEach(m => { prevTeams.add(m.home); prevTeams.add(m.away) }))
  }
  const selected = new Set(prevTeams.size ? prevTeams : allTeams.map(t => t.name))

  const overlay = h('div','nsm-overlay')
  const panel = h('div','nsm-panel')

  function totalSelected() { return selected.size + newTeams.length }

  function render() {
    const total = totalSelected()
    const even = total % 2 === 0
    panel.innerHTML = '<div class="nsm-title">\\u26BD Start Season ' + newSeasonNum + '</div>' +
      '<div class="nsm-sub">Choose which teams will participate in Season ' + newSeasonNum + '. Removed teams stay in the database and can return in future seasons.</div>' +
      '<div class="nsm-section">' +
        '<h4>Number of Teams</h4>' +
        '<div class="nsm-count"><input type="number" id="nsm-team-count" min="4" value="' + total + '" readonly> ' +
        '<span>' + total + ' teams (' + selected.size + ' existing' + (newTeams.length ? ' + ' + newTeams.length + ' new' : '') + ')' + (!even ? ' <span style="color:#f87171">(must be even)</span>' : '') + '</span></div>' +
      '</div>' +
      '<div class="nsm-section">' +
        '<h4>Select Participating Teams</h4>' +
        '<div class="nsm-info">Click to toggle. Unselected teams sit out this season but remain in the database.</div>' +
        '<div class="nsm-team-list" id="nsm-teams"></div>' +
      '</div>' +
      '<div class="nsm-section">' +
        '<h4>Add New Team</h4>' +
        '<div class="nsm-add-form">' +
          '<input type="text" id="nsm-new-name" placeholder="Team name">' +
          '<label>Major <input type="color" id="nsm-new-primary" value="#3b82f6"></label>' +
          '<label>Minor <input type="color" id="nsm-new-secondary" value="#ffffff"></label>' +
          '<button class="nsm-add-btn" id="nsm-add-btn">+ Add</button>' +
        '</div>' +
      '</div>' +
      '<div class="nsm-footer">' +
        '<button class="nsm-btn-cancel" id="nsm-cancel">Cancel</button>' +
        '<button class="nsm-btn-start" id="nsm-start"' + (!even || total < 4 ? ' disabled' : '') + '>Start Season ' + newSeasonNum + '</button>' +
      '</div>'

    const list = panel.querySelector('#nsm-teams')

    // Existing teams
    allTeams.forEach(t => {
      const row = h('div','nsm-team-row' + (selected.has(t.name) ? ' selected' : ''))
      row.innerHTML = '<div class="nsm-check">' + (selected.has(t.name) ? '\\u2713' : '') + '</div>' +
        '<div class="nsm-team-dot" style="background:' + t.color + '"></div>' +
        '<div class="nsm-team-name">' + t.name + '</div>' +
        '<div class="nsm-team-ovr">' + t.ovr + ' OVR</div>'
      row.onclick = () => {
        if (selected.has(t.name)) selected.delete(t.name)
        else selected.add(t.name)
        render()
      }
      list.appendChild(row)
    })

    // New teams (always selected, with remove button)
    newTeams.forEach((nt, idx) => {
      const row = h('div','nsm-team-row selected')
      row.innerHTML = '<div class="nsm-check">\\u2713</div>' +
        '<div class="nsm-team-dot" style="background:' + nt.primary + '"></div>' +
        '<div class="nsm-team-name">' + nt.name + '<span class="nsm-new-badge">NEW</span></div>' +
        '<span class="nsm-remove-new" data-idx="' + idx + '">\\u2715 Remove</span>'
      row.querySelector('.nsm-remove-new').onclick = (e) => {
        e.stopPropagation()
        newTeams.splice(idx, 1)
        render()
      }
      list.appendChild(row)
    })

    // Add button handler
    panel.querySelector('#nsm-add-btn').onclick = () => {
      const nameInput = panel.querySelector('#nsm-new-name')
      const name = nameInput.value.trim()
      if (!name) { nameInput.focus(); return }
      const allNames = allTeams.map(t => t.name.toLowerCase()).concat(newTeams.map(t => t.name.toLowerCase()))
      if (allNames.includes(name.toLowerCase())) { alert('A team with that name already exists.'); return }
      const primary = panel.querySelector('#nsm-new-primary').value
      const secondary = panel.querySelector('#nsm-new-secondary').value
      newTeams.push({ name, primary, secondary })
      render()
    }
    // Allow Enter key in name input
    panel.querySelector('#nsm-new-name').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') panel.querySelector('#nsm-add-btn').click()
    })

    panel.querySelector('#nsm-cancel').onclick = () => overlay.remove()
    const startBtn = panel.querySelector('#nsm-start')
    if (!startBtn.disabled) {
      startBtn.onclick = () => {
        startBtn.disabled = true
        startBtn.textContent = 'Creating season...'
        onConfirm(Array.from(selected), newTeams)
        // overlay will be removed by caller after success
      }
    }
  }

  render()
  overlay.appendChild(panel)
  document.body.appendChild(overlay)
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove() }

  return overlay
}

// -------------------------------------------------------------------------
// Navigation
// -------------------------------------------------------------------------
function renderNav(active) {
  const nav = $('#nav')
  nav.innerHTML = ''
  const logo = h('div','nav-logo','<span>'+CONFIG.league.shortName+'</span> '+CONFIG.league.name)
  logo.onclick = () => go('')
  nav.appendChild(logo)
  const links = h('div','nav-links')
  const items = [['','Home'],['season','Season '+HISTORY.currentSeason],['statistics','Statistics'],['results','Results']]
  for (const [route, label] of items) {
    const link = h('div','nav-link'+(active===route?' active':''),label)
    link.onclick = () => go(route)
    links.appendChild(link)
  }
  nav.appendChild(links)
}

// -------------------------------------------------------------------------
// Router
// -------------------------------------------------------------------------
function go(route) {
  if (window.location.hash === '#' + route || (route === '' && window.location.hash === '')) {
    render()
  } else {
    window.location.hash = route
  }
}
function getRoute() {
  return window.location.hash.replace('#','')
}
window.addEventListener('hashchange', render)

let openingDismissed = false

function render() {
  const route = getRoute()
  const parts = route.split('/')
  const nav = $('#nav')
  const main = $('#main')
  main.innerHTML = ''

  const base = parts[0] || ''

  // Show opening screen on first load (empty route, not yet dismissed)
  if (base === '' && !openingDismissed) {
    nav.style.display = 'none'
    main.style.maxWidth = 'none'
    main.style.padding = '0'
    renderOpeningScreen(main)
    return
  }

  // Normal app mode
  nav.style.display = ''
  main.style.maxWidth = ''
  main.style.padding = ''

  if (base === '' || base === 'home') { openingDismissed = true; renderNav(''); renderHome(main) }
  else if (base === 'edit-season') { renderNav(''); renderSeasonEditor(main, parts[1]) }
  else if (base === 'preferences') { renderNav(''); renderPreferences(main) }
  else if (base === 'skill-shop') { renderNav(''); renderSkillShop(main) }
  else if (base === 'hall-of-fame') { renderNav(''); renderHallOfFame(main) }
  else if (base === 'season') { renderNav('season'); renderCurrentSeason(main, parts.slice(1)) }
  else if (base === 'statistics') { renderNav('statistics'); renderStatistics(main, parts.slice(1)) }
  else if (base === 'results') { renderNav('results'); renderResults(main, parts.slice(1)) }
  else { renderNav(''); main.innerHTML = '<div class="empty-state">Page not found</div>' }
}

function renderOpeningScreen(main) {
  const wrap = h('div','os-wrap')
  wrap.innerHTML = '<div class="os-bg"></div>'

  const card = h('div','os-card')
  const seasonCount = HISTORY.seasons.filter(s => s.champion).length
  const currentS = HISTORY.currentSeason

  card.innerHTML =
    '<div class="os-logo"><span>' + CONFIG.league.shortName + '</span></div>' +
    '<div class="os-subtitle">' + CONFIG.league.name + '</div>' +
    '<button class="os-btn os-btn-primary" id="os-continue">Continue League</button>' +
    '<div class="os-season-info">Season ' + currentS + ' \\u2022 ' + LEAGUE.teams.length + ' teams \\u2022 ' + seasonCount + ' completed season' + (seasonCount !== 1 ? 's' : '') + '</div>' +
    '<div class="os-divider"></div>' +
    '<button class="os-btn os-btn-secondary" id="os-new">Start New League</button>'

  wrap.appendChild(card)
  main.appendChild(wrap)

  // Continue button
  card.querySelector('#os-continue').onclick = () => {
    openingDismissed = true
    go('home')
  }

  // New league button — reveals setup form
  card.querySelector('#os-new').onclick = () => {
    const bottom = card.querySelector('#os-new-form')
    if (bottom) { bottom.remove(); return }

    const form = document.createElement('div')
    form.id = 'os-new-form'
    form.className = 'os-new-section'
    form.innerHTML =
      '<div class="os-divider"></div>' +
      '<h4>New League Setup</h4>' +
      '<div class="os-input-row">' +
        '<label>Starting season number:</label>' +
        '<input type="number" id="os-season-num" min="1" max="999" value="1">' +
      '</div>' +
      '<div style="font-size:12px;color:var(--text2);margin-bottom:16px">This will reset all season history. Team rosters and league settings will be preserved.</div>' +
      '<button class="os-btn os-btn-primary" id="os-create" style="background:var(--accent)">Create New League</button>' +
      '<div class="os-back" id="os-back-btn">\\u2190 Back</div>'

    card.appendChild(form)

    form.querySelector('#os-back-btn').onclick = () => form.remove()

    form.querySelector('#os-create').onclick = async () => {
      const seasonNum = parseInt(form.querySelector('#os-season-num').value, 10)
      if (!seasonNum || seasonNum < 1) { alert('Enter a valid season number.'); return }
      if (!confirm('Start a brand new league from Season ' + seasonNum + '? All existing season history will be cleared.')) return
      const btn = form.querySelector('#os-create')
      btn.disabled = true
      btn.textContent = 'Creating...'
      try {
        const resp = await fetch('/api/new-league', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ startingSeason: seasonNum })
        })
        const data = await resp.json()
        if (data.success) { window.location.reload() }
        else { alert('Error: ' + (data.error || 'Unknown')); btn.disabled = false; btn.textContent = 'Create New League' }
      } catch (e) { alert('Error: ' + e.message); btn.disabled = false; btn.textContent = 'Create New League' }
    }
  }
}

// -------------------------------------------------------------------------
// HOME
// -------------------------------------------------------------------------
function renderHome(main) {
  main.innerHTML = '<div class="page-title">'+CONFIG.league.shortName+' \\u2014 '+CONFIG.league.name+'</div><div class="page-sub">'+CONFIG.league.format+' Football League Simulator \\u2022 '+CONFIG.league.teamCount+' Teams \\u2022 Season '+HISTORY.currentSeason+'</div>'

  const grid = h('div','grid grid-2')

  // Statistics card
  const statCard = h('div','card')
  statCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\\u{1F4CA}</div><div class="card-name" style="font-size:20px">Statistics</div><div class="card-detail" style="margin-top:6px">Browse seasons, players, coaches, and team stats</div></div>'
  statCard.onclick = () => go('statistics')
  grid.appendChild(statCard)

  // Results card
  const resCard = h('div','card')
  resCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\\u{1F4C5}</div><div class="card-name" style="font-size:20px">Results</div><div class="card-detail" style="margin-top:6px">Full match results, playoffs, and award winners by season</div></div>'
  resCard.onclick = () => go('results')
  grid.appendChild(resCard)

  // Edit current season card
  const editCard = h('div','card')
  editCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\\u270F\\uFE0F</div><div class="card-name" style="font-size:20px">Edit Season '+HISTORY.currentSeason+'</div><div class="card-detail" style="margin-top:6px">Edit teams, players, coaches, colors, and abbreviations</div></div>'
  editCard.onclick = () => go('edit-season/'+HISTORY.currentSeason)
  grid.appendChild(editCard)

  // Preferences card
  const prefCard = h('div','card')
  prefCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\\u2699\\uFE0F</div><div class="card-name" style="font-size:20px">Preferences</div><div class="card-detail" style="margin-top:6px">League settings, team count, expansions & contractions</div></div>'
  prefCard.onclick = () => go('preferences')
  grid.appendChild(prefCard)

  // Skill Shop card
  const shopCard = h('div','card')
  shopCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\\u2B50</div><div class="card-name" style="font-size:20px">Skill Shop</div><div class="card-detail" style="margin-top:6px">Edit player skills and manage Internationals</div></div>'
  shopCard.onclick = () => go('skill-shop')
  grid.appendChild(shopCard)

  // Hall of Fame card
  const hofCard = h('div','card')
  const hofCount = (typeof HOF !== 'undefined' ? HOF.players.length + HOF.coaches.length : 0)
  hofCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\\u{1F3C6}</div><div class="card-name" style="font-size:20px">Hall of Fame</div><div class="card-detail" style="margin-top:6px">Retired legends, players abroad'+(hofCount ? ' \\u2022 '+hofCount+' entries' : '')+'</div></div>'
  hofCard.onclick = () => go('hall-of-fame')
  grid.appendChild(hofCard)

  // Start New Season card
  const newCard = h('div','card new-season-card')
  newCard.innerHTML = '<div style="font-size:32px;margin-bottom:8px">\\u{1F195}</div><div class="card-name" style="font-size:20px">Start Season '+(HISTORY.currentSeason+1)+'</div><div class="card-detail" style="margin-top:6px">Create a new season from current rosters</div>'
  newCard.onclick = () => {
    const overlay = showNewSeasonModal(async (teams, newTeams) => {
      try {
        const resp = await fetch('/api/start-new-season', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ teams, newTeams }) })
        const data = await resp.json()
        if (data.success) { overlay.remove(); go('edit-season/'+data.season); setTimeout(() => window.location.reload(), 200) }
        else { alert('Error: '+(data.error||'Unknown')); overlay.remove() }
      } catch(e) { alert('Error: '+e.message); overlay.remove() }
    })
  }
  grid.appendChild(newCard)

  main.appendChild(grid)

  // Quick stats
  const totalSeasons = HISTORY.seasons.filter(s=>s.champion).length
  const qs = h('div','section','<div class="section-title">Quick Stats</div><div style="display:flex;gap:32px;flex-wrap:wrap"><div><div style="font-size:24px;font-weight:800;color:var(--white)">'+LEAGUE.teams.length+'</div><div style="font-size:12px;color:var(--text2)">Teams</div></div><div><div style="font-size:24px;font-weight:800;color:var(--white)">'+(LEAGUE.teams.length*10)+'</div><div style="font-size:12px;color:var(--text2)">Players</div></div><div><div style="font-size:24px;font-weight:800;color:var(--white)">'+totalSeasons+'</div><div style="font-size:12px;color:var(--text2)">Completed Seasons</div></div></div>')
  qs.style.marginTop = '24px'
  main.appendChild(qs)
}

// -------------------------------------------------------------------------
// PREFERENCES
// -------------------------------------------------------------------------
function renderPreferences(main) {
  main.appendChild(h('div','breadcrumb','<span onclick="go(\\'\\')">Home</span> / Preferences'))
  main.appendChild(h('div','page-title','Preferences'))

  const container = h('div','pref-container')

  // League Settings section
  const sec1 = h('div','pref-section')
  sec1.innerHTML = '<h3>League Settings</h3>'

  const row1 = h('div','pref-row')
  row1.innerHTML = '<label>Record-keeping starts from season</label><input type="number" class="pref-input" id="pref-start-season" min="1" value="'+PREFS.startingSeason+'">'
  sec1.appendChild(row1)

  const row2 = h('div','pref-row')
  row2.innerHTML = '<label>Default number of teams</label><input type="number" class="pref-input" id="pref-team-count" min="2" max="40" value="'+PREFS.defaultTeamCount+'">'
  sec1.appendChild(row2)

  container.appendChild(sec1)

  // Expansions section
  const sec2 = h('div','pref-section')
  sec2.innerHTML = '<h3>Expansions</h3><p style="font-size:12px;color:var(--text2);margin:0 0 10px">Add teams to the league starting from a specific season.</p>'

  const expTable = h('div','','')
  expTable.id = 'pref-exp-list'
  function renderExpRows() {
    const exps = window._prefExpansions || PREFS.expansions || []
    let html = '<table class="pref-table"><thead><tr><th>Season</th><th>Additional Teams</th><th></th></tr></thead><tbody>'
    exps.forEach((e, i) => {
      html += '<tr><td><input type="number" min="1" value="'+e.season+'" onchange="window._prefExpansions['+i+'].season=+this.value"></td><td><input type="number" min="1" max="20" value="'+e.teams+'" onchange="window._prefExpansions['+i+'].teams=+this.value"></td><td><span class="pref-del" onclick="window._prefExpansions.splice('+i+',1);window._renderExpRows()">\\u2715</span></td></tr>'
    })
    html += '</tbody></table>'
    expTable.innerHTML = html
  }
  window._prefExpansions = JSON.parse(JSON.stringify(PREFS.expansions || []))
  window._renderExpRows = renderExpRows
  renderExpRows()
  sec2.appendChild(expTable)

  const addExpBtn = h('button','pref-add-btn','+ Add Expansion')
  addExpBtn.onclick = () => { window._prefExpansions.push({ season: HISTORY.currentSeason + 1, teams: 2 }); renderExpRows() }
  sec2.appendChild(addExpBtn)
  container.appendChild(sec2)

  // Contractions section
  const sec3 = h('div','pref-section')
  sec3.innerHTML = '<h3>Contractions</h3><p style="font-size:12px;color:var(--text2);margin:0 0 10px">Remove teams from the league starting from a specific season.</p>'

  const conTable = h('div','','')
  conTable.id = 'pref-con-list'
  function renderConRows() {
    const cons = window._prefContractions || PREFS.contractions || []
    let html = '<table class="pref-table"><thead><tr><th>Season</th><th>Fewer Teams</th><th></th></tr></thead><tbody>'
    cons.forEach((c, i) => {
      html += '<tr><td><input type="number" min="1" value="'+c.season+'" onchange="window._prefContractions['+i+'].season=+this.value"></td><td><input type="number" min="1" max="20" value="'+c.teams+'" onchange="window._prefContractions['+i+'].teams=+this.value"></td><td><span class="pref-del" onclick="window._prefContractions.splice('+i+',1);window._renderConRows()">\\u2715</span></td></tr>'
    })
    html += '</tbody></table>'
    conTable.innerHTML = html
  }
  window._prefContractions = JSON.parse(JSON.stringify(PREFS.contractions || []))
  window._renderConRows = renderConRows
  renderConRows()
  sec3.appendChild(conTable)

  const addConBtn = h('button','pref-add-btn','+ Add Contraction')
  addConBtn.onclick = () => { window._prefContractions.push({ season: HISTORY.currentSeason + 1, teams: 2 }); renderConRows() }
  sec3.appendChild(addConBtn)
  container.appendChild(sec3)

  // Save button
  const saveRow = h('div','','')
  saveRow.style.cssText = 'text-align:right;margin-top:16px'
  const saveBtn = h('button','pref-save-btn','Save Preferences')
  saveBtn.onclick = async () => {
    saveBtn.textContent = 'Saving...'
    try {
      const resp = await fetch('/api/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startingSeason: parseInt(document.getElementById('pref-start-season').value, 10),
          defaultTeamCount: parseInt(document.getElementById('pref-team-count').value, 10),
          expansions: window._prefExpansions,
          contractions: window._prefContractions
        })
      })
      const data = await resp.json()
      if (data.success) {
        saveBtn.textContent = 'Saved \\u2713'
        setTimeout(() => { saveBtn.textContent = 'Save Preferences' }, 2000)
      } else {
        alert('Error: ' + (data.error || 'Unknown'))
        saveBtn.textContent = 'Save Preferences'
      }
    } catch (e) { alert('Error: ' + e.message); saveBtn.textContent = 'Save Preferences' }
  }
  saveRow.appendChild(saveBtn)
  container.appendChild(saveRow)

  main.appendChild(container)
}

// -------------------------------------------------------------------------
// SKILL SHOP
// -------------------------------------------------------------------------
function renderSkillShop(main) {
  main.appendChild(h('div','breadcrumb','<span onclick="go(\\'\\')">Home</span> / Skill Shop'))
  main.appendChild(h('div','page-title','Skill Shop'))
  main.appendChild(h('div','page-sub','Edit player skills and designate Internationals \\u2B50'))

  const container = h('div','ss-container')

  // Filters
  const filters = h('div','ss-filters')
  let teamOpts = '<option value="">All Teams</option>'
  LEAGUE.teams.forEach(t => { teamOpts += '<option value="'+t.name+'">'+t.name+'</option>' })
  filters.innerHTML = '<select class="ss-select" id="ss-team-filter" onchange="window._ssFilter()">'+teamOpts+'</select><select class="ss-select" id="ss-pos-filter" onchange="window._ssFilter()"><option value="">All Positions</option><option value="GK">GK</option><option value="CB">CB</option><option value="CM">CM</option><option value="ST">ST</option></select><input class="ss-search" id="ss-search" placeholder="Search player name..." oninput="window._ssFilter()">'
  container.appendChild(filters)

  const list = h('div','')
  list.id = 'ss-player-list'
  container.appendChild(list)

  // Build player data
  const allPlayers = []
  LEAGUE.teams.forEach(t => {
    t.players.forEach(p => {
      allPlayers.push({ name: p.name, team: t.name, teamColors: t.colors, position: p.position, rating: p.rating, skill: { ...p.skill }, international: !!p.international, captain: !!p.captain, starter: !!p.starter })
    })
  })
  window._ssPlayers = allPlayers
  window._ssExpanded = null

  window._ssFilter = function() {
    const teamF = document.getElementById('ss-team-filter').value
    const posF = document.getElementById('ss-pos-filter').value
    const searchF = document.getElementById('ss-search').value.toLowerCase()
    const filtered = allPlayers.filter(p => {
      if (teamF && p.team !== teamF) return false
      if (posF && p.position !== posF) return false
      if (searchF && !p.name.toLowerCase().includes(searchF)) return false
      return true
    })
    window._ssRenderList(filtered)
  }

  window._ssRenderList = function(players) {
    const el = document.getElementById('ss-player-list')
    if (!players.length) { el.innerHTML = '<div class="empty-state">No players match the filter</div>'; return }
    let html = ''
    players.forEach(p => {
      const rCl = parseInt(p.rating,10) >= 82 ? 'r-high' : parseInt(p.rating,10) >= 70 ? 'r-mid' : 'r-low'
      const capBadge = p.captain ? '<span style="display:inline-block;background:var(--gold);color:#000;font-size:9px;font-weight:800;padding:1px 4px;border-radius:3px;margin-left:4px">C</span>' : ''
      const intlBadge = p.international ? '<span class="intl-badge">\\u2605</span>' : ''
      const isExp = window._ssExpanded === p.name + '|' + p.team
      html += '<div class="ss-player-card'+(isExp?' expanded':'')+'" onclick="window._ssToggle(\\''+p.name.replace(/'/g,"\\\\'")+'\\',\\''+p.team.replace(/'/g,"\\\\'")+'\\')"><div class="ss-player-header"><span class="ss-player-pos">'+p.position+'</span><span class="ss-player-name">'+p.name+capBadge+intlBadge+'</span><span class="ss-player-team">'+p.team+'</span><span class="ss-player-rating '+rCl+'">'+p.rating+'</span></div>'
      if (isExp) {
        const sk = p.skill
        const skillKeys = Object.keys(sk)
        html += '<div class="ss-skills-grid">'
        skillKeys.forEach(k => {
          const lbl = k.replace(/_/g,' ').replace(/\\b\\w/g, c => c.toUpperCase())
          html += '<div class="ss-skill-item"><div class="ss-skill-lbl">'+lbl+'</div><input type="number" class="ss-skill-input" min="1" max="99" value="'+sk[k]+'" data-player="'+p.name+'" data-team="'+p.team+'" data-skill="'+k+'" onchange="window._ssSkillChange(this)"></div>'
        })
        html += '</div>'
        html += '<div class="ss-intl-row" onclick="event.stopPropagation()"><label><input type="checkbox" '+(p.international?'checked':'')+' onchange="window._ssIntlChange(\\''+p.name.replace(/'/g,"\\\\'")+'\\',\\''+p.team.replace(/'/g,"\\\\'")+'\\',this.checked)"> Designate as <b>International</b> <span class="intl-badge">\\u2605</span> (boost next season skill change)</label></div>'
        html += '<div class="ss-save-row"><button class="ss-save-btn" onclick="event.stopPropagation();window._ssSavePlayer(\\''+p.name.replace(/'/g,"\\\\'")+'\\',\\''+p.team.replace(/'/g,"\\\\'")+'\\')">Save Changes</button></div>'
      }
      html += '</div>'
    })
    el.innerHTML = html
  }

  window._ssToggle = function(name, team) {
    const key = name + '|' + team
    window._ssExpanded = window._ssExpanded === key ? null : key
    window._ssFilter()
  }

  window._ssSkillChange = function(input) {
    const name = input.dataset.player, team = input.dataset.team, skill = input.dataset.skill, val = input.value
    const p = allPlayers.find(pl => pl.name === name && pl.team === team)
    if (p) p.skill[skill] = val
  }

  window._ssIntlChange = function(name, team, checked) {
    const p = allPlayers.find(pl => pl.name === name && pl.team === team)
    if (p) p.international = checked
  }

  window._ssSavePlayer = async function(name, team) {
    const p = allPlayers.find(pl => pl.name === name && pl.team === team)
    if (!p) return
    try {
      const resp = await fetch('/api/skill-shop/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ playerName: name, teamName: team, skills: p.skill, international: p.international })
      })
      const data = await resp.json()
      if (data.success) {
        p.rating = data.rating
        p.international = data.international
        window._ssFilter()
      } else { alert('Error: ' + (data.error || 'Unknown')) }
    } catch (e) { alert('Error: ' + e.message) }
  }

  main.appendChild(container)
  window._ssFilter()
}

// -------------------------------------------------------------------------
// STATISTICS
// -------------------------------------------------------------------------
function renderStatistics(main, parts) {
  if (parts.length === 0 || parts[0] === '') return renderStatsMenu(main)
  if (parts[0] === 'seasons') {
    if (parts[1]) return renderSeasonCard(main, parseInt(parts[1],10))
    return renderSeasonsList(main)
  }
  if (parts[0] === 'players') {
    if (parts[1]) return renderPlayerCard(main, decodeURIComponent(parts[1]))
    return renderPlayersList(main)
  }
  if (parts[0] === 'coaches') {
    if (parts[1] !== undefined) return renderCoachCard(main, parseInt(parts[1],10))
    return renderCoachesList(main)
  }
  if (parts[0] === 'teams') {
    if (parts[1]) return renderTeamCard(main, decodeURIComponent(parts[1]))
    return renderTeamsList(main)
  }
  if (parts[0] === 'all-time') return renderAllTimeLeaderboards(main)
}

function renderStatsMenu(main) {
  main.innerHTML = '<div class="page-title">Statistics</div><div class="page-sub">Browse league data</div>'
  const grid = h('div','grid grid-2')
  const items = [
    ['statistics/seasons','\\u{1F4C5}','Seasons','Season-by-season statistics and awards'],
    ['statistics/players','\\u26BD','Players','Player profiles, career stats, and awards'],
    ['statistics/coaches','\\u{1F4CB}','Coaches','Coach records and achievements'],
    ['statistics/teams','\\u{1F3DF}','Teams','Team rosters, colors, and performance'],
    ['statistics/all-time','\\u{1F451}','All-Time Leaderboards','Top scorers, assists, appearances across all seasons']
  ]
  for (const [route,icon,title,desc] of items) {
    const card = h('div','card')
    card.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:28px;margin-bottom:8px">'+icon+'</div><div class="card-name" style="font-size:18px">'+title+'</div><div class="card-detail" style="margin-top:4px">'+desc+'</div></div>'
    card.onclick = () => go(route)
    grid.appendChild(card)
  }
  main.appendChild(grid)
}

// -- Seasons list --
function renderSeasonsList(main) {
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / Seasons</div><div class="page-title">Seasons</div><div class="page-sub">All '+CONFIG.league.shortName+' seasons</div>'
  const grid = h('div','grid grid-3')
  for (const s of [...HISTORY.seasons].reverse()) {
    const card = h('div','season-card')
    const team = s.champion ? teamByName(s.champion) : null
    const c1 = team ? teamColor(team) : '#333'
    const c2 = team ? teamColor2(team) : '#555'
    card.innerHTML = '<div class="season-card-header" style="background:linear-gradient(135deg,'+c1+'20,'+c2+'20)">'+(s.champion?'<div class="season-decal">'+championDecal(s.champion)+'</div>':'')+'<div class="season-num">S'+s.number+'</div><div class="season-champ">'+(s.champion?'\\u{1F3C6} '+s.champion:'In Progress')+'</div></div><div class="season-card-body">'+(s.standings[0]?'1st: '+s.standings[0].team+' ('+s.standings[0].points+'pts)':'')+'</div>'
    card.onclick = () => go('statistics/seasons/'+s.number)
    grid.appendChild(card)
  }
  main.appendChild(grid)
}

// -- Season detail card --
function renderSeasonCard(main, num) {
  const s = seasonByNum(num)
  if (!s) { main.innerHTML = '<div class="empty-state">Season not found</div>'; return }
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / <span onclick="go(\\u0027statistics/seasons\\u0027)">Seasons</span> / S'+num+'</div>'

  const team = s.champion ? teamByName(s.champion) : null
  const c1 = team ? teamColor(team) : '#333'
  const c2 = team ? teamColor2(team) : '#555'

  // Champion banner
  if (s.champion) {
    const banner = h('div','champion-banner')
    banner.innerHTML = '<div class="champion-trophy">\\u{1F3C6}</div><div><div class="champion-title">Season '+num+' Champion</div><div class="champion-team-name">'+s.champion+'</div>'+(s.guyKilneTrophy?'<div class="champion-captain">'+CONFIG.trophy.name+': '+s.guyKilneTrophy.captain+'</div>':'')+'</div>'+(team?'<div style="margin-left:auto;opacity:.6">'+teamCrest(team,72)+'</div>':'')
    main.appendChild(banner)
  } else {
    main.appendChild(h('div','page-title','Season '+num+' (In Progress)'))
  }

  // Tabs
  const tabs = h('div','tabs')
  const tabData = [['standings','Standings'],['awards','Awards'],['players','Top Players']]
  let activeTab = 'standings'
  const content = h('div','')

  function renderTab(tab) {
    activeTab = tab
    content.innerHTML = ''
    tabs.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab===tab))
    if (tab === 'standings') renderSeasonStandings(content, s)
    else if (tab === 'awards') renderSeasonAwards(content, s)
    else if (tab === 'players') renderSeasonPlayers(content, s)
  }

  for (const [key,label] of tabData) {
    const t = h('div','tab'+(key===activeTab?' active':''),label)
    t.dataset.tab = key
    t.onclick = () => renderTab(key)
    tabs.appendChild(t)
  }
  main.appendChild(tabs)
  main.appendChild(content)
  renderTab('standings')
}

function renderSeasonStandings(el, s) {
  let rows = ''
  s.standings.forEach((st,i) => {
    const gd = st.gf-st.ga
    const gdStr = gd>0?'+'+gd:gd
    const cls = i<8?'color:var(--white)':'color:var(--text2)'
    const team = teamByName(st.team)
    const ovr = teamOvr(team)
    rows += '<tr style="'+cls+'"><td>'+(i+1)+'</td><td style="cursor:pointer;'+cls+'" onclick="go(\\u0027statistics/teams/'+encodeURIComponent(st.team)+'\\u0027)">'+st.team+'</td><td style="color:var(--text2);font-size:12px">'+ovr+'</td><td>'+st.played+'</td><td>'+st.won+'</td><td>'+st.drawn+'</td><td>'+st.lost+'</td><td>'+st.gf+'</td><td>'+st.ga+'</td><td>'+gdStr+'</td><td style="font-weight:700">'+st.points+'</td></tr>'
  })
  el.innerHTML = '<div class="section"><div class="section-title">League Table</div><table class="stats"><thead><tr><th>#</th><th>Team</th><th>OVR</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr></thead><tbody>'+rows+'</tbody></table><div style="margin-top:8px;font-size:11px;color:var(--text2)">Top 8 qualify for playoffs</div></div>'
}

function renderSeasonAwards(el, s) {
  if (!s.awards) { el.innerHTML = '<div class="empty-state">No awards data</div>'; return }
  const a = s.awards
  let html = ''
  for (const [key, val] of Object.entries(a)) {
    if (!val) continue
    let detail = val.team || ''
    if (val.position) detail += ' \\u2022 ' + val.position
    if (val.grade) detail += ' \\u2022 Grade: ' + val.grade
    if (val.age) detail += ' \\u2022 Age ' + val.age
    if (val.saves) detail += ' \\u2022 ' + val.saves + ' saves'
    if (val.goals) detail += ' \\u2022 ' + val.goals + ' goals'
    if (val.assists !== undefined && key !== 'fichichi') detail += ' \\u2022 ' + val.assists + ' assists'
    if (val.perMatch) detail += ' (' + val.perMatch + '/match)'
    if (val.style) detail += ' \\u2022 ' + val.style
    html += '<div class="award-row" style="border-left:3px solid '+(AWARD_COLORS[key]||'#555')+'"><div class="award-icon">'+(AWARD_ICONS[key]||'')+'</div><div><div class="award-label">'+(AWARD_NAMES[key]||key)+'</div><div class="award-name">'+(val.name||'')+'</div><div class="award-detail">'+detail+'</div></div></div>'
  }
  el.innerHTML = '<div class="section"><div class="section-title">Season Awards</div>'+html+'</div>'
}

function renderSeasonPlayers(el, s) {
  const stats = s.playerSeasonStats.filter(p=>p.appearances>0)
  const topGoals = [...stats].sort((a,b)=>b.goals-a.goals).slice(0,10)
  const topAssists = [...stats].sort((a,b)=>b.assists-a.assists).slice(0,10)
  let html = '<div class="section"><div class="section-title">Top Scorers</div><table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>App</th><th>Goals</th><th>Assists</th></tr></thead><tbody>'
  topGoals.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td style="cursor:pointer;color:var(--white)" onclick="go(\\u0027statistics/players/'+encodeURIComponent(p.name)+'\\u0027)">'+p.name+'</td><td>'+p.team+'</td><td>'+p.position+'</td><td>'+p.appearances+'</td><td style="font-weight:700;color:var(--white)">'+p.goals+'</td><td>'+p.assists+'</td></tr>' })
  html += '</tbody></table></div>'
  html += '<div class="section"><div class="section-title">Top Assists</div><table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>App</th><th>Assists</th></tr></thead><tbody>'
  topAssists.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td style="cursor:pointer;color:var(--white)" onclick="go(\\u0027statistics/players/'+encodeURIComponent(p.name)+'\\u0027)">'+p.name+'</td><td>'+p.team+'</td><td>'+p.appearances+'</td><td style="font-weight:700;color:var(--white)">'+p.assists+'</td></tr>' })
  html += '</tbody></table></div>'
  el.innerHTML = html
}

// -- Players list --
function renderPlayersList(main) {
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / Players</div><div class="page-title">Players</div><div class="page-sub">'+LEAGUE.teams.reduce((n,t)=>n+t.players.length,0)+' players across '+LEAGUE.teams.length+' teams</div>'

  // Team filter tabs
  const tabs = h('div','tabs')
  const allTab = h('div','tab active','All')
  allTab.onclick = () => filterPlayers('')
  tabs.appendChild(allTab)
  for (const t of LEAGUE.teams) {
    const tab = h('div','tab',t.name)
    tab.style.borderColor = teamColor(t)
    tab.onclick = () => filterPlayers(t.name)
    tabs.appendChild(tab)
  }
  main.appendChild(tabs)

  const grid = h('div','grid grid-3')
  grid.id = 'players-grid'
  main.appendChild(grid)

  window._filterPlayers = filterPlayers
  filterPlayers('')

  function filterPlayers(teamName) {
    tabs.querySelectorAll('.tab').forEach((t,i) => t.classList.toggle('active', i===0?!teamName:t.textContent===teamName))
    grid.innerHTML = ''
    for (const team of LEAGUE.teams) {
      if (teamName && team.name !== teamName) continue
      for (const p of team.players) {
        const c = teamColor(team)
        const card = h('div','card')
        const pBadges = (p.captain?'<span style="display:inline-block;background:var(--gold);color:#000;font-size:9px;font-weight:800;padding:1px 4px;border-radius:3px;margin-left:4px;vertical-align:middle">C</span>':'')+(p.international?'<span class="intl-badge">\\u2605</span>':'')
        card.innerHTML = '<div class="card-header-bar" style="border-bottom:2px solid '+c+'30">'+miniAv(p.name,c)+'<div><div class="card-name">'+p.name+pBadges+'</div><div class="card-detail">'+p.position+' \\u2022 '+team.name+' \\u2022 Rtg '+p.rating+'</div></div></div>'
        card.onclick = () => go('statistics/players/'+encodeURIComponent(p.name))
        grid.appendChild(card)
      }
    }
  }
}

// -- Player full card --
function renderPlayerCard(main, name) {
  let team=null, player=null
  for (const t of LEAGUE.teams) {
    const p = t.players.find(p=>p.name===name)
    if (p) { team=t; player=p; break }
  }
  if (!player) { main.innerHTML='<div class="empty-state">Player not found: '+name+'</div>'; return }
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / <span onclick="go(\\u0027statistics/players\\u0027)">Players</span> / '+name+'</div>'

  const c1=teamColor(team),c2=teamColor2(team)
  const isCaptain = player.captain
  const isIntl = player.international
  const isStarter = team.players.indexOf(player) < 6
  const awards = getPlayerAwards(name, team.name)
  const champs = getPlayerChamps(name, team.name)

  // Profile header
  const header = h('div','profile-header')
  header.style.background = 'linear-gradient(135deg,'+c1+'15,'+c2+'15)'
  header.innerHTML = '<div class="profile-avatar" style="background:linear-gradient(135deg,'+c1+','+c2+')">'+player.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase()+'</div><div class="profile-info"><div class="profile-name">'+player.name+(isCaptain?'<span class="captain-badge">C</span>':'')+(isIntl?'<span class="intl-badge">\\u2605</span>':'')+'</div><div class="profile-team">'+team.name+' \\u2014 '+player.position+(isStarter?'':' (Sub)')+'</div><div class="profile-meta"><div>Age: <b>'+(player.age||'-')+'</b></div><div>Height: <b>'+player.height+'cm</b></div></div></div><div class="rating-circle '+rCls(player.rating)+'">'+player.rating+'</div>'
  main.appendChild(header)

  // Skills
  const sk = player.skill
  const skillItems = [{l:'SPD',v:sk.speed},{l:'PAS',v:sk.passing},{l:'SHO',v:sk.shooting},{l:'TCK',v:sk.tackling},{l:'SAV',v:sk.saving},{l:'AGI',v:sk.agility},{l:'STR',v:sk.strength},{l:'JMP',v:sk.jumping},{l:'MRK',v:sk.marking},{l:'HDG',v:sk.head_game},{l:'SET',v:sk.set_piece_taking},{l:'PEN',v:sk.penalty_taking}]
  const skillsHtml = skillItems.map(s=>'<div class="skill-item"><div class="skill-val '+skCls(s.v)+'">'+s.v+'</div><div class="skill-lbl">'+s.l+'</div></div>').join('')
  main.appendChild(h('div','section','<div class="section-title">Skills</div><div class="skills-grid">'+skillsHtml+'</div>'))

  // Championships
  const champsHtml = champs.length>0 ? champs.map(c=>'<span class="champ-badge">'+(c.lifted?'\\u{1F3C6}':'\\u{1F3C5}')+' S'+c.season+(c.lifted?' (Captain)':'')+'</span>').join('') : '<span style="color:var(--text2);font-size:13px">No championships yet</span>'
  main.appendChild(h('div','section','<div class="section-title">Championships</div>'+champsHtml))

  // Awards
  let awardsHtml = ''
  if (isIntl) awardsHtml += '<span class="badge" style="background:#6b7280">\\u2605 International</span>'
  awardsHtml += awards.map(a=>'<span class="badge" style="background:'+a.color+'">S'+a.season+' '+a.label+'</span>').join('')
  if (!awardsHtml) awardsHtml = '<span style="color:var(--text2);font-size:13px">No individual awards yet</span>'
  main.appendChild(h('div','section','<div class="section-title">Awards</div>'+awardsHtml))

  // Career stats
  const isGK = player.position==='GK'
  let rows='', tot={app:0,gls:0,ast:0,sht:0,shtOn:0,pas:0,pasOn:0,tck:0,tckOn:0,fls:0,sav:0}
  for (const s of HISTORY.seasons) {
    const ps = s.playerSeasonStats.find(p=>p.name===name&&p.team===team.name)
    if (!ps||ps.appearances===0) continue
    tot.app+=ps.appearances;tot.gls+=ps.goals;tot.ast+=ps.assists;tot.sht+=ps.shots.total;tot.shtOn+=ps.shots.on;tot.pas+=ps.passes.total;tot.pasOn+=ps.passes.on;tot.tck+=ps.tackles.total;tot.tckOn+=ps.tackles.on;tot.fls+=ps.tackles.fouls;if(ps.saves!==undefined)tot.sav+=ps.saves
    if (isGK) rows+='<tr><td>S'+s.number+'</td><td>'+ps.appearances+'</td><td>'+ps.goals+'</td><td>'+ps.assists+'</td><td>'+(ps.saves||0)+'</td><td>'+ps.passes.total+'</td><td>'+pct(ps.passes.on,ps.passes.total)+'</td><td>'+ps.tackles.total+'</td><td>'+ps.tackles.fouls+'</td></tr>'
    else rows+='<tr><td>S'+s.number+'</td><td>'+ps.appearances+'</td><td>'+ps.goals+'</td><td>'+ps.assists+'</td><td>'+ps.shots.total+'</td><td>'+pct(ps.shots.on,ps.shots.total)+'</td><td>'+ps.passes.total+'</td><td>'+pct(ps.passes.on,ps.passes.total)+'</td><td>'+ps.tackles.total+'</td><td>'+ps.tackles.fouls+'</td></tr>'
  }
  const hdr = isGK?'<th>Season</th><th>App</th><th>Gls</th><th>Ast</th><th>Saves</th><th>Pass</th><th>Pas%</th><th>Tck</th><th>Fouls</th>':'<th>Season</th><th>App</th><th>Gls</th><th>Ast</th><th>Shots</th><th>Sht%</th><th>Pass</th><th>Pas%</th><th>Tck</th><th>Fouls</th>'
  const totRow = isGK?'<tr class="totals"><td>TOTAL</td><td>'+tot.app+'</td><td>'+tot.gls+'</td><td>'+tot.ast+'</td><td>'+tot.sav+'</td><td>'+tot.pas+'</td><td>'+pct(tot.pasOn,tot.pas)+'</td><td>'+tot.tck+'</td><td>'+tot.fls+'</td></tr>':'<tr class="totals"><td>TOTAL</td><td>'+tot.app+'</td><td>'+tot.gls+'</td><td>'+tot.ast+'</td><td>'+tot.sht+'</td><td>'+pct(tot.shtOn,tot.sht)+'</td><td>'+tot.pas+'</td><td>'+pct(tot.pasOn,tot.pas)+'</td><td>'+tot.tck+'</td><td>'+tot.fls+'</td></tr>'
  main.appendChild(h('div','section','<div class="section-title">Career Statistics</div><table class="stats"><thead><tr>'+hdr+'</tr></thead><tbody>'+rows+totRow+'</tbody></table>'))
}

// -- Coaches list --
function renderCoachesList(main) {
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / Coaches</div><div class="page-title">Coaches</div><div class="page-sub">'+LEAGUE.teams.length+' head coaches</div>'
  const grid = h('div','grid grid-3')
  LEAGUE.teams.forEach((t,i) => {
    if (!t.coach) return
    const c = teamColor(t)
    const coachT = HISTORY.seasons.filter(s=>s.champion===t.name).length
    const coachMiniTr = coachT > 0 ? ' <span class="team-card-trophies">'+'\\u{1F3C6}'.repeat(Math.min(coachT,5))+(coachT>5?' +'+( coachT-5):'')+'</span>' : ''
    const card = h('div','card')
    card.innerHTML = '<div class="card-header-bar" style="border-bottom:2px solid '+c+'30">'+miniAv(t.coach.name,c)+'<div><div class="card-name">'+t.coach.name+coachMiniTr+'</div><div class="card-detail">'+t.name+' \\u2022 '+t.coach.style+' \\u2022 Rtg '+t.coach.rating+'</div></div></div>'
    card.onclick = () => go('statistics/coaches/'+i)
    grid.appendChild(card)
  })
  main.appendChild(grid)
}

// -- Coach full card --
function renderCoachCard(main, idx) {
  const team = LEAGUE.teams[idx]
  if (!team||!team.coach) { main.innerHTML='<div class="empty-state">Coach not found</div>'; return }
  const coach = team.coach
  const c1=teamColor(team),c2=teamColor2(team)
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / <span onclick="go(\\u0027statistics/coaches\\u0027)">Coaches</span> / '+coach.name+'</div>'

  const header = h('div','profile-header')
  header.style.background = 'linear-gradient(135deg,'+c1+'15,'+c2+'15)'
  const coachTitles = HISTORY.seasons.filter(s=>s.champion===team.name).length
  const coachTrophyIcons = coachTitles > 0 ? '<div class="profile-trophies">'+'\\u{1F3C6}'.repeat(coachTitles)+'</div>' : ''
  header.innerHTML = '<div class="profile-avatar" style="background:linear-gradient(135deg,#2d2d2d,#444)">'+coach.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase()+'</div><div class="profile-info"><div class="profile-name">'+coach.name+'</div><div class="profile-team">'+team.name+' \\u2014 Head Coach</div>'+coachTrophyIcons+'<div class="profile-meta"><div>Age: <b>'+(coach.age||'-')+'</b></div><div>Style: <b>'+coach.style+'</b></div></div></div><div class="rating-circle '+rCls(coach.rating)+'">'+coach.rating+'</div>'
  main.appendChild(header)

  // Career record
  let totalW=0,totalD=0,totalL=0,totalP=0,titles=0
  let rows = ''
  for (const s of HISTORY.seasons) {
    const cs = s.coachSeasonStats.find(c=>c.team===team.name)
    if (!cs||cs.played===0) continue
    totalW+=cs.won;totalD+=cs.drawn;totalL+=cs.lost;totalP+=cs.played
    const rank = s.standings.findIndex(st=>st.team===team.name)+1
    const isChamp = s.champion===team.name
    if (isChamp) titles++
    rows += '<tr><td>S'+s.number+'</td><td>'+cs.played+'</td><td>'+cs.won+'</td><td>'+cs.drawn+'</td><td>'+cs.lost+'</td><td>'+cs.points+'</td><td>#'+rank+(isChamp?' \\u{1F3C6}':'')+'</td></tr>'
  }
  const totRow = '<tr class="totals"><td>TOTAL</td><td>'+totalP+'</td><td>'+totalW+'</td><td>'+totalD+'</td><td>'+totalL+'</td><td>'+(totalW*3+totalD)+'</td><td>'+titles+' titles</td></tr>'

  const winPct = totalP > 0 ? (((totalW + totalD * 0.5) / totalP) * 100).toFixed(1) + '%' : '-'
  main.appendChild(h('div','section','<div class="section-title">Career Record</div><div class="record-grid"><div><div class="record-val">'+totalW+'</div><div class="record-lbl">Wins</div></div><div><div class="record-val">'+totalD+'</div><div class="record-lbl">Draws</div></div><div><div class="record-val">'+totalL+'</div><div class="record-lbl">Losses</div></div><div><div class="record-val">'+winPct+'</div><div class="record-lbl">Win %</div></div><div><div class="record-val">'+titles+'</div><div class="record-lbl">Titles</div></div></div>'))

  // Championships
  const champSeasons = HISTORY.seasons.filter(s=>s.champion===team.name)
  const champsHtml = champSeasons.length>0?champSeasons.map(s=>'<span class="champ-badge">\\u{1F3C6} S'+s.number+'</span>').join(''):'<span style="color:var(--text2);font-size:13px">No championships</span>'
  main.appendChild(h('div','section','<div class="section-title">Championships</div>'+champsHtml))

  // Awards
  const coachAwards = getCoachAwards(team.name)
  const awardsHtml = coachAwards.length>0?coachAwards.map(a=>'<span class="badge" style="background:var(--purple)">S'+a.season+' '+CONFIG.awards.coachOfYear+'</span>').join(''):'<span style="color:var(--text2);font-size:13px">No awards</span>'
  main.appendChild(h('div','section','<div class="section-title">Awards</div>'+awardsHtml))

  // Season table
  main.appendChild(h('div','section','<div class="section-title">Season-by-Season Record</div><table class="stats"><thead><tr><th>Season</th><th>P</th><th>W</th><th>D</th><th>L</th><th>Pts</th><th>Finish</th></tr></thead><tbody>'+rows+totRow+'</tbody></table>'))
}

// -- All-Time Leaderboards --
function renderAllTimeLeaderboards(main) {
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / All-Time Leaderboards</div><div class="page-title">\\u{1F451} All-Time Leaderboards</div><div class="page-sub">Career records across all '+CONFIG.league.shortName+' seasons</div>'

  // Aggregate player stats across all seasons
  const playerCareer = {}
  for (const s of HISTORY.seasons) {
    if (!s.playerSeasonStats) continue
    for (const ps of s.playerSeasonStats) {
      if (!playerCareer[ps.name]) playerCareer[ps.name] = { name: ps.name, team: ps.team, position: ps.position, goals: 0, assists: 0, appearances: 0, seasons: 0, ratings: [], saves: 0 }
      const p = playerCareer[ps.name]
      p.goals += (ps.goals || 0)
      p.assists += (ps.assists || 0)
      p.appearances += (ps.appearances || 0)
      p.saves += (ps.saves || 0)
      p.seasons++
      if (ps.rating) p.ratings.push(parseFloat(ps.rating))
      p.team = ps.team  // update to most recent team
      p.position = ps.position
    }
  }
  const allPlayers = Object.values(playerCareer)
  allPlayers.forEach(p => { p.avgRating = p.ratings.length > 0 ? (p.ratings.reduce((a,b)=>a+b,0)/p.ratings.length) : 0 })

  // Aggregate coach stats
  const coachCareer = {}
  for (const s of HISTORY.seasons) {
    if (!s.coachSeasonStats) continue
    for (const cs of s.coachSeasonStats) {
      if (!coachCareer[cs.coach]) coachCareer[cs.coach] = { name: cs.coach, team: cs.team, style: cs.style, won: 0, drawn: 0, lost: 0, points: 0, played: 0, seasons: 0, titles: 0 }
      const c = coachCareer[cs.coach]
      c.won += (cs.won || 0)
      c.drawn += (cs.drawn || 0)
      c.lost += (cs.lost || 0)
      c.points += (cs.points || 0)
      c.played += (cs.played || 0)
      c.seasons++
      c.team = cs.team
      c.style = cs.style
    }
  }
  for (const s of HISTORY.seasons) {
    if (!s.champion || !s.coachSeasonStats) continue
    const chCS = s.coachSeasonStats.find(cs => cs.team === s.champion)
    if (chCS && coachCareer[chCS.coach]) coachCareer[chCS.coach].titles++
  }
  const allCoaches = Object.values(coachCareer)
  allCoaches.forEach(c => { c.successPct = c.played > 0 ? (c.points / (c.played * 3)) * 100 : 0 })

  // Tabs
  const container = h('div','hof-container')
  const tabs = h('div','hof-tabs')
  tabs.innerHTML = '<button class="hof-tab active" data-tab="goals">\\u26BD Top Scorers</button><button class="hof-tab" data-tab="assists">\\u{1F3AF} Assists</button><button class="hof-tab" data-tab="apps">\\u{1F4C5} Appearances</button><button class="hof-tab" data-tab="rating">\\u2B50 Avg Rating</button><button class="hof-tab" data-tab="saves">\\u{1F9E4} Saves</button><button class="hof-tab" data-tab="coaches">\\u{1F4CB} Coaches</button>'
  container.appendChild(tabs)
  const content = h('div','hof-content')
  container.appendChild(content)

  function pLink(name) { return 'onclick="go(\\u0027statistics/players/'+encodeURIComponent(name)+'\\u0027)" style="cursor:pointer;color:var(--white)"' }

  function renderLeaderTab(tab) {
    tabs.querySelectorAll('.hof-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab))
    content.innerHTML = ''
    let html = ''

    if (tab === 'goals') {
      const sorted = [...allPlayers].sort((a,b) => b.goals - a.goals).slice(0, 30)
      html = '<table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>Seasons</th><th>Apps</th><th style="color:var(--white)">Goals</th><th>Assists</th></tr></thead><tbody>'
      sorted.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td '+pLink(p.name)+'>'+p.name+'</td><td>'+p.team+'</td><td>'+p.position+'</td><td>'+p.seasons+'</td><td>'+p.appearances+'</td><td style="font-weight:700;color:var(--white)">'+p.goals+'</td><td>'+p.assists+'</td></tr>' })
      html += '</tbody></table>'
    } else if (tab === 'assists') {
      const sorted = [...allPlayers].sort((a,b) => b.assists - a.assists).slice(0, 30)
      html = '<table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>Seasons</th><th>Apps</th><th>Goals</th><th style="color:var(--white)">Assists</th></tr></thead><tbody>'
      sorted.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td '+pLink(p.name)+'>'+p.name+'</td><td>'+p.team+'</td><td>'+p.position+'</td><td>'+p.seasons+'</td><td>'+p.appearances+'</td><td>'+p.goals+'</td><td style="font-weight:700;color:var(--white)">'+p.assists+'</td></tr>' })
      html += '</tbody></table>'
    } else if (tab === 'apps') {
      const sorted = [...allPlayers].sort((a,b) => b.appearances - a.appearances).slice(0, 30)
      html = '<table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>Seasons</th><th style="color:var(--white)">Apps</th><th>Goals</th><th>Assists</th></tr></thead><tbody>'
      sorted.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td '+pLink(p.name)+'>'+p.name+'</td><td>'+p.team+'</td><td>'+p.position+'</td><td>'+p.seasons+'</td><td style="font-weight:700;color:var(--white)">'+p.appearances+'</td><td>'+p.goals+'</td><td>'+p.assists+'</td></tr>' })
      html += '</tbody></table>'
    } else if (tab === 'rating') {
      const sorted = [...allPlayers].filter(p => p.seasons >= 2).sort((a,b) => b.avgRating - a.avgRating).slice(0, 30)
      html = '<div style="font-size:11px;color:var(--text2);margin-bottom:8px">Minimum 2 seasons</div>'
      html += '<table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>Seasons</th><th>Apps</th><th style="color:var(--white)">Avg Rating</th></tr></thead><tbody>'
      sorted.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td '+pLink(p.name)+'>'+p.name+'</td><td>'+p.team+'</td><td>'+p.position+'</td><td>'+p.seasons+'</td><td>'+p.appearances+'</td><td style="font-weight:700;color:var(--white)">'+p.avgRating.toFixed(1)+'</td></tr>' })
      html += '</tbody></table>'
    } else if (tab === 'saves') {
      const sorted = [...allPlayers].filter(p => p.saves > 0).sort((a,b) => b.saves - a.saves).slice(0, 30)
      html = '<table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>Seasons</th><th>Apps</th><th style="color:var(--white)">Saves</th></tr></thead><tbody>'
      sorted.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td '+pLink(p.name)+'>'+p.name+'</td><td>'+p.team+'</td><td>'+p.position+'</td><td>'+p.seasons+'</td><td>'+p.appearances+'</td><td style="font-weight:700;color:var(--white)">'+p.saves+'</td></tr>' })
      html += '</tbody></table>'
    } else if (tab === 'coaches') {
      const sorted = [...allCoaches].sort((a,b) => b.successPct - a.successPct)
      html = '<table class="stats"><thead><tr><th>#</th><th>Coach</th><th>Last Team</th><th>Style</th><th>Seasons</th><th>W</th><th>D</th><th>L</th><th>Pts</th><th style="color:var(--white)">Success %</th><th>Titles</th></tr></thead><tbody>'
      sorted.forEach((c,i) => { html += '<tr><td>'+(i+1)+'</td><td style="color:var(--white)">'+c.name+'</td><td>'+c.team+'</td><td>'+c.style+'</td><td>'+c.seasons+'</td><td>'+c.won+'</td><td>'+c.drawn+'</td><td>'+c.lost+'</td><td>'+c.points+'</td><td style="font-weight:700;color:var(--white)">'+c.successPct.toFixed(1)+'%</td><td>'+(c.titles>0?'\\u{1F3C6}'.repeat(c.titles):'-')+'</td></tr>' })
      html += '</tbody></table>'
    }

    content.innerHTML = html
  }

  tabs.onclick = (e) => { if (e.target.dataset.tab) renderLeaderTab(e.target.dataset.tab) }
  renderLeaderTab('goals')
  main.appendChild(container)
}

// -- Teams list --
function renderTeamsList(main) {
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / Teams</div><div class="page-title">Teams</div><div class="page-sub">'+CONFIG.league.teamCount+' '+CONFIG.league.shortName+' teams</div>'
  const grid = h('div','grid grid-3')
  for (const t of LEAGUE.teams) {
    const c1=teamColor(t),c2=teamColor2(t)
    const card = h('div','team-card')
    // Count titles
    const titles = HISTORY.seasons.filter(s=>s.champion===t.name).length
    const miniTrophies = titles > 0 ? ' <span class="team-card-trophies">'+'\\u{1F3C6}'.repeat(Math.min(titles,5))+(titles>5?' +'+( titles-5):'')+'</span>' : ''
    card.innerHTML = '<div class="team-card-header" style="background:linear-gradient(135deg,'+c1+'cc,'+c2+'cc)">'+teamCrest(t,56)+'<div><div class="team-card-name">'+t.name+miniTrophies+'</div><div class="team-card-rating">Rating: '+t.rating+(titles?' \\u2022 '+titles+' title'+(titles>1?'s':''):'')+'</div>'+(t.stadium?'<div class="team-card-stadium">\\u{1F3DF} '+t.stadium+'</div>':'')+'</div></div><div class="team-card-body" style="background:linear-gradient(135deg,'+c1+'15,'+c2+'10)"><div class="team-mini-stat"><div class="tv">'+t.players.length+'</div><div class="tl">Players</div></div><div class="team-mini-stat"><div class="tv">'+(t.coach?t.coach.name:'-')+'</div><div class="tl">Coach</div></div></div>'
    card.onclick = () => go('statistics/teams/'+encodeURIComponent(t.name))
    grid.appendChild(card)
  }
  main.appendChild(grid)
}

// -- Team full card --
function renderTeamCard(main, name) {
  const team = teamByName(name)
  if (!team) { main.innerHTML='<div class="empty-state">Team not found</div>'; return }
  const c1=teamColor(team),c2=teamColor2(team)
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027statistics\\u0027)">Statistics</span> / <span onclick="go(\\u0027statistics/teams\\u0027)">Teams</span> / '+name+'</div>'

  // Team header
  const header = h('div','profile-header')
  header.style.background = 'linear-gradient(135deg,'+c1+'25,'+c2+'20)'
  const titles = HISTORY.seasons.filter(s=>s.champion===name).length
  const captain = team.players.find(p => p.captain)
  const teamTrophyIcons = titles > 0 ? '<div class="profile-trophies">'+'\\u{1F3C6}'.repeat(titles)+'</div>' : ''
  const stadiumHtml = '<div class="profile-stadium" style="cursor:pointer" onclick="editStadium(\\u0027'+name.replace(/'/g,"\\\\'")+'\\u0027, this)" title="Click to rename">\\u{1F3DF} '+(team.stadium||'No stadium')+'<span class="stadium-edit-icon"> \\u270E</span></div>'
  header.innerHTML = '<div style="flex-shrink:0;display:flex;gap:12px;align-items:center">'+teamCrest(team,72)+teamJersey(team,64)+'</div><div class="profile-info"><div class="profile-name" style="color:#fff">'+name+'</div><div class="profile-team">'+(team.coach?'Coach: '+team.coach.name+' ('+team.coach.style+')':'No coach')+'</div>'+stadiumHtml+teamTrophyIcons+'<div class="profile-meta"><div>Rating: <b>'+team.rating+'</b></div><div>Titles: <b>'+titles+'</b></div><div>Captain: <b>'+(captain?captain.name:'-')+'</b></div></div></div><div class="rating-circle '+rCls(team.rating)+'">'+team.rating+'</div>'
  main.appendChild(header)

  // Roster
  let rosterRows = ''
  team.players.forEach((p,i) => {
    const starter = i<6?'':'<span style="color:var(--text2);font-size:11px"> (sub)</span>'
    const capBadge = p.captain ? '<span style="display:inline-block;background:var(--gold);color:#000;font-size:9px;font-weight:800;padding:1px 4px;border-radius:3px;margin-left:4px;vertical-align:middle">C</span>' : ''
    const intlBadge = p.international ? '<span class="intl-badge">\\u2605</span>' : ''
    rosterRows += '<tr><td style="cursor:pointer;color:var(--white)" onclick="go(\\u0027statistics/players/'+encodeURIComponent(p.name)+'\\u0027)">'+p.name+capBadge+intlBadge+starter+'</td><td>'+p.position+'</td><td>'+p.rating+'</td><td>'+(p.age||'-')+'</td><td>'+p.height+'cm</td></tr>'
  })
  main.appendChild(h('div','section','<div class="section-title">Roster</div><table class="stats"><thead><tr><th>Name</th><th>Pos</th><th>Rtg</th><th>Age</th><th>Height</th></tr></thead><tbody>'+rosterRows+'</tbody></table>'))

  // Season history
  let histRows = ''
  for (const s of HISTORY.seasons) {
    const st = s.standings.find(x=>x.team===name)
    if (!st || st.played===0) continue
    const rank = s.standings.indexOf(st)+1
    const isChamp = s.champion===name
    histRows += '<tr><td>S'+s.number+'</td><td>'+st.played+'</td><td>'+st.won+'</td><td>'+st.drawn+'</td><td>'+st.lost+'</td><td>'+st.gf+'</td><td>'+st.ga+'</td><td style="font-weight:700">'+st.points+'</td><td>#'+rank+(isChamp?' \\u{1F3C6}':'')+'</td></tr>'
  }
  main.appendChild(h('div','section','<div class="section-title">Season History</div><table class="stats"><thead><tr><th>Season</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>Pts</th><th>Finish</th></tr></thead><tbody>'+histRows+'</tbody></table>'))
}

// -------------------------------------------------------------------------
// RESULTS
// -------------------------------------------------------------------------
function renderResults(main, parts) {
  if (parts.length===0 || parts[0]==='') return renderResultsMenu(main)
  return renderSeasonResults(main, parseInt(parts[0],10))
}

function renderResultsMenu(main) {
  main.innerHTML = '<div class="page-title">Results</div><div class="page-sub">Full match results by season</div>'
  const grid = h('div','grid grid-4')
  for (const s of [...HISTORY.seasons].reverse()) {
    const team = s.champion ? teamByName(s.champion) : null
    const c1 = team ? teamColor(team) : '#444'
    const card = h('div','season-card')
    card.innerHTML = '<div class="season-card-header" style="background:linear-gradient(135deg,'+c1+'20,#0b122020);min-height:80px">'+(s.champion?'<div class="season-decal" style="opacity:.08">'+championDecal(s.champion)+'</div>':'')+'<div class="season-num" style="font-size:24px">S'+s.number+'</div><div class="season-champ" style="font-size:12px">'+(s.champion?'\\u{1F3C6} '+s.champion:'In Progress')+'</div></div>'
    card.onclick = () => go('results/'+s.number)
    grid.appendChild(card)
  }
  main.appendChild(grid)
}

function renderSeasonResults(main, num) {
  const s = seasonByNum(num)
  if (!s) { main.innerHTML='<div class="empty-state">Season not found</div>'; return }
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027results\\u0027)">Results</span> / Season '+num+'</div>'

  if (s.champion) {
    const team = teamByName(s.champion)
    const c1 = team?teamColor(team):'#333'
    const banner = h('div','champion-banner')
    banner.innerHTML = '<div class="champion-trophy">\\u{1F3C6}</div><div><div class="champion-title">Season '+num+' Champion</div><div class="champion-team-name">'+s.champion+'</div>'+(s.guyKilneTrophy?'<div class="champion-captain">'+CONFIG.trophy.name+': '+s.guyKilneTrophy.captain+'</div>':'')+'</div>'
    main.appendChild(banner)
  }

  // Tabs
  const tabs = h('div','tabs')
  const content = h('div','')
  const tabData = [['regular','Regular Season'],['playoffs','Playoffs'],['awards','Awards']]
  let activeTab = 'regular'

  function renderTab(tab) {
    activeTab = tab
    content.innerHTML = ''
    tabs.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab===tab))
    if (tab==='regular') renderRegularResults(content, s)
    else if (tab==='playoffs') renderPlayoffResults(content, s)
    else if (tab==='awards') renderSeasonAwards(content, s)
  }

  for (const [key,label] of tabData) {
    const t = h('div','tab'+(key===activeTab?' active':''),label)
    t.dataset.tab = key
    t.onclick = () => renderTab(key)
    tabs.appendChild(t)
  }
  main.appendChild(tabs)
  main.appendChild(content)
  renderTab('regular')
}

function renderRegularResults(el, s) {
  if (!s.matchResults || s.matchResults.length===0) { el.innerHTML='<div class="empty-state">No match data</div>'; return }
  let html = '<div class="section"><div class="section-title">Regular Season Matches ('+s.matchResults.length+' matches)</div>'
  for (const m of s.matchResults) {
    const homeWin = m.score[0]>m.score[1], awayWin = m.score[1]>m.score[0], draw = m.score[0]===m.score[1]
    const hCls = homeWin?'match-win':draw?'match-draw':'match-loss'
    const aCls = awayWin?'match-win':draw?'match-draw':'match-loss'
    html += '<div class="match-row"><div class="match-home '+hCls+'">'+m.home+'</div><div class="match-score">'+m.score[0]+' - '+m.score[1]+'</div><div class="match-away '+aCls+'">'+m.away+'</div></div>'
  }
  html += '</div>'
  el.innerHTML = html
}

function renderPlayoffResults(el, s) {
  if (!s.playoffs) { el.innerHTML='<div class="empty-state">No playoff data</div>'; return }
  const po = s.playoffs
  let html = ''

  // QF
  html += '<div class="section"><div class="section-title">Quarterfinals (Best of 3)</div>'
  for (const qf of po.quarterFinals) {
    html += '<div class="bracket-series"><div class="bracket-teams">#'+qf.seedNums[0]+' '+qf.higherSeed+' vs #'+qf.seedNums[1]+' '+qf.lowerSeed+' \\u2014 <span class="bracket-winner">'+qf.winner+' wins '+qf.seriesScore+'</span></div><div class="bracket-games">'
    qf.games.forEach((g,i) => { html += 'G'+(i+1)+': '+g.home+' '+g.score[0]+'-'+g.score[1]+' '+g.away+pens(g)+'&nbsp;&nbsp;' })
    html += '</div></div>'
  }
  html += '</div>'

  // SF
  html += '<div class="section"><div class="section-title">Semifinals (Neutral Site)</div>'
  for (const sf of po.semiFinals) {
    html += '<div class="bracket-series" style="border-left-color:var(--orange)"><div class="bracket-teams">'+sf.team1+' vs '+sf.team2+' \\u2014 <span class="bracket-winner">'+sf.winner+' wins</span></div><div class="bracket-games">'+sf.team1+' '+sf.score[0]+'-'+sf.score[1]+' '+sf.team2+pens(sf)+'</div></div>'
  }
  html += '</div>'

  // Final
  const f = po.final
  html += '<div class="section"><div class="section-title">Final (Neutral Site)</div><div class="bracket-series" style="border-left-color:var(--gold);border-left-width:4px"><div class="bracket-teams" style="font-size:18px">'+f.team1+' vs '+f.team2+'</div><div style="font-size:24px;font-weight:800;color:var(--white);margin:8px 0">'+f.score[0]+' - '+f.score[1]+pens(f)+'</div><div class="bracket-winner" style="font-size:16px">\\u{1F3C6} '+f.winner+'</div>'+(f.captain?'<div style="font-size:13px;color:var(--text2);margin-top:4px">Captain '+f.captain+' lifts the '+CONFIG.trophy.name+'</div>':'')+'</div></div>'

  el.innerHTML = html
}

// -------------------------------------------------------------------------
// CURRENT SEASON
// -------------------------------------------------------------------------
let scheduleCache = null

async function fetchSchedule(force) {
  if (scheduleCache && !force) return scheduleCache
  const res = await fetch('/api/schedule')
  scheduleCache = await res.json()
  return scheduleCache
}

function starsHTML(grade) {
  let s = ''
  for (let i = 1; i <= 5; i++) {
    if (grade >= i) s += '<span class="star">\\u2605</span>'
    else if (grade >= i - 0.5) s += '<span class="star">\\u00BD</span>'
    else s += '<span class="star empty">\\u2605</span>'
  }
  return s
}

async function renderCurrentSeason(main, parts) {
  main.innerHTML = '<div class="loading">Loading schedule...</div>'
  const schedule = await fetchSchedule()
  if (!schedule || !schedule.matchdays) { main.innerHTML = '<div class="empty-state">No schedule found. Run node schedule.js first.</div>'; return }

  const part0 = parts.length > 0 ? parts[0] : ''
  const part1 = parts.length > 1 ? parts[1] : ''
  const isStats = part0 === 'stats'
  const isEndOfSeason = part0 === 'endofseason'
  const isCoaches = part0 === 'coaches'
  const isPlayoffs = part0 === 'playoffs'
  const isReport = part1 === 'report'
  const mdNum = (isStats || isEndOfSeason || isCoaches || isPlayoffs) ? 0 : (part0 !== '' ? parseInt(part0, 10) : 0)

  main.innerHTML = ''
  main.appendChild(h('div','page-title','Season ' + schedule.season + ' \\u2014 Current Season'))

  // Matchday nav buttons
  const nav = h('div','matchday-nav')
  for (const md of schedule.matchdays) {
    const completed = md.matches.every(m => m.status === 'completed')
    const partial = !completed && md.matches.some(m => m.status === 'completed')
    const cls = 'md-btn' + (md.number === mdNum && !isStats ? ' active' : '') + (completed ? ' completed' : '') + (partial ? ' partial' : '')
    const btn = h('div', cls, '' + md.number)
    btn.title = 'Matchday ' + md.number + (completed ? ' (completed)' : partial ? ' (in progress)' : '')
    btn.onclick = () => go('season/' + md.number)
    nav.appendChild(btn)
  }
  // Playoffs button (show after all regular season matches are played)
  const allRegPlayed = schedule.matchdays.every(md => md.matches.every(m => m.status === 'completed'))
  if (allRegPlayed) {
    const poBtn = h('div', 'md-btn po-btn' + (isPlayoffs ? ' active' : ''), '\\u{26BD}')
    poBtn.title = 'Playoffs'
    poBtn.style.width = 'auto'
    poBtn.style.padding = '0 12px'
    poBtn.style.fontSize = '16px'
    poBtn.onclick = () => go('season/playoffs')
    if (schedule.playoffs && schedule.playoffs.champion) { poBtn.style.borderColor = 'var(--gold)'; poBtn.style.color = 'var(--gold)' }
    else if (schedule.playoffs) { poBtn.style.borderColor = 'var(--orange)'; poBtn.style.color = 'var(--orange)' }
    nav.appendChild(poBtn)
  }

  // Stats button
  const statsBtn = h('div', 'md-btn stats-btn' + (isStats ? ' active' : ''), '\\u{1F4CA}')
  statsBtn.title = 'Season Statistics'
  statsBtn.style.width = 'auto'
  statsBtn.style.padding = '0 12px'
  statsBtn.style.fontSize = '16px'
  statsBtn.onclick = () => go('season/stats')
  nav.appendChild(statsBtn)

  // Coaches button
  const coachBtn = h('div', 'md-btn coach-btn' + (isCoaches ? ' active' : ''), '\\u{1F4CB}')
  coachBtn.title = 'Coach Management'
  coachBtn.style.width = 'auto'
  coachBtn.style.padding = '0 12px'
  coachBtn.style.fontSize = '16px'
  coachBtn.onclick = () => go('season/coaches')
  nav.appendChild(coachBtn)

  // End of Season button (only show if all regular season matches are played)
  const allPlayed = schedule.matchdays.every(md => md.matches.every(m => m.status === 'completed'))
  if (allPlayed) {
    const eosBtn = h('div', 'md-btn eos-btn' + (isEndOfSeason ? ' active' : ''), '\\u{1F3C6}')
    eosBtn.title = 'End of Season'
    eosBtn.style.width = 'auto'
    eosBtn.style.padding = '0 12px'
    eosBtn.style.fontSize = '16px'
    eosBtn.onclick = () => go('season/endofseason')
    nav.appendChild(eosBtn)
  }
  main.appendChild(nav)

  if (isEndOfSeason) {
    renderEndOfSeason(main, schedule)
    return
  }

  if (isPlayoffs) {
    renderPlayoffs(main, schedule)
    return
  }

  if (isCoaches) {
    renderCoachManagement(main)
    return
  }

  if (isStats) {
    renderSeasonStats(main, schedule)
    return
  }

  if (isReport && window._lastReport) {
    renderMatchdayReport(main, window._lastReport, mdNum)
    return
  }

  if (mdNum === 0) {
    // Overview: show standings summary
    renderSeasonOverview(main, schedule)
    return
  }

  const md = schedule.matchdays.find(m => m.number === mdNum)
  if (!md) { main.innerHTML += '<div class="empty-state">Matchday not found</div>'; return }

  const sub = h('div','page-sub')
  const done = md.matches.filter(m => m.status === 'completed').length
  sub.textContent = 'Matchday ' + mdNum + ' \\u2014 ' + done + '/' + md.matches.length + ' matches played'
  main.appendChild(sub)

  // Simulate All button
  if (done < md.matches.length) {
    const simAll = h('button','mc-btn simulate','Simulate All Remaining')
    simAll.style.marginBottom = '16px'
    simAll.onclick = async () => {
      simAll.disabled = true
      simAll.textContent = 'Simulating...'
      for (let i = 0; i < md.matches.length; i++) {
        if (md.matches[i].status !== 'completed') {
          await fetch('/api/simulate/' + mdNum + '/' + i, { method: 'POST' })
        }
      }
      scheduleCache = null
      go('season/' + mdNum)
    }
    main.appendChild(simAll)
  }

  // Generate Report buttons (when all matches completed)
  if (done === md.matches.length && done > 0) {
    const reportRow = h('div','','')
    reportRow.style.cssText = 'display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap'

    function makeReportBtn(label, engine, gradient) {
      const btn = h('button','mc-btn report-btn', label)
      btn.style.cssText = 'background:'+gradient+';border:none;color:white;padding:10px 20px;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;flex:1;min-width:180px'
      btn.onclick = async () => {
        reportRow.querySelectorAll('button').forEach(function(b){b.disabled=true;b.style.opacity='0.5'})
        btn.textContent = engine === 'ai' ? '\\u{1F916} Generating with Claude...' : '\\u{1F4DD} Generating report...'
        btn.style.opacity = '0.7'
        try {
          const resp = await fetch('/api/generate-report/' + mdNum, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ engine: engine }) })
          const data = await resp.json()
          if (data.success) {
            window._lastReport = data
            go('season/' + mdNum + '/report')
          } else {
            alert('Error: ' + (data.error || 'Unknown'))
            btn.textContent = label; reportRow.querySelectorAll('button').forEach(function(b){b.disabled=false;b.style.opacity='1'})
          }
        } catch (e) {
          alert('Error: ' + e.message)
          btn.textContent = label; reportRow.querySelectorAll('button').forEach(function(b){b.disabled=false;b.style.opacity='1'})
        }
      }
      return btn
    }

    reportRow.appendChild(makeReportBtn('\\u{1F4F0} Local Report', 'local', 'linear-gradient(135deg,#4f46e5,#3730a3)'))
    reportRow.appendChild(makeReportBtn('\\u{1F916} AI Report (Claude)', 'ai', 'linear-gradient(135deg,#7c3aed,#c026d3)'))
    main.appendChild(reportRow)
  }

  // Match cards
  for (let i = 0; i < md.matches.length; i++) {
    const match = md.matches[i]
    main.appendChild(buildMatchCard(match, mdNum, i))
  }
}

function renderMatchdayReport(main, data, mdNum) {
  const r = data.report
  const container = h('div','rpt-container')

  // Back button
  const backBtn = h('button','rpt-back-btn','\\u2190 Back to Matchday ' + mdNum)
  backBtn.onclick = () => go('season/' + mdNum)
  container.appendChild(backBtn)

  // Hero section
  const hero = h('div','rpt-hero')
  const engineBadge = data.engine === 'ai' ? '<span style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#c026d3);color:white;font-size:9px;padding:2px 8px;border-radius:4px;margin-left:8px;vertical-align:middle">\\u{1F916} AI-POWERED</span>' : '<span style="display:inline-block;background:#3730a3;color:white;font-size:9px;padding:2px 8px;border-radius:4px;margin-left:8px;vertical-align:middle">LOCAL</span>'
  hero.innerHTML = '<div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:2px;color:var(--text2);margin-bottom:12px">\\u{1F4F0} ' + CONFIG.league.shortName + ' MATCHDAY ' + mdNum + ' REPORT \\u2022 SEASON ' + data.season + engineBadge + '</div>' +
    '<div class="rpt-headline">' + (r.headline || 'Matchday ' + mdNum) + '</div>' +
    (r.subheadline ? '<div class="rpt-subheadline">' + r.subheadline + '</div>' : '') +
    '<div class="rpt-lede">' + (r.lede || '') + '</div>'
  container.appendChild(hero)

  // Match reports
  const reports = r.matchReports || []
  const illustrations = r.illustrations || []
  const stills = r.stills || []
  reports.forEach((mr, i) => {
    const matchEl = h('div','rpt-match')

    // Animated illustration
    if (illustrations[i]) {
      const illDiv = h('div','rpt-illustration')
      illDiv.innerHTML = illustrations[i]
      matchEl.appendChild(illDiv)
    }

    // Header
    const hdr = h('div','rpt-match-header')
    hdr.innerHTML = '<div class="rpt-match-teams"><div class="rpt-match-title">' + (mr.title || mr.home + ' vs ' + mr.away) + '</div>' + (mr.venue ? '<div class="rpt-match-venue">\\u{1F3DF} ' + mr.venue + '</div>' : '') + '</div>' +
      '<div class="rpt-match-score">' + (mr.score ? mr.score[0] + ' - ' + mr.score[1] : '') + '</div>'
    matchEl.appendChild(hdr)

    // Body
    const body = h('div','rpt-match-body')
    const paragraphs = (mr.body || '').split('\\n').filter(p => p.trim())
    body.innerHTML = paragraphs.map(p => '<p>' + p + '</p>').join('')
    matchEl.appendChild(body)

    // Post-match interview
    if (mr.interview) {
      const iv = mr.interview
      const ivDiv = h('div','rpt-interview')
      ivDiv.innerHTML = '<div class="rpt-interview-header">' +
        '<span class="rpt-interview-icon">\\u{1F3A4}</span>' +
        '<span class="rpt-interview-label">POST-MATCH INTERVIEW</span>' +
        '</div>' +
        '<div class="rpt-interview-who">' + iv.interviewee + ' <span style="color:var(--text2);font-size:12px">(' + iv.role + ', ' + iv.team + ')</span></div>' +
        iv.questions.map(qa =>
          '<div class="rpt-interview-q"><span class="rpt-interview-q-icon">Q:</span> ' + qa.q + '</div>' +
          '<div class="rpt-interview-a"><span class="rpt-interview-a-icon">A:</span> ' + qa.a + '</div>'
        ).join('')
      matchEl.appendChild(ivDiv)
    }

    // Still photographs
    if (stills[i] && stills[i].length) {
      const stillsDiv = h('div','rpt-stills')
      stills[i].forEach(svg => {
        const sd = h('div','rpt-still')
        sd.innerHTML = svg
        stillsDiv.appendChild(sd)
      })
      matchEl.appendChild(stillsDiv)
    }

    container.appendChild(matchEl)
  })

  // Sidebar: MOTM + By The Numbers
  const sidebar = h('div','rpt-sidebar')

  if (r.manOfMatchday) {
    const motm = h('div','rpt-card rpt-motm')
    motm.innerHTML = '<div class="rpt-card-title">\\u{1F31F} Man of the Matchday</div>' +
      '<div class="rpt-motm-name">' + r.manOfMatchday.name + '</div>' +
      '<div class="rpt-motm-team">' + r.manOfMatchday.team + '</div>' +
      '<div class="rpt-motm-reason">' + (r.manOfMatchday.reason || '') + '</div>'
    sidebar.appendChild(motm)
  }

  if (r.byTheNumbers && r.byTheNumbers.length) {
    const stats = h('div','rpt-card')
    stats.style.gridColumn = '1/-1'
    stats.innerHTML = '<div class="rpt-card-title">\\u{1F4CA} By The Numbers</div>' +
      r.byTheNumbers.map(s => '<div class="rpt-stat">' + s + '</div>').join('')
    sidebar.appendChild(stats)
  }

  container.appendChild(sidebar)

  // Look ahead
  if (r.lookAhead) {
    const la = h('div','rpt-lookahead')
    la.innerHTML = '<div class="rpt-lookahead-title">\\u{1F52E} Looking Ahead</div>' + r.lookAhead
    container.appendChild(la)
  }

  main.appendChild(container)
}

function renderSeasonOverview(main, schedule) {
  const sub = h('div','page-sub')
  const totalMatches = schedule.matchdays.reduce((s, md) => s + md.matches.length, 0)
  const played = schedule.matchdays.reduce((s, md) => s + md.matches.filter(m => m.status === 'completed').length, 0)
  sub.textContent = played + '/' + totalMatches + ' matches played \\u2022 Click a matchday to view'
  main.appendChild(sub)

  // Build quick standings from completed matches (only teams in the schedule)
  const schedTeams = new Set()
  for (const md of schedule.matchdays) { for (const m of md.matches) { schedTeams.add(m.home); schedTeams.add(m.away) } }
  const table = {}
  for (const name of schedTeams) {
    table[name] = { team: name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }
  }
  for (const md of schedule.matchdays) {
    for (const m of md.matches) {
      if (m.status !== 'completed') continue
      const h = table[m.home], a = table[m.away]
      if (!h || !a) continue
      h.p++; a.p++
      h.gf += m.score[0]; h.ga += m.score[1]
      a.gf += m.score[1]; a.ga += m.score[0]
      if (m.score[0] > m.score[1]) { h.w++; h.pts += 3; a.l++ }
      else if (m.score[1] > m.score[0]) { a.w++; a.pts += 3; h.l++ }
      else { h.d++; a.d++; h.pts++; a.pts++ }
    }
  }
  const rows = Object.values(table).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf)

  let html = '<div class="section"><div class="section-title">Standings</div><table class="stats"><thead><tr><th>#</th><th>Team</th><th>OVR</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr></thead><tbody>'
  rows.forEach((r, i) => {
    const team = teamByName(r.team)
    const c = teamColor(team)
    const ovr = teamOvr(team)
    html += '<tr><td>' + (i + 1) + '</td><td style="cursor:pointer;color:var(--white)" onclick="go(\\u0027statistics/teams/' + encodeURIComponent(r.team) + '\\u0027)"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + c + ';margin-right:8px"></span>' + r.team + '</td><td style="color:var(--text2);font-size:12px">' + ovr + '</td><td>' + r.p + '</td><td>' + r.w + '</td><td>' + r.d + '</td><td>' + r.l + '</td><td>' + r.gf + '</td><td>' + r.ga + '</td><td>' + (r.gf - r.ga) + '</td><td style="font-weight:700">' + r.pts + '</td></tr>'
  })
  html += '</tbody></table></div>'
  main.appendChild(h('div', '', html))
}

async function renderPlayoffs(main, schedule) {
  const po = schedule.playoffs

  // If playoffs haven't started yet, show init button
  if (!po) {
    const panel = h('div','section')
    panel.innerHTML = '<div class="section-title">Playoffs</div><p style="color:var(--text);margin-bottom:16px">The regular season is complete. Top 8 teams qualify for the playoffs.</p><p style="color:var(--text2);font-size:13px;margin-bottom:20px">Format: Quarterfinals (Best of 3) \\u2192 Semifinals (Single game) \\u2192 Final (Single game)</p>'
    const initBtn = h('button','mc-btn','\\u{1F3C6} Initialize Playoffs')
    initBtn.style.cssText = 'background:linear-gradient(135deg,#f59e0b,#d97706);border:none;color:white;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit'
    initBtn.onclick = async () => {
      initBtn.disabled = true; initBtn.textContent = 'Setting up bracket...'
      const resp = await fetch('/api/init-playoffs', { method: 'POST' })
      const data = await resp.json()
      if (data.success) { scheduleCache = null; go('season/playoffs') }
      else { alert(data.error); initBtn.disabled = false; initBtn.textContent = '\\u{1F3C6} Initialize Playoffs' }
    }
    panel.appendChild(initBtn)
    main.appendChild(panel)
    return
  }

  // --- Quarterfinals ---
  const qfSection = h('div','section')
  let qfHtml = '<div class="section-title">Quarterfinals (Best of 3)</div>'
  const allQfDone = po.quarterFinals.every(qf => qf.winner)

  po.quarterFinals.forEach((qf, qi) => {
    const t1 = teamByName(qf.higherSeed), t2 = teamByName(qf.lowerSeed)
    const c1 = teamColor(t1), c2 = teamColor(t2)
    const statusText = qf.winner ? '<span style="color:var(--green);font-weight:700">' + qf.winner + ' wins ' + qf.seriesScore + '</span>' : '<span style="color:var(--orange)">In progress (' + qf.games.length + '/3 games)</span>'
    qfHtml += '<div class="bracket-series"><div class="bracket-teams"><span style="color:' + c1 + '">#' + qf.seedNums[0] + ' ' + qf.higherSeed + '</span> vs <span style="color:' + c2 + '">#' + qf.seedNums[1] + ' ' + qf.lowerSeed + '</span> \\u2014 ' + statusText + '</div>'
    if (qf.games.length > 0) {
      qfHtml += '<div class="bracket-games">'
      qf.games.forEach((g, gi) => {
        const hw = g.winner === g.home, aw = g.winner === g.away
        qfHtml += '<span style="margin-right:16px">G' + (gi + 1) + ': ' + (hw ? '<b>' : '') + g.home + ' ' + g.score[0] + (hw ? '</b>' : '') + '-' + (aw ? '<b>' : '') + g.score[1] + ' ' + g.away + (aw ? '</b>' : '') + pens(g) + '</span>'
      })
      qfHtml += '</div>'
    }
    qfHtml += '</div>'
  })
  qfSection.innerHTML = qfHtml
  main.appendChild(qfSection)

  // Simulate QF buttons
  po.quarterFinals.forEach((qf, qi) => {
    if (qf.winner) return
    const simBtn = h('button','mc-btn','\\u26BD Simulate Next Game: #' + qf.seedNums[0] + ' ' + qf.higherSeed + ' vs #' + qf.seedNums[1] + ' ' + qf.lowerSeed)
    simBtn.style.cssText = 'margin-bottom:8px;background:var(--card);border:1px solid var(--border);color:var(--white);padding:8px 16px;border-radius:8px;font-size:13px;cursor:pointer;font-family:inherit;display:block'
    simBtn.onclick = async () => {
      simBtn.disabled = true; simBtn.textContent = 'Simulating...'
      const resp = await fetch('/api/simulate-playoff/qf/' + qi, { method: 'POST' })
      const data = await resp.json()
      if (data.success) { scheduleCache = null; go('season/playoffs') }
      else { alert(data.error); simBtn.disabled = false }
    }
    main.appendChild(simBtn)
  })

  // --- Semifinals ---
  if (allQfDone) {
    const sfSection = h('div','section')
    sfSection.style.marginTop = '16px'
    let sfHtml = '<div class="section-title">Semifinals (Neutral Site)</div>'
    const allSfDone = po.semiFinals.every(sf => sf.winner)

    po.semiFinals.forEach((sf, si) => {
      if (!sf.team1 || !sf.team2) return
      const t1 = teamByName(sf.team1), t2 = teamByName(sf.team2)
      const c1 = teamColor(t1), c2 = teamColor(t2)
      const statusText = sf.winner ? '<span style="color:var(--green);font-weight:700">' + sf.winner + ' wins</span>' : '<span style="color:var(--orange)">Pending</span>'
      sfHtml += '<div class="bracket-series" style="border-left-color:var(--orange)"><div class="bracket-teams"><span style="color:' + c1 + '">' + sf.team1 + '</span> vs <span style="color:' + c2 + '">' + sf.team2 + '</span> \\u2014 ' + statusText + '</div>'
      if (sf.score) sfHtml += '<div class="bracket-games">' + sf.team1 + ' ' + sf.score[0] + '-' + sf.score[1] + ' ' + sf.team2 + pens(sf) + '</div>'
      sfHtml += '</div>'
    })
    sfSection.innerHTML = sfHtml
    main.appendChild(sfSection)

    // Simulate SF buttons
    po.semiFinals.forEach((sf, si) => {
      if (sf.winner || !sf.team1 || !sf.team2) return
      const simBtn = h('button','mc-btn','\\u26BD Simulate: ' + sf.team1 + ' vs ' + sf.team2)
      simBtn.style.cssText = 'margin-bottom:8px;background:var(--card);border:1px solid var(--orange);color:var(--orange);padding:8px 16px;border-radius:8px;font-size:13px;cursor:pointer;font-family:inherit;display:block'
      simBtn.onclick = async () => {
        simBtn.disabled = true; simBtn.textContent = 'Simulating...'
        const resp = await fetch('/api/simulate-playoff/sf/' + si, { method: 'POST' })
        const data = await resp.json()
        if (data.success) { scheduleCache = null; go('season/playoffs') }
        else { alert(data.error); simBtn.disabled = false }
      }
      main.appendChild(simBtn)
    })

    // --- Final ---
    if (allSfDone && po.final.team1 && po.final.team2) {
      const fSection = h('div','section')
      fSection.style.marginTop = '16px'
      const f = po.final
      const t1 = teamByName(f.team1), t2 = teamByName(f.team2)
      const c1 = teamColor(t1), c2 = teamColor(t2)
      let fHtml = '<div class="section-title" style="font-size:18px">\\u{1F3C6} ' + CONFIG.trophy.name + ' Final</div>'
      fHtml += '<div class="bracket-series" style="border-left-color:var(--gold);border-left-width:4px;padding:20px"><div class="bracket-teams" style="font-size:18px"><span style="color:' + c1 + '">' + f.team1 + '</span> vs <span style="color:' + c2 + '">' + f.team2 + '</span></div>'
      if (f.score) {
        fHtml += '<div style="font-size:28px;font-weight:800;color:var(--white);margin:12px 0">' + f.score[0] + ' - ' + f.score[1] + pens(f) + '</div>'
        fHtml += '<div style="font-size:18px;color:var(--gold);font-weight:700">\\u{1F3C6} ' + f.winner + '</div>'
        if (f.captain) fHtml += '<div style="font-size:13px;color:var(--text2);margin-top:6px">Captain ' + f.captain + ' lifts the ' + CONFIG.trophy.name + '</div>'
      } else {
        fHtml += '<div style="color:var(--orange);margin-top:8px">\\u23F3 Awaiting kickoff</div>'
      }
      fHtml += '</div>'
      fSection.innerHTML = fHtml
      main.appendChild(fSection)

      // Simulate Final button
      if (!f.winner) {
        const simBtn = h('button','mc-btn','\\u{1F3C6} Simulate the Final: ' + f.team1 + ' vs ' + f.team2)
        simBtn.style.cssText = 'margin-top:8px;background:linear-gradient(135deg,#f59e0b,#d97706);border:none;color:white;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit'
        simBtn.onclick = async () => {
          simBtn.disabled = true; simBtn.textContent = 'Simulating the final...'
          const resp = await fetch('/api/simulate-playoff/final/0', { method: 'POST' })
          const data = await resp.json()
          if (data.success) { scheduleCache = null; go('season/playoffs') }
          else { alert(data.error); simBtn.disabled = false }
        }
        main.appendChild(simBtn)
      }

      // Calculate Awards button (after final is done)
      if (f.winner && !schedule.awards) {
        const awardsBtn = h('button','mc-btn','\\u{1F3C5} Calculate Season Awards')
        awardsBtn.style.cssText = 'margin-top:16px;background:linear-gradient(135deg,#8b5cf6,#6366f1);border:none;color:white;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit;display:block'
        awardsBtn.onclick = async () => {
          awardsBtn.disabled = true; awardsBtn.textContent = 'Calculating...'
          const resp = await fetch('/api/calculate-awards', { method: 'POST' })
          const data = await resp.json()
          if (data.success) { scheduleCache = null; go('season/playoffs') }
          else { alert(data.error); awardsBtn.disabled = false }
        }
        main.appendChild(awardsBtn)
      }

      // Show awards if calculated
      if (schedule.awards) {
        const awardsSection = h('div','section')
        awardsSection.style.marginTop = '16px'
        let aHtml = '<div class="section-title">Season Awards</div>'
        for (const [key, val] of Object.entries(schedule.awards)) {
          if (!val) continue
          let detail = val.team || ''
          if (val.position) detail += ' \\u2022 ' + val.position
          if (val.grade) detail += ' \\u2022 Grade: ' + val.grade
          if (val.age) detail += ' \\u2022 Age ' + val.age
          if (val.saves) detail += ' \\u2022 ' + val.saves + ' saves'
          if (val.goals !== undefined && key !== 'assistKing' && key !== 'coachOfYear') detail += ' \\u2022 ' + val.goals + ' goals'
          if (val.assists !== undefined && key !== 'fichichi' && key !== 'coachOfYear') detail += ' \\u2022 ' + val.assists + ' assists'
          if (val.perMatch) detail += ' (' + val.perMatch + '/match)'
          if (val.style) detail += ' \\u2022 ' + val.style
          if (val.rating) detail += ' \\u2022 Rtg ' + val.rating
          aHtml += '<div class="award-row" style="border-left:3px solid ' + (AWARD_COLORS[key] || '#555') + '"><div class="award-icon">' + (AWARD_ICONS[key] || '') + '</div><div><div class="award-label">' + (AWARD_NAMES[key] || key) + '</div><div class="award-name">' + (val.name || '') + '</div><div class="award-detail">' + detail + '</div></div></div>'
        }
        awardsSection.innerHTML = aHtml
        main.appendChild(awardsSection)
      }
    }
  }
}

function aggregatePlayerStats(schedule) {
  const players = {}
  for (const md of schedule.matchdays) {
    for (const m of md.matches) {
      if (m.status !== 'completed' || !m.playerStats) continue
      const sides = [
        { stats: m.playerStats.home, team: m.home },
        { stats: m.playerStats.away, team: m.away }
      ]
      for (const side of sides) {
        for (const p of side.stats) {
          const key = p.name + ':' + side.team
          if (!players[key]) {
            players[key] = { name: p.name, team: side.team, position: p.position, matches: 0, goals: 0, assists: 0, saves: 0, passOn: 0, passTotal: 0, tackleOn: 0, tackleTotal: 0, gradeSum: 0 }
          }
          const r = players[key]
          r.matches++
          r.goals += p.goals || 0
          r.assists += p.assists || 0
          if (p.saves !== undefined) r.saves += p.saves
          if (p.passes) { r.passOn += p.passes.on; r.passTotal += p.passes.total }
          if (p.tackles) { r.tackleOn += p.tackles.on; r.tackleTotal += p.tackles.total }
          r.gradeSum += p.grade || 0
        }
      }
    }
  }
  return Object.values(players)
}

function renderSeasonStats(main, schedule) {
  const played = schedule.matchdays.reduce((s, md) => s + md.matches.filter(m => m.status === 'completed').length, 0)
  const sub = h('div','page-sub','Season statistics from ' + played + ' completed matches (simulated only)')
  main.appendChild(sub)

  const all = aggregatePlayerStats(schedule)
  if (all.length === 0) {
    main.appendChild(h('div','empty-state','No simulated matches yet. Simulate some matches to see statistics.'))
    return
  }

  // League table (only teams in the schedule)
  const schedTeams2 = new Set()
  for (const md of schedule.matchdays) { for (const m of md.matches) { schedTeams2.add(m.home); schedTeams2.add(m.away) } }
  const table = {}
  for (const name of schedTeams2) {
    table[name] = { team: name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }
  }
  for (const md of schedule.matchdays) {
    for (const m of md.matches) {
      if (m.status !== 'completed') continue
      const hh = table[m.home], aa = table[m.away]
      if (!hh || !aa) continue
      hh.p++; aa.p++
      hh.gf += m.score[0]; hh.ga += m.score[1]
      aa.gf += m.score[1]; aa.ga += m.score[0]
      if (m.score[0] > m.score[1]) { hh.w++; hh.pts += 3; aa.l++ }
      else if (m.score[1] > m.score[0]) { aa.w++; aa.pts += 3; hh.l++ }
      else { hh.d++; aa.d++; hh.pts++; aa.pts++ }
    }
  }
  const rows = Object.values(table).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf)

  let thtml = '<div class="section"><div class="section-title">League Table</div><table class="stats"><thead><tr><th>#</th><th>Team</th><th>OVR</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr></thead><tbody>'
  rows.forEach((r, i) => {
    const team = teamByName(r.team)
    const c = teamColor(team)
    const ovr = teamOvr(team)
    thtml += '<tr><td>' + (i + 1) + '</td><td style="cursor:pointer;color:var(--white)" onclick="go(\\u0027statistics/teams/' + encodeURIComponent(r.team) + '\\u0027)"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + c + ';margin-right:8px"></span>' + r.team + '</td><td style="color:var(--text2);font-size:12px">' + ovr + '</td><td>' + r.p + '</td><td>' + r.w + '</td><td>' + r.d + '</td><td>' + r.l + '</td><td>' + r.gf + '</td><td>' + r.ga + '</td><td>' + (r.gf - r.ga) + '</td><td style="font-weight:700">' + r.pts + '</td></tr>'
  })
  thtml += '</tbody></table></div>'
  main.appendChild(h('div', '', thtml))

  // Leader boards
  const grid = h('div','leader-grid')

  function leaderBoard(title, icon, list, valueFn, formatFn, limit) {
    limit = limit || 10
    const sorted = list.filter(p => p.matches > 0).sort((a, b) => valueFn(b) - valueFn(a)).slice(0, limit)
    const card = h('div','leader-card')
    let html = '<div class="leader-title"><span class="icon">' + icon + '</span>' + title + '</div>'
    sorted.forEach((p, i) => {
      const team = teamByName(p.team)
      const c = teamColor(team)
      const val = formatFn ? formatFn(p) : valueFn(p)
      html += '<div class="leader-row"><div class="leader-rank' + (i < 3 ? ' top' : '') + '">' + (i + 1) + '</div><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + c + '"></span><div class="leader-name">' + p.name + ' <span class="leader-team">' + p.position + ' \\u2022 ' + p.team + '</span></div><div class="leader-value">' + val + '</div></div>'
    })
    card.innerHTML = html
    return card
  }

  // Goals
  grid.appendChild(leaderBoard('Top Scorers', '\\u26BD', all, p => p.goals, p => p.goals + (p.matches > 0 ? ' <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.matches + ' mp)</span>' : '')))

  // Assists
  grid.appendChild(leaderBoard('Assist Leaders', '\\u{1F91D}', all, p => p.assists, p => p.assists + (p.matches > 0 ? ' <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.matches + ' mp)</span>' : '')))

  // Saves (GKs)
  const gks = all.filter(p => p.position === 'GK')
  grid.appendChild(leaderBoard('Save Leaders', '\\u{1F9E4}', gks, p => p.saves, p => p.saves + (p.matches > 0 ? ' <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.matches + ' mp)</span>' : ''), 10))

  // Pass accuracy (min 1 match)
  grid.appendChild(leaderBoard('Pass Accuracy', '\\u{1F3AF}', all.filter(p => p.passTotal >= 15), p => p.passTotal > 0 ? p.passOn / p.passTotal : 0, p => {
    const pct = p.passTotal > 0 ? Math.round(p.passOn / p.passTotal * 100) : 0
    return pct + '% <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.passOn + '/' + p.passTotal + ')</span>'
  }))

  // Tackle accuracy (min 1 match, non-GK)
  grid.appendChild(leaderBoard('Tackle Accuracy', '\\u{1F6E1}', all.filter(p => p.tackleTotal >= 5 && p.position !== 'GK'), p => p.tackleTotal > 0 ? p.tackleOn / p.tackleTotal : 0, p => {
    const pct = p.tackleTotal > 0 ? Math.round(p.tackleOn / p.tackleTotal * 100) : 0
    return pct + '% <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.tackleOn + '/' + p.tackleTotal + ')</span>'
  }))

  // Star rating (avg)
  grid.appendChild(leaderBoard('Star Rating', '\\u2B50', all.filter(p => p.matches > 0), p => p.gradeSum / p.matches, p => {
    const avg = (p.gradeSum / p.matches)
    return starsHTML(Math.round(avg * 2) / 2) + ' <span style="font-size:11px;color:var(--text2);font-weight:400">' + avg.toFixed(2) + '</span>'
  }))

  main.appendChild(grid)
}

// -------------------------------------------------------------------------
// COACH MANAGEMENT
// -------------------------------------------------------------------------
const STYLES = {
  'attacking':      { label: 'Attacking', icon: '\\u2694', desc: 'All-out offense. Boosts striker output, slight defensive vulnerability.', boosts: ['Offense +', 'Defense -'] },
  'defensive':      { label: 'Defensive', icon: '\\u{1F6E1}', desc: 'Solid backline. Reduces goals conceded, limits attacking output.', boosts: ['Defense +', 'Offense -'] },
  'balanced':       { label: 'Balanced', icon: '\\u2696', desc: 'Steady approach. Small improvements across the board.', boosts: ['Offense +', 'Defense +'] },
  'possession':     { label: 'Possession', icon: '\\u{1F504}', desc: 'Control the ball. Good offensive and defensive stability through possession.', boosts: ['Offense +', 'Defense +'] },
  'counter-attack': { label: 'Counter-Attack', icon: '\\u26A1', desc: 'Fast transitions. Strong offensive punch with modest defensive cover.', boosts: ['Offense ++', 'Defense +'] }
}

async function renderCoachManagement(main) {
  main.appendChild(h('div','page-sub','Set each coach\\u0027s tactical philosophy. Style affects match simulation based on the coach\\u0027s skill level.'))

  // Fetch fresh league data
  const res = await fetch('/api/league')
  const league = await res.json()

  for (const team of league.teams) {
    const coach = team.coach
    const tc = teamColor(team)
    const card = h('div','coach-card')

    const header = h('div','coach-card-header')
    header.innerHTML = miniAv(coach.name, tc) +
      '<div class="coach-info"><div style="font-size:16px;font-weight:700;color:var(--white)">' + coach.name + '</div>' +
      '<div style="font-size:13px;color:var(--text2)">' + team.name + ' \\u2022 Rating: <span style="color:var(--white);font-weight:600">' + coach.rating + '</span></div></div>'
    card.appendChild(header)

    const picker = h('div','style-picker')
    for (const [key, info] of Object.entries(STYLES)) {
      const opt = h('div','style-opt' + (coach.style === key ? ' active' : ''))
      opt.innerHTML = '<div>' + info.icon + ' ' + info.label + '</div><div class="style-desc">' + info.desc + '</div><div style="margin-top:4px">' +
        info.boosts.map(b => {
          const isNeg = b.includes('-')
          return '<span class="style-boost ' + (isNeg ? 'neg' : 'pos') + '">' + b + '</span>'
        }).join('') + '</div>'

      opt.onclick = async () => {
        if (coach.style === key) return
        opt.style.opacity = '0.5'
        try {
          await fetch('/api/coach-style/' + encodeURIComponent(team.name), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ style: key })
          })
          coach.style = key
          picker.querySelectorAll('.style-opt').forEach(o => o.classList.remove('active'))
          opt.classList.add('active')
        } catch (e) {
          alert('Error: ' + e.message)
        }
        opt.style.opacity = '1'
      }
      picker.appendChild(opt)
    }
    card.appendChild(picker)
    main.appendChild(card)
  }
}

let developmentResults = null

async function renderEndOfSeason(main, schedule) {
  const allPlayed = schedule.matchdays.every(md => md.matches.every(m => m.status === 'completed'))
  if (!allPlayed) {
    main.appendChild(h('div','empty-state','Complete all regular season matches first.'))
    return
  }

  main.appendChild(h('div','page-sub','End of season player development \\u2014 skills evolve based on age and potential'))

  // Check if development has already been applied this session
  if (developmentResults) {
    renderDevelopmentResults(main, developmentResults)
    return
  }

  const panel = h('div','section')
  panel.style.textAlign = 'center'
  panel.innerHTML = '<div class="section-title">Player Development</div><p style="color:var(--text);margin-bottom:16px">Apply end-of-season skill development. Each player\\u0027s skills will evolve based on their age curve and potential. Young players grow, veterans may decline.</p><p style="color:var(--text2);font-size:13px;margin-bottom:20px">This will update league.json permanently. All players will age +1 year.</p>'

  const btn = h('button','mc-btn simulate','Apply Development')
  btn.style.fontSize = '16px'
  btn.style.padding = '12px 32px'
  btn.onclick = async () => {
    btn.disabled = true
    btn.textContent = 'Processing...'
    try {
      const res = await fetch('/api/develop-season', { method: 'POST' })
      const data = await res.json()
      if (data.success) {
        developmentResults = data
        go('season/endofseason')
      } else {
        panel.innerHTML += '<div style="color:var(--red);margin-top:12px">Error: ' + (data.error || 'Unknown error') + '</div>'
      }
    } catch (e) {
      panel.innerHTML += '<div style="color:var(--red);margin-top:12px">Error: ' + e.message + '</div>'
    }
  }
  panel.appendChild(btn)
  main.appendChild(panel)

  // Start New Season button
  const newSeasonPanel = h('div','section')
  newSeasonPanel.style.textAlign = 'center'
  newSeasonPanel.style.marginTop = '24px'
  newSeasonPanel.innerHTML = '<div class="section-title">Start Next Season</div><p style="color:var(--text);margin-bottom:16px">Create Season ' + (HISTORY.currentSeason + 1) + ' using the current rosters. You can edit teams, players, and coaches before generating the schedule.</p>'
  const newBtn = h('button','se-btn success','Start Season ' + (HISTORY.currentSeason + 1))
  newBtn.style.fontSize = '16px'
  newBtn.style.padding = '12px 32px'
  newBtn.onclick = () => {
    const overlay = showNewSeasonModal(async (teams, newTeams) => {
      try {
        const resp = await fetch('/api/start-new-season', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ teams, newTeams }) })
        const data = await resp.json()
        if (data.success) { overlay.remove(); go('edit-season/' + data.season); setTimeout(() => window.location.reload(), 200) }
        else { alert('Error: ' + (data.error || 'Unknown')); overlay.remove() }
      } catch(e) { alert('Error: ' + e.message); overlay.remove() }
    })
  }
  newSeasonPanel.appendChild(newBtn)
  main.appendChild(newSeasonPanel)
}

function renderDevelopmentResults(main, data) {
  // Summary stats
  const totalPlayers = data.results.length
  const improved = data.results.filter(r => r.ratingDelta > 0).length
  const declined = data.results.filter(r => r.ratingDelta < 0).length
  const unchanged = data.results.filter(r => r.ratingDelta === 0).length

  const summary = h('div','section')
  summary.innerHTML = '<div class="section-title">Development Summary</div>' +
    '<div style="display:flex;gap:32px;flex-wrap:wrap;margin-bottom:8px">' +
    '<div><div style="font-size:24px;font-weight:800;color:var(--green)">' + improved + '</div><div style="font-size:12px;color:var(--text2)">Improved</div></div>' +
    '<div><div style="font-size:24px;font-weight:800;color:var(--text2)">' + unchanged + '</div><div style="font-size:12px;color:var(--text2)">Unchanged</div></div>' +
    '<div><div style="font-size:24px;font-weight:800;color:var(--red)">' + declined + '</div><div style="font-size:12px;color:var(--text2)">Declined</div></div>' +
    '<div><div style="font-size:24px;font-weight:800;color:var(--white)">' + totalPlayers + '</div><div style="font-size:12px;color:var(--text2)">Total Players</div></div>' +
    '</div>'
  main.appendChild(summary)

  // Top improvers
  main.appendChild(h('div','section-title','\\u{1F4C8} Biggest Improvers'))
  const impGrid = h('div','grid grid-2')
  impGrid.style.marginBottom = '24px'
  for (const r of data.improvers.filter(x => x.ratingDelta > 0)) {
    impGrid.appendChild(devCard(r))
  }
  main.appendChild(impGrid)

  // Top decliners
  main.appendChild(h('div','section-title','\\u{1F4C9} Biggest Decliners'))
  const decGrid = h('div','grid grid-2')
  decGrid.style.marginBottom = '24px'
  for (const r of data.decliners.filter(x => x.ratingDelta < 0)) {
    decGrid.appendChild(devCard(r))
  }
  main.appendChild(decGrid)

  // Full team-by-team breakdown
  main.appendChild(h('div','section-title','\\u{1F4CB} All Players'))
  const teams = {}
  for (const r of data.results) {
    if (!teams[r.team]) teams[r.team] = []
    teams[r.team].push(r)
  }

  for (const [teamName, players] of Object.entries(teams)) {
    const team = teamByName(teamName)
    const c = teamColor(team)
    const sec = h('div','section')
    let html = '<div class="section-title"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + c + ';margin-right:8px"></span>' + teamName + '</div>'
    html += '<table class="stats"><thead><tr><th>Player</th><th>Pos</th><th>Age</th><th>Pot</th><th>Old</th><th>New</th><th>+/-</th></tr></thead><tbody>'
    for (const r of players) {
      const cls = r.ratingDelta > 0 ? 'color:var(--green)' : r.ratingDelta < 0 ? 'color:var(--red)' : 'color:var(--text2)'
      const potPct = Math.round((r.potential - 0.6) / 0.8 * 100)
      const potColor = r.potential >= 1.1 ? 'var(--green)' : r.potential >= 0.9 ? 'var(--gold)' : 'var(--red)'
      html += '<tr><td style="color:var(--white)">' + r.name + '</td><td>' + r.position + '</td><td>' + r.age + '\\u2192' + (r.age + 1) + '</td><td><div class="pot-bar"><div class="pot-fill" style="width:' + potPct + '%;background:' + potColor + '"></div></div></td><td>' + r.oldRating + '</td><td style="font-weight:700">' + r.newRating + '</td><td style="' + cls + ';font-weight:700">' + (r.ratingDelta >= 0 ? '+' : '') + r.ratingDelta + '</td></tr>'
    }
    html += '</tbody></table>'
    sec.innerHTML = html
    main.appendChild(sec)
  }
}

function devCard(r) {
  const card = h('div','dev-card')
  const team = teamByName(r.team)
  const c = teamColor(team)
  const cls = r.ratingDelta > 0 ? 'up' : r.ratingDelta < 0 ? 'down' : 'same'
  const sign = r.ratingDelta > 0 ? '+' : ''

  let skillsHTML = ''
  for (const [skill, change] of Object.entries(r.changes)) {
    if (Math.abs(change.delta) >= 2) {
      const sCls = change.delta > 0 ? 'up' : 'down'
      const sSign = change.delta > 0 ? '+' : ''
      skillsHTML += '<span class="dev-skill ' + sCls + '">' + skill.replace(/_/g, ' ') + ' ' + sSign + change.delta + '</span>'
    }
  }

  card.innerHTML = '<div class="dev-delta ' + cls + '">' + sign + r.ratingDelta + '</div>' +
    miniAv(r.name, c) +
    '<div style="flex:1"><div class="dev-name">' + r.name + '</div><div class="dev-meta">' + r.position + ' \\u2022 ' + r.team + ' \\u2022 Age ' + r.age + '\\u2192' + (r.age + 1) + '</div>' +
    (skillsHTML ? '<div class="dev-skills">' + skillsHTML + '</div>' : '') +
    '</div>'
  return card
}

function buildMatchCard(match, mdNum, idx) {
  const card = h('div', 'match-card' + (match.status === 'completed' ? ' completed' : ''))
  const homeTeam = teamByName(match.home)
  const awayTeam = teamByName(match.away)
  const hc = teamColor(homeTeam), ac = teamColor(awayTeam)

  let headerHTML = '<div class="mc-team">' + miniAv(match.home, hc) + '<div class="mc-team-name">' + match.home + '</div></div>'

  if (match.status === 'completed') {
    const hWin = match.score[0] > match.score[1], aWin = match.score[1] > match.score[0]
    headerHTML += '<div class="mc-score"><div class="mc-score-value">' + match.score[0] + ' - ' + match.score[1] + '</div><div class="mc-score-label">' + (match.method === 'simulated' ? 'Simulated' : 'Manual') + ' <button class="mse-edit-btn" onclick="event.stopPropagation();openMatchStatsEditor(' + mdNum + ',' + idx + ')">Edit Stats</button></div></div>'
    headerHTML += '<div class="mc-team away"><div class="mc-team-name">' + match.away + '</div>' + miniAv(match.away, ac) + '</div>'
  } else {
    headerHTML += '<div class="mc-score"><div class="mc-pending" id="pending-' + mdNum + '-' + idx + '">'
    headerHTML += '<button class="mc-btn simulate" onclick="simulateMatch(' + mdNum + ',' + idx + ')">Simulate</button>'
    headerHTML += '<button class="mc-btn enter" onclick="showScoreInput(' + mdNum + ',' + idx + ')">Enter Score</button>'
    headerHTML += '</div></div>'
    headerHTML += '<div class="mc-team away"><div class="mc-team-name">' + match.away + '</div>' + miniAv(match.away, ac) + '</div>'
  }

  const header = h('div', 'mc-header')
  header.innerHTML = headerHTML
  card.appendChild(header)

  // Goal events for completed matches
  if (match.status === 'completed' && match.goalEvents) {
    const ge = match.goalEvents
    const eventsEl = h('div', 'mc-goal-events')
    let evHTML = '<div class="mc-goals-col">'
    if (ge.home && ge.home.length > 0) {
      for (const ev of ge.home) {
        if (ev.missed) { evHTML += '<div class="mc-goal-ev missed">\\u274C <span class="mc-pen-label">PEN</span> ' + ev.scorer + '</div>'; continue }
        evHTML += '<div class="mc-goal-ev">' + (ev.penalty ? '<span class="mc-pen-label">PEN</span> ' : '\\u26BD ') + ev.scorer + (ev.assister ? ' <span class="mc-assist">(' + ev.assister + ')</span>' : '') + '</div>'
      }
    }
    evHTML += '</div><div class="mc-goals-col away">'
    if (ge.away && ge.away.length > 0) {
      for (const ev of ge.away) {
        if (ev.missed) { evHTML += '<div class="mc-goal-ev missed">' + ev.scorer + ' <span class="mc-pen-label">PEN</span> \\u274C</div>'; continue }
        evHTML += '<div class="mc-goal-ev">' + (ev.assister ? '<span class="mc-assist">(' + ev.assister + ')</span> ' : '') + ev.scorer + (ev.penalty ? ' <span class="mc-pen-label">PEN</span>' : ' \\u26BD') + '</div>'
      }
    }
    evHTML += '</div>'
    eventsEl.innerHTML = evHTML
    card.appendChild(eventsEl)
  }

  // Player stats details for completed matches
  if (match.status === 'completed' && match.playerStats) {
    const details = h('div', 'mc-details')
    let detailsHTML = '<div class="mc-roster">'

    // Home roster
    detailsHTML += '<div class="mc-roster-team"><div class="mc-roster-title">' + match.home + '</div>'
    for (const p of match.playerStats.home) {
      detailsHTML += playerStatRow(p)
    }
    detailsHTML += '</div>'

    // Away roster
    detailsHTML += '<div class="mc-roster-team"><div class="mc-roster-title">' + match.away + '</div>'
    for (const p of match.playerStats.away) {
      detailsHTML += playerStatRow(p)
    }
    detailsHTML += '</div></div>'

    details.innerHTML = detailsHTML
    card.appendChild(details)
  }

  return card
}

function playerStatRow(p) {
  const statsText = []
  if (p.goals > 0) statsText.push(p.goals + 'G')
  if (p.assists > 0) statsText.push(p.assists + 'A')
  if (p.saves !== undefined) statsText.push(p.saves + 'S')
  const statStr = statsText.length > 0 ? statsText.join(' ') : '-'
  return '<div class="mc-player"><span class="mc-player-name">' + p.name + ' <span style="color:var(--text2);font-size:11px">' + p.position + '</span></span><span class="mc-player-stats">' + statStr + '</span><span class="mc-player-grade">' + starsHTML(p.grade) + '</span></div>'
}

async function simulateMatch(mdNum, idx) {
  const pending = document.getElementById('pending-' + mdNum + '-' + idx)
  if (pending) pending.innerHTML = '<div class="loading">Simulating...</div>'
  try {
    await fetch('/api/simulate/' + mdNum + '/' + idx, { method: 'POST' })
    scheduleCache = null
    go('season/' + mdNum)
  } catch (e) {
    if (pending) pending.innerHTML = '<div style="color:var(--red)">Error: ' + e.message + '</div>'
  }
}

function showScoreInput(mdNum, idx) {
  const pending = document.getElementById('pending-' + mdNum + '-' + idx)
  if (!pending) return
  pending.innerHTML = '<div class="score-input"><input type="number" id="sh-' + mdNum + '-' + idx + '" min="0" max="6" value="0"><span class="vs">-</span><input type="number" id="sa-' + mdNum + '-' + idx + '" min="0" max="6" value="0"></div><div style="display:flex;gap:8px;justify-content:center;margin-top:4px"><button class="score-submit" onclick="submitScore(' + mdNum + ',' + idx + ')">Save</button><button class="score-cancel" onclick="go(\\u0027season/' + mdNum + '\\u0027)">Cancel</button></div>'
}

async function submitScore(mdNum, idx) {
  const hVal = parseInt(document.getElementById('sh-' + mdNum + '-' + idx).value, 10) || 0
  const aVal = parseInt(document.getElementById('sa-' + mdNum + '-' + idx).value, 10) || 0
  try {
    const res = await fetch('/api/enter-score/' + mdNum + '/' + idx, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score: [hVal, aVal] })
    })
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(json.error || ('HTTP ' + res.status))
    scheduleCache = null
    go('season/' + mdNum)
  } catch (e) {
    alert('Error: ' + e.message)
  }
}

// -------------------------------------------------------------------------
// Match Stats Editor
// -------------------------------------------------------------------------
async function openMatchStatsEditor(mdNum, matchIdx) {
  const schedule = await fetchSchedule()
  if (!schedule) return
  const md = schedule.matchdays.find(m => m.number === mdNum)
  if (!md || matchIdx >= md.matches.length) return
  const match = md.matches[matchIdx]
  if (match.status !== 'completed') return

  const overlay = h('div','mse-overlay')
  const panel = h('div','mse-panel')

  let html = '<div class="mse-title">' + match.home + ' ' + match.score[0] + ' - ' + match.score[1] + ' ' + match.away + '</div>'
  html += '<div class="mse-sub">Edit player statistics for this match. Goals from penalties are tracked separately. Score updates automatically from goals + penalties made.</div>'

  function buildTeamSection(teamName, side) {
    const stats = match.playerStats ? match.playerStats[side] : null
    const goalEvents = match.goalEvents ? match.goalEvents[side] : []

    // Count penalties made/missed per player from goal events
    const penMade = {}, penMissed = {}
    for (const ev of goalEvents) {
      if (ev.penalty && !ev.missed) penMade[ev.scorer] = (penMade[ev.scorer] || 0) + 1
      if (ev.penalty && ev.missed) penMissed[ev.scorer] = (penMissed[ev.scorer] || 0) + 1
    }

    let s = '<div class="mse-team-section">'
    const team = teamByName(teamName)
    const tc = teamColor(team)
    s += '<div class="mse-team-label"><div class="mini-avatar" style="background:' + tc + ';width:22px;height:22px;font-size:10px;color:' + (hexLum(tc) > 180 ? '#222' : '#fff') + '">' + teamAbbrev(teamName) + '</div>' + teamName + '</div>'

    s += '<div class="mse-player-grid header"><div>Player</div><div>Rating</div><div>Goals</div><div>Assists</div><div>Saves</div><div>Pen \\u2714</div><div>Pen \\u2718</div></div>'

    if (stats) {
      for (let i = 0; i < stats.length; i++) {
        const p = stats[i]
        const openGoals = Math.max(0, (p.goals || 0) - (penMade[p.name] || 0))
        const pm = penMade[p.name] || 0
        const pmiss = penMissed[p.name] || 0

        s += '<div class="mse-player-grid">'
        s += '<div class="mse-player-name">' + p.name + ' <span class="pos">' + p.position + '</span></div>'
        s += '<input class="mse-input" type="number" min="1" max="5" step="0.5" value="' + (p.grade || 2.5) + '" data-side="' + side + '" data-idx="' + i + '" data-field="grade">'
        s += '<input class="mse-input" type="number" min="0" max="20" value="' + openGoals + '" data-side="' + side + '" data-idx="' + i + '" data-field="goals">'
        s += '<input class="mse-input" type="number" min="0" max="20" value="' + (p.assists || 0) + '" data-side="' + side + '" data-idx="' + i + '" data-field="assists">'
        s += '<input class="mse-input" type="number" min="0" max="30" value="' + (p.saves !== undefined ? p.saves : '') + '" data-side="' + side + '" data-idx="' + i + '" data-field="saves"' + (p.position !== 'GK' ? ' placeholder="-"' : '') + '>'
        s += '<input class="mse-input" type="number" min="0" max="10" value="' + pm + '" data-side="' + side + '" data-idx="' + i + '" data-field="penMade">'
        s += '<input class="mse-input" type="number" min="0" max="10" value="' + pmiss + '" data-side="' + side + '" data-idx="' + i + '" data-field="penMissed">'
        s += '</div>'
      }
    } else {
      s += '<div style="color:var(--text2);font-size:13px;padding:8px 0">No player stats available for this match.</div>'
    }
    s += '</div>'
    return s
  }

  html += buildTeamSection(match.home, 'home')
  html += buildTeamSection(match.away, 'away')

  html += '<div class="mse-actions"><button class="se-btn primary" id="mse-save">Save Changes</button><button class="se-btn" style="background:var(--card2);color:var(--text)" id="mse-cancel">Cancel</button></div>'
  html += '<div id="mse-status" class="se-status" style="margin-top:12px"></div>'

  panel.innerHTML = html
  overlay.appendChild(panel)
  document.body.appendChild(overlay)

  // Close on overlay click (not panel)
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove() }

  document.getElementById('mse-cancel').onclick = () => overlay.remove()

  document.getElementById('mse-save').onclick = async () => {
    const statusEl = document.getElementById('mse-status')
    const inputs = panel.querySelectorAll('.mse-input')

    // Gather data per side
    const data = { home: [], away: [] }
    const homeStats = match.playerStats ? match.playerStats.home : []
    const awayStats = match.playerStats ? match.playerStats.away : []

    for (const ps of homeStats) {
      data.home.push({ name: ps.name, position: ps.position, rating: ps.rating, grade: ps.grade, goals: 0, assists: 0, saves: ps.saves, penaltiesMade: 0, penaltiesMissed: 0 })
    }
    for (const ps of awayStats) {
      data.away.push({ name: ps.name, position: ps.position, rating: ps.rating, grade: ps.grade, goals: 0, assists: 0, saves: ps.saves, penaltiesMade: 0, penaltiesMissed: 0 })
    }

    for (const inp of inputs) {
      const side = inp.dataset.side
      const idx = parseInt(inp.dataset.idx, 10)
      const field = inp.dataset.field
      const val = inp.value === '' ? undefined : parseFloat(inp.value)
      if (val === undefined) continue
      const entry = data[side][idx]
      if (!entry) continue
      if (field === 'grade') entry.grade = val
      else if (field === 'goals') entry.goals = Math.max(0, Math.round(val))
      else if (field === 'assists') entry.assists = Math.max(0, Math.round(val))
      else if (field === 'saves') entry.saves = Math.max(0, Math.round(val))
      else if (field === 'penMade') entry.penaltiesMade = Math.max(0, Math.round(val))
      else if (field === 'penMissed') entry.penaltiesMissed = Math.max(0, Math.round(val))
    }

    statusEl.className = 'se-status show ok'
    statusEl.textContent = 'Saving...'

    try {
      const resp = await fetch('/api/edit-match-stats/' + mdNum + '/' + matchIdx, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
      const result = await resp.json()
      if (result.success) {
        overlay.remove()
        scheduleCache = null
        go('season/' + mdNum)
      } else {
        statusEl.className = 'se-status show err'
        statusEl.textContent = 'Error: ' + (result.error || 'Unknown')
      }
    } catch(e) {
      statusEl.className = 'se-status show err'
      statusEl.textContent = 'Error: ' + e.message
    }
  }
}

// -------------------------------------------------------------------------
// Season Editor
// -------------------------------------------------------------------------
async function renderSeasonEditor(main, seasonNum) {
  seasonNum = parseInt(seasonNum, 10) || HISTORY.currentSeason
  main.innerHTML = '<div class="loading">Loading season data...</div>'

  let teams, nonLfaTeams
  try {
    const resp = await fetch('/api/season-editor/' + seasonNum)
    const data = await resp.json()
    if (data.error) { main.innerHTML = '<div class="empty-state">' + data.error + '</div>'; return }
    teams = data.teams
    nonLfaTeams = Array.isArray(data.nonLfaTeams) ? data.nonLfaTeams : []
  } catch(e) { main.innerHTML = '<div class="empty-state">Failed to load: ' + e.message + '</div>'; return }

  main.innerHTML = ''
  main.appendChild(h('div','breadcrumb','<span onclick="go(\\'\\')">Home</span> / Edit Season ' + seasonNum))
  main.appendChild(h('div','page-title','Edit Season ' + seasonNum))
  main.appendChild(h('div','page-sub','Edit teams, players, coaches, colors, and abbreviations. Changes are saved to the league data.'))

  const container = h('div','se-container')
  const statusEl = h('div','se-status')
  const editorState = { teams: JSON.parse(JSON.stringify(teams)), nonLfaTeams: JSON.parse(JSON.stringify(nonLfaTeams || [])) }

  for (let ti = 0; ti < editorState.teams.length; ti++) {
    const team = editorState.teams[ti]
    team._originalName = team.name
    const panel = h('div','se-team-panel')
    panel.id = 'se-panel-' + ti

    // Header
    const header = h('div','se-team-header')
    header.innerHTML = '<div class="mini-avatar" style="background:' + team.colors.primary + ';width:28px;height:28px;font-size:11px;color:' + (hexLum(team.colors.primary) > 180 ? '#222' : '#fff') + '">' + (team.abbreviation || team.name.split(' ').map(w=>w[0]).join('').slice(0,3).toUpperCase()) + '</div>' +
      '<span class="se-team-name-h">' + team.name + '</span>' +
      '<span class="se-team-rating">OVR ' + team.rating + '</span>' +
      '<span class="se-arrow">\\u25B6</span>'
    header.onclick = function() {
      this.classList.toggle('open')
      this.nextElementSibling.classList.toggle('open')
    }
    panel.appendChild(header)

    // Body
    const body = h('div','se-team-body')

    // Team info section
    body.innerHTML = '<div class="se-section"><div class="se-section-title">Team Info</div>' +
      '<div class="se-row"><span class="se-label">Name</span><input class="se-input lg" value="' + escAttr(team.name) + '" data-ti="' + ti + '" data-field="name" onchange="seUpdate(this)"></div>' +
      '<div class="se-row"><span class="se-label">Abbrev</span><input class="se-input sm" value="' + escAttr(team.abbreviation || '') + '" data-ti="' + ti + '" data-field="abbreviation" onchange="seUpdate(this)" maxlength="4" placeholder="Auto"></div>' +
      '<div class="se-row"><span class="se-label">Primary</span><input type="color" class="se-color" value="' + team.colors.primary + '" data-ti="' + ti + '" data-field="colorPrimary" onchange="seUpdate(this)"><span class="se-label">Secondary</span><input type="color" class="se-color" value="' + team.colors.secondary + '" data-ti="' + ti + '" data-field="colorSecondary" onchange="seUpdate(this)"></div>' +
      '</div>'

    // Coach section
    const coach = team.coach || { name: '', rating: '60', style: 'balanced' }
    body.innerHTML += '<div class="se-section"><div class="se-section-title">Coach</div>' +
      '<div class="se-row"><span class="se-label">Name</span><input class="se-input lg" value="' + escAttr(coach.name) + '" data-ti="' + ti + '" data-field="coachName" onchange="seUpdate(this)"></div>' +
      '<div class="se-row"><span class="se-label">Rating</span><input class="se-input sm" type="number" min="40" max="99" value="' + coach.rating + '" data-ti="' + ti + '" data-field="coachRating" onchange="seUpdate(this)">' +
      '<span class="se-label">Style</span><select class="se-select" style="width:160px" data-ti="' + ti + '" data-field="coachStyle" onchange="seUpdate(this)">' +
      ['attacking','defensive','balanced','possession','counter-attack'].map(s => '<option value="' + s + '"' + (coach.style === s ? ' selected' : '') + '>' + s + '</option>').join('') +
      '</select></div>' +
      '<div class="se-coach-actions">' +
        (team.coach ? '<button class="trade-away" onclick="seTradeCoach(' + ti + ')">\\u21C4 Trade Away Coach</button>' : '') +
        '<button class="new-coach" onclick="seNewCoach(' + ti + ')">\\u{1F4CB} ' + (team.coach ? 'Replace' : 'Hire') + ' Coach</button>' +
      '</div></div>'

    // Players section
    let playersHTML = '<div class="se-section"><div class="se-section-title">Players (' + team.players.length + ')</div>'
    playersHTML += '<div class="se-player-row" style="font-weight:700;font-size:11px;color:var(--text2);border-bottom:2px solid var(--border)"><div>#</div><div>Name</div><div>Pos</div><div>Rtg</div><div>Age</div><div></div></div>'
    for (let pi = 0; pi < team.players.length; pi++) {
      const p = team.players[pi]
      const isStarter = pi < 6
      const isCaptain = p.captain
      const isIntl = p.international
      playersHTML += '<div class="se-player-row">' +
        '<div class="se-player-idx">' + (pi + 1) + (isStarter ? '<div class="se-player-starter">S</div>' : '') + (isCaptain ? '<div style="font-size:9px;font-weight:800;color:var(--gold)">C</div>' : '') + (isIntl ? '<div style="font-size:11px;color:silver">\\u2605</div>' : '') + '</div>' +
        '<input class="se-input" style="width:100%" value="' + escAttr(p.name) + '" data-ti="' + ti + '" data-pi="' + pi + '" data-field="playerName" onchange="seUpdate(this)">' +
        '<select class="se-select" style="width:60px" data-ti="' + ti + '" data-pi="' + pi + '" data-field="playerPos" onchange="seUpdate(this)">' +
        ['GK','CB','CM','ST'].map(pos => '<option' + (p.position === pos ? ' selected' : '') + '>' + pos + '</option>').join('') +
        '</select>' +
        '<input class="se-input sm" type="number" min="40" max="99" value="' + p.rating + '" data-ti="' + ti + '" data-pi="' + pi + '" data-field="playerRating" onchange="seUpdate(this)">' +
        '<input class="se-input sm" type="number" min="16" max="45" value="' + (p.age || 25) + '" data-ti="' + ti + '" data-pi="' + pi + '" data-field="playerAge" onchange="seUpdate(this)">' +
        '<button class="se-btn danger small" title="Transfer" onclick="seTransfer(' + ti + ',' + pi + ')">\\u21C4</button>' +
        '</div>'
    }
    playersHTML += '<div style="margin-top:10px"><button class="se-btn" style="background:transparent;color:var(--green);border:1px dashed rgba(74,222,128,.4);width:100%;padding:8px;font-size:12px;font-weight:600;border-radius:8px;cursor:pointer" onclick="seAddPlayer(' + ti + ')">\\u{1F464} + Add New Player</button></div>'
    playersHTML += '</div>'
    body.innerHTML += playersHTML

    panel.appendChild(body)
    container.appendChild(panel)
  }

  // --- Non-LFA Teams section ---
  if (editorState.nonLfaTeams && editorState.nonLfaTeams.length) {
    const nlWrap = h('div','se-nonlfa-wrap')
    nlWrap.style.cssText = 'margin-top:24px;padding:16px;background:rgba(245,158,11,.06);border:1px solid rgba(245,158,11,.25);border-radius:10px'
    let html = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px"><span style="font-size:18px">\\u{1F7E1}</span><h3 style="margin:0;color:var(--gold);font-size:15px">Non-LFA Teams</h3><span style="color:var(--text2);font-size:12px">Players who left the LFA but remain on a tracked roster. May join the LFA in future seasons.</span></div>'
    for (const nlt of editorState.nonLfaTeams) {
      const players = Array.isArray(nlt.players) ? nlt.players : []
      html += '<div style="background:var(--card2);border-radius:8px;padding:10px 12px;margin-bottom:8px">'
      html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><div style="font-weight:600">' + escAttr(nlt.name) + '</div>'
      html += '<div style="font-size:11px;color:var(--text2)">' + players.length + ' player' + (players.length===1?'':'s') + (nlt.createdSeason ? ' \\u2022 since S' + nlt.createdSeason : '') + '</div></div>'
      if (players.length) {
        html += '<div style="display:flex;flex-wrap:wrap;gap:6px">'
        for (const p of players) {
          const prev = p.previousLfaTeam ? ' (ex-' + escAttr(p.previousLfaTeam) + ')' : ''
          html += '<span style="font-size:12px;padding:3px 8px;background:rgba(255,255,255,.05);border-radius:6px"><b>' + escAttr(p.name) + '</b> \\u00B7 ' + escAttr(p.position || '?') + ' \\u00B7 ' + escAttr(String(p.rating || '?')) + prev + '</span>'
        }
        html += '</div>'
      } else {
        html += '<div style="font-size:12px;color:var(--text2);font-style:italic">No players.</div>'
      }
      html += '</div>'
    }
    nlWrap.innerHTML = html
    container.appendChild(nlWrap)
  }

  // Actions bar
  const actions = h('div','se-actions')
  actions.innerHTML = '<button class="se-btn primary" onclick="seSave()">Save All Changes</button><button class="se-btn success" onclick="go(\\'\\')">Back to Home</button>'
  container.appendChild(actions)
  container.appendChild(statusEl)
  statusEl.id = 'se-status'

  main.appendChild(container)

  // Store editor state globally for event handlers
  window._seState = editorState
  window._seSeasonNum = seasonNum
}

function escAttr(s) { return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;') }

// POST JSON to an API, surfacing a readable error if the server responds with
// non-JSON (e.g. the static-file "Not found" plaintext when an endpoint is
// missing because the Node process hasn't been restarted to pick up new code).
async function seApiPost(url, body) {
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  const text = await resp.text()
  let data
  try { data = JSON.parse(text) }
  catch (e) {
    if (resp.status === 404) throw new Error('Endpoint ' + url + ' not found (HTTP 404). The server may need to be restarted to pick up new code.')
    throw new Error('Unexpected response from ' + url + ' (HTTP ' + resp.status + '): ' + text.slice(0, 200))
  }
  return data
}

function seUpdate(el) {
  const state = window._seState
  if (!state) return
  const ti = parseInt(el.dataset.ti, 10)
  const team = state.teams[ti]
  const field = el.dataset.field
  const val = el.value

  if (field === 'name') team.name = val
  else if (field === 'abbreviation') team.abbreviation = val || undefined
  else if (field === 'colorPrimary') team.colors.primary = val
  else if (field === 'colorSecondary') team.colors.secondary = val
  else if (field === 'coachName') team.coach.name = val
  else if (field === 'coachRating') team.coach.rating = val
  else if (field === 'coachStyle') team.coach.style = val
  else if (field.startsWith('player')) {
    const pi = parseInt(el.dataset.pi, 10)
    const p = team.players[pi]
    if (field === 'playerName') p.name = val
    else if (field === 'playerPos') p.position = val
    else if (field === 'playerRating') p.rating = val
    else if (field === 'playerAge') p.age = parseInt(val, 10)
  }
}

async function seSave() {
  const state = window._seState
  if (!state) return
  const statusEl = document.getElementById('se-status')

  // Prepare payload with originalName for matching
  const payload = state.teams.map(t => ({
    originalName: t._originalName,
    name: t.name,
    abbreviation: t.abbreviation,
    colors: t.colors,
    rating: t.rating,
    coach: t.coach,
    players: t.players.map(p => ({ name: p.name, position: p.position, rating: p.rating, age: p.age }))
  }))

  statusEl.className = 'se-status show ok'
  statusEl.textContent = 'Saving...'

  try {
    const resp = await fetch('/api/season-editor/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ teams: payload })
    })
    const data = await resp.json()
    if (data.success) {
      statusEl.className = 'se-status show ok'
      statusEl.textContent = 'Saved successfully! Site rebuilt.'
      // Update originalNames for subsequent saves
      for (let i = 0; i < state.teams.length; i++) {
        state.teams[i]._originalName = state.teams[i].name
      }
    } else {
      statusEl.className = 'se-status show err'
      statusEl.textContent = 'Error: ' + (data.error || 'Unknown')
    }
  } catch(e) {
    statusEl.className = 'se-status show err'
    statusEl.textContent = 'Error: ' + e.message
  }
}

function seTransfer(ti, pi) {
  const state = window._seState
  if (!state) return
  const team = state.teams[ti]
  const player = team.players[pi]

  const modal = h('div','se-transfer-modal')
  let optHTML = ''
  for (let i = 0; i < state.teams.length; i++) {
    if (i === ti) continue
    optHTML += '<option value="' + i + '">' + state.teams[i].name + '</option>'
  }

  let selectedMode = 'team' // default mode

  modal.innerHTML = '<div class="se-transfer-box"><h3>\\u21C4 Transfer ' + escAttr(player.name) + '</h3>' +
    '<div style="margin-bottom:12px;font-size:13px;color:var(--text2)">From: ' + escAttr(team.name) + ' \\u2022 ' + player.position + ' \\u2022 Rtg ' + player.rating + '</div>' +
    '<div class="se-trade-options">' +
      '<div class="se-trade-opt selected" data-mode="team"><div class="trade-icon">\\u21C4</div><div><div class="trade-lbl">Transfer to LFA Team</div><div class="trade-desc">Move to another team in the league</div></div></div>' +
      '<div class="se-trade-opt" data-mode="retired"><div class="trade-icon">\\u{1F534}</div><div><div class="trade-lbl">Retire</div><div class="trade-desc">Player retires \\u2014 added to Hall of Fame</div></div></div>' +
      '<div class="se-trade-opt" data-mode="abroad"><div class="trade-icon">\\u{1F30D}</div><div><div class="trade-lbl">Playing Abroad</div><div class="trade-desc">Player leaves but continues developing \\u2014 can be recalled later</div></div></div>' +
      '<div class="se-trade-opt" data-mode="non-lfa"><div class="trade-icon">\\u{1F7E1}</div><div><div class="trade-lbl">Non-LFA Team</div><div class="trade-desc">Move to a team outside the LFA \\u2014 may join the league later</div></div></div>' +
    '</div>' +
    '<div id="se-transfer-details"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Transfer to:</label><select class="se-select" id="se-transfer-target">' + optHTML + '</select></div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="se-btn primary" id="se-transfer-confirm">Confirm</button><button class="se-btn" style="background:var(--card2);color:var(--text)" id="se-transfer-cancel">Cancel</button></div></div>'

  document.body.appendChild(modal)

  // Helper: render non-LFA picker (existing teams + create-new option)
  function renderNonLfaPicker(details) {
    const nlList = (state.nonLfaTeams || [])
    let nlOpts = ''
    for (const nlt of nlList) {
      const count = (nlt.players && nlt.players.length) ? ' (' + nlt.players.length + ')' : ''
      nlOpts += '<option value="' + escAttr(nlt.name) + '">' + escAttr(nlt.name) + count + '</option>'
    }
    nlOpts += '<option value="__NEW__">+ Create new non-LFA team\\u2026</option>'
    details.innerHTML =
      '<label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Non-LFA team:</label>' +
      '<select class="se-select" id="se-nonlfa-target">' + nlOpts + '</select>' +
      '<div id="se-nonlfa-new-wrap" style="display:none;margin-top:8px">' +
        '<label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">New team name:</label>' +
        '<input class="se-input lg" id="se-nonlfa-new" placeholder="e.g., FC Outsider" maxlength="60">' +
      '</div>' +
      '<div style="font-size:12px;color:var(--text2);padding:10px;background:rgba(255,255,255,.03);border-radius:8px;margin-top:10px">Player moves to a non-LFA team and is placed on its roster. Not added to the Hall of Fame. A non-LFA team can later be promoted into the LFA.</div>'
    const sel = document.getElementById('se-nonlfa-target')
    const wrap = document.getElementById('se-nonlfa-new-wrap')
    function sync() { wrap.style.display = (sel.value === '__NEW__') ? '' : 'none' }
    sel.onchange = sync
    if (!nlList.length) { sel.value = '__NEW__'; sync() }
  }

  // Mode selection
  modal.querySelectorAll('.se-trade-opt').forEach(opt => {
    opt.onclick = () => {
      modal.querySelectorAll('.se-trade-opt').forEach(o => o.classList.remove('selected'))
      opt.classList.add('selected')
      selectedMode = opt.dataset.mode
      const details = document.getElementById('se-transfer-details')
      if (selectedMode === 'team') {
        details.innerHTML = '<label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Transfer to:</label><select class="se-select" id="se-transfer-target">' + optHTML + '</select>'
      } else if (selectedMode === 'non-lfa') {
        renderNonLfaPicker(details)
      } else {
        const labels = { retired: 'Player will be added to the Hall of Fame as retired.', abroad: 'Player will continue aging and developing. Can be recalled to any LFA team later.' }
        details.innerHTML = '<div style="font-size:12px;color:var(--text2);padding:10px;background:rgba(255,255,255,.03);border-radius:8px">' + labels[selectedMode] + '</div>'
      }
    }
  })

  document.getElementById('se-transfer-cancel').onclick = () => modal.remove()
  document.getElementById('se-transfer-confirm').onclick = async () => {
    try {
      if (selectedMode === 'team') {
        const targetIdx = parseInt(document.getElementById('se-transfer-target').value, 10)
        const data = await seApiPost('/api/transfer-player', { playerName: player.name, fromTeam: team._originalName, toTeam: state.teams[targetIdx]._originalName })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else alert('Error: ' + (data.error || 'Unknown'))
      } else if (selectedMode === 'non-lfa') {
        const sel = document.getElementById('se-nonlfa-target')
        if (!sel) { alert('Please choose or create a non-LFA team.'); return }
        let toName = sel.value
        if (toName === '__NEW__') {
          const inp = document.getElementById('se-nonlfa-new')
          toName = (inp && inp.value || '').trim()
          if (!toName) { alert('Please enter a name for the new non-LFA team.'); if (inp) inp.focus(); return }
        }
        const data = await seApiPost('/api/trade-player-away', { playerName: player.name, fromTeam: team._originalName, status: 'non-lfa', toNonLfaTeam: toName })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else alert('Error: ' + (data.error || 'Unknown'))
      } else {
        const data = await seApiPost('/api/trade-player-away', { playerName: player.name, fromTeam: team._originalName, status: selectedMode })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else alert('Error: ' + (data.error || 'Unknown'))
      }
    } catch(e) { alert('Error: ' + e.message) }
  }
}

// Trade coach away
function seTradeCoach(ti) {
  const state = window._seState
  if (!state) return
  const team = state.teams[ti]
  if (!team.coach) { alert('This team has no coach.'); return }

  // Build options for transfer-to-LFA-team (other teams, noting those that already have a coach)
  let teamOptHTML = ''
  for (let i = 0; i < state.teams.length; i++) {
    if (i === ti) continue
    const t = state.teams[i]
    const hasCoach = !!t.coach
    const suffix = hasCoach ? ' \\u2014 has coach (' + escAttr(t.coach.name) + ')' : ''
    teamOptHTML += '<option value="' + i + '"' + (hasCoach ? ' disabled' : '') + '>' + escAttr(t.name) + suffix + '</option>'
  }

  const modal = h('div','se-transfer-modal')
  let selectedMode = 'team'

  modal.innerHTML = '<div class="se-transfer-box"><h3>\\u21C4 Trade Coach ' + escAttr(team.coach.name) + '</h3>' +
    '<div style="margin-bottom:12px;font-size:13px;color:var(--text2)">From: ' + escAttr(team.name) + ' \\u2022 ' + team.coach.style + ' \\u2022 Rtg ' + team.coach.rating + '</div>' +
    '<div class="se-trade-options">' +
      '<div class="se-trade-opt selected" data-mode="team"><div class="trade-icon">\\u21C4</div><div><div class="trade-lbl">Transfer to LFA Team</div><div class="trade-desc">Move to another team in the league</div></div></div>' +
      '<div class="se-trade-opt" data-mode="retired"><div class="trade-icon">\\u{1F534}</div><div><div class="trade-lbl">Retire</div><div class="trade-desc">Coach retires \\u2014 added to Hall of Fame</div></div></div>' +
      '<div class="se-trade-opt" data-mode="abroad"><div class="trade-icon">\\u{1F30D}</div><div><div class="trade-lbl">Coaching Abroad</div><div class="trade-desc">Coach leaves but can be recalled later</div></div></div>' +
      '<div class="se-trade-opt" data-mode="non-lfa"><div class="trade-icon">\\u{1F7E1}</div><div><div class="trade-lbl">Non-LFA</div><div class="trade-desc">Moved to a team outside the LFA</div></div></div>' +
    '</div>' +
    '<div id="se-coach-trade-details"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Transfer to:</label><select class="se-select" id="se-coach-transfer-target">' + teamOptHTML + '</select><div style="font-size:11px;color:var(--text2);margin-top:6px">Teams that already have a coach are disabled. Trade away the existing coach first to free the seat.</div></div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px"><button class="se-btn primary" id="se-coach-trade-confirm">Confirm</button><button class="se-btn" style="background:var(--card2);color:var(--text)" id="se-coach-trade-cancel">Cancel</button></div></div>'

  document.body.appendChild(modal)

  modal.querySelectorAll('.se-trade-opt').forEach(opt => {
    opt.onclick = () => {
      modal.querySelectorAll('.se-trade-opt').forEach(o => o.classList.remove('selected'))
      opt.classList.add('selected')
      selectedMode = opt.dataset.mode
      const details = document.getElementById('se-coach-trade-details')
      if (selectedMode === 'team') {
        details.innerHTML = '<label style="font-size:12px;color:var(--text2);display:block;margin-bottom:4px">Transfer to:</label><select class="se-select" id="se-coach-transfer-target">' + teamOptHTML + '</select><div style="font-size:11px;color:var(--text2);margin-top:6px">Teams that already have a coach are disabled. Trade away the existing coach first to free the seat.</div>'
      } else {
        const labels = { retired: 'Coach will be added to the Hall of Fame as retired.', abroad: 'Coach will continue aging. Can be recalled to any LFA team later.', 'non-lfa': 'Coach moves outside the LFA and is added to the Hall of Fame.' }
        details.innerHTML = '<div style="font-size:12px;color:var(--text2);padding:10px;background:rgba(255,255,255,.03);border-radius:8px">' + labels[selectedMode] + '</div>'
      }
    }
  })

  document.getElementById('se-coach-trade-cancel').onclick = () => modal.remove()
  document.getElementById('se-coach-trade-confirm').onclick = async () => {
    try {
      if (selectedMode === 'team') {
        const sel = document.getElementById('se-coach-transfer-target')
        if (!sel || sel.value === '') { alert('No eligible destination team. Every other team already has a coach.'); return }
        const targetIdx = parseInt(sel.value, 10)
        const data = await seApiPost('/api/transfer-coach', { fromTeam: team._originalName, toTeam: state.teams[targetIdx]._originalName })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else alert('Error: ' + (data.error || 'Unknown'))
      } else {
        const data = await seApiPost('/api/trade-coach-away', { teamName: team._originalName, status: selectedMode })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else alert('Error: ' + (data.error || 'Unknown'))
      }
    } catch(e) { alert('Error: ' + e.message) }
  }
}

// Add new coach to team
function seNewCoach(ti) {
  const state = window._seState
  if (!state) return
  const team = state.teams[ti]

  const modal = h('div','se-transfer-modal')
  modal.innerHTML = '<div class="se-transfer-box"><h3>\\u{1F4CB} New Coach for ' + escAttr(team.name) + '</h3>' +
    '<div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px">' +
      '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Name</label><input class="se-input lg" id="se-new-coach-name" placeholder="Coach name"></div>' +
      '<div style="display:flex;gap:10px"><div style="flex:1"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Rating</label><input class="se-input sm" type="number" min="40" max="99" value="65" id="se-new-coach-rating"></div>' +
      '<div style="flex:1"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Style</label><select class="se-select" id="se-new-coach-style"><option>balanced</option><option>attacking</option><option>defensive</option><option>possession</option><option>counter-attack</option></select></div></div>' +
    '</div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end"><button class="se-btn primary" id="se-new-coach-confirm">Hire Coach</button><button class="se-btn" style="background:var(--card2);color:var(--text)" id="se-new-coach-cancel">Cancel</button></div></div>'

  document.body.appendChild(modal)

  document.getElementById('se-new-coach-cancel').onclick = () => modal.remove()
  document.getElementById('se-new-coach-confirm').onclick = async () => {
    const name = document.getElementById('se-new-coach-name').value.trim()
    if (!name) { document.getElementById('se-new-coach-name').focus(); return }
    const rating = document.getElementById('se-new-coach-rating').value
    const style = document.getElementById('se-new-coach-style').value
    try {
      const resp = await fetch('/api/replace-coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamName: team._originalName, name, rating, style })
      })
      const data = await resp.json()
      if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
      else alert('Error: ' + (data.error || 'Unknown'))
    } catch(e) { alert('Error: ' + e.message) }
  }
}

// Add new player to team
function seAddPlayer(ti) {
  const state = window._seState
  if (!state) return
  const team = state.teams[ti]

  const modal = h('div','se-transfer-modal')
  modal.innerHTML = '<div class="se-transfer-box"><h3>\\u{1F464} Add Player to ' + escAttr(team.name) + '</h3>' +
    '<div style="display:flex;flex-direction:column;gap:10px;margin-bottom:16px">' +
      '<div><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Name</label><input class="se-input lg" id="se-new-player-name" placeholder="Player name"></div>' +
      '<div style="display:flex;gap:10px">' +
        '<div style="flex:1"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Position</label><select class="se-select" id="se-new-player-pos"><option>GK</option><option>CB</option><option>CM</option><option selected>ST</option></select></div>' +
        '<div style="flex:1"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Rating</label><input class="se-input sm" type="number" min="40" max="99" value="60" id="se-new-player-rating"></div>' +
        '<div style="flex:1"><label style="font-size:12px;color:var(--text2);display:block;margin-bottom:3px">Age</label><input class="se-input sm" type="number" min="16" max="45" value="22" id="se-new-player-age"></div>' +
      '</div>' +
    '</div>' +
    '<div style="font-size:11px;color:var(--text2);margin-bottom:12px">Skills will be randomly generated. You can fine-tune them in the Skill Shop.</div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end"><button class="se-btn primary" id="se-new-player-confirm">Add Player</button><button class="se-btn" style="background:var(--card2);color:var(--text)" id="se-new-player-cancel">Cancel</button></div></div>'

  document.body.appendChild(modal)

  document.getElementById('se-new-player-cancel').onclick = () => modal.remove()
  document.getElementById('se-new-player-confirm').onclick = async () => {
    const name = document.getElementById('se-new-player-name').value.trim()
    if (!name) { document.getElementById('se-new-player-name').focus(); return }
    const position = document.getElementById('se-new-player-pos').value
    const rating = document.getElementById('se-new-player-rating').value
    const age = document.getElementById('se-new-player-age').value
    try {
      const resp = await fetch('/api/add-player', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ teamName: team._originalName, name, position, rating, age })
      })
      const data = await resp.json()
      if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
      else alert('Error: ' + (data.error || 'Unknown'))
    } catch(e) { alert('Error: ' + e.message) }
  }
}

// -------------------------------------------------------------------------
// Hall of Fame
// -------------------------------------------------------------------------
function renderHallOfFame(main) {
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\\u0027\\u0027)">Home</span> / Hall of Fame</div><div class="page-title">\\u{1F3C6} Hall of Fame</div><div class="page-sub">Retired legends, players abroad, and departed coaches</div>'

  const container = h('div','hof-container')

  // Tabs
  const tabs = h('div','hof-tabs')
  tabs.innerHTML = '<button class="hof-tab active" data-tab="players">Players ('+HOF.players.length+')</button><button class="hof-tab" data-tab="coaches">Coaches ('+HOF.coaches.length+')</button>'
  container.appendChild(tabs)

  const content = h('div','hof-content')
  container.appendChild(content)

  function renderTab(tab) {
    tabs.querySelectorAll('.hof-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab))
    content.innerHTML = ''

    if (tab === 'players') {
      if (HOF.players.length === 0) { content.innerHTML = '<div class="hof-empty">No players in the Hall of Fame yet.<br>Trade players to retirement, abroad, or non-LFA from the Season Editor.</div>'; return }

      // Group by status
      const groups = { retired: [], abroad: [], 'non-lfa': [] }
      HOF.players.forEach(p => { if (groups[p.status]) groups[p.status].push(p) })

      for (const [status, players] of Object.entries(groups)) {
        if (players.length === 0) continue
        const statusLabel = status === 'retired' ? '\\u{1F534} Retired' : status === 'abroad' ? '\\u{1F30D} Playing Abroad' : '\\u{1F7E1} Non-LFA'
        content.appendChild(h('div','section-title', statusLabel + ' (' + players.length + ')'))

        for (const p of players) {
          const card = h('div','hof-card')
          const initials = p.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase()
          const achvHtml = (p.achievements || []).map(a => {
            const isGold = a.type === 'champion' || a.type === 'mvp'
            const labels = { champion: '\\u{1F3C6} Champion', mvp: '\\u2B50 MVP', fichichi: '\\u26BD Top Scorer', assistKing: '\\u{1F3AF} Assist King', goalkeeperOfSeason: '\\u{1F9E4} GK of Season', fieldPlayerOfYear: '\\u{1F3C5} Field Player', lfaPromise: '\\u{1F31F} LFA Promise' }
            return '<span class="hof-achv'+(isGold?' gold':'')+'">S'+a.season+' '+(labels[a.type]||a.type)+'</span>'
          }).join('')
          const recallBtn = p.status === 'abroad' ? '<button class="hof-recall-btn" onclick="hofRecallPlayer(\\u0027'+p.name.replace(/'/g,"\\\\'")+'\\u0027)">\\u21A9 Recall to LFA</button>' : ''

          // Compute career match rating from history
          let careerRatings = []
          let careerApps = 0
          for (const s of HISTORY.seasons) {
            if (!s.playerSeasonStats) continue
            const ps = s.playerSeasonStats.find(x => x.name === p.name)
            if (ps && ps.rating) { careerRatings.push(parseFloat(ps.rating)); careerApps += (ps.appearances || 0) }
          }
          const careerAvg = careerRatings.length > 0 ? (careerRatings.reduce((a,b)=>a+b,0)/careerRatings.length).toFixed(1) : null
          const careerStatHtml = careerAvg ? '<div class="hof-career-stat"><span class="hof-career-label">Career Avg Rating</span><span class="hof-career-value '+rCls(Math.round(parseFloat(careerAvg)))+'">'+careerAvg+'</span><span class="hof-career-detail">'+careerRatings.length+' season'+(careerRatings.length!==1?'s':'')+' \\u2022 '+careerApps+' app'+(careerApps!==1?'s':'')+'</span></div>' : ''

          card.innerHTML = '<div class="hof-avatar" style="background:linear-gradient(135deg,#2d2d2d,#444)">'+initials+'</div>' +
            '<div class="hof-info"><div class="hof-name">'+p.name+'</div>' +
            '<div class="hof-meta">'+p.position+' \\u2022 '+p.lastTeam+' \\u2022 Age '+(p.age||'?')+' \\u2022 Left S'+p.seasonLeft+' <span class="hof-status '+p.status+'">'+(status==='retired'?'Retired':status==='abroad'?'Abroad':'Non-LFA')+'</span></div>' +
            careerStatHtml +
            '<div class="hof-achievements">'+achvHtml+'</div>'+recallBtn+'</div>' +
            '<div class="hof-rating '+rCls(parseInt(p.rating,10))+'">'+p.rating+'</div>'
          content.appendChild(card)
        }
      }
    } else {
      if (HOF.coaches.length === 0) { content.innerHTML = '<div class="hof-empty">No coaches in the Hall of Fame yet.<br>Trade coaches to retirement, abroad, or non-LFA from the Season Editor.</div>'; return }

      const groups = { retired: [], abroad: [], 'non-lfa': [] }
      HOF.coaches.forEach(c => { if (groups[c.status]) groups[c.status].push(c) })

      for (const [status, coaches] of Object.entries(groups)) {
        if (coaches.length === 0) continue
        const statusLabel = status === 'retired' ? '\\u{1F534} Retired' : status === 'abroad' ? '\\u{1F30D} Coaching Abroad' : '\\u{1F7E1} Non-LFA'
        content.appendChild(h('div','section-title', statusLabel + ' (' + coaches.length + ')'))

        for (const c of coaches) {
          const card = h('div','hof-card')
          const initials = c.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase()
          const achvHtml = (c.achievements || []).map(a => {
            const isGold = a.type === 'champion' || a.type === 'coachOfYear'
            const labels = { champion: '\\u{1F3C6} Champion', coachOfYear: '\\u2B50 Coach of Year' }
            return '<span class="hof-achv'+(isGold?' gold':'')+'">S'+a.season+' '+(labels[a.type]||a.type)+'</span>'
          }).join('')
          const recallBtn = c.status === 'abroad' ? '<button class="hof-recall-btn" onclick="hofRecallCoach(\\u0027'+c.name.replace(/'/g,"\\\\'")+'\\u0027)">\\u21A9 Recall to LFA</button>' : ''

          // Compute career success percentage from history
          let totalPts = 0, totalPossible = 0, totalW = 0, totalD = 0, totalL = 0, seasonsCoached = 0
          for (const s of HISTORY.seasons) {
            if (!s.coachSeasonStats) continue
            const cs = s.coachSeasonStats.find(x => x.coach === c.name)
            if (cs) {
              totalPts += (cs.points || 0)
              totalPossible += (cs.played || 0) * 3
              totalW += (cs.won || 0); totalD += (cs.drawn || 0); totalL += (cs.lost || 0)
              seasonsCoached++
            }
          }
          const successPct = totalPossible > 0 ? ((totalPts / totalPossible) * 100).toFixed(1) : null
          const pctClass = successPct ? (parseFloat(successPct) >= 60 ? 'elite' : parseFloat(successPct) >= 45 ? 'good' : parseFloat(successPct) >= 30 ? 'avg' : 'low') : ''
          const careerStatHtml = successPct ? '<div class="hof-career-stat"><span class="hof-career-label">Career Success Rate</span><span class="hof-career-value hof-pct-'+pctClass+'">'+successPct+'%</span><span class="hof-career-detail">'+seasonsCoached+' season'+(seasonsCoached!==1?'s':'')+' \\u2022 '+totalW+'W '+totalD+'D '+totalL+'L \\u2022 '+totalPts+'/'+totalPossible+' pts</span></div>' : ''

          card.innerHTML = '<div class="hof-avatar" style="background:linear-gradient(135deg,#1a3a5c,#2d5a8e)">'+initials+'</div>' +
            '<div class="hof-info"><div class="hof-name">'+c.name+'</div>' +
            '<div class="hof-meta">'+c.style+' \\u2022 '+c.lastTeam+' \\u2022 Left S'+c.seasonLeft+' <span class="hof-status '+c.status+'">'+(status==='retired'?'Retired':status==='abroad'?'Abroad':'Non-LFA')+'</span></div>' +
            careerStatHtml +
            '<div class="hof-achievements">'+achvHtml+'</div>'+recallBtn+'</div>' +
            '<div class="hof-rating '+rCls(parseInt(c.rating,10))+'">'+c.rating+'</div>'
          content.appendChild(card)
        }
      }
    }
  }

  tabs.onclick = (e) => {
    if (e.target.dataset.tab) renderTab(e.target.dataset.tab)
  }
  renderTab('players')
  main.appendChild(container)
}

// Recall player from abroad
async function hofRecallPlayer(playerName) {
  // Show team picker
  const modal = h('div','se-transfer-modal')
  let optHTML = ''
  for (let i = 0; i < LEAGUE.teams.length; i++) {
    optHTML += '<option value="' + LEAGUE.teams[i].name + '">' + LEAGUE.teams[i].name + '</option>'
  }
  modal.innerHTML = '<div class="se-transfer-box"><h3>\\u21A9 Recall ' + playerName + '</h3>' +
    '<div style="margin-bottom:12px;font-size:13px;color:var(--text2)">Choose which team to recall this player to:</div>' +
    '<div style="margin-bottom:12px"><select class="se-select" id="hof-recall-target">' + optHTML + '</select></div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end"><button class="se-btn primary" id="hof-recall-confirm">Recall</button><button class="se-btn" style="background:var(--card2);color:var(--text)" id="hof-recall-cancel">Cancel</button></div></div>'
  document.body.appendChild(modal)

  document.getElementById('hof-recall-cancel').onclick = () => modal.remove()
  document.getElementById('hof-recall-confirm').onclick = async () => {
    const toTeam = document.getElementById('hof-recall-target').value
    try {
      const resp = await fetch('/api/recall-player', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ playerName, toTeam }) })
      const data = await resp.json()
      if (data.success) { modal.remove(); window.location.reload() }
      else alert('Error: ' + (data.error || 'Unknown'))
    } catch(e) { alert('Error: ' + e.message) }
  }
}

// Recall coach from abroad
async function hofRecallCoach(coachName) {
  const modal = h('div','se-transfer-modal')
  let optHTML = ''
  for (let i = 0; i < LEAGUE.teams.length; i++) {
    optHTML += '<option value="' + LEAGUE.teams[i].name + '">' + LEAGUE.teams[i].name + '</option>'
  }
  modal.innerHTML = '<div class="se-transfer-box"><h3>\\u21A9 Recall Coach ' + coachName + '</h3>' +
    '<div style="margin-bottom:12px;font-size:13px;color:var(--text2)">Choose which team to assign this coach to:</div>' +
    '<div style="margin-bottom:12px"><select class="se-select" id="hof-recall-target">' + optHTML + '</select></div>' +
    '<div style="display:flex;gap:8px;justify-content:flex-end"><button class="se-btn primary" id="hof-recall-confirm">Recall</button><button class="se-btn" style="background:var(--card2);color:var(--text)" id="hof-recall-cancel">Cancel</button></div></div>'
  document.body.appendChild(modal)

  document.getElementById('hof-recall-cancel').onclick = () => modal.remove()
  document.getElementById('hof-recall-confirm').onclick = async () => {
    const toTeam = document.getElementById('hof-recall-target').value
    try {
      const resp = await fetch('/api/recall-coach', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ coachName, toTeam }) })
      const data = await resp.json()
      if (data.success) { modal.remove(); window.location.reload() }
      else alert('Error: ' + (data.error || 'Unknown'))
    } catch(e) { alert('Error: ' + e.message) }
  }
}

// Edit stadium name
async function editStadium(teamName, el) {
  const current = (LEAGUE.teams.find(t => t.name === teamName) || {}).stadium || ''
  const newName = prompt('Rename stadium for ' + teamName + ':', current)
  if (newName === null || newName.trim() === '' || newName.trim() === current) return
  try {
    const resp = await fetch('/api/update-stadium', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ teamName, stadium: newName.trim() }) })
    const data = await resp.json()
    if (data.success) { window.location.reload() }
    else alert('Error: ' + (data.error || 'Unknown'))
  } catch(e) { alert('Error: ' + e.message) }
}

// -------------------------------------------------------------------------
// Init
// -------------------------------------------------------------------------
render()
`
}
