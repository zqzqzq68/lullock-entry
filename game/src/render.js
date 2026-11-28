// Everything Lullock shows, drawn on one canvas with plain 2D shapes: a
// night sky, a ring of seven wedges around a small pale moon, drifting
// fireflies, and the slow darkening that closes the session. No images, no
// fonts and no assets are loaded: every star, wedge and glow is drawn from
// numbers, so the app works with no network at all.
//
// When a wedge settles it leaves the turning ring and docks in a golden
// halo around the moon, glowing at its home angle, while the wedges still
// looking for their place keep turning beneath it. The halo keeps a
// settled star from ever covering a wedge that is still travelling.

import { mulberry32, range } from './rng.js';
import { WEDGE_COUNT, STEP, HOME_SLOTS, slotAngle, wedgeSlot } from './puzzle.js';
import { breathScale, breathLabel, BREATH_COUNT } from './breath.js';

// Geometry of the play area for a canvas of w by h.
export function layout(w, h) {
  const cx = w / 2;
  const cy = h / 2 - Math.min(18, h * 0.02);
  const R = Math.min(w, h) * 0.36;
  return { cx, cy, R, inner: R * 0.24, outer: R, haloInner: R * 1.07, haloOuter: R * 1.23, w, h };
}

// The fixed night: background stars, drifting fireflies and one little
// constellation drawn on each wedge. Built once from a seed, so the sky is
// the same on every load and every screenshot.
export function createSky(seed = 20261129) {
  const rng = mulberry32(seed);
  const stars = [];
  for (let i = 0; i < 90; i += 1) {
    stars.push({
      x: rng(), y: rng(),
      r: range(rng, 0.5, 1.5),
      base: range(rng, 0.2, 0.7),
      phase: range(rng, 0, Math.PI * 2),
    });
  }
  const fireflies = [];
  for (let i = 0; i < 12; i += 1) {
    fireflies.push({
      x: rng(), y: rng(),
      r: range(rng, 1.4, 2.6),
      phase: range(rng, 0, Math.PI * 2),
      drift: range(rng, 0.4, 1),
    });
  }
  // Each wedge's constellation: four stars placed inside its sector, in
  // wedge-local polar coordinates (angle fraction across the wedge, radius
  // fraction from the inner edge to the outer rim).
  const constellations = [];
  for (let w = 0; w < WEDGE_COUNT; w += 1) {
    const dots = [];
    for (let k = 0; k < 4; k += 1) {
      dots.push({
        a: range(rng, -0.32, 0.32),
        r: range(rng, 0.35, 0.88),
      });
    }
    constellations.push(dots);
  }
  return { stars, fireflies, constellations };
}

function sectorPath(ctx, g, slot, inset, r0, r1) {
  const a0 = slotAngle(slot - 0.5 + inset);
  const a1 = slotAngle(slot + 0.5 - inset);
  ctx.beginPath();
  ctx.arc(g.cx, g.cy, r1, a0, a1);
  ctx.arc(g.cx, g.cy, r0, a1, a0, true);
  ctx.closePath();
}

function constellationPoints(g, slot, dots, r0, r1) {
  return dots.map((d) => {
    const a = slotAngle(slot) + d.a * STEP;
    const r = r0 + d.r * (r1 - r0);
    return [g.cx + Math.cos(a) * r, g.cy + Math.sin(a) * r];
  });
}

function drawConstellation(ctx, g, slot, dots, r0, r1, alpha, starR) {
  const pts = constellationPoints(g, slot, dots, r0, r1);
  ctx.strokeStyle = `rgba(240, 232, 205, ${alpha * 0.55})`;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let k = 1; k < pts.length; k += 1) ctx.lineTo(pts[k][0], pts[k][1]);
  ctx.stroke();
  ctx.fillStyle = `rgba(250, 244, 220, ${alpha})`;
  for (const [x, y] of pts) {
    ctx.beginPath();
    ctx.arc(x, y, starR, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The puzzle scene: sky, moon disc, wedges, slot guides, fireflies, then
// the dimming veil. `dim` is 0 (bright opening) to 1 (fully dimmed).
// `drift` turns the un-settled ring slowly, for the title screen.
export function drawSession(ctx, sky, g, now, puzzle, dim, nextWedges, ripples, drift = 0) {
  const { w, h } = g;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#101736');
  grad.addColorStop(0.6, '#0b1026');
  grad.addColorStop(1, '#070a1a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Background stars, twinkling slowly, fading as the scene dims.
  for (const s of sky.stars) {
    const tw = 0.75 + 0.25 * Math.sin(now / 1600 + s.phase);
    ctx.fillStyle = `rgba(226, 230, 255, ${(s.base * tw * (1 - dim * 0.55)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // The pale moon core at the centre of the ring.
  ctx.save();
  ctx.shadowColor = 'rgba(242, 230, 200, 0.55)';
  ctx.shadowBlur = 34;
  ctx.fillStyle = '#ece1c2';
  ctx.beginPath();
  ctx.arc(g.cx, g.cy, g.inner * 0.86, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(120, 110, 80, 0.35)';
  ctx.beginPath();
  ctx.arc(g.cx - g.inner * 0.22, g.cy - g.inner * 0.18, g.inner * 0.16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(g.cx + g.inner * 0.3, g.cy + g.inner * 0.28, g.inner * 0.11, 0, Math.PI * 2);
  ctx.fill();

  // Faint guides: the constellation of the wedge that belongs in each
  // slot, so the player can see where each star wants to go. The two slots
  // a single turn away from a settle glimmer a little brighter.
  for (let slot = 0; slot < WEDGE_COUNT; slot += 1) {
    const wedge = HOME_SLOTS.indexOf(slot);
    if (wedge < 0 || puzzle.settled[wedge]) continue;
    let alpha = 0.1;
    if (nextWedges.includes(wedge)) alpha = 0.3;
    drawConstellation(ctx, g, slot, sky.constellations[wedge], g.inner + 3, g.R - 2, alpha, 2);
  }

  // The wedges: unsettled ones ride the turning ring, settled ones glow in
  // the halo at their home angle.
  const driftSlots = drift / STEP;
  for (let i = 0; i < WEDGE_COUNT; i += 1) {
    const settled = puzzle.settled[i];
    const slot = wedgeSlot(puzzle, i) + (settled ? 0 : driftSlots);
    const light = 66 + ((i * 37) % 5) * 2;
    if (settled) {
      sectorPath(ctx, g, slot, 0.045, g.haloInner, g.haloOuter);
      ctx.save();
      ctx.shadowColor = 'rgba(240, 205, 120, 0.8)';
      ctx.shadowBlur = 20;
      ctx.fillStyle = `hsl(46, 52%, ${light + 6}%)`;
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(10, 12, 30, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawConstellation(ctx, g, slot, sky.constellations[i], g.haloInner + 2, g.haloOuter - 2, 0.95, 2.6);
    } else {
      sectorPath(ctx, g, slot, 0.035, g.inner + 3, g.R - 2);
      ctx.fillStyle = `hsla(42, 30%, ${light}%, 0.92)`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(10, 12, 30, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawConstellation(ctx, g, slot, sky.constellations[i], g.inner + 3, g.R - 2, 0.75, 2.2);
    }
  }

  // The ring's rim.
  ctx.strokeStyle = 'rgba(232, 226, 208, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(g.cx, g.cy, g.R + 5, 0, Math.PI * 2);
  ctx.stroke();

  // Tap ripples, fading over a little more than a second.
  for (const r of ripples) {
    const age = (now - r.t0) / 1200;
    if (age >= 1) continue;
    ctx.strokeStyle = `rgba(240, 225, 190, ${(0.5 * (1 - age)).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(r.x, r.y, 8 + age * 46, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fireflies drifting low across the scene.
  for (const f of sky.fireflies) {
    const x = (f.x + 0.02 * Math.sin(now / 5200 * f.drift + f.phase)) * w;
    const y = (f.y + 0.015 * Math.cos(now / 6100 * f.drift + f.phase)) * h;
    const glow = 0.22 + 0.18 * Math.sin(now / 1500 + f.phase);
    ctx.fillStyle = `rgba(220, 235, 180, ${(glow * (1 - dim * 0.4)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Settled-count dots under the disc: seven small lights, one per star.
  const dotsY = g.cy + g.haloOuter + 26;
  for (let i = 0; i < WEDGE_COUNT; i += 1) {
    const x = g.cx + (i - (WEDGE_COUNT - 1) / 2) * 22;
    ctx.fillStyle = puzzle.settled[i]
      ? 'rgba(240, 205, 120, 0.95)'
      : 'rgba(200, 205, 230, 0.28)';
    ctx.beginPath();
    ctx.arc(x, dotsY, puzzle.settled[i] ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // The dimming veil: the scene darkens smoothly as stars settle.
  if (dim > 0) {
    ctx.fillStyle = `rgba(4, 6, 18, ${(dim * 0.62).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }
}

// The closing screen: one soft circle breathing in and out, its words
// beneath it, and a row of dots for the four breaths.
export function drawBreath(ctx, g, now, breath, dim) {
  const { w, h } = g;
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0a0e22');
  grad.addColorStop(1, '#04050f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  for (const s of breathStars) {
    const tw = 0.75 + 0.25 * Math.sin(now / 1600 + s.phase);
    ctx.fillStyle = `rgba(226, 230, 255, ${(s.base * tw * 0.25).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  const scale = breathScale(breath);
  const radius = g.R * 0.62 * scale;
  ctx.save();
  ctx.shadowColor = 'rgba(190, 200, 255, 0.5)';
  ctx.shadowBlur = 42;
  const fill = ctx.createRadialGradient(g.cx, g.cy, radius * 0.2, g.cx, g.cy, radius);
  fill.addColorStop(0, 'rgba(214, 222, 255, 0.20)');
  fill.addColorStop(1, 'rgba(214, 222, 255, 0.02)');
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(g.cx, g.cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(216, 222, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(g.cx, g.cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(232, 228, 210, 0.92)';
  ctx.font = '300 30px Georgia, "Times New Roman", serif';
  ctx.fillText(breathLabel(breath), g.cx, g.cy + g.R * 0.62 + 52);
  ctx.font = '300 15px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(200, 205, 230, 0.55)';
  ctx.fillText('four slow breaths, then sleep', g.cx, g.cy + g.R * 0.62 + 82);

  for (let i = 0; i < BREATH_COUNT; i += 1) {
    const x = g.cx + (i - (BREATH_COUNT - 1) / 2) * 26;
    const y = g.cy + g.R * 0.62 + 112;
    ctx.fillStyle = i < breath.breath || breath.done
      ? 'rgba(240, 205, 120, 0.95)'
      : 'rgba(200, 205, 230, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (breath.done) {
    ctx.font = '300 15px Georgia, "Times New Roman", serif';
    ctx.fillStyle = 'rgba(200, 205, 230, 0.6)';
    ctx.fillText('the night is yours — rest now', g.cx, g.cy + g.R * 0.62 + 146);
  }
  if (dim > 0) {
    ctx.fillStyle = `rgba(4, 6, 18, ${(dim * 0.25).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }
}

// The breath screen keeps its own faint stars so it never depends on the
// session sky; they are built from the same fixed seed.
const breathStars = (() => {
  const rng = mulberry32(20261129);
  const stars = [];
  for (let i = 0; i < 60; i += 1) {
    stars.push({ x: rng(), y: rng(), r: range(rng, 0.5, 1.4), base: range(rng, 0.2, 0.6), phase: range(rng, 0, Math.PI * 2) });
  }
  return stars;
})();
