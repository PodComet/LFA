// Shared argument parser for the calibration scripts: ordered positionals plus --workers N / --workers=N anywhere.
function parseCalibrationArgs(argv, positionals, { defaultWorkers }) {
  const rest = [];
  let workers = defaultWorkers;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg !== '--workers' && !arg.startsWith('--workers=')) {
      rest.push(arg);
      continue;
    }
    const raw = arg === '--workers' ? argv[++i] : arg.slice('--workers='.length);
    workers = /^\d+$/.test(raw || '') ? Number(raw) : NaN;
    if (!(workers >= 1 && workers <= 64)) throw new Error('--workers must be an integer between 1 and 64');
  }
  const values = {};
  positionals.forEach((p, i) => (values[p.name] = i < rest.length ? rest[i] : p.default));
  // An empty output argument falls back to the default in the scripts, so it counts as not supplied.
  const outputIndex = positionals.findIndex((p) => p.name === 'output');
  return { values, workers, outputDefaulted: !rest[outputIndex] };
}

module.exports = { parseCalibrationArgs };
