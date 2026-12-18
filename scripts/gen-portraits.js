// Generate reviewable candidates through the same durable queue as the website.
const { withServer } = require('../lib/cli-match');
const limit = process.argv.includes('--all') ? Infinity : Number(process.argv[2] || 1);
if (!(limit > 0)) throw new Error('Provide a positive image count or --all');
withServer(async (api) => {
  const identities = await api('/api/identities');
  const pending = identities.people
    .filter((p) => !p.portrait && !identities.candidates.some((c) => c.playerId === p.id))
    .slice(0, limit);
  for (const person of pending) {
    const job = await api('/api/jobs', {
      endpoint: '/api/portrait-candidate',
      body: { teamId: person.teamId, playerId: person.id },
    });
    for (;;) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const state = await api('/api/jobs/' + job.id);
      if (state.status === 'completed') {
        console.log(person.name + ' · candidate ready for review');
        break;
      }
      if (['failed', 'cancelled', 'interrupted'].includes(state.status)) throw new Error(state.message);
    }
  }
  console.log(pending.length + ' candidates generated. Choose canonical portraits on the Photos page.');
}).catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
