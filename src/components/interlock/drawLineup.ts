import { lineupAngles, lineupConcentration, nextLineup } from '@/lib/interlock-lineup';
import type { LineupModel, LineupRecipe } from '@/lib/interlock-lineup';

export function drawLineup(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  r: LineupRecipe,
  model: LineupModel,
  q: number,
  ko: boolean,
  reduced: boolean,
  fontFamily = 'system-ui, sans-serif',
) {
  const unit = Math.min(w, h);
  const cx = w / 2,
    cy = h * 0.51,
    outer = unit * 0.365;
  const angles = lineupAngles(model, q);
  const concentration = lineupConcentration(angles);
  const hue = r.seed % 360;
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#070b17';
  ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, outer * 1.4);
  glow.addColorStop(0, `hsla(${hue},50%,20%,.22)`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
  const points = angles.map((a, i) => {
    let f = i / (r.count - 1);
    if (r.layout === 'inner') f = f ** 1.6;
    if (r.layout === 'outer') f = f ** 0.65;
    const radius = outer * (0.12 + 0.88 * f);
    const color = (hue + (i * 260) / r.count) % 360;
    ctx.strokeStyle = `hsla(${color},60%,70%,${0.07 + concentration ** 10 * 0.13})`;
    ctx.lineWidth = Math.max(0.6, unit / 1100);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    if (r.trail > 0 && !reduced) {
      const sweep = Math.min(Math.PI * 0.8, Math.abs(model.rates[i]) * Math.PI * 2 * r.trail * 0.018);
      const direction = Math.sign(model.rates[i]);
      ctx.lineWidth = Math.max(1, unit / 440);
      for (let s = 12; s > 0; s--) {
        const start = a - (direction * sweep * s) / 12;
        ctx.strokeStyle = `hsla(${color},85%,72%,${(1 - s / 13) * 0.3})`;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, start, start + (direction * sweep) / 12, direction < 0);
        ctx.stroke();
      }
    }
    return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a), color };
  });
  ctx.lineWidth = Math.max(1, unit / 550);
  if (r.connection !== 'none') {
    points.forEach((p, i) => {
      const from = r.connection === 'spokes' ? { x: cx, y: cy } : points[Math.max(0, i - 1)];
      ctx.strokeStyle = `hsla(${p.color},80%,78%,${0.3 + concentration ** 8 * 0.35})`;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
  }
  for (const p of points) {
    ctx.fillStyle = `hsl(${p.color},90%,76%)`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(2, unit * 0.005), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#e6eafa';
  ctx.beginPath();
  ctx.arc(cx, cy, Math.max(2, unit * 0.004), 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = `500 ${Math.max(12, unit * 0.025)}px ${fontFamily}`;
  ctx.fillStyle = '#c5cee1';
  ctx.fillText(ko ? '정렬 / LINE-UP' : 'INTERLOCK / LINE-UP', w * 0.05, h * 0.075);
  const seconds = ((nextLineup(model, q) - q) * model.cycleSeconds) / 2 ** r.speed;
  ctx.font = `500 ${Math.max(11, unit * 0.021)}px ${fontFamily}`;
  ctx.fillStyle = '#9daac5';
  ctx.fillText(
    ko ? `다음 같은 방향 정렬까지 ${seconds.toFixed(1)}초` : `Next same-direction alignment in ${seconds.toFixed(1)}s`,
    w * 0.05,
    h * 0.9,
  );
  ctx.fillText(
    ko
      ? `현재 모임 정도 ${Math.round(concentration * 100)}%`
      : `Current concentration ${Math.round(concentration * 100)}%`,
    w * 0.05,
    h * 0.94,
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#72819f';
  ctx.fillText('cymavis.com', w * 0.95, h * 0.94);
}
