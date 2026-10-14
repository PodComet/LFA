
// -------------------------------------------------------------------------
// Helpers
// -------------------------------------------------------------------------
const $ = s => document.querySelector(s)
const h = (tag, cls, html) => { const e = document.createElement(tag); if(cls) e.className = cls; if(html!==undefined) e.innerHTML = html; return e }
// Overtime suffix for any playoff game/SF/final object carrying overtime:true (sudden-death goal decided it)
const ot = g => g && g.overtime ? '<span class="ot">(OT)</span>' : ''
function rCls(r) { const n=parseInt(r,10); return n>=82?'r-high':n>=70?'r-mid':'r-low' }
function skCls(v) { const n=parseInt(v,10); return n>=75?'sk-h':n>=55?'sk-m':'sk-l' }
function pct(on,total) { return total>0?Math.round(on/total*100)+'%':'-' }
function teamByName(name) { return LEAGUE.teams.find(t=>t.name===name) }
function seasonByNum(n) { return HISTORY.seasons.find(s=>s.number===n) }
function seasonPlayed(s) { return !!(s && ((s.matchResults&&s.matchResults.length) || (s.standings||[]).some(r=>r.played>0))) }
function seasonLabel(s) { return s.champion ? '\u{1F3C6} '+s.champion : seasonPlayed(s) ? 'In Progress' : 'Not started' }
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

// Person avatars: one head renderer over the persisted appearance record (FACES = lib/faces.js)
function faceSvg(person, kind, size) {
  const portrait=localMedia(person.appearance?.look?.portrait);
  if(portrait)return '<img src="'+portrait+'" alt="Player portrait" width="'+size+'" height="'+size+'" style="object-fit:cover;border-radius:inherit">';
  const app = FACES.ensureAppearance(person, kind || 'player', person.team || '')
  return '<svg viewBox="0 0 40 40" width="'+size+'" height="'+size+'" style="display:block">'+FACES.renderHead(20, 20, 13, app, 0)+'</svg>'
}
function personAv(person, kind, color) {
  return '<div class="mini-avatar" style="background:'+color+'">'+faceSvg(person, kind, 44)+'</div>'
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
const AWARD_ICONS = {mvp:'\u{1F3C6}',lfaPromise:'\u2B50',goalkeeperOfSeason:'\u{1F9E4}',fieldPlayerOfYear:'\u26BD',coachOfYear:'\u{1F4CB}',fichichi:'\u{1F525}',assistKing:'\u{1F91D}'}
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
  if (typeof scheduleCache !== 'undefined' && scheduleCache.matchdays) {
    scheduleCache.matchdays.forEach(md => md.matches.forEach(m => { prevTeams.add(m.home); prevTeams.add(m.away) }))
  }
  const selected = new Set(prevTeams.size ? prevTeams : allTeams.map(t => t.name))

  const overlay = h('div','nsm-overlay')
  const panel = h('div','nsm-panel')

  function totalSelected() { return selected.size + newTeams.length }

  function render() {
    const total = totalSelected()
    panel.innerHTML = '<div class="nsm-title">\u26BD Start Season ' + newSeasonNum + '</div>' +
      '<div class="nsm-sub">Choose which teams will participate in Season ' + newSeasonNum + '. Removed teams stay in the database and can return in future seasons.</div>' +
      '<div class="nsm-section">' +
        '<h4>Number of Teams</h4>' +
        '<div class="nsm-count"><input type="number" id="nsm-team-count" min="4" value="' + total + '" readonly> ' +
        '<span>' + total + ' teams (' + selected.size + ' existing' + (newTeams.length ? ' + ' + newTeams.length + ' new' : '') + ')' + '</span></div>' +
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
        '<button class="nsm-btn-start" id="nsm-start"' + (total < 4 ? ' disabled' : '') + '>Start Season ' + newSeasonNum + '</button>' +
      '</div>'

    const list = panel.querySelector('#nsm-teams')

    // Existing teams
    allTeams.forEach(t => {
      const row = h('div','nsm-team-row' + (selected.has(t.name) ? ' selected' : ''))
      row.innerHTML = '<div class="nsm-check">' + (selected.has(t.name) ? '\u2713' : '') + '</div>' +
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
      row.innerHTML = '<div class="nsm-check">\u2713</div>' +
        '<div class="nsm-team-dot" style="background:' + nt.primary + '"></div>' +
        '<div class="nsm-team-name">' + nt.name + '<span class="nsm-new-badge">NEW</span></div>' +
        '<span class="nsm-remove-new" data-idx="' + idx + '">\u2715 Remove</span>'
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
      if (allNames.includes(name.toLowerCase())) { toast('A team with that name already exists.'); return }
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
  const items = [['','Home'],['season','Season '+HISTORY.currentSeason],['statistics','Statistics'],['results','Results'],['archive','Archive'],['jobs','Jobs'],['controls','Controls'],['identities','Photos']]
  for (const [route, label] of items) {
    const link = h('button','nav-link'+(active===route?' active':''),label)
    link.onclick = () => go(route)
    links.appendChild(link)
  }
  links.appendChild(actionButton('Theme',toggleTheme));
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
  else if (base === 'archive') { renderNav('archive'); renderArchive(main).catch(e=>toast(e.message)) }
  else if (base === 'jobs') { renderNav('jobs'); renderJobs(main).catch(e=>toast(e.message)) }
  else if (base === 'controls') { renderNav('controls'); renderOperations(main).catch(e=>toast(e.message)) }
  else if (base === 'identities') { renderNav('identities'); renderIdentities(main,parts[1]).catch(e=>toast(e.message)) }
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
    '<div class="os-season-info">Season ' + currentS + ' \u2022 ' + LEAGUE.teams.length + ' teams \u2022 ' + seasonCount + ' completed season' + (seasonCount !== 1 ? 's' : '') + '</div>' +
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
      '<div class="os-back" id="os-back-btn">\u2190 Back</div>'

    card.appendChild(form)

    form.querySelector('#os-back-btn').onclick = () => form.remove()

    form.querySelector('#os-create').onclick = async () => {
      const seasonNum = parseInt(form.querySelector('#os-season-num').value, 10)
      if (!seasonNum || seasonNum < 1) { toast('Enter a valid season number.'); return }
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
        else { toast('Error: ' + (data.error || 'Unknown')); btn.disabled = false; btn.textContent = 'Create New League' }
      } catch (e) { toast('Error: ' + e.message); btn.disabled = false; btn.textContent = 'Create New League' }
    }
  }
}

// -------------------------------------------------------------------------
// HOME
// -------------------------------------------------------------------------
function renderHome(main) {
  main.innerHTML = '<div class="page-title">'+CONFIG.league.shortName+' \u2014 '+CONFIG.league.name+'</div><div class="page-sub">'+CONFIG.league.format+' Football League Simulator \u2022 '+LEAGUE.teams.length+' Teams \u2022 Season '+HISTORY.currentSeason+'</div>'

  renderDashboard(main);

  const grid = h('div','grid grid-2')

  // Statistics card
  const statCard = h('div','card')
  statCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\u{1F4CA}</div><div class="card-name" style="font-size:20px">Statistics</div><div class="card-detail" style="margin-top:6px">Browse seasons, players, coaches, and team stats</div></div>'
  statCard.onclick = () => go('statistics')
  grid.appendChild(statCard)

  // Results card
  const resCard = h('div','card')
  resCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\u{1F4C5}</div><div class="card-name" style="font-size:20px">Results</div><div class="card-detail" style="margin-top:6px">Full match results, playoffs, and award winners by season</div></div>'
  resCard.onclick = () => go('results')
  grid.appendChild(resCard)

  // Edit current season card
  const editCard = h('div','card')
  editCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\u270F\uFE0F</div><div class="card-name" style="font-size:20px">Edit Season '+HISTORY.currentSeason+'</div><div class="card-detail" style="margin-top:6px">Edit teams, players, coaches, colors, and abbreviations</div></div>'
  editCard.onclick = () => go('edit-season/'+HISTORY.currentSeason)
  grid.appendChild(editCard)

  // Preferences card
  const prefCard = h('div','card')
  prefCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\u2699\uFE0F</div><div class="card-name" style="font-size:20px">Preferences</div><div class="card-detail" style="margin-top:6px">League settings, team count, expansions & contractions</div></div>'
  prefCard.onclick = () => go('preferences')
  grid.appendChild(prefCard)

  // Skill Shop card
  const shopCard = h('div','card')
  shopCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\u2B50</div><div class="card-name" style="font-size:20px">Skill Shop</div><div class="card-detail" style="margin-top:6px">Edit player skills and manage Internationals</div></div>'
  shopCard.onclick = () => go('skill-shop')
  grid.appendChild(shopCard)

  // Hall of Fame card
  const hofCard = h('div','card')
  const hofCount = (typeof HOF !== 'undefined' ? HOF.players.length + HOF.coaches.length : 0)
  hofCard.innerHTML = '<div class="card-body" style="padding:24px"><div style="font-size:32px;margin-bottom:8px">\u{1F3C6}</div><div class="card-name" style="font-size:20px">Hall of Fame</div><div class="card-detail" style="margin-top:6px">Retired legends, players abroad'+(hofCount ? ' \u2022 '+hofCount+' entries' : '')+'</div></div>'
  hofCard.onclick = () => go('hall-of-fame')
  grid.appendChild(hofCard)

  // Start New Season card
  const newCard = h('div','card new-season-card')
  newCard.innerHTML = '<div style="font-size:32px;margin-bottom:8px">\u{1F195}</div><div class="card-name" style="font-size:20px">Start Season '+(HISTORY.currentSeason+1)+'</div><div class="card-detail" style="margin-top:6px">Create a new season from current rosters</div>'
  newCard.onclick = () => {
    const overlay = showNewSeasonModal(async (teams, newTeams) => {
      try {
        const resp = await fetch('/api/start-new-season', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ teams, newTeams }) })
        const data = await resp.json()
        if (data.success) { overlay.remove(); go('edit-season/'+data.season); setTimeout(() => window.location.reload(), 200) }
        else { toast('Error: '+(data.error||'Unknown')); overlay.remove() }
      } catch(e) { toast('Error: '+e.message); overlay.remove() }
    })
  }
  grid.appendChild(newCard)

  main.appendChild(grid)

  // Quick stats
  const totalSeasons = HISTORY.seasons.filter(s=>s.champion).length
  const qs = h('div','section','<div class="section-title">Quick Stats</div><div style="display:flex;gap:32px;flex-wrap:wrap"><div><div style="font-size:24px;font-weight:800;color:var(--white)">'+LEAGUE.teams.length+'</div><div style="font-size:12px;color:var(--text2)">Teams</div></div><div><div style="font-size:24px;font-weight:800;color:var(--white)">'+(LEAGUE.teams.reduce((n,t)=>n+t.players.length,0))+'</div><div style="font-size:12px;color:var(--text2)">Players</div></div><div><div style="font-size:24px;font-weight:800;color:var(--white)">'+totalSeasons+'</div><div style="font-size:12px;color:var(--text2)">Completed Seasons</div></div></div>')
  qs.style.marginTop = '24px'
  main.appendChild(qs)
}

// -------------------------------------------------------------------------
// PREFERENCES
// -------------------------------------------------------------------------
function renderPreferences(main) {
  main.appendChild(h('div','breadcrumb','<span onclick="go(\'\')">Home</span> / Preferences'))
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
      html += '<tr><td><input type="number" min="1" value="'+e.season+'" onchange="window._prefExpansions['+i+'].season=+this.value"></td><td><input type="number" min="1" max="20" value="'+e.teams+'" onchange="window._prefExpansions['+i+'].teams=+this.value"></td><td><span class="pref-del" onclick="window._prefExpansions.splice('+i+',1);window._renderExpRows()">\u2715</span></td></tr>'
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
      html += '<tr><td><input type="number" min="1" value="'+c.season+'" onchange="window._prefContractions['+i+'].season=+this.value"></td><td><input type="number" min="1" max="20" value="'+c.teams+'" onchange="window._prefContractions['+i+'].teams=+this.value"></td><td><span class="pref-del" onclick="window._prefContractions.splice('+i+',1);window._renderConRows()">\u2715</span></td></tr>'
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
        saveBtn.textContent = 'Saved \u2713'
        setTimeout(() => { saveBtn.textContent = 'Save Preferences' }, 2000)
      } else {
        toast('Error: ' + (data.error || 'Unknown'))
        saveBtn.textContent = 'Save Preferences'
      }
    } catch (e) { toast('Error: ' + e.message); saveBtn.textContent = 'Save Preferences' }
  }
  saveRow.appendChild(saveBtn)
  container.appendChild(saveRow)

  main.appendChild(container)
}

// -------------------------------------------------------------------------
// SKILL SHOP
// -------------------------------------------------------------------------
function renderSkillShop(main) {
  main.appendChild(h('div','breadcrumb','<span onclick="go(\'\')">Home</span> / Skill Shop'))
  main.appendChild(h('div','page-title','Skill Shop'))
  main.appendChild(h('div','page-sub','Edit player skills and designate Internationals \u2B50'))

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
      const intlBadge = p.international ? '<span class="intl-badge">\u2605</span>' : ''
      const isExp = window._ssExpanded === p.name + '|' + p.team
      html += '<div class="ss-player-card'+(isExp?' expanded':'')+'" onclick="window._ssToggle(\''+p.name.replace(/'/g,"\\'")+'\',\''+p.team.replace(/'/g,"\\'")+'\')"><div class="ss-player-header"><span class="ss-player-pos">'+p.position+'</span><span class="ss-player-name">'+p.name+capBadge+intlBadge+'</span><span class="ss-player-team">'+p.team+'</span><span class="ss-player-rating '+rCl+'">'+p.rating+'</span></div>'
      if (isExp) {
        const sk = p.skill
        const skillKeys = Object.keys(sk)
        html += '<div class="ss-skills-grid">'
        skillKeys.forEach(k => {
          const lbl = k.replace(/_/g,' ').replace(/\b\w/g, c => c.toUpperCase())
          html += '<div class="ss-skill-item"><div class="ss-skill-lbl">'+lbl+'</div><input type="number" class="ss-skill-input" min="1" max="99" value="'+sk[k]+'" data-player="'+p.name+'" data-team="'+p.team+'" data-skill="'+k+'" onchange="window._ssSkillChange(this)"></div>'
        })
        html += '</div>'
        html += '<div class="ss-intl-row" onclick="event.stopPropagation()"><label><input type="checkbox" '+(p.international?'checked':'')+' onchange="window._ssIntlChange(\''+p.name.replace(/'/g,"\\'")+'\',\''+p.team.replace(/'/g,"\\'")+'\',this.checked)"> Designate as <b>International</b> <span class="intl-badge">\u2605</span> (boost next season skill change)</label></div>'
        html += '<div class="ss-save-row"><button class="ss-save-btn" onclick="event.stopPropagation();window._ssSavePlayer(\''+p.name.replace(/'/g,"\\'")+'\',\''+p.team.replace(/'/g,"\\'")+'\')">Save Changes</button></div>'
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
      } else { toast('Error: ' + (data.error || 'Unknown')) }
    } catch (e) { toast('Error: ' + e.message) }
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
    ['statistics/seasons','\u{1F4C5}','Seasons','Season-by-season statistics and awards'],
    ['statistics/players','\u26BD','Players','Player profiles, career stats, and awards'],
    ['statistics/coaches','\u{1F4CB}','Coaches','Coach records and achievements'],
    ['statistics/teams','\u{1F3DF}','Teams','Team rosters, colors, and performance'],
    ['statistics/all-time','\u{1F451}','All-Time Leaderboards','Top scorers, assists, appearances across all seasons']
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
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / Seasons</div><div class="page-title">Seasons</div><div class="page-sub">All '+CONFIG.league.shortName+' seasons</div>'
  const grid = h('div','grid grid-3')
  for (const s of [...HISTORY.seasons].reverse()) {
    if (!seasonPlayed(s) && s.number !== HISTORY.currentSeason) continue
    const card = h('div','season-card')
    const team = s.champion ? teamByName(s.champion) : null
    const c1 = team ? teamColor(team) : '#333'
    const c2 = team ? teamColor2(team) : '#555'
    card.innerHTML = '<div class="season-card-header" style="background:linear-gradient(135deg,'+c1+'20,'+c2+'20)">'+(s.champion?'<div class="season-decal">'+championDecal(s.champion)+'</div>':'')+'<div class="season-num">S'+s.number+'</div><div class="season-champ">'+seasonLabel(s)+'</div></div><div class="season-card-body">'+(seasonPlayed(s)&&s.standings[0]?'1st: '+s.standings[0].team+' ('+s.standings[0].points+'pts)':'')+'</div>'
    card.onclick = () => go('statistics/seasons/'+s.number)
    grid.appendChild(card)
  }
  main.appendChild(grid)
}

// -- Season detail card --
function renderSeasonCard(main, num) {
  const s = seasonByNum(num)
  const team = s?.champion ? teamByName(s.champion) : null
  if (!s) { main.innerHTML = '<div class="empty-state">Season not found</div>'; return }
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / <span onclick="go(\u0027statistics/seasons\u0027)">Seasons</span> / S'+num+'</div>'

  

  // Champion banner
  if (s.champion) {
    const banner = h('div','champion-banner')
    banner.innerHTML = '<div class="champion-trophy">\u{1F3C6}</div><div><div class="champion-title">Season '+num+' Champion</div><div class="champion-team-name">'+s.champion+'</div>'+(s.guyKilneTrophy?'<div class="champion-captain">'+CONFIG.trophy.name+': '+s.guyKilneTrophy.captain+'</div>':'')+'</div>'+(team?'<div style="margin-left:auto;opacity:.6">'+teamCrest(team,72)+'</div>':'')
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
    rows += '<tr style="'+cls+'"><td>'+(i+1)+'</td><td style="cursor:pointer;'+cls+'" onclick="go(\u0027statistics/teams/'+encodeURIComponent(st.team)+'\u0027)">'+st.team+'</td><td style="color:var(--text2);font-size:12px">'+ovr+'</td><td>'+st.played+'</td><td>'+st.won+'</td><td>'+st.drawn+'</td><td>'+st.lost+'</td><td>'+st.gf+'</td><td>'+st.ga+'</td><td>'+gdStr+'</td><td style="font-weight:700">'+st.points+'</td></tr>'
  })
  el.innerHTML = '<div class="section"><div class="section-title">League Table</div><table class="stats"><thead><tr><th>#</th><th>Team</th><th>OVR</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr></thead><tbody>'+rows+'</tbody></table><div style="margin-top:8px;font-size:11px;color:var(--text2)">Playoff qualifiers depend on the season team count</div></div>'
}

function renderSeasonAwards(el, s) {
  if (!s.awards) { el.innerHTML = '<div class="empty-state">No awards data</div>'; return }
  const a = s.awards
  let html = ''
  for (const [key, val] of Object.entries(a)) {
    if (!val) continue
    let detail = val.team || ''
    if (val.position) detail += ' \u2022 ' + val.position
    if (val.grade) detail += ' \u2022 Grade: ' + val.grade
    if (val.age) detail += ' \u2022 Age ' + val.age
    if (val.saves) detail += ' \u2022 ' + val.saves + ' saves'
    if (val.goals) detail += ' \u2022 ' + val.goals + ' goals'
    if (val.assists !== undefined && key !== 'fichichi') detail += ' \u2022 ' + val.assists + ' assists'
    if (val.perMatch) detail += ' (' + val.perMatch + '/match)'
    if (val.style) detail += ' \u2022 ' + val.style
    html += '<div class="award-row" style="border-left:3px solid '+(AWARD_COLORS[key]||'#555')+'"><div class="award-icon">'+(AWARD_ICONS[key]||'')+'</div><div><div class="award-label">'+(AWARD_NAMES[key]||key)+'</div><div class="award-name">'+(val.name||'')+'</div><div class="award-detail">'+detail+'</div></div></div>'
  }
  el.innerHTML = '<div class="section"><div class="section-title">Season Awards</div>'+html+'</div>'
}

function renderSeasonPlayers(el, s) {
  const stats = s.playerSeasonStats.filter(p=>p.appearances>0)
  const topGoals = [...stats].sort((a,b)=>b.goals-a.goals).slice(0,10)
  const topAssists = [...stats].sort((a,b)=>b.assists-a.assists).slice(0,10)
  let html = '<div class="section"><div class="section-title">Top Scorers</div><table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Pos</th><th>App</th><th>Goals</th><th>Assists</th></tr></thead><tbody>'
  topGoals.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td style="cursor:pointer;color:var(--white)" onclick="go(\u0027statistics/players/'+encodeURIComponent(p.id || p.name)+'\u0027)">'+p.name+'</td><td>'+p.team+'</td><td>'+p.position+'</td><td>'+p.appearances+'</td><td style="font-weight:700;color:var(--white)">'+p.goals+'</td><td>'+p.assists+'</td></tr>' })
  html += '</tbody></table></div>'
  html += '<div class="section"><div class="section-title">Top Assists</div><table class="stats"><thead><tr><th>#</th><th>Player</th><th>Team</th><th>App</th><th>Assists</th></tr></thead><tbody>'
  topAssists.forEach((p,i) => { html += '<tr><td>'+(i+1)+'</td><td style="cursor:pointer;color:var(--white)" onclick="go(\u0027statistics/players/'+encodeURIComponent(p.id || p.name)+'\u0027)">'+p.name+'</td><td>'+p.team+'</td><td>'+p.appearances+'</td><td style="font-weight:700;color:var(--white)">'+p.assists+'</td></tr>' })
  html += '</tbody></table></div>'
  el.innerHTML = html
}

// -- Players list --
function renderPlayersList(main) {
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / Players</div><div class="page-title">Players</div><div class="page-sub">'+LEAGUE.teams.reduce((n,t)=>n+t.players.length,0)+' players across '+LEAGUE.teams.length+' teams</div>'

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
        const pBadges = (p.captain?'<span style="display:inline-block;background:var(--gold);color:#000;font-size:9px;font-weight:800;padding:1px 4px;border-radius:3px;margin-left:4px;vertical-align:middle">C</span>':'')+(p.international?'<span class="intl-badge">\u2605</span>':'')
        card.innerHTML = '<div class="card-header-bar" style="border-bottom:2px solid '+c+'30">'+personAv(p,'player',c)+'<div><div class="card-name">'+p.name+pBadges+'</div><div class="card-detail">'+p.position+' \u2022 '+team.name+' \u2022 Rtg '+p.rating+'</div></div></div>'
        card.onclick = () => go('statistics/players/'+encodeURIComponent(p.id || p.name))
        grid.appendChild(card)
      }
    }
  }
}

// -- Player full card --
async function renderPlayerCard(main, name) {
  const matches=LEAGUE.teams.flatMap(t=>t.players.filter(p=>p.name===name).map(p=>({team:t,player:p})));
  if(matches.length>1){main.appendChild(textElement('h1','page-title','Choose a player'));for(const m of matches)main.appendChild(actionButton(m.player.name+' · '+m.team.name,()=>go('statistics/players/'+m.player.id)));return;}
  let team=null, player=null
  for (const t of LEAGUE.teams) {
    const p = t.players.find(p=>p.id===name || p.name===name)
    if (p) { team=t; player=p; break }
  }
  if (!player) { main.innerHTML='<div class="empty-state">Player not found: '+name+'</div>'; return }
  name=player.name;
  const career=await api('/api/career?id='+encodeURIComponent(player.id));
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / <span onclick="go(\u0027statistics/players\u0027)">Players</span> / '+name+'</div>'

  const c1=teamColor(team),c2=teamColor2(team)
  const isCaptain = player.captain
  const isIntl = player.international
  const isStarter = !!player.starter
  const awards = career.awards.map(a=>({...a,label:AWARD_NAMES[a.key],color:AWARD_COLORS[a.key]}))
  const champs = career.championships

  // Profile header
  const header = h('div','profile-header')
  header.style.background = 'linear-gradient(135deg,'+c1+'15,'+c2+'15)'
  header.innerHTML = '<div class="profile-avatar" style="background:linear-gradient(135deg,'+c1+','+c2+')">'+faceSvg(player,'player',120)+'</div><div class="profile-info"><div class="profile-name">'+player.name+(isCaptain?'<span class="captain-badge">C</span>':'')+(isIntl?'<span class="intl-badge">\u2605</span>':'')+'</div><div class="profile-team">'+team.name+' \u2014 '+player.position+(isStarter?'':' (Sub)')+'</div><div class="profile-meta"><div>Age: <b>'+(player.age||'-')+'</b></div><div>Height: <b>'+player.height+'cm</b></div></div></div><div class="rating-circle '+rCls(player.rating)+'">'+player.rating+'</div>'
  main.appendChild(header)

  renderPortraitControl(main,player,team);

  // Skills
  const sk = player.skill
  const skillItems = [{l:'SPD',v:sk.speed},{l:'PAS',v:sk.passing},{l:'SHO',v:sk.shooting},{l:'TCK',v:sk.tackling},{l:'SAV',v:sk.saving},{l:'AGI',v:sk.agility},{l:'STR',v:sk.strength},{l:'JMP',v:sk.jumping},{l:'MRK',v:sk.marking},{l:'HDG',v:sk.head_game},{l:'SET',v:sk.set_piece_taking},{l:'PEN',v:sk.penalty_taking}]
  const skillsHtml = skillItems.map(s=>'<div class="skill-item"><div class="skill-val '+skCls(s.v)+'">'+s.v+'</div><div class="skill-lbl">'+s.l+'</div></div>').join('')
  main.appendChild(h('div','section','<div class="section-title">Skills</div><div class="skills-grid">'+skillsHtml+'</div>'))

  // Championships
  const champsHtml = champs.length>0 ? champs.map(c=>'<span class="champ-badge">'+(c.lifted?'\u{1F3C6}':'\u{1F3C5}')+' S'+c.season+(c.lifted?' (Captain)':'')+'</span>').join('') : '<span style="color:var(--text2);font-size:13px">No championships yet</span>'
  main.appendChild(h('div','section','<div class="section-title">Championships</div>'+champsHtml))

  // Awards
  let awardsHtml = ''
  if (isIntl) awardsHtml += '<span class="badge" style="background:#6b7280">\u2605 International</span>'
  awardsHtml += awards.map(a=>'<span class="badge" style="background:'+a.color+'">S'+a.season+' '+a.label+'</span>').join('')
  if (!awardsHtml) awardsHtml = '<span style="color:var(--text2);font-size:13px">No individual awards yet</span>'
  main.appendChild(h('div','section','<div class="section-title">Awards</div>'+awardsHtml))

  // Career stats
  const isGK = player.position==='GK'
  let rows='', tot={app:0,gls:0,ast:0,sht:0,shtOn:0,pas:0,pasOn:0,tck:0,tckOn:0,fls:0,sav:0}
  for (const ps of career.seasons) {
    const s={number:ps.season}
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
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / Coaches</div><div class="page-title">Coaches</div><div class="page-sub">'+LEAGUE.teams.length+' head coaches</div>'
  const grid = h('div','grid grid-3')
  LEAGUE.teams.forEach((t,i) => {
    if (!t.coach) return
    const c = teamColor(t)
    const coachT = HISTORY.seasons.filter(s=>s.champion===t.name).length
    const coachMiniTr = coachT > 0 ? ' <span class="team-card-trophies">'+'\u{1F3C6}'.repeat(Math.min(coachT,5))+(coachT>5?' +'+( coachT-5):'')+'</span>' : ''
    const card = h('div','card')
    card.innerHTML = '<div class="card-header-bar" style="border-bottom:2px solid '+c+'30">'+personAv(t.coach,'coach',c)+'<div><div class="card-name">'+t.coach.name+coachMiniTr+'</div><div class="card-detail">'+t.name+' \u2022 '+t.coach.style+' \u2022 Rtg '+t.coach.rating+'</div></div></div>'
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
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / <span onclick="go(\u0027statistics/coaches\u0027)">Coaches</span> / '+coach.name+'</div>'

  const header = h('div','profile-header')
  header.style.background = 'linear-gradient(135deg,'+c1+'15,'+c2+'15)'
  const coachTitles = HISTORY.seasons.filter(s=>s.champion===team.name).length
  const coachTrophyIcons = coachTitles > 0 ? '<div class="profile-trophies">'+'\u{1F3C6}'.repeat(coachTitles)+'</div>' : ''
  header.innerHTML = '<div class="profile-avatar" style="background:linear-gradient(135deg,#2d2d2d,#444)">'+faceSvg(coach,'coach',120)+'</div><div class="profile-info"><div class="profile-name">'+coach.name+'</div><div class="profile-team">'+team.name+' \u2014 Head Coach</div>'+coachTrophyIcons+'<div class="profile-meta"><div>Age: <b>'+(coach.age||'-')+'</b></div><div>Style: <b>'+coach.style+'</b></div></div></div><div class="rating-circle '+rCls(coach.rating)+'">'+coach.rating+'</div>'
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
    rows += '<tr><td>S'+s.number+'</td><td>'+cs.played+'</td><td>'+cs.won+'</td><td>'+cs.drawn+'</td><td>'+cs.lost+'</td><td>'+cs.points+'</td><td>#'+rank+(isChamp?' \u{1F3C6}':'')+'</td></tr>'
  }
  const totRow = '<tr class="totals"><td>TOTAL</td><td>'+totalP+'</td><td>'+totalW+'</td><td>'+totalD+'</td><td>'+totalL+'</td><td>'+(totalW*3+totalD)+'</td><td>'+titles+' titles</td></tr>'

  const winPct = totalP > 0 ? (((totalW + totalD * 0.5) / totalP) * 100).toFixed(1) + '%' : '-'
  main.appendChild(h('div','section','<div class="section-title">Career Record</div><div class="record-grid"><div><div class="record-val">'+totalW+'</div><div class="record-lbl">Wins</div></div><div><div class="record-val">'+totalD+'</div><div class="record-lbl">Draws</div></div><div><div class="record-val">'+totalL+'</div><div class="record-lbl">Losses</div></div><div><div class="record-val">'+winPct+'</div><div class="record-lbl">Win %</div></div><div><div class="record-val">'+titles+'</div><div class="record-lbl">Titles</div></div></div>'))

  // Championships
  const champSeasons = HISTORY.seasons.filter(s=>s.champion===team.name)
  const champsHtml = champSeasons.length>0?champSeasons.map(s=>'<span class="champ-badge">\u{1F3C6} S'+s.number+'</span>').join(''):'<span style="color:var(--text2);font-size:13px">No championships</span>'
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
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / All-Time Leaderboards</div><div class="page-title">\u{1F451} All-Time Leaderboards</div><div class="page-sub">Career records across all '+CONFIG.league.shortName+' seasons</div>'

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
      if (cs.played > 0) c.seasons++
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
  tabs.innerHTML = '<button class="hof-tab active" data-tab="goals">\u26BD Top Scorers</button><button class="hof-tab" data-tab="assists">\u{1F3AF} Assists</button><button class="hof-tab" data-tab="apps">\u{1F4C5} Appearances</button><button class="hof-tab" data-tab="rating">\u2B50 Avg Rating</button><button class="hof-tab" data-tab="saves">\u{1F9E4} Saves</button><button class="hof-tab" data-tab="coaches">\u{1F4CB} Coaches</button>'
  container.appendChild(tabs)
  const content = h('div','hof-content')
  container.appendChild(content)

  function pLink(name) { return 'onclick="go(\u0027statistics/players/'+encodeURIComponent(name)+'\u0027)" style="cursor:pointer;color:var(--white)"' }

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
      sorted.forEach((c,i) => { html += '<tr><td>'+(i+1)+'</td><td style="color:var(--white)">'+c.name+'</td><td>'+c.team+'</td><td>'+c.style+'</td><td>'+c.seasons+'</td><td>'+c.won+'</td><td>'+c.drawn+'</td><td>'+c.lost+'</td><td>'+c.points+'</td><td style="font-weight:700;color:var(--white)">'+c.successPct.toFixed(1)+'%</td><td>'+(c.titles>0?'\u{1F3C6}'.repeat(c.titles):'-')+'</td></tr>' })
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
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / Teams</div><div class="page-title">Teams</div><div class="page-sub">'+LEAGUE.teams.length+' '+CONFIG.league.shortName+' teams</div>'
  const grid = h('div','grid grid-3')
  for (const t of LEAGUE.teams) {
    const c1=teamColor(t),c2=teamColor2(t)
    const card = h('div','team-card')
    // Count titles
    const titles = HISTORY.seasons.filter(s=>s.champion===t.name).length
    const miniTrophies = titles > 0 ? ' <span class="team-card-trophies">'+'\u{1F3C6}'.repeat(Math.min(titles,5))+(titles>5?' +'+( titles-5):'')+'</span>' : ''
    card.innerHTML = '<div class="team-card-header" style="background:linear-gradient(135deg,'+c1+'cc,'+c2+'cc)">'+teamCrest(t,56)+'<div><div class="team-card-name">'+t.name+miniTrophies+'</div><div class="team-card-rating">Rating: '+t.rating+(titles?' \u2022 '+titles+' title'+(titles>1?'s':''):'')+'</div>'+(t.stadium?'<div class="team-card-stadium">\u{1F3DF} '+t.stadium+'</div>':'')+'</div></div><div class="team-card-body" style="background:linear-gradient(135deg,'+c1+'15,'+c2+'10)"><div class="team-mini-stat"><div class="tv">'+t.players.length+'</div><div class="tl">Players</div></div><div class="team-mini-stat"><div class="tv">'+(t.coach?t.coach.name:'-')+'</div><div class="tl">Coach</div></div></div>'
    const kits = h('div', 'team-card-kits')
    for (const variant of KITS.VARIANTS) {
      const preview = h('div', '', teamJersey(t, 70, variant))
      const label = h('span'); label.textContent = KITS.getKit(t, variant).label
      preview.appendChild(label); kits.appendChild(preview)
    }
    card.querySelector('.team-card-header').after(kits)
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
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027statistics\u0027)">Statistics</span> / <span onclick="go(\u0027statistics/teams\u0027)">Teams</span> / '+name+'</div>'

  // Team header
  const header = h('div','profile-header')
  header.style.background = 'linear-gradient(135deg,'+c1+'25,'+c2+'20)'
  const titles = HISTORY.seasons.filter(s=>s.champion===name).length
  const captain = team.players.find(p => p.captain)
  const teamTrophyIcons = titles > 0 ? '<div class="profile-trophies">'+'\u{1F3C6}'.repeat(titles)+'</div>' : ''
  const stadiumHtml = '<div class="profile-stadium" style="cursor:pointer" onclick="editStadium(\u0027'+name.replace(/'/g,"\\'")+'\u0027, this)" title="Click to rename">\u{1F3DF} '+(team.stadium||'No stadium')+'<span class="stadium-edit-icon"> \u270E</span></div>'
  header.innerHTML = '<div style="flex-shrink:0;display:flex;gap:12px;align-items:center">'+teamCrest(team,72)+teamJersey(team,64)+'</div><div class="profile-info"><div class="profile-name" style="color:#fff">'+name+'</div><div class="profile-team">'+(team.coach?'Coach: '+team.coach.name+' ('+team.coach.style+')':'No coach')+'</div>'+stadiumHtml+teamTrophyIcons+'<div class="profile-meta"><div>Rating: <b>'+team.rating+'</b></div><div>Titles: <b>'+titles+'</b></div><div>Captain: <b>'+(captain?captain.name:'-')+'</b></div></div></div><div class="rating-circle '+rCls(team.rating)+'">'+team.rating+'</div>'
  main.appendChild(header)

  renderKitCollection(main, team);
  renderRosterControls(main,team);

  // Roster
  let rosterRows = ''
  team.players.forEach((p,i) => {
    const starter = p.starter?'':'<span style="color:var(--text2);font-size:11px"> (sub)</span>'
    const capBadge = p.captain ? '<span style="display:inline-block;background:var(--gold);color:#000;font-size:9px;font-weight:800;padding:1px 4px;border-radius:3px;margin-left:4px;vertical-align:middle">C</span>' : ''
    const intlBadge = p.international ? '<span class="intl-badge">\u2605</span>' : ''
    rosterRows += '<tr><td style="cursor:pointer;color:var(--white)" onclick="go(\u0027statistics/players/'+encodeURIComponent(p.id || p.name)+'\u0027)">'+p.name+capBadge+intlBadge+starter+'</td><td>'+p.position+'</td><td>'+p.rating+'</td><td>'+(p.age||'-')+'</td><td>'+p.height+'cm</td></tr>'
  })
  main.appendChild(h('div','section','<div class="section-title">Roster</div><table class="stats"><thead><tr><th>Name</th><th>Pos</th><th>Rtg</th><th>Age</th><th>Height</th></tr></thead><tbody>'+rosterRows+'</tbody></table>'))

  // Season history
  let histRows = ''
  for (const s of HISTORY.seasons) {
    const st = s.standings.find(x=>x.team===name)
    if (!st || st.played===0) continue
    const rank = s.standings.indexOf(st)+1
    const isChamp = s.champion===name
    histRows += '<tr><td>S'+s.number+'</td><td>'+st.played+'</td><td>'+st.won+'</td><td>'+st.drawn+'</td><td>'+st.lost+'</td><td>'+st.gf+'</td><td>'+st.ga+'</td><td style="font-weight:700">'+st.points+'</td><td>#'+rank+(isChamp?' \u{1F3C6}':'')+'</td></tr>'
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
    if (!seasonPlayed(s) && s.number !== HISTORY.currentSeason) continue
    const team = s.champion ? teamByName(s.champion) : null
    const c1 = team ? teamColor(team) : '#444'
    const card = h('div','season-card')
    card.innerHTML = '<div class="season-card-header" style="background:linear-gradient(135deg,'+c1+'20,#0b122020);min-height:80px">'+(s.champion?'<div class="season-decal" style="opacity:.08">'+championDecal(s.champion)+'</div>':'')+'<div class="season-num" style="font-size:24px">S'+s.number+'</div><div class="season-champ" style="font-size:12px">'+seasonLabel(s)+'</div></div>'
    card.onclick = () => go('results/'+s.number)
    grid.appendChild(card)
  }
  main.appendChild(grid)
}

function renderSeasonResults(main, num) {
  const s = seasonByNum(num)
  if (!s) { main.innerHTML='<div class="empty-state">Season not found</div>'; return }
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027results\u0027)">Results</span> / Season '+num+'</div>'

  if (s.champion) {
    const banner = h('div','champion-banner')
    banner.innerHTML = '<div class="champion-trophy">\u{1F3C6}</div><div><div class="champion-title">Season '+num+' Champion</div><div class="champion-team-name">'+s.champion+'</div>'+(s.guyKilneTrophy?'<div class="champion-captain">'+CONFIG.trophy.name+': '+s.guyKilneTrophy.captain+'</div>':'')+'</div>'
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
    html += '<div class="bracket-series"><div class="bracket-teams">#'+qf.seedNums[0]+' '+qf.higherSeed+' vs #'+qf.seedNums[1]+' '+qf.lowerSeed+' \u2014 <span class="bracket-winner">'+qf.winner+' wins '+qf.seriesScore+'</span></div><div class="bracket-games">'
    qf.games.forEach((g,i) => { html += 'G'+(i+1)+': '+g.home+' '+g.score[0]+'-'+g.score[1]+' '+g.away+ot(g)+'&nbsp;&nbsp;' })
    html += '</div></div>'
  }
  html += '</div>'

  // SF
  html += '<div class="section"><div class="section-title">Semifinals (Neutral Site)</div>'
  for (const sf of po.semiFinals) {
    html += '<div class="bracket-series" style="border-left-color:var(--orange)"><div class="bracket-teams">'+sf.team1+' vs '+sf.team2+' \u2014 <span class="bracket-winner">'+sf.winner+' wins</span></div><div class="bracket-games">'+sf.team1+' '+sf.score[0]+'-'+sf.score[1]+' '+sf.team2+ot(sf)+'</div></div>'
  }
  html += '</div>'

  // Final
  const f = po.final
  html += '<div class="section"><div class="section-title">Final (Neutral Site)</div><div class="bracket-series" style="border-left-color:var(--gold);border-left-width:4px"><div class="bracket-teams" style="font-size:18px">'+f.team1+' vs '+f.team2+'</div><div style="font-size:24px;font-weight:800;color:var(--white);margin:8px 0">'+f.score[0]+' - '+f.score[1]+ot(f)+'</div><div class="bracket-winner" style="font-size:16px">\u{1F3C6} '+f.winner+'</div>'+(f.captain?'<div style="font-size:13px;color:var(--text2);margin-top:4px">Captain '+f.captain+' lifts the '+CONFIG.trophy.name+'</div>':'')+'</div></div>'

  el.innerHTML = html
}

// -------------------------------------------------------------------------
// CURRENT SEASON
// -------------------------------------------------------------------------
