// The same renderer is used in the browser and by the video exporter.
function drawReplay(ctx, width, height, match, trace, index) {
  const frames = trace.frames;
  const n = Math.max(0, Math.min(frames.length - 1, index));
  const a = frames[Math.floor(n)], b = frames[Math.min(frames.length - 1, Math.ceil(n))];
  const alpha = n - Math.floor(n);
  const lerp = (p, q) => p && q ? [p[0] + (q[0] - p[0]) * alpha, p[1] + (q[1] - p[1]) * alpha] : p || q;
  const pitch = match.pitch || match.simulationInput?.pitch || { pitchWidth: 400, pitchHeight: 600 };
  const ph = height - 108, pw = ph * pitch.pitchWidth / pitch.pitchHeight, x = (width - pw) / 2, y = 62;
  const xy = p => [x + p[0] / pitch.pitchWidth * pw, y + p[1] / pitch.pitchHeight * ph];
  ctx.fillStyle = '#0b1220'; ctx.fillRect(0, 0, width, height);
  for (let j = 0; j < 10; j++) { ctx.fillStyle = j % 2 ? '#186c48' : '#207950'; ctx.fillRect(x, y + j * ph / 10, pw, ph / 10); }
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, pw, ph);
  ctx.beginPath(); ctx.moveTo(x, y + ph / 2); ctx.lineTo(x + pw, y + ph / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + pw / 2, y + ph / 2, pw * 0.15, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(x + pw * 0.23, y, pw * 0.54, ph * 0.13);
  ctx.strokeRect(x + pw * 0.23, y + ph * 0.87, pw * 0.54, ph * 0.13);
  ctx.fillStyle = '#f5f6fa'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
  const score = trace.event.score || match.score;
  ctx.fillText(`${match.home || match.simulationInput?.home.name}  ${score.join(' – ')}  ${match.away || match.simulationInput?.away.name}`, width / 2, 24, width - 24);
  const state = trace.event.overtime ? 'OVERTIME' : score[0] === 4 && score[1] === 4 ? 'DEUCE' : score.includes(4) ? 'MATCH POINT' : match.clockEnded ? 'CLOCK' : 'REPLAY';
  ctx.font = '11px sans-serif'; ctx.fillStyle = '#9fb3ca'; ctx.fillText(state + ' · Goal ' + (match.goalTraces?.indexOf(trace) + 1 || 1) + ' · engine positions', width / 2, 43);
  ['ko', 'st'].forEach((key, side) => {
    const team = side === 0 ? match.simulationInput?.home : match.simulationInput?.away;
    a[key].forEach((p, i) => {
      const q = lerp(p, b[key][i]); if (!q) return;
      const [px, py] = xy(q);
      ctx.beginPath(); ctx.arc(px, py, Math.max(7, pw / 26), 0, Math.PI * 2);
      ctx.fillStyle = team?.colors?.primary || (side ? '#e65b55' : '#59a9ff'); ctx.fill();
      ctx.strokeStyle = side ? '#ffdcbf' : '#cce9ff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 9px sans-serif'; ctx.fillText(String(trace.players?.[side]?.[i]?.number || i + 1), px, py + 3);
    });
  });
  const ball = lerp(a.ball, b.ball);
  if (ball) { const [bx, by] = xy(ball); ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#111'; ctx.stroke(); }
  ctx.fillStyle = '#f5f6fa'; ctx.font = 'bold 13px sans-serif'; ctx.fillText(trace.event.scorer + (trace.event.og ? ' (own goal)' : '') + (trace.event.assister ? ' · assist: ' + trace.event.assister : ''), width / 2, height - 23, width - 20);
}
if (typeof module !== 'undefined') module.exports = { drawReplay };
