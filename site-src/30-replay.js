function renderReplay(match, md, idx) {
  const panel = h('details', 'replay-panel');
  const summary = document.createElement('summary'); summary.textContent = 'Goal replays · ' + match.goalTraces.length; panel.appendChild(summary);
  const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 540; canvas.setAttribute('aria-label', 'Recorded player and ball positions'); panel.appendChild(canvas);
  const controls = h('div', 'replay-controls');
  const select = document.createElement('select'); select.setAttribute('aria-label', 'Select goal');
  match.goalTraces.forEach((trace, i) => { const option = document.createElement('option'); option.value = i; option.textContent = 'Goal ' + (i + 1) + ': ' + trace.event.scorer; select.appendChild(option); });
  const play = h('button', 'mc-btn', 'Play');
  const slider = document.createElement('input'); slider.type = 'range'; slider.min = 0; slider.step = '0.1'; slider.value = 0; slider.setAttribute('aria-label', 'Replay position');
  const speed = document.createElement('select'); speed.setAttribute('aria-label', 'Playback speed');
  [10, 25, 50, 100].forEach(n => { const o = document.createElement('option'); o.value = n; o.textContent = n + ' frames/s'; speed.appendChild(o); }); speed.value = '50';
  const ctx = canvas.getContext('2d'); let trace = match.goalTraces[0], frame = 0, playing = false, last = 0;
  const draw = () => { slider.max = trace.frames.length - 1; slider.value = frame; drawReplay(ctx, canvas.width, canvas.height, match, trace, frame); };
  const stop = () => { playing = false; play.textContent = 'Play'; };
  const tick = now => {
    if (!playing || !panel.isConnected || !panel.open) return stop();
    frame = Math.min(trace.frames.length - 1, frame + (now - last) / 1000 * Number(speed.value)); last = now; draw();
    if (frame >= trace.frames.length - 1) return stop(); requestAnimationFrame(tick);
  };
  play.onclick = () => { if (playing) return stop(); if (frame >= trace.frames.length - 1) frame = 0; playing = true; play.textContent = 'Pause'; last = performance.now(); requestAnimationFrame(tick); };
  select.onchange = () => { stop(); trace = match.goalTraces[Number(select.value)]; frame = 0; draw(); };
  slider.oninput = () => { stop(); frame = Number(slider.value); draw(); };
  controls.append(select, play, slider, speed); panel.appendChild(controls); draw();
  if (Number.isInteger(md) && Number.isInteger(idx)) {
    const exportButton = h('button', 'mc-btn', 'Create MP4 highlights');
    exportButton.onclick = async () => {
      exportButton.disabled = true; exportButton.textContent = 'Creating video…';
      try { const result = await api('/api/highlights/' + md + '/' + idx, {}); const video = document.createElement('video'); video.controls = true; video.preload = 'metadata'; video.src = result.url; video.className = 'highlight-video'; panel.appendChild(video); exportButton.remove(); }
      catch { exportButton.disabled = false; exportButton.textContent = 'Retry video export'; }
    }; panel.appendChild(exportButton);
  }
  return panel;
}
