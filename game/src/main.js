// Lullock's session: one slow rotating puzzle that dims and quiets as its
// stars settle, then closes on four slow breaths. There is no score, no
// timer, no fail state and no fast action.
//
// How a session goes:
//   title   — the moon turns slowly on its own; Begin starts the sound.
//   puzzle  — drag around the moon, use the arrow keys, or tap the turn
//             buttons; one slow step at a time. A star settles with a soft
//             chime whenever the ring comes to rest on its home. Tapping a
//             wedge plays its note without moving anything.
//   breath  — all seven stars home: four slow breaths, in-hold-out.
//   done    — "sleep well", with a gentle offer to begin once more.
//
// Screenshots: opening the page with ?shot=start, ?shot=dim or
// ?shot=breathe jumps straight to that moment (bright opening, the scene
// part-dimmed with stars settled, the breathing cue) at a fixed instant, so
// a screenshot shows the session as it goes. Shot mode draws one frame and
// starts no sound.

import {
  createPuzzle, requestTurn, updatePuzzle, settledCount, wedgeAtPoint,
  nextSettlingWedges, WEDGE_COUNT, WEDGE_NOTES, HOME_SLOTS, STEP,
} from './puzzle.js';
import { createBreath, updateBreath, breathSwell } from './breath.js';
import { createSound, ensureSound, chime, applyQuiet, setMuted } from './sound.js';
import { createSky, layout, drawSession, drawBreath } from './render.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const panel = document.getElementById('panel');
const beginBtn = document.getElementById('begin');
const hint = document.getElementById('hint');
const muteBtn = document.getElementById('mute');
const turnLeft = document.getElementById('turn-left');
const turnRight = document.getElementById('turn-right');
const againBtn = document.getElementById('again');

const sky = createSky();
const sound = createSound();
let puzzle = createPuzzle();
let breath = createBreath();
let state = 'title';
let dim = settledCount(puzzle) / WEDGE_COUNT;
let ripples = [];
let settlePause = 0;
let lastNow = 0;
let shotMode = null;

const HINTS = {
  title: 'one slow puzzle, then sleep — no score, no timer',
  puzzle: 'drag around the moon, or use ← → — a star settles when it finds its place',
  breath: '',
  done: '',
};

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function showOnly(phase) {
  state = phase;
  hint.textContent = HINTS[phase];
  panel.hidden = phase !== 'title';
  turnLeft.hidden = phase !== 'puzzle';
  turnRight.hidden = phase !== 'puzzle';
  againBtn.hidden = phase !== 'done';
}

function begin() {
  ensureSound(sound);
  showOnly('puzzle');
}

function beginAgain() {
  puzzle = createPuzzle();
  breath = createBreath();
  settlePause = 0;
  ripples = [];
  dim = settledCount(puzzle) / WEDGE_COUNT;
  showOnly('puzzle');
}

function turn(dir) {
  if (state !== 'puzzle') return;
  requestTurn(puzzle, dir);
}

// --- input: drag, tap, keys, buttons -------------------------------------

let drag = null;

function angleOf(event) {
  const rect = canvas.getBoundingClientRect();
  const g = layout(rect.width, rect.height);
  const x = event.clientX - rect.left - g.cx;
  const y = event.clientY - rect.top - g.cy;
  return { angle: Math.atan2(y, x), dist: Math.hypot(x, y), g };
}

canvas.addEventListener('pointerdown', (event) => {
  if (state !== 'puzzle') return;
  const { angle, dist } = angleOf(event);
  drag = { angle, dist, moved: 0, acc: 0, t0: performance.now() };
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener('pointermove', (event) => {
  if (!drag || state !== 'puzzle') return;
  const { angle, dist } = angleOf(event);
  let d = angle - drag.angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  drag.moved += Math.abs(d);
  drag.acc += d;
  drag.angle = angle;
  drag.dist = dist;
  if (Math.abs(drag.acc) >= STEP) {
    const dir = drag.acc > 0 ? 1 : -1;
    drag.acc -= dir * STEP;
    turn(dir);
  }
});

canvas.addEventListener('pointerup', (event) => {
  if (!drag) return;
  const wasTap = drag.moved < 0.1 && performance.now() - drag.t0 < 450;
  const { angle, dist } = angleOf(event);
  drag = null;
  if (!wasTap || state !== 'puzzle') return;
  const g = layout(canvas.clientWidth, canvas.clientHeight);
  const wedge = wedgeAtPoint(puzzle, angle, dist, g.inner, g.haloOuter);
  if (wedge < 0) return;
  const rect = canvas.getBoundingClientRect();
  ripples.push({ x: event.clientX - rect.left, y: event.clientY - rect.top, t0: performance.now() });
  chime(sound, WEDGE_NOTES[wedge]);
});

window.addEventListener('keydown', (event) => {
  if (state === 'title' && (event.key === 'Enter' || event.key === ' ')) {
    event.preventDefault();
    begin();
    return;
  }
  if (state !== 'puzzle') return;
  if (event.key === 'ArrowLeft' || event.key === 'a') turn(-1);
  if (event.key === 'ArrowRight' || event.key === 'd') turn(1);
});

beginBtn.addEventListener('click', begin);
againBtn.addEventListener('click', beginAgain);
turnLeft.addEventListener('click', () => turn(-1));
turnRight.addEventListener('click', () => turn(1));
muteBtn.addEventListener('click', () => {
  setMuted(sound, !sound.muted);
  muteBtn.textContent = sound.muted ? 'sound off' : 'sound on';
  muteBtn.setAttribute('aria-pressed', String(sound.muted));
});

// --- the loop --------------------------------------------------------------

function frame(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000 || 0);
  lastNow = now;
  const g = layout(canvas.clientWidth, canvas.clientHeight);

  if (state === 'title') {
    // The piece turns on its own, very slowly, while the player decides.
    drawSession(ctx, sky, g, now, puzzle, dim, [], ripples, now * 0.00005);
  } else if (state === 'puzzle') {
    const settled = updatePuzzle(puzzle, dt);
    if (settled >= 0) chime(sound, WEDGE_NOTES[settled]);
    const target = settledCount(puzzle) / WEDGE_COUNT;
    dim += (target - dim) * Math.min(1, dt * 0.7);
    sound.quiet = dim;
    applyQuiet(sound, 1);
    ripples = ripples.filter((r) => now - r.t0 < 1200);
    drawSession(ctx, sky, g, now, puzzle, dim, nextSettlingWedges(puzzle), ripples);
    if (settledCount(puzzle) === WEDGE_COUNT) {
      settlePause += dt;
      if (settlePause > 1.6) {
        breath = createBreath();
        showOnly('breath');
      }
    }
  } else {
    updateBreath(breath, dt);
    dim += (1 - dim) * Math.min(1, dt * 0.5);
    sound.quiet = dim;
    applyQuiet(sound, breathSwell(breath));
    drawBreath(ctx, g, now, breath, dim);
    if (breath.done && state !== 'done') showOnly('done');
  }
  requestAnimationFrame(frame);
}

// --- screenshots: one fixed frame per moment ------------------------------
// A shot is drawn again on every animation frame (and on resize) with the
// same fixed instant, so a late window resize — which clears a canvas —
// can never leave the screenshot blank.
let shotDraw = null;

function applyShot(shot) {
  shotMode = shot;
  document.body.classList.add('shot');
  const fixedNow = 4200;
  if (shot === 'dim') {
    // Four stars home, the scene part-dimmed: wedges 6, 0, 1 and 2 settled
    // (the starting star plus the first three turns), the ring at rest.
    state = 'puzzle';
    puzzle.settled = [true, true, true, false, false, false, true];
    puzzle.offset = 3;
    dim = 4 / WEDGE_COUNT;
    showOnly('puzzle');
    panel.hidden = true;
    shotDraw = () => {
      const g = layout(canvas.clientWidth, canvas.clientHeight);
      drawSession(ctx, sky, g, fixedNow, puzzle, dim, nextSettlingWedges(puzzle), [], 0);
    };
  } else if (shot === 'breathe') {
    state = 'breath';
    breath = createBreath();
    breath.elapsed = 2.0;
    dim = 1;
    showOnly('breath');
    panel.hidden = true;
    shotDraw = () => {
      const g = layout(canvas.clientWidth, canvas.clientHeight);
      drawBreath(ctx, g, fixedNow, breath, dim);
    };
  } else {
    // start: the bright opening, title showing, one star already home.
    state = 'title';
    showOnly('title');
    shotDraw = () => {
      const g = layout(canvas.clientWidth, canvas.clientHeight);
      drawSession(ctx, sky, g, fixedNow, puzzle, dim, [], [], 0);
    };
  }
  const redraw = () => {
    resize();
    shotDraw();
    requestAnimationFrame(redraw);
  };
  requestAnimationFrame(redraw);
}

// --- boot ------------------------------------------------------------------

resize();
window.addEventListener('resize', resize);
const shot = new URLSearchParams(window.location.search).get('shot');
if (shot === 'start' || shot === 'dim' || shot === 'breathe') {
  applyShot(shot);
} else {
  showOnly('title');
  requestAnimationFrame((now) => {
    lastNow = now;
    requestAnimationFrame(frame);
  });
}
