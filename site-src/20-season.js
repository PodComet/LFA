let scheduleCache = null

async function fetchSchedule(force) {
  if (scheduleCache && !force) return scheduleCache
  scheduleCache = await api('/api/schedule')
  return scheduleCache
}

function starsHTML(grade) {
  let s = ''
  for (let i = 1; i <= 5; i++) {
    if (grade >= i) s += '<span class="star">\u2605</span>'
    else if (grade >= i - 0.5) s += '<span class="star">\u00BD</span>'
    else s += '<span class="star empty">\u2605</span>'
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
  const mdNum = (isStats || isEndOfSeason || isCoaches || isPlayoffs) ? 0 : (part0 === 'overview' ? 0 : part0 !== '' ? parseInt(part0, 10) : (schedule.matchdays.find(md => md.matches.some(m => m.status !== 'completed'))?.number || schedule.matchdays.at(-1).number))

  main.innerHTML = ''
  main.appendChild(h('div','page-title','Season ' + schedule.season + ' \u2014 Current Season'))

  seasonProgress(main,schedule);
  // Matchday nav buttons
  const nav = h('div','matchday-nav')
  for (const md of schedule.matchdays) {
    const completed = md.matches.every(m => m.status === 'completed')
    const partial = !completed && md.matches.some(m => m.status === 'completed')
    const cls = 'md-btn' + (md.number === mdNum && !isStats ? ' active' : '') + (completed ? ' completed' : '') + (partial ? ' partial' : '')
    const btn = h('button', cls, '' + md.number)
    btn.title = 'Matchday ' + md.number + (completed ? ' (completed)' : partial ? ' (in progress)' : '')
    btn.onclick = () => go('season/' + md.number)
    nav.appendChild(btn)
  }
  // Playoffs button (show after all regular season matches are played)
  const allRegPlayed = schedule.matchdays.every(md => md.matches.every(m => m.status === 'completed'))
  if (allRegPlayed) {
    const poBtn = h('div', 'md-btn po-btn' + (isPlayoffs ? ' active' : ''), '\u{26BD}')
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
  const statsBtn = h('div', 'md-btn stats-btn' + (isStats ? ' active' : ''), '\u{1F4CA}')
  statsBtn.title = 'Season Statistics'
  statsBtn.style.width = 'auto'
  statsBtn.style.padding = '0 12px'
  statsBtn.style.fontSize = '16px'
  statsBtn.onclick = () => go('season/stats')
  nav.appendChild(statsBtn)

  // Coaches button
  const coachBtn = h('div', 'md-btn coach-btn' + (isCoaches ? ' active' : ''), '\u{1F4CB}')
  coachBtn.title = 'Coach Management'
  coachBtn.style.width = 'auto'
  coachBtn.style.padding = '0 12px'
  coachBtn.style.fontSize = '16px'
  coachBtn.onclick = () => go('season/coaches')
  nav.appendChild(coachBtn)

  // End of Season button (only show if all regular season matches are played)
  const allPlayed = schedule.matchdays.every(md => md.matches.every(m => m.status === 'completed'))
  if (allPlayed) {
    const eosBtn = h('div', 'md-btn eos-btn' + (isEndOfSeason ? ' active' : ''), '\u{1F3C6}')
    eosBtn.title = 'End of Season'
    eosBtn.style.width = 'auto'
    eosBtn.style.padding = '0 12px'
    eosBtn.style.fontSize = '16px'
    eosBtn.onclick = () => go('season/endofseason')
    nav.appendChild(eosBtn)
  }
  const overview = h('button', 'md-btn', 'Table'); overview.onclick = () => go('season/overview'); overview.style.width = 'auto'; nav.appendChild(overview)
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

  if (isReport) {
    let data = (window._lastReport && window._lastReport.matchday === mdNum && window._lastReport.season === schedule.season) ? window._lastReport : null
    if (!data) { const r = await fetch('/api/report/' + mdNum); if (r.ok) data = await r.json() }
    if (data) {
      window._lastReport = data
      renderMatchdayReport(main, data, mdNum)
      return
    }
    // no stored report yet: fall through to the matchday page with the Generate buttons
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
  sub.textContent = 'Matchday ' + mdNum + ' \u2014 ' + done + '/' + md.matches.length + ' matches played'
  main.appendChild(sub)

  const methodLabel = h('label', 'simulation-choice'); methodLabel.textContent = 'Match simulation ';
  const methodSelect = document.createElement('select'); methodSelect.id = 'simulation-method';
  for (const [value, label] of [['engine', 'Physics + replays'], ['model', 'Instant model']]) { const option = document.createElement('option'); option.value = value; option.textContent = label; methodSelect.appendChild(option); }
  methodSelect.value = localStorage.getItem('lfa-simulation-method') || CONFIG.simulation?.method || 'engine';
  methodSelect.onchange = () => localStorage.setItem('lfa-simulation-method', methodSelect.value);
  methodLabel.appendChild(methodSelect); main.appendChild(methodLabel);
  renderMatchdayExtras(main,mdNum);
  // Simulate All button
  if (done < md.matches.length) {
    const simAll = h('button','mc-btn simulate','Simulate All Remaining')
    simAll.style.marginBottom = '16px'
    simAll.onclick = async () => {
      simAll.disabled = true
      simAll.textContent = 'Simulating...'
      try {
        for (let i = 0; i < md.matches.length; i++) {
          if (md.matches[i].status !== 'completed') {
            simAll.textContent = 'Simulating ' + (i + 1) + '/' + md.matches.length + '…';
            await simulateMatch(mdNum, i, true)
          }
        }
      } catch (e) { /* api() toasted; fall through and re-render what did complete */ }
      scheduleCache = null
      go('season/' + mdNum)
    }
    main.appendChild(simAll)
  }

  if (done === md.matches.length) {
    const next = h('button', 'mc-btn', mdNum < schedule.matchdays.length ? 'Next: Matchday ' + (mdNum + 1) + ' →' : 'Continue to playoffs →');
    next.onclick = () => go(mdNum < schedule.matchdays.length ? 'season/' + (mdNum + 1) : 'season/playoffs'); main.appendChild(next);
  }
  // A partial edition can be generated after the first completed fixture.
  if (done > 0) {
    const reportRow = h('div','','')
    reportRow.style.cssText = 'display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap'

    function makeReportBtn(label, engine, gradient) {
      const btn = h('button','mc-btn report-btn', label)
      btn.style.cssText = 'background:'+gradient+';border:none;color:white;padding:10px 20px;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;flex:1;min-width:180px'
      btn.onclick = async () => {
        reportRow.querySelectorAll('button').forEach(function(b){b.disabled=true;b.style.opacity='0.5'})
        btn.textContent = engine === 'ai' ? '\u{1F916} Generating with Claude...' : '\u{1F4DD} Generating report...'
        btn.style.opacity = '0.7'
        try {
          const data = await api('/api/generate-report/' + mdNum, { engine: engine, force: false })
          window._lastReport = data
          go('season/' + mdNum + '/report')
        } catch (e) {
          btn.textContent = label; reportRow.querySelectorAll('button').forEach(function(b){b.disabled=false;b.style.opacity='1'})
        }
      }
      return btn
    }

    reportRow.appendChild(makeReportBtn('\u{1F4F0} Local Report', 'local', 'linear-gradient(135deg,#4f46e5,#3730a3)'))
    reportRow.appendChild(makeReportBtn('\u{1F916} AI Report (Claude)', 'ai', 'linear-gradient(135deg,#7c3aed,#c026d3)'))
    main.appendChild(reportRow)
  }

  // Match cards
  for (let i = 0; i < md.matches.length; i++) {
    const match = md.matches[i]
    main.appendChild(buildMatchCard(match, mdNum, i))
  }
}

function renderMatchdayReport(main,data,mdNum) { renderEditorialReport(main,data,mdNum) }

function renderSeasonOverview(main, schedule) {
  const sub = h('div','page-sub')
  const totalMatches = schedule.matchdays.reduce((s, md) => s + md.matches.length, 0)
  const played = schedule.matchdays.reduce((s, md) => s + md.matches.filter(m => m.status === 'completed').length, 0)
  sub.textContent = played + '/' + totalMatches + ' matches played \u2022 Click a matchday to view'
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
    html += '<tr><td>' + (i + 1) + '</td><td style="cursor:pointer;color:var(--white)" onclick="go(\u0027statistics/teams/' + encodeURIComponent(r.team) + '\u0027)"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + c + ';margin-right:8px"></span>' + r.team + '</td><td style="color:var(--text2);font-size:12px">' + ovr + '</td><td>' + r.p + '</td><td>' + r.w + '</td><td>' + r.d + '</td><td>' + r.l + '</td><td>' + r.gf + '</td><td>' + r.ga + '</td><td>' + (r.gf - r.ga) + '</td><td style="font-weight:700">' + r.pts + '</td></tr>'
  })
  html += '</tbody></table></div>'
  main.appendChild(h('div', '', html))
}

async function renderPlayoffs(main, schedule) {
  const po = schedule.playoffs

  // If playoffs haven't started yet, show init button
  if (!po) {
    const panel = h('div','section')
    panel.innerHTML = '<div class="section-title">Playoffs</div><p style="color:var(--text);margin-bottom:16px">The regular season is complete. The largest power of two up to 8 teams qualifies.</p><p style="color:var(--text2);font-size:13px;margin-bottom:20px">Format: Quarterfinals for 8 qualifiers (Best of 3) \u2192 Semifinals (Single game) \u2192 Final (Single game)</p>'
    const initBtn = h('button','mc-btn','\u{1F3C6} Initialize Playoffs')
    initBtn.style.cssText = 'background:linear-gradient(135deg,#f59e0b,#d97706);border:none;color:white;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit'
    initBtn.onclick = async () => {
      initBtn.disabled = true; initBtn.textContent = 'Setting up bracket...'
      try { await api('/api/init-playoffs', {}); scheduleCache = null; go('season/playoffs') }
      catch (e) { initBtn.disabled = false; initBtn.textContent = '\u{1F3C6} Initialize Playoffs' }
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
    qfHtml += '<div class="bracket-series"><div class="bracket-teams"><span style="color:' + c1 + '">#' + qf.seedNums[0] + ' ' + qf.higherSeed + '</span> vs <span style="color:' + c2 + '">#' + qf.seedNums[1] + ' ' + qf.lowerSeed + '</span> \u2014 ' + statusText + '</div>'
    if (qf.games.length > 0) {
      qfHtml += '<div class="bracket-games">'
      qf.games.forEach((g, gi) => {
        const hw = g.winner === g.home, aw = g.winner === g.away
        qfHtml += '<span style="margin-right:16px">G' + (gi + 1) + ': ' + (hw ? '<b>' : '') + g.home + ' ' + g.score[0] + (hw ? '</b>' : '') + '-' + (aw ? '<b>' : '') + g.score[1] + ' ' + g.away + (aw ? '</b>' : '') + ot(g) + '</span>'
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
    const simBtn = h('button','mc-btn','\u26BD Simulate Next Game: #' + qf.seedNums[0] + ' ' + qf.higherSeed + ' vs #' + qf.seedNums[1] + ' ' + qf.lowerSeed)
    simBtn.style.cssText = 'margin-bottom:8px;background:var(--card);border:1px solid var(--border);color:var(--white);padding:8px 16px;border-radius:8px;font-size:13px;cursor:pointer;font-family:inherit;display:block'
    simBtn.onclick = async () => {
      simBtn.disabled = true; simBtn.textContent = 'Simulating...'
      try { await api('/api/simulate-playoff/qf/' + qi, {}); scheduleCache = null; go('season/playoffs') }
      catch (e) { simBtn.disabled = false }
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
      sfHtml += '<div class="bracket-series" style="border-left-color:var(--orange)"><div class="bracket-teams"><span style="color:' + c1 + '">' + sf.team1 + '</span> vs <span style="color:' + c2 + '">' + sf.team2 + '</span> \u2014 ' + statusText + '</div>'
      if (sf.score) sfHtml += '<div class="bracket-games">' + sf.team1 + ' ' + sf.score[0] + '-' + sf.score[1] + ' ' + sf.team2 + ot(sf) + '</div>'
      sfHtml += '</div>'
    })
    sfSection.innerHTML = sfHtml
    main.appendChild(sfSection)

    // Simulate SF buttons
    po.semiFinals.forEach((sf, si) => {
      if (sf.winner || !sf.team1 || !sf.team2) return
      const simBtn = h('button','mc-btn','\u26BD Simulate: ' + sf.team1 + ' vs ' + sf.team2)
      simBtn.style.cssText = 'margin-bottom:8px;background:var(--card);border:1px solid var(--orange);color:var(--orange);padding:8px 16px;border-radius:8px;font-size:13px;cursor:pointer;font-family:inherit;display:block'
      simBtn.onclick = async () => {
        simBtn.disabled = true; simBtn.textContent = 'Simulating...'
        try { await api('/api/simulate-playoff/sf/' + si, {}); scheduleCache = null; go('season/playoffs') }
        catch (e) { simBtn.disabled = false }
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
      let fHtml = '<div class="section-title" style="font-size:18px">\u{1F3C6} ' + CONFIG.trophy.name + ' Final</div>'
      fHtml += '<div class="bracket-series" style="border-left-color:var(--gold);border-left-width:4px;padding:20px"><div class="bracket-teams" style="font-size:18px"><span style="color:' + c1 + '">' + f.team1 + '</span> vs <span style="color:' + c2 + '">' + f.team2 + '</span></div>'
      if (f.score) {
        fHtml += '<div style="font-size:28px;font-weight:800;color:var(--white);margin:12px 0">' + f.score[0] + ' - ' + f.score[1] + ot(f) + '</div>'
        fHtml += '<div style="font-size:18px;color:var(--gold);font-weight:700">\u{1F3C6} ' + f.winner + '</div>'
        if (f.captain) fHtml += '<div style="font-size:13px;color:var(--text2);margin-top:6px">Captain ' + f.captain + ' lifts the ' + CONFIG.trophy.name + '</div>'
      } else {
        fHtml += '<div style="color:var(--orange);margin-top:8px">\u23F3 Awaiting kickoff</div>'
      }
      fHtml += '</div>'
      fSection.innerHTML = fHtml
      main.appendChild(fSection)

      // Simulate Final button
      if (!f.winner) {
        const simBtn = h('button','mc-btn','\u{1F3C6} Simulate the Final: ' + f.team1 + ' vs ' + f.team2)
        simBtn.style.cssText = 'margin-top:8px;background:linear-gradient(135deg,#f59e0b,#d97706);border:none;color:white;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit'
        simBtn.onclick = async () => {
          simBtn.disabled = true; simBtn.textContent = 'Simulating the final...'
          try { await api('/api/simulate-playoff/final/0', {}); scheduleCache = null; go('season/playoffs') }
          catch (e) { simBtn.disabled = false }
        }
        main.appendChild(simBtn)
      }

      // Calculate Awards button (after final is done)
      if (f.winner && !schedule.awards) {
        const awardsBtn = h('button','mc-btn','\u{1F3C5} Calculate Season Awards')
        awardsBtn.style.cssText = 'margin-top:16px;background:linear-gradient(135deg,#8b5cf6,#6366f1);border:none;color:white;padding:12px 24px;border-radius:8px;font-size:15px;font-weight:700;cursor:pointer;font-family:inherit;display:block'
        awardsBtn.onclick = async () => {
          awardsBtn.disabled = true; awardsBtn.textContent = 'Calculating...'
          try { await api('/api/calculate-awards', {}); scheduleCache = null; go('season/playoffs') }
          catch (e) { awardsBtn.disabled = false }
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
          if (val.position) detail += ' \u2022 ' + val.position
          if (val.grade) detail += ' \u2022 Grade: ' + val.grade
          if (val.age) detail += ' \u2022 Age ' + val.age
          if (val.saves) detail += ' \u2022 ' + val.saves + ' saves'
          if (val.goals !== undefined && key !== 'assistKing' && key !== 'coachOfYear') detail += ' \u2022 ' + val.goals + ' goals'
          if (val.assists !== undefined && key !== 'fichichi' && key !== 'coachOfYear') detail += ' \u2022 ' + val.assists + ' assists'
          if (val.perMatch) detail += ' (' + val.perMatch + '/match)'
          if (val.style) detail += ' \u2022 ' + val.style
          if (val.rating) detail += ' \u2022 Rtg ' + val.rating
          aHtml += '<div class="award-row" style="border-left:3px solid ' + (AWARD_COLORS[key] || '#555') + '"><div class="award-icon">' + (AWARD_ICONS[key] || '') + '</div><div><div class="award-label">' + (AWARD_NAMES[key] || key) + '</div><div class="award-name">' + (val.name || '') + '</div><div class="award-detail">' + detail + '</div></div></div>'
        }
        awardsSection.innerHTML = aHtml
        main.appendChild(awardsSection)
        renderRetrospective(main,schedule.season)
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
    thtml += '<tr><td>' + (i + 1) + '</td><td style="cursor:pointer;color:var(--white)" onclick="go(\u0027statistics/teams/' + encodeURIComponent(r.team) + '\u0027)"><span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:' + c + ';margin-right:8px"></span>' + r.team + '</td><td style="color:var(--text2);font-size:12px">' + ovr + '</td><td>' + r.p + '</td><td>' + r.w + '</td><td>' + r.d + '</td><td>' + r.l + '</td><td>' + r.gf + '</td><td>' + r.ga + '</td><td>' + (r.gf - r.ga) + '</td><td style="font-weight:700">' + r.pts + '</td></tr>'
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
      html += '<div class="leader-row"><div class="leader-rank' + (i < 3 ? ' top' : '') + '">' + (i + 1) + '</div><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:' + c + '"></span><div class="leader-name">' + p.name + ' <span class="leader-team">' + p.position + ' \u2022 ' + p.team + '</span></div><div class="leader-value">' + val + '</div></div>'
    })
    card.innerHTML = html
    return card
  }

  // Goals
  grid.appendChild(leaderBoard('Top Scorers', '\u26BD', all, p => p.goals, p => p.goals + (p.matches > 0 ? ' <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.matches + ' mp)</span>' : '')))

  // Assists
  grid.appendChild(leaderBoard('Assist Leaders', '\u{1F91D}', all, p => p.assists, p => p.assists + (p.matches > 0 ? ' <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.matches + ' mp)</span>' : '')))

  // Saves (GKs)
  const gks = all.filter(p => p.position === 'GK')
  grid.appendChild(leaderBoard('Save Leaders', '\u{1F9E4}', gks, p => p.saves, p => p.saves + (p.matches > 0 ? ' <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.matches + ' mp)</span>' : ''), 10))

  // Pass accuracy (min 1 match)
  grid.appendChild(leaderBoard('Pass Accuracy', '\u{1F3AF}', all.filter(p => p.passTotal >= 15), p => p.passTotal > 0 ? p.passOn / p.passTotal : 0, p => {
    const pct = p.passTotal > 0 ? Math.round(p.passOn / p.passTotal * 100) : 0
    return pct + '% <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.passOn + '/' + p.passTotal + ')</span>'
  }))

  // Tackle accuracy (min 1 match, non-GK)
  grid.appendChild(leaderBoard('Tackle Accuracy', '\u{1F6E1}', all.filter(p => p.tackleTotal >= 5 && p.position !== 'GK'), p => p.tackleTotal > 0 ? p.tackleOn / p.tackleTotal : 0, p => {
    const pct = p.tackleTotal > 0 ? Math.round(p.tackleOn / p.tackleTotal * 100) : 0
    return pct + '% <span style="font-size:11px;color:var(--text2);font-weight:400">(' + p.tackleOn + '/' + p.tackleTotal + ')</span>'
  }))

  // Star rating (avg)
  grid.appendChild(leaderBoard('Star Rating', '\u2B50', all.filter(p => p.matches > 0), p => p.gradeSum / p.matches, p => {
    const avg = (p.gradeSum / p.matches)
    return starsHTML(Math.round(avg * 2) / 2) + ' <span style="font-size:11px;color:var(--text2);font-weight:400">' + avg.toFixed(2) + '</span>'
  }))

  main.appendChild(grid)
}

// -------------------------------------------------------------------------
// COACH MANAGEMENT
// -------------------------------------------------------------------------
const STYLES = {
  'attacking':      { label: 'Attacking', icon: '\u2694', desc: 'All-out offense. Boosts striker output, slight defensive vulnerability.', boosts: ['Offense +', 'Defense -'] },
  'defensive':      { label: 'Defensive', icon: '\u{1F6E1}', desc: 'Solid backline. Reduces goals conceded, limits attacking output.', boosts: ['Defense +', 'Offense -'] },
  'balanced':       { label: 'Balanced', icon: '\u2696', desc: 'Steady approach. Small improvements across the board.', boosts: ['Offense +', 'Defense +'] },
  'possession':     { label: 'Possession', icon: '\u{1F504}', desc: 'Control the ball. Good offensive and defensive stability through possession.', boosts: ['Offense +', 'Defense +'] },
  'counter-attack': { label: 'Counter-Attack', icon: '\u26A1', desc: 'Fast transitions. Strong offensive punch with modest defensive cover.', boosts: ['Offense ++', 'Defense +'] }
}

async function renderCoachManagement(main) {
  main.appendChild(h('div','page-sub','Set each coach\u0027s tactical philosophy. Style affects match simulation based on the coach\u0027s skill level.'))

  // Fetch fresh league data
  const res = await fetch('/api/league')
  const league = await res.json()

  for (const team of league.teams) {
    const coach = team.coach
    const tc = teamColor(team)
    const card = h('div','coach-card')

    const header = h('div','coach-card-header')
    header.innerHTML = personAv(coach,'coach',tc) +
      '<div class="coach-info"><div style="font-size:16px;font-weight:700;color:var(--white)">' + coach.name + '</div>' +
      '<div style="font-size:13px;color:var(--text2)">' + team.name + ' \u2022 Rating: <span style="color:var(--white);font-weight:600">' + coach.rating + '</span></div></div>'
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
          toast('Error: ' + e.message)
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

  if(!schedule.awards){main.appendChild(textElement('p','empty-state','Finish the playoffs and calculate awards before development.'));return;}
  main.appendChild(h('div','page-sub','End of season player development \u2014 skills evolve based on age and potential'))

  // Check if development has already been applied this session
  if (developmentResults) renderDevelopmentResults(main, developmentResults)

  const panel = h('div','section')
  panel.style.textAlign = 'center'
  panel.innerHTML = '<div class="section-title">Player Development</div><p style="color:var(--text);margin-bottom:16px">Apply end-of-season skill development. Each player\u0027s skills will evolve based on their age curve and potential. Young players grow, veterans may decline.</p><p style="color:var(--text2);font-size:13px;margin-bottom:20px">Players age one year. A restore point is saved before development.</p>'

  const btn = h('button','mc-btn simulate','Apply Development')
  btn.style.fontSize = '16px'
  btn.style.padding = '12px 32px'
  btn.onclick = async () => {
    btn.disabled = true
    btn.textContent = 'Processing...'
    try {
      developmentResults = await api('/api/develop-season', {}); scheduleCache=null;
      go('season/endofseason')
    } catch (e) {
      // api() toasted the message; let the user retry
      btn.disabled = false
      btn.textContent = 'Apply Development'
    }
  }
  panel.appendChild(btn)
  if(!schedule.lifecycle?.developed)main.appendChild(panel)

  // Start New Season button
  const newSeasonPanel = h('div','section')
  newSeasonPanel.style.textAlign = 'center'
  newSeasonPanel.style.marginTop = '24px'
  newSeasonPanel.innerHTML = '<div class="section-title">Start Next Season</div><p style="color:var(--text);margin-bottom:16px">Create Season ' + (HISTORY.currentSeason + 1) + ' using the current rosters. You can edit teams, players, and coaches before generating the schedule.</p>'
  const newBtn = h('button','se-btn success','Start Season ' + (HISTORY.currentSeason + 1))
  newBtn.disabled = schedule.lifecycle?.phase !== 'ready'
  newBtn.style.fontSize = '16px'
  newBtn.style.padding = '12px 32px'
  newBtn.onclick = () => {
    const overlay = showNewSeasonModal(async (teams, newTeams) => {
      try {
        const resp = await fetch('/api/start-new-season', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ teams, newTeams }) })
        const data = await resp.json()
        if (data.success) { overlay.remove(); go('edit-season/' + data.season); setTimeout(() => window.location.reload(), 200) }
        else { toast('Error: ' + (data.error || 'Unknown')); overlay.remove() }
      } catch(e) { toast('Error: ' + e.message); overlay.remove() }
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
  main.appendChild(h('div','section-title','\u{1F4C8} Biggest Improvers'))
  const impGrid = h('div','grid grid-2')
  impGrid.style.marginBottom = '24px'
  for (const r of data.improvers.filter(x => x.ratingDelta > 0)) {
    impGrid.appendChild(devCard(r))
  }
  main.appendChild(impGrid)

  // Top decliners
  main.appendChild(h('div','section-title','\u{1F4C9} Biggest Decliners'))
  const decGrid = h('div','grid grid-2')
  decGrid.style.marginBottom = '24px'
  for (const r of data.decliners.filter(x => x.ratingDelta < 0)) {
    decGrid.appendChild(devCard(r))
  }
  main.appendChild(decGrid)

  // Full team-by-team breakdown
  main.appendChild(h('div','section-title','\u{1F4CB} All Players'))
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
      html += '<tr><td style="color:var(--white)">' + r.name + '</td><td>' + r.position + '</td><td>' + r.age + '\u2192' + (r.age + 1) + '</td><td><div class="pot-bar"><div class="pot-fill" style="width:' + potPct + '%;background:' + potColor + '"></div></div></td><td>' + r.oldRating + '</td><td style="font-weight:700">' + r.newRating + '</td><td style="' + cls + ';font-weight:700">' + (r.ratingDelta >= 0 ? '+' : '') + r.ratingDelta + '</td></tr>'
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
    personAv(r,'player',c) +
    '<div style="flex:1"><div class="dev-name">' + r.name + '</div><div class="dev-meta">' + r.position + ' \u2022 ' + r.team + ' \u2022 Age ' + r.age + '\u2192' + (r.age + 1) + '</div>' +
    (skillsHTML ? '<div class="dev-skills">' + skillsHTML + '</div>' : '') +
    '</div>'
  return card
}

function buildMatchCard(match, mdNum, idx) {
  const card = h('div', 'match-card' + (match.status === 'completed' ? ' completed' : ''))
  card.id = 'match-' + mdNum + '-' + idx
  const homeTeam = teamByName(match.home)
  const awayTeam = teamByName(match.away)
  const hc = teamColor(homeTeam), ac = teamColor(awayTeam)

  let headerHTML = '<div class="mc-team">' + miniAv(match.home, hc) + '<div class="mc-team-name">' + match.home + '</div></div>'

  if (match.status === 'completed') {
    headerHTML += '<div class="mc-score"><div class="mc-score-value">' + match.score[0] + ' - ' + match.score[1] + '</div><div class="mc-score-label">' + (match.method === 'engine' ? 'Physics engine' : match.method === 'model' ? 'Instant model' : 'Manual') + ' <button class="mse-edit-btn" onclick="event.stopPropagation();openMatchStatsEditor(' + mdNum + ',' + idx + ')">Edit Stats</button></div></div>'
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

  if (match.status === 'completed') {
    const note = h('div', 'match-meta'); note.textContent = (match.overtime ? 'Overtime · ' : match.clockEnded ? 'Clock ended · ' : match.extended ? 'Extended play · ' : '') + (match.potm ? 'Player of the match: ' + match.potm.name + ' · ' : '') + (match.statsSource || ''); card.appendChild(note);
    if (match.fallbackReason) { const fallback = h('div', 'match-meta'); fallback.textContent = 'Model fallback: ' + match.fallbackReason; card.appendChild(fallback); }
    if (match.goalTraces?.length) card.appendChild(renderReplay(match, mdNum, idx));
  }
  // Goal events for completed matches
  if (match.status === 'completed' && match.goalEvents) {
    const ge = match.goalEvents
    const eventsEl = h('div', 'mc-goal-events')
    let evHTML = '<div class="mc-goals-col">'
    if (ge.home && ge.home.length > 0) {
      for (const ev of ge.home) {
        if (ev.missed) { evHTML += '<div class="mc-goal-ev missed">\u274C <span class="mc-pen-label">PEN</span> ' + ev.scorer + '</div>'; continue }
        evHTML += '<div class="mc-goal-ev">' + (ev.og ? 'OG ' : ev.penalty ? '<span class="mc-pen-label">PEN</span> ' : '\u26BD ') + ev.scorer + (ev.assister ? ' <span class="mc-assist">(' + ev.assister + ')</span>' : '') + '</div>'
      }
    }
    evHTML += '</div><div class="mc-goals-col away">'
    if (ge.away && ge.away.length > 0) {
      for (const ev of ge.away) {
        if (ev.missed) { evHTML += '<div class="mc-goal-ev missed">' + ev.scorer + ' <span class="mc-pen-label">PEN</span> \u274C</div>'; continue }
        evHTML += '<div class="mc-goal-ev">' + (ev.assister ? '<span class="mc-assist">(' + ev.assister + ')</span> ' : '') + ev.scorer + (ev.og ? 'OG ' : ev.penalty ? ' <span class="mc-pen-label">PEN</span>' : ' \u26BD') + '</div>'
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

  if(match.status==='completed')card.appendChild(renderMatchAnalysis(match));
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

const inFlightMatches = new Set();
async function simulateMatch(mdNum, idx, batch = false) {
  const key = mdNum + '-' + idx;
  if (inFlightMatches.has(key)) return;
  inFlightMatches.add(key);
  const pending = document.getElementById('pending-' + key), card = document.getElementById('match-' + key);
  const previous = pending?.innerHTML;
  if (pending) { pending.innerHTML = ''; const progress = h('div', 'loading'); progress.textContent = 'Playing match… physics may take up to a minute'; pending.appendChild(progress); }
  try {
    const method = document.getElementById('simulation-method')?.value || localStorage.getItem('lfa-simulation-method') || 'engine';
    const result = await api('/api/simulate/' + mdNum + '/' + idx, { method });
    if (scheduleCache) scheduleCache.matchdays.find(md => md.number === mdNum).matches[idx] = result.match;
    if (card?.isConnected) { const replacement = buildMatchCard(result.match, mdNum, idx); replacement.classList.add('match-reveal'); card.replaceWith(replacement); }
    window._lastReport = null;
    if (!batch && scheduleCache?.matchdays.find(md => md.number === mdNum).matches.every(m => m.status === 'completed')) {
      const next = h('button', 'mc-btn', 'Matchday complete — view report and continue →'); next.onclick = () => go('season/' + mdNum); document.getElementById('main').appendChild(next);
    }
    return result;
  } catch (error) { if (pending?.isConnected) pending.innerHTML = previous; if (batch) throw error; }
  finally { inFlightMatches.delete(key); }
}

function showScoreInput(mdNum, idx) {
  const pending = document.getElementById('pending-' + mdNum + '-' + idx)
  if (!pending) return
  pending.innerHTML = '<div class="score-input"><input type="number" id="sh-' + mdNum + '-' + idx + '" min="0" max="6" value="0"><span class="vs">-</span><input type="number" id="sa-' + mdNum + '-' + idx + '" min="0" max="6" value="0"></div><div style="display:flex;gap:8px;justify-content:center;margin-top:4px"><button class="score-submit" onclick="submitScore(' + mdNum + ',' + idx + ')">Save</button><button class="score-cancel" onclick="go(\u0027season/' + mdNum + '\u0027)">Cancel</button></div>'
}

async function submitScore(mdNum, idx) {
  const hVal = parseInt(document.getElementById('sh-' + mdNum + '-' + idx).value, 10) || 0
  const aVal = parseInt(document.getElementById('sa-' + mdNum + '-' + idx).value, 10) || 0
  try {
    await api('/api/enter-score/' + mdNum + '/' + idx, { score: [hVal, aVal] })
    scheduleCache = null
    go('season/' + mdNum)
  } catch (e) {
    // api() already toasted the server's message (e.g. the illegal-score rule text); keep the inputs open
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

    s += '<div class="mse-player-grid header"><div>Player</div><div>Rating</div><div>Goals</div><div>Assists</div><div>Saves</div><div>Pen \u2714</div><div>Pen \u2718</div></div>'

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
      if(scheduleCache?.playoffs || scheduleCache?.awards){if(!confirm('This correction clears the current playoffs and awards so they can be replayed. A restore point preserves them. Continue?'))return;data.reopen=true;}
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
  main.appendChild(h('div','breadcrumb','<span onclick="go(\'\')">Home</span> / Edit Season ' + seasonNum))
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
      '<span class="se-arrow">\u25B6</span>'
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
        (team.coach ? '<button class="trade-away" onclick="seTradeCoach(' + ti + ')">\u21C4 Trade Away Coach</button>' : '') +
        '<button class="new-coach" onclick="seNewCoach(' + ti + ')">\u{1F4CB} ' + (team.coach ? 'Replace' : 'Hire') + ' Coach</button>' +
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
        '<div class="se-player-idx">' + (pi + 1) + (isStarter ? '<div class="se-player-starter">S</div>' : '') + (isCaptain ? '<div style="font-size:9px;font-weight:800;color:var(--gold)">C</div>' : '') + (isIntl ? '<div style="font-size:11px;color:silver">\u2605</div>' : '') + '</div>' +
        '<input class="se-input" style="width:100%" value="' + escAttr(p.name) + '" data-ti="' + ti + '" data-pi="' + pi + '" data-field="playerName" onchange="seUpdate(this)">' +
        '<select class="se-select" style="width:60px" data-ti="' + ti + '" data-pi="' + pi + '" data-field="playerPos" onchange="seUpdate(this)">' +
        ['GK','CB','LB','RB','CM','AM','LM','RM','LW','RW','ST'].map(pos => '<option' + (p.position === pos ? ' selected' : '') + '>' + pos + '</option>').join('') +
        '</select>' +
        '<input class="se-input sm" type="number" min="40" max="99" value="' + p.rating + '" data-ti="' + ti + '" data-pi="' + pi + '" data-field="playerRating" onchange="seUpdate(this)">' +
        '<input class="se-input sm" type="number" min="16" max="45" value="' + (p.age || 25) + '" data-ti="' + ti + '" data-pi="' + pi + '" data-field="playerAge" onchange="seUpdate(this)">' +
        '<button class="se-btn danger small" title="Transfer" onclick="seTransfer(' + ti + ',' + pi + ')">\u21C4</button>' +
        '</div>'
    }
    playersHTML += '<div style="margin-top:10px"><button class="se-btn" style="background:transparent;color:var(--green);border:1px dashed rgba(74,222,128,.4);width:100%;padding:8px;font-size:12px;font-weight:600;border-radius:8px;cursor:pointer" onclick="seAddPlayer(' + ti + ')">\u{1F464} + Add New Player</button></div>'
    playersHTML += '</div>'
    body.innerHTML += playersHTML

    panel.appendChild(body)
    container.appendChild(panel)
  }

  // --- Non-LFA Teams section ---
  if (editorState.nonLfaTeams && editorState.nonLfaTeams.length) {
    const nlWrap = h('div','se-nonlfa-wrap')
    nlWrap.style.cssText = 'margin-top:24px;padding:16px;background:rgba(245,158,11,.06);border:1px solid rgba(245,158,11,.25);border-radius:10px'
    let html = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px"><span style="font-size:18px">\u{1F7E1}</span><h3 style="margin:0;color:var(--gold);font-size:15px">Non-LFA Teams</h3><span style="color:var(--text2);font-size:12px">Players who left the LFA but remain on a tracked roster. May join the LFA in future seasons.</span></div>'
    for (const nlt of editorState.nonLfaTeams) {
      const players = Array.isArray(nlt.players) ? nlt.players : []
      html += '<div style="background:var(--card2);border-radius:8px;padding:10px 12px;margin-bottom:8px">'
      html += '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><div style="font-weight:600">' + escAttr(nlt.name) + '</div>'
      html += '<div style="font-size:11px;color:var(--text2)">' + players.length + ' player' + (players.length===1?'':'s') + (nlt.createdSeason ? ' \u2022 since S' + nlt.createdSeason : '') + '</div></div>'
      if (players.length) {
        html += '<div style="display:flex;flex-wrap:wrap;gap:6px">'
        for (const p of players) {
          const prev = p.previousLfaTeam ? ' (ex-' + escAttr(p.previousLfaTeam) + ')' : ''
          html += '<span style="font-size:12px;padding:3px 8px;background:rgba(255,255,255,.05);border-radius:6px"><b>' + escAttr(p.name) + '</b> \u00B7 ' + escAttr(p.position || '?') + ' \u00B7 ' + escAttr(String(p.rating || '?')) + prev + '</span>'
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
  actions.innerHTML = '<button class="se-btn primary" onclick="seSave()">Save All Changes</button><button class="se-btn success" onclick="go(\'\')">Back to Home</button>'
  container.appendChild(actions)
  container.appendChild(statusEl)
  statusEl.id = 'se-status'

  main.appendChild(container)

  // Store editor state globally for event handlers
  window._seState = editorState
  window._seSeasonNum = seasonNum
}

function escAttr(s) { return String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;') }

// Toast: one fixed, polite live region created on demand; auto-hides after 4 s.
let _toastTimer = null
function toast(msg) {
  let el = document.getElementById('toast')
  if (!el) {
    el = document.createElement('div')
    el.id = 'toast'
    el.setAttribute('aria-live', 'polite')
    document.body.appendChild(el)
  }
  el.textContent = msg
  el.hidden = false
  if (_toastTimer) clearTimeout(_toastTimer)
  _toastTimer = setTimeout(() => { el.hidden = true }, 4000)
}

// One API helper for every fetch site: GET when body is undefined, else POST JSON.
// Non-JSON replies (e.g. the static-file "Not found" plaintext when the Node
// process hasn't been restarted to pick up a new route) become readable errors.
// Any HTTP error or {error} payload is toasted AND thrown, so callers only
// need a catch to restore their button state.
async function api(url, body) {
  if(body!==undefined && backgroundOperations.test(url))return runBackgroundOperation(url,body);
  const opts = body === undefined
    ? { method: 'GET' }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
  let resp;
  try { resp = await fetch(url, opts) } catch (error) { toast('Cannot reach the simulator. Check that the server is running.'); throw error; }
  const text = await resp.text()
  let json
  try { json = JSON.parse(text) }
  catch (e) {
    const msg = resp.status === 404
      ? 'Endpoint ' + url + ' not found (HTTP 404). The server may need to be restarted to pick up new code.'
      : 'Unexpected response from ' + url + ' (HTTP ' + resp.status + '): ' + text.slice(0, 200)
    toast(msg); throw new Error(msg, { cause: e })
  }
  if (!resp.ok || json.error) {
    const msg = json.error || ('HTTP ' + resp.status + ' from ' + url)
    toast(msg); throw new Error(msg)
  }
  if (body !== undefined) {
    const [league, history] = await Promise.all([fetch('/api/league').then(r => r.json()), fetch('/api/history').then(r => r.json())]);
    Object.assign(LEAGUE, league); Object.assign(HISTORY, history); Object.assign(HOF, league.hallOfFame || { players: [], coaches: [] });
  }
  return json
}

// Legacy name kept for the Season Editor call sites; delegates to api().
function seApiPost(url, body) { return api(url, body === undefined ? {} : body) }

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
    id: t.id, originalName: t._originalName,
    name: t.name,
    abbreviation: t.abbreviation,
    colors: t.colors,
    rating: t.rating,
    coach: t.coach,
    players: t.players.map(p => ({ id:p.id, name: p.name, position: p.position, rating: p.rating, age: p.age }))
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

  modal.innerHTML = '<div class="se-transfer-box"><h3>\u21C4 Transfer ' + escAttr(player.name) + '</h3>' +
    '<div style="margin-bottom:12px;font-size:13px;color:var(--text2)">From: ' + escAttr(team.name) + ' \u2022 ' + player.position + ' \u2022 Rtg ' + player.rating + '</div>' +
    '<div class="se-trade-options">' +
      '<div class="se-trade-opt selected" data-mode="team"><div class="trade-icon">\u21C4</div><div><div class="trade-lbl">Transfer to LFA Team</div><div class="trade-desc">Move to another team in the league</div></div></div>' +
      '<div class="se-trade-opt" data-mode="retired"><div class="trade-icon">\u{1F534}</div><div><div class="trade-lbl">Retire</div><div class="trade-desc">Player retires \u2014 added to Hall of Fame</div></div></div>' +
      '<div class="se-trade-opt" data-mode="abroad"><div class="trade-icon">\u{1F30D}</div><div><div class="trade-lbl">Playing Abroad</div><div class="trade-desc">Player leaves but continues developing \u2014 can be recalled later</div></div></div>' +
      '<div class="se-trade-opt" data-mode="non-lfa"><div class="trade-icon">\u{1F7E1}</div><div><div class="trade-lbl">Non-LFA Team</div><div class="trade-desc">Move to a team outside the LFA \u2014 may join the league later</div></div></div>' +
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
    nlOpts += '<option value="__NEW__">+ Create new non-LFA team\u2026</option>'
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
        else toast('Error: ' + (data.error || 'Unknown'))
      } else if (selectedMode === 'non-lfa') {
        const sel = document.getElementById('se-nonlfa-target')
        if (!sel) { toast('Please choose or create a non-LFA team.'); return }
        let toName = sel.value
        if (toName === '__NEW__') {
          const inp = document.getElementById('se-nonlfa-new')
          toName = (inp && inp.value || '').trim()
          if (!toName) { toast('Please enter a name for the new non-LFA team.'); if (inp) inp.focus(); return }
        }
        const data = await seApiPost('/api/trade-player-away', { playerName: player.name, fromTeam: team._originalName, status: 'non-lfa', toNonLfaTeam: toName })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else toast('Error: ' + (data.error || 'Unknown'))
      } else {
        const data = await seApiPost('/api/trade-player-away', { playerName: player.name, fromTeam: team._originalName, status: selectedMode })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else toast('Error: ' + (data.error || 'Unknown'))
      }
    } catch(e) { toast('Error: ' + e.message) }
  }
}

// Trade coach away
function seTradeCoach(ti) {
  const state = window._seState
  if (!state) return
  const team = state.teams[ti]
  if (!team.coach) { toast('This team has no coach.'); return }

  // Build options for transfer-to-LFA-team (other teams, noting those that already have a coach)
  let teamOptHTML = ''
  for (let i = 0; i < state.teams.length; i++) {
    if (i === ti) continue
    const t = state.teams[i]
    const hasCoach = !!t.coach
    const suffix = hasCoach ? ' \u2014 has coach (' + escAttr(t.coach.name) + ')' : ''
    teamOptHTML += '<option value="' + i + '"' + (hasCoach ? ' disabled' : '') + '>' + escAttr(t.name) + suffix + '</option>'
  }

  const modal = h('div','se-transfer-modal')
  let selectedMode = 'team'

  modal.innerHTML = '<div class="se-transfer-box"><h3>\u21C4 Trade Coach ' + escAttr(team.coach.name) + '</h3>' +
    '<div style="margin-bottom:12px;font-size:13px;color:var(--text2)">From: ' + escAttr(team.name) + ' \u2022 ' + team.coach.style + ' \u2022 Rtg ' + team.coach.rating + '</div>' +
    '<div class="se-trade-options">' +
      '<div class="se-trade-opt selected" data-mode="team"><div class="trade-icon">\u21C4</div><div><div class="trade-lbl">Transfer to LFA Team</div><div class="trade-desc">Move to another team in the league</div></div></div>' +
      '<div class="se-trade-opt" data-mode="retired"><div class="trade-icon">\u{1F534}</div><div><div class="trade-lbl">Retire</div><div class="trade-desc">Coach retires \u2014 added to Hall of Fame</div></div></div>' +
      '<div class="se-trade-opt" data-mode="abroad"><div class="trade-icon">\u{1F30D}</div><div><div class="trade-lbl">Coaching Abroad</div><div class="trade-desc">Coach leaves but can be recalled later</div></div></div>' +
      '<div class="se-trade-opt" data-mode="non-lfa"><div class="trade-icon">\u{1F7E1}</div><div><div class="trade-lbl">Non-LFA</div><div class="trade-desc">Moved to a team outside the LFA</div></div></div>' +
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
        if (!sel || sel.value === '') { toast('No eligible destination team. Every other team already has a coach.'); return }
        const targetIdx = parseInt(sel.value, 10)
        const data = await seApiPost('/api/transfer-coach', { fromTeam: team._originalName, toTeam: state.teams[targetIdx]._originalName })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else toast('Error: ' + (data.error || 'Unknown'))
      } else {
        const data = await seApiPost('/api/trade-coach-away', { teamName: team._originalName, status: selectedMode })
        if (data.success) { modal.remove(); go('edit-season/' + window._seSeasonNum) }
        else toast('Error: ' + (data.error || 'Unknown'))
      }
    } catch(e) { toast('Error: ' + e.message) }
  }
}

// Add new coach to team
function seNewCoach(ti) {
  const state = window._seState
  if (!state) return
  const team = state.teams[ti]

  const modal = h('div','se-transfer-modal')
  modal.innerHTML = '<div class="se-transfer-box"><h3>\u{1F4CB} New Coach for ' + escAttr(team.name) + '</h3>' +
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
      else toast('Error: ' + (data.error || 'Unknown'))
    } catch(e) { toast('Error: ' + e.message) }
  }
}

// Add new player to team
function seAddPlayer(ti) {
  const state = window._seState
  if (!state) return
  const team = state.teams[ti]

  const modal = h('div','se-transfer-modal')
  modal.innerHTML = '<div class="se-transfer-box"><h3>\u{1F464} Add Player to ' + escAttr(team.name) + '</h3>' +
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
      else toast('Error: ' + (data.error || 'Unknown'))
    } catch(e) { toast('Error: ' + e.message) }
  }
}

// -------------------------------------------------------------------------
// Hall of Fame
// -------------------------------------------------------------------------
async function renderHallOfFame(main) {
  try{const latest=await api('/api/hall-of-fame');Object.assign(HOF,{players:latest.players,coaches:latest.coaches})}catch{/* Keep the embedded snapshot available. */}
  main.innerHTML = '<div class="breadcrumb"><span onclick="go(\u0027\u0027)">Home</span> / Hall of Fame</div><div class="page-title">\u{1F3C6} Hall of Fame</div><div class="page-sub">Retired legends, players abroad, and departed coaches</div>'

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
        const statusLabel = status === 'retired' ? '\u{1F534} Retired' : status === 'abroad' ? '\u{1F30D} Playing Abroad' : '\u{1F7E1} Non-LFA'
        content.appendChild(h('div','section-title', statusLabel + ' (' + players.length + ')'))

        for (const p of players) {
          const card = h('div','hof-card')
          const achvHtml = (p.achievements || []).map(a => {
            const isGold = a.type === 'champion' || a.type === 'mvp'
            const labels = { champion: '\u{1F3C6} Champion', mvp: '\u2B50 MVP', fichichi: '\u26BD Top Scorer', assistKing: '\u{1F3AF} Assist King', goalkeeperOfSeason: '\u{1F9E4} GK of Season', fieldPlayerOfYear: '\u{1F3C5} Field Player', lfaPromise: '\u{1F31F} LFA Promise' }
            return '<span class="hof-achv'+(isGold?' gold':'')+'">S'+a.season+' '+(labels[a.type]||a.type)+'</span>'
          }).join('')
          const recallBtn = p.status === 'abroad' ? '<button class="hof-recall-btn" onclick="hofRecallPlayer(\u0027'+p.name.replace(/'/g,"\\'")+'\u0027)">\u21A9 Recall to LFA</button>' : ''

          // Compute career match rating from history
          let careerRatings = []
          let careerApps = 0
          for (const s of HISTORY.seasons) {
            if (!s.playerSeasonStats) continue
            const ps = s.playerSeasonStats.find(x => x.name === p.name)
            if (ps && ps.rating) { careerRatings.push(parseFloat(ps.rating)); careerApps += (ps.appearances || 0) }
          }
          const careerAvg = careerRatings.length > 0 ? (careerRatings.reduce((a,b)=>a+b,0)/careerRatings.length).toFixed(1) : null
          const careerStatHtml = careerAvg ? '<div class="hof-career-stat"><span class="hof-career-label">Career Avg Rating</span><span class="hof-career-value '+rCls(Math.round(parseFloat(careerAvg)))+'">'+careerAvg+'</span><span class="hof-career-detail">'+careerRatings.length+' season'+(careerRatings.length!==1?'s':'')+' \u2022 '+careerApps+' app'+(careerApps!==1?'s':'')+'</span></div>' : ''

          card.innerHTML = '<div class="hof-avatar" style="background:linear-gradient(135deg,#2d2d2d,#444)">'+faceSvg(p,'player',44)+'</div>' +
            '<div class="hof-info"><div class="hof-name">'+p.name+'</div>' +
            '<div class="hof-meta">'+p.position+' \u2022 '+p.lastTeam+' \u2022 Age '+(p.age||'?')+' \u2022 Left S'+p.seasonLeft+' <span class="hof-status '+p.status+'">'+(status==='retired'?'Retired':status==='abroad'?'Abroad':'Non-LFA')+'</span></div>' +
            careerStatHtml +
            '<div class="hof-achievements">'+achvHtml+'</div>'+recallBtn+'</div>' +
            '<div class="hof-rating '+rCls(parseInt(p.rating,10))+'">'+p.rating+'</div>'
          if(p.career)card.appendChild(textElement('p','page-sub',p.ceremony || (p.career.appearances+' recorded appearances · '+p.career.goals+' goals · '+p.career.assists+' assists')));
          content.appendChild(card)
        }
      }
    } else {
      if (HOF.coaches.length === 0) { content.innerHTML = '<div class="hof-empty">No coaches in the Hall of Fame yet.<br>Trade coaches to retirement, abroad, or non-LFA from the Season Editor.</div>'; return }

      const groups = { retired: [], abroad: [], 'non-lfa': [] }
      HOF.coaches.forEach(c => { if (groups[c.status]) groups[c.status].push(c) })

      for (const [status, coaches] of Object.entries(groups)) {
        if (coaches.length === 0) continue
        const statusLabel = status === 'retired' ? '\u{1F534} Retired' : status === 'abroad' ? '\u{1F30D} Coaching Abroad' : '\u{1F7E1} Non-LFA'
        content.appendChild(h('div','section-title', statusLabel + ' (' + coaches.length + ')'))

        for (const c of coaches) {
          const card = h('div','hof-card')
          const achvHtml = (c.achievements || []).map(a => {
            const isGold = a.type === 'champion' || a.type === 'coachOfYear'
            const labels = { champion: '\u{1F3C6} Champion', coachOfYear: '\u2B50 Coach of Year' }
            return '<span class="hof-achv'+(isGold?' gold':'')+'">S'+a.season+' '+(labels[a.type]||a.type)+'</span>'
          }).join('')
          const recallBtn = c.status === 'abroad' ? '<button class="hof-recall-btn" onclick="hofRecallCoach(\u0027'+c.name.replace(/'/g,"\\'")+'\u0027)">\u21A9 Recall to LFA</button>' : ''

          // Compute career success percentage from history
          let totalPts = 0, totalPossible = 0, totalW = 0, totalD = 0, totalL = 0, seasonsCoached = 0
          for (const s of HISTORY.seasons) {
            if (!s.coachSeasonStats) continue
            const cs = s.coachSeasonStats.find(x => x.coach === c.name)
            if (cs && cs.played > 0) {
              totalPts += (cs.points || 0)
              totalPossible += (cs.played || 0) * 3
              totalW += (cs.won || 0); totalD += (cs.drawn || 0); totalL += (cs.lost || 0)
              seasonsCoached++
            }
          }
          const successPct = totalPossible > 0 ? ((totalPts / totalPossible) * 100).toFixed(1) : null
          const pctClass = successPct ? (parseFloat(successPct) >= 60 ? 'elite' : parseFloat(successPct) >= 45 ? 'good' : parseFloat(successPct) >= 30 ? 'avg' : 'low') : ''
          const careerStatHtml = successPct ? '<div class="hof-career-stat"><span class="hof-career-label">Career Success Rate</span><span class="hof-career-value hof-pct-'+pctClass+'">'+successPct+'%</span><span class="hof-career-detail">'+seasonsCoached+' season'+(seasonsCoached!==1?'s':'')+' \u2022 '+totalW+'W '+totalD+'D '+totalL+'L \u2022 '+totalPts+'/'+totalPossible+' pts</span></div>' : ''

          card.innerHTML = '<div class="hof-avatar" style="background:linear-gradient(135deg,#1a3a5c,#2d5a8e)">'+faceSvg(c,'coach',44)+'</div>' +
            '<div class="hof-info"><div class="hof-name">'+c.name+'</div>' +
            '<div class="hof-meta">'+c.style+' \u2022 '+c.lastTeam+' \u2022 Left S'+c.seasonLeft+' <span class="hof-status '+c.status+'">'+(status==='retired'?'Retired':status==='abroad'?'Abroad':'Non-LFA')+'</span></div>' +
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
  modal.innerHTML = '<div class="se-transfer-box"><h3>\u21A9 Recall ' + playerName + '</h3>' +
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
      else toast('Error: ' + (data.error || 'Unknown'))
    } catch(e) { toast('Error: ' + e.message) }
  }
}

// Recall coach from abroad
async function hofRecallCoach(coachName) {
  const modal = h('div','se-transfer-modal')
  let optHTML = ''
  for (let i = 0; i < LEAGUE.teams.length; i++) {
    optHTML += '<option value="' + LEAGUE.teams[i].name + '">' + LEAGUE.teams[i].name + '</option>'
  }
  modal.innerHTML = '<div class="se-transfer-box"><h3>\u21A9 Recall Coach ' + coachName + '</h3>' +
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
      else toast('Error: ' + (data.error || 'Unknown'))
    } catch(e) { toast('Error: ' + e.message) }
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
    else toast('Error: ' + (data.error || 'Unknown'))
  } catch(e) { toast('Error: ' + e.message) }
}

// -------------------------------------------------------------------------
// Init
// -------------------------------------------------------------------------
render()
