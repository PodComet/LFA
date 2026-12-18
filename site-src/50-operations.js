const backgroundOperations =
  /^\/api\/(simulate\/|simulate-playoff\/|highlights\/|generate-report\/|portrait(?:-candidate)?$)/;
async function runBackgroundOperation(endpoint, body) {
  const job = await api('/api/jobs', { endpoint, body, nonce: window.crypto.randomUUID() });
  toast('Job started. You can keep using the league; progress and Cancel are in Jobs.');
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, 600));
    const state = await api('/api/jobs/' + job.id);
    if (state.status === 'completed') {
      scheduleCache = null;
      window._lastReport = null;
      const [league, history] = await Promise.all([api('/api/league'), api('/api/history')]);
      Object.assign(LEAGUE, league);
      Object.assign(HISTORY, history);
      return state.result;
    }
    if (['failed', 'cancelled', 'interrupted'].includes(state.status)) {
      toast(state.message);
      throw new Error(state.message);
    }
  }
}
function actionButton(label, action) {
  const b = textElement('button', 'mc-btn', label);
  b.type = 'button';
  b.onclick = async () => {
    b.disabled = true;
    try {
      await action();
    } catch (e) {
      toast(e.message);
    } finally {
      if (b.isConnected) b.disabled = false;
    }
  };
  return b;
}
function labelledControl(label, control) {
  const wrapper = textElement('label', 'control-label', label);
  wrapper.appendChild(control);
  return wrapper;
}
async function renderJobs(main) {
  main.append(
    textElement('h1', 'page-title', 'Background jobs'),
    textElement(
      'p',
      'page-sub',
      'Matches, videos and photos keep running when you change screens. Restarted jobs require review before retrying. Cancelling a cloud request may not cancel provider billing.'
    )
  );
  const list = h('div', 'job-list');
  main.appendChild(list);
  async function refresh() {
    if (!list.isConnected) return;
    const data = await api('/api/jobs');
    list.replaceChildren();
    if (!data.jobs.length) list.appendChild(textElement('p', '', 'No jobs yet.'));
    for (const job of data.jobs) {
      const row = h('section', 'rpt-card');
      row.append(
        textElement('h2', '', job.endpoint.replace('/api/', '').replaceAll('/', ' · ')),
        textElement('p', '', job.status + ' · ' + job.seconds + ' seconds'),
        textElement('p', 'page-sub', job.message)
      );
      if (['queued', 'running', 'cancelling'].includes(job.status))
        row.appendChild(
          actionButton('Cancel', async () => {
            await api('/api/jobs/' + job.id + '/cancel', {});
            await refresh();
          })
        );
      if (['failed', 'cancelled', 'interrupted'].includes(job.status))
        row.appendChild(
          actionButton('Retry', async () => {
            await api('/api/jobs/' + job.id + '/retry', {});
            await refresh();
          })
        );
      if (job.status === 'completed' && job.endpoint.includes('portrait'))
        row.appendChild(actionButton('Review identity', () => go('identities')));
      list.appendChild(row);
    }
    if (data.jobs.some((j) => ['queued', 'running', 'cancelling'].includes(j.status)))
      setTimeout(() => refresh().catch((e) => toast(e.message)), 2000);
  }
  await refresh();
}
async function renderOperations(main) {
  main.append(
    textElement('h1', 'page-title', 'League controls'),
    textElement(
      'p',
      'page-sub',
      'Save a checkpoint before a major change. Restoring returns the entire league to that moment.'
    )
  );
  const name = document.createElement('input');
  name.placeholder = 'Before roster changes';
  main.appendChild(labelledControl('Checkpoint label', name));
  main.appendChild(
    actionButton('Save checkpoint', async () => {
      await api('/api/checkpoints', { label: name.value });
      go('controls');
    })
  );
  const { checkpoints } = await api('/api/checkpoints');
  const list = h('div', 'checkpoint-list');
  for (const cp of checkpoints) {
    const row = h('section', 'rpt-card');
    row.append(
      textElement('h3', '', cp.label),
      textElement('p', '', new Date(cp.createdAt).toLocaleString()),
      actionButton('Restore this checkpoint', async () => {
        if (
          !confirm(
            'Return the entire league to ' +
              new Date(cp.createdAt).toLocaleString() +
              '? A checkpoint of the current state will also be saved.'
          )
        )
          return;
        await api('/api/checkpoints/restore', { id: cp.id });
        window.location.reload();
      })
    );
    list.appendChild(row);
  }
  main.appendChild(list);
  const policy = await api('/api/award-policy'),
    details = h('details', 'section');
  details.appendChild(textElement('summary', 'section-title', 'Award eligibility and tie-breaks'));
  details.append(
    textElement('p', '', policy.eligibility),
    textElement('p', '', 'Grade ties: ' + policy.gradeTieBreaks.join(' → ')),
    textElement('p', '', 'Scoring ties: ' + policy.scoringTieBreaks.join(' → ')),
    textElement('p', '', policy.statistics),
    textElement('p', '', policy.gradeFormula)
  );
  for (const p of policy.candidates)
    details.appendChild(
      textElement(
        'p',
        '',
        p.name +
          ' · ' +
          p.team +
          ' · ' +
          p.appearances +
          '/' +
          p.minimum +
          ' required appearances · ' +
          (p.eligible ? 'Eligible' : 'Below threshold')
      )
    );
  main.appendChild(details);
  await renderEditorialControls(main);
}
async function renderEditorialControls(main) {
  const config = await api('/api/editorial'),
    box = h('details', 'section');
  box.appendChild(textElement('summary', 'section-title', 'Editorial controls'));
  const lore = document.createElement('textarea');
  lore.rows = 5;
  lore.maxLength = 4000;
  lore.value = config.lore;
  box.appendChild(labelledControl('League lore (shown separately from verified match facts)', lore));
  const derbies = config.derbies.slice(),
    rows = h('div');
  box.appendChild(rows);
  function draw() {
    rows.replaceChildren();
    for (const d of derbies) {
      const row = textElement('p', '', d.teams.join(' vs ') + ' · ' + d.label + ' ');
      row.appendChild(
        actionButton('Remove', () => {
          derbies.splice(derbies.indexOf(d), 1);
          draw();
        })
      );
      rows.appendChild(row);
    }
  }
  draw();
  const selects = [0, 1].map((i) => {
    const select = document.createElement('select');
    for (const t of LEAGUE.teams) {
      const o = textElement('option', '', t.name);
      o.value = t.name;
      select.appendChild(o);
    }
    select.selectedIndex = i;
    box.appendChild(labelledControl('Rival club ' + (i + 1), select));
    return select;
  });
  const label = document.createElement('input');
  label.maxLength = 120;
  box.appendChild(labelledControl('Rivalry name', label));
  box.append(
    actionButton('Add rivalry', () => {
      if (selects[0].value === selects[1].value) throw new Error('Choose two different clubs');
      derbies.push({
        teams: selects.map((s) => s.value),
        label: label.value || 'Local rivalry',
        enabled: true,
      });
      draw();
    }),
    actionButton('Save editorial settings', async () => {
      await api('/api/editorial', { lore: lore.value, derbies });
      toast('Editorial settings saved for future reports.');
    })
  );
  main.appendChild(box);
}
async function renderArchive(main) {
  const data = await api('/api/archive');
  main.append(
    textElement('h1', 'page-title', 'Historical archive'),
    textElement(
      'p',
      'page-sub',
      data.label +
        '. Original names and statistics may predate identity tracking; unmatched records remain separate.'
    )
  );
  const select = document.createElement('select');
  for (const s of data.seasons) {
    const o = textElement('option', '', 'Season ' + s.number + (s.champion ? ' · ' + s.champion : ''));
    o.value = s.number;
    select.appendChild(o);
  }
  select.value = data.seasons.at(-1)?.number;
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Club or player name';
  main.append(labelledControl('Archived season', select), labelledControl('Find a club or player', search));
  const content = h('div');
  main.appendChild(content);
  function draw() {
    content.replaceChildren();
    const season = data.seasons.find((s) => String(s.number) === select.value);
    if (!season) return;
    const query = search.value.toLowerCase(),
      matches = (text) => String(text).toLowerCase().includes(query);
    content.append(
      textElement(
        'h2',
        'section-title',
        'Season ' + season.number + ' · ' + (season.champion || 'No champion recorded')
      ),
      textElement('h3', '', 'Standings')
    );
    const table = h('table', 'stats'),
      head = document.createElement('thead'),
      body = document.createElement('tbody'),
      tr = document.createElement('tr');
    for (const title of ['Club', 'Played', 'Goals for', 'Goals against', 'Points']) {
      const th = textElement('th', '', title);
      th.scope = 'col';
      tr.appendChild(th);
    }
    head.appendChild(tr);
    table.append(head, body);
    for (const row of season.standings || [])
      if (matches(row.team)) {
        const tr = document.createElement('tr');
        for (const val of [row.team, row.played, row.gf, row.ga, row.points])
          tr.appendChild(textElement('td', '', val));
        body.appendChild(tr);
      }
    content.appendChild(table);
    content.appendChild(textElement('h3', '', 'Player records'));
    for (const row of season.playerSeasonStats || [])
      if (matches(row.name + ' ' + row.team))
        content.appendChild(
          textElement(
            'p',
            '',
            row.name +
              ' · ' +
              row.team +
              ' · ' +
              (row.appearances || 0) +
              ' appearances · ' +
              (row.goals || 0) +
              ' goals · ' +
              (row.assists || 0) +
              ' assists'
          )
        );
    content.appendChild(textElement('h3', '', 'Results'));
    for (const m of season.matchResults || [])
      if (matches(m.home + ' ' + m.away))
        content.appendChild(textElement('p', '', m.home + ' ' + m.score.join('–') + ' ' + m.away));
    content.appendChild(textElement('h3', '', 'Awards'));
    for (const [key, a] of Object.entries(season.awards || {}))
      if (a)
        content.appendChild(textElement('p', '', (AWARD_NAMES[key] || key) + ': ' + a.name + ' · ' + a.team));
  }
  select.onchange = draw;
  search.oninput = draw;
  draw();
  const rivalry = h('details', 'section');
  rivalry.appendChild(textElement('summary', 'section-title', 'Archived head-to-head'));
  const names = [
    ...new Set(data.seasons.flatMap((s) => (s.matchResults || []).flatMap((m) => [m.home, m.away]))),
  ].sort();
  const clubs = [0, 1].map((i) => {
    const el = document.createElement('select');
    for (const n of names) {
      const o = textElement('option', '', n);
      o.value = n;
      el.appendChild(o);
    }
    el.selectedIndex = i;
    rivalry.appendChild(labelledControl('Club ' + (i + 1), el));
    return el;
  });
  const result = textElement('p', '', '');
  rivalry.appendChild(result);
  function compare() {
    const [a, b] = clubs.map((s) => s.value),
      games = data.seasons
        .flatMap((s) => s.matchResults || [])
        .filter((m) => (m.home === a && m.away === b) || (m.home === b && m.away === a)),
      wins = games.filter(
        (m) => (m.home === a ? m.score[0] - m.score[1] : m.score[1] - m.score[0]) > 0
      ).length,
      draws = games.filter((m) => m.score[0] === m.score[1]).length;
    result.textContent =
      games.length +
      ' meetings · ' +
      a +
      ': ' +
      wins +
      ' wins · ' +
      b +
      ': ' +
      (games.length - wins - draws) +
      ' wins · ' +
      draws +
      ' draws';
  }
  clubs.forEach((c) => (c.onchange = compare));
  compare();
  main.appendChild(rivalry);
}
async function renderIdentities(main, selectedId) {
  const data = await api('/api/identities');
  main.append(
    textElement('h1', 'page-title', 'Player identities'),
    textElement(
      'p',
      'page-sub',
      'Review a candidate before choosing the canonical portrait. Published press photos keep their original image.'
    )
  );
  const select = document.createElement('select');
  for (const p of data.people) {
    const o = textElement('option', '', p.name + ' · ' + p.team);
    o.value = p.id;
    select.appendChild(o);
  }
  if (selectedId) select.value = selectedId;
  main.appendChild(labelledControl('Player', select));
  const sheet = h('div', 'identity-sheet');
  main.appendChild(sheet);
  function draw() {
    const person = data.people.find((p) => p.id === select.value);
    sheet.replaceChildren();
    if (!person) return;
    sheet.append(textElement('h2', '', person.name), textElement('p', '', person.prompt));
    const items = [
      ...(person.portrait ? [{ url: person.portrait, canonical: true }] : []),
      ...data.candidates.filter((c) => c.playerId === person.id && c.url !== person.portrait),
    ];
    const grid = h('div', 'portrait-grid');
    for (const candidate of items) {
      const card = h('figure', 'rpt-card'),
        img = document.createElement('img');
      img.src = localMedia(candidate.url);
      img.alt = person.name + (candidate.canonical ? ' canonical portrait' : ' candidate portrait');
      img.loading = 'lazy';
      card.append(
        img,
        textElement(
          'figcaption',
          '',
          candidate.canonical
            ? 'Canonical portrait'
            : Math.round(candidate.seconds) +
                ' seconds · ' +
                (candidate.metrics?.[0]?.peakGpuGB || '—') +
                ' GB peak GPU'
        )
      );
      if (!candidate.canonical)
        card.appendChild(
          actionButton('Use this portrait', async () => {
            await api('/api/portrait-select', { candidateId: candidate.id });
            go('identities/' + person.id);
          })
        );
      grid.appendChild(card);
    }
    sheet.appendChild(grid);
    sheet.appendChild(
      actionButton('Generate candidate portrait', async () => {
        await api('/api/portrait-candidate', { teamId: person.teamId, playerId: person.id });
        go('identities/' + person.id);
      })
    );
  }
  select.onchange = draw;
  draw();
}
function seasonProgress(main, schedule) {
  if (!schedule.lifecycle) return;
  const box = h('section', 'season-progress');
  box.setAttribute('aria-label', 'Season progress');
  box.appendChild(textElement('p', '', schedule.lifecycle.message));
  const list = h('ol');
  for (const phase of schedule.lifecycle.steps) {
    const item = textElement('li', '', phase);
    if (phase === schedule.lifecycle.phase) item.setAttribute('aria-current', 'step');
    list.appendChild(item);
  }
  box.appendChild(list);
  main.appendChild(box);
}
const dialogSelector = '.nsm-overlay,.mse-overlay,.se-transfer-modal,.se-modal-overlay,.modal-overlay';
const openDialogs = new Map();
function accessibleDialogs() {
  for (const [el, previous] of openDialogs)
    if (!el.isConnected) {
      openDialogs.delete(el);
      if (previous?.isConnected) queueMicrotask(() => previous.focus());
    }
  for (const overlay of document.querySelectorAll(dialogSelector))
    if (!openDialogs.has(overlay)) {
      openDialogs.set(overlay, document.activeElement);
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute(
        'aria-label',
        overlay.querySelector('h1,h2,h3,.section-title')?.textContent || 'League editor'
      );
      overlay.tabIndex = -1;
      (overlay.querySelector('input,select,textarea,button,[tabindex="0"]') || overlay).focus();
      overlay.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          overlay.remove();
          return;
        }
        if (event.key !== 'Tab') return;
        const targets = [
          ...overlay.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]'),
        ].filter((el) => !el.disabled && el.getClientRects().length);
        if (!targets.length) {
          event.preventDefault();
          overlay.focus();
          return;
        }
        const first = targets[0],
          last = targets.at(-1);
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      });
    }
  document.getElementById('app').inert = openDialogs.size > 0;
}
let dialogQueued = false;
new MutationObserver(() => {
  if (dialogQueued) return;
  dialogQueued = true;
  queueMicrotask(() => {
    dialogQueued = false;
    accessibleDialogs();
    improveAccessibility();
  });
}).observe(document.body, { childList: true, subtree: true });
document.documentElement.dataset.theme = localStorage.getItem('lfa-theme') || 'dark';
function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('lfa-theme', next);
  toast(next === 'light' ? 'Light theme enabled' : 'Dark theme enabled');
}
