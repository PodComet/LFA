const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { calculateAwards } = require('./awards');
const { careerSummary } = require('./reports');
const { hashStr } = require('./faces');
const photos = require('./press-photos');
const KITS = require('./kits');
function createUpgradeAPI({
  readJSON,
  writeJSON,
  jsonRes,
  parseBody,
  store,
  jobs,
  allHistory,
  siteDir,
  root,
}) {
  return async (req, res, url) => {
    const route = url.pathname,
      post = req.method === 'POST';
    const reply = (data, status) => {
      jsonRes(res, data, status);
      return true;
    };
    if (route === '/api/jobs' && !post) return reply({ jobs: jobs.list() });
    if (route === '/api/jobs' && post) {
      const body = await parseBody(req);
      try {
        return reply(
          jobs.enqueue(body.endpoint, body.body || {}, readJSON('schedule.json').season, body.nonce),
          202
        );
      } catch (e) {
        return reply({ error: e.message }, 400);
      }
    }
    const jobRoute = route.match(/^\/api\/jobs\/([a-z0-9-]+)(?:\/(cancel|retry))?$/);
    if (jobRoute) {
      try {
        if (post && jobRoute[2] === 'cancel') return reply(jobs.cancel(jobRoute[1]));
        if (post && jobRoute[2] === 'retry')
          return reply(jobs.retry(jobRoute[1], readJSON('schedule.json').season), 202);
        const job = jobs.get(jobRoute[1]);
        return reply(job || { error: 'Job not found' }, job ? 200 : 404);
      } catch (e) {
        return reply({ error: e.message }, 400);
      }
    }
    if (route === '/api/checkpoints' && !post) return reply({ checkpoints: store.checkpoints() });
    if (route === '/api/checkpoints' && post) {
      const body = await parseBody(req),
        snapshot = store.capture(String(body.label || 'Manual checkpoint').slice(0, 100));
      store.write('checkpoints/' + snapshot.id + '.json', snapshot);
      return reply({ success: true, id: snapshot.id });
    }
    if (route === '/api/checkpoints/restore' && post) {
      if (jobs.hasActive())
        return reply({ error: 'Cancel or finish background jobs before restoring a checkpoint' }, 409);
      const body = await parseBody(req);
      return reply(store.restore(body.id));
    }
    if (route === '/api/award-policy' && !post)
      return reply(calculateAwards(readJSON('schedule.json'), readJSON('league.json')).policy);
    if (route === '/api/archive' && !post) {
      const archived = readJSON('history-archive-s1-s13.json').archivedSeasons || [];
      return reply({ seasons: archived, label: 'Historical archive · separate from live seasons' });
    }
    if (route === '/api/career' && !post) {
      const league = readJSON('league.json'),
        id = url.searchParams.get('id');
      const people = [
        ...league.teams.flatMap((t) => t.players),
        ...(league.nonLfaTeams || []).flatMap((t) => t.players),
        ...(league.hallOfFame?.players || []),
      ];
      const person = people.find((p) => p.id === id);
      if (!person) return reply({ error: 'Player not found' }, 404);
      return reply({
        ...careerSummary(allHistory(), person),
        awards: allHistory().seasons.flatMap((s) =>
          Object.entries(s.awards || {})
            .filter(([, award]) => award?.id === id)
            .map(([key]) => ({ season: s.number, key }))
        ),
        transfers: league.transfers.filter((t) => t.playerId === id),
        championships: allHistory()
          .seasons.filter((s) => s.championRoster?.some((p) => p.id === id))
          .map((s) => ({ season: s.number, team: s.champion })),
      });
    }
    if (route === '/api/editorial' && !post) {
      const config = readJSON('config.json');
      return reply({ lore: config.narrative?.lore || '', derbies: config.derbies || [] });
    }
    if (route === '/api/editorial' && post) {
      const body = await parseBody(req),
        config = readJSON('config.json'),
        names = new Set(readJSON('league.json').teams.map((t) => t.name));
      if (
        typeof body.lore !== 'string' ||
        body.lore.length > 4000 ||
        !Array.isArray(body.derbies) ||
        body.derbies.some(
          (d) =>
            !Array.isArray(d.teams) ||
            d.teams.length !== 2 ||
            d.teams[0] === d.teams[1] ||
            d.teams.some((t) => !names.has(t)) ||
            typeof d.label !== 'string' ||
            d.label.length > 120
        )
      )
        return reply({ error: 'Enter up to 4,000 characters of lore and valid pairs of clubs' }, 400);
      config.narrative = { ...config.narrative, lore: body.lore };
      config.derbies = body.derbies;
      writeJSON('config.json', config);
      return reply({ success: true });
    }
    if (route === '/api/portrait-candidate' && post) {
      const body = await parseBody(req),
        league = readJSON('league.json'),
        team = league.teams.find((t) => t.id === body.teamId || t.name === body.team),
        person = [...(team?.players || []), ...(team?.coach ? [team.coach] : [])].find(
          (p) => p.id === body.playerId || p.name === body.player
        );
      if (!person) return reply({ error: 'Player not found' }, 404);
      const look = photos.ensureLook(person, team),
        candidateId = randomUUID(),
        seed = hashStr(candidateId),
        url = '/media/portraits/' + person.id + '-' + candidateId + '.png',
        output = path.join(siteDir, url.slice(1));
      const started = Date.now();
      const references =
        look.portrait && fs.existsSync(path.join(siteDir, look.portrait.slice(1)))
          ? [path.join(siteDir, look.portrait.slice(1))]
          : [];
      const metrics = await photos.executeJob(
        {
          images: [
            {
              output,
              seed,
              references,
              prompt: `Professional head-and-shoulders sports portrait of a ${look.prompt}. ${references.length ? 'Preserve the identity of the person in the reference image.' : ''} Wearing an unbranded football shirt. ${KITS.describeKit(team)}. Natural stadium light, realistic photography, no text or logos.`,
            },
          ],
        },
        readJSON('config.json').imagegen || {},
        root
      );
      // Publication is a separate explicit choice. An unsuccessful/cancelled job never changes the canonical face.
      const candidate = {
        id: candidateId,
        playerId: person.id,
        teamId: team.id,
        url,
        seed,
        createdAt: new Date().toISOString(),
        seconds: (Date.now() - started) / 1000,
        metrics,
      };
      writeJSON('portraits/' + candidateId + '.json', candidate);
      return reply(candidate);
    }
    if (route === '/api/identities' && !post) {
      const league = readJSON('league.json'),
        people = league.teams.flatMap((t) =>
          [...t.players, ...(t.coach ? [t.coach] : [])].map((p) => ({
            id: p.id,
            teamId: t.id,
            team: t.name,
            name: p.name,
            portrait: p.appearance?.look?.portrait,
            prompt: p.appearance?.look?.prompt,
          }))
        );
      const dir = path.join(process.env.LFA_DATA_DIR || path.join(root, 'data'), 'portraits');
      const candidates = fs.existsSync(dir)
        ? fs
            .readdirSync(dir)
            .filter((n) => n.endsWith('.json'))
            .map((n) => readJSON('portraits/' + n))
        : [];
      return reply({ people, candidates });
    }
    if (route === '/api/portrait-select' && post) {
      const body = await parseBody(req);
      if (!/^[a-z0-9-]+$/.test(body.candidateId || '')) return reply({ error: 'Invalid candidate' }, 400);
      const candidate = readJSON('portraits/' + body.candidateId + '.json'),
        league = readJSON('league.json'),
        person = [...league.teams, ...(league.nonLfaTeams || [])]
          .flatMap((t) => [...t.players, ...(t.coach ? [t.coach] : [])])
          .find((p) => p.id === candidate.playerId);
      if (!person) return reply({ error: 'Player is no longer rostered' }, 404);
      person.appearance.look.portrait = candidate.url;
      person.appearance.look.canonicalCandidateId = candidate.id;
      writeJSON('league.json', league);
      return reply({ success: true, portrait: candidate.url });
    }
    return false;
  };
}
module.exports = { createUpgradeAPI };
