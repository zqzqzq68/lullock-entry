// The closing breathing cue: four slow breaths, then the session is done.
// One breath is four seconds in, a two-second hold, six seconds out —
// twelve seconds a breath, forty-eight seconds in all. Nothing here can be
// hurried or failed; the circle simply grows and shrinks, and the words say
// which way to breathe.

export const BREATH_COUNT = 4;
export const INHALE_SECONDS = 4;
export const HOLD_SECONDS = 2;
export const EXHALE_SECONDS = 6;
const BREATH_SECONDS = INHALE_SECONDS + HOLD_SECONDS + EXHALE_SECONDS;

export function createBreath() {
  return { breath: 0, elapsed: 0, done: false };
}

export function updateBreath(breath, dt) {
  if (breath.done) return;
  breath.elapsed += dt;
  while (breath.elapsed >= BREATH_SECONDS && !breath.done) {
    breath.elapsed -= BREATH_SECONDS;
    breath.breath += 1;
    if (breath.breath >= BREATH_COUNT) {
      breath.done = true;
      breath.elapsed = 0;
    }
  }
}

// 0 at the start of an inhale, 1 at the fullest point, back to 0 at the
// end of the exhale. The drawn circle follows this number.
export function breathScale(breath) {
  const t = breath.elapsed;
  if (t < INHALE_SECONDS) {
    const u = t / INHALE_SECONDS;
    return 0.62 + 0.38 * (u * u * (3 - 2 * u));
  }
  if (t < INHALE_SECONDS + HOLD_SECONDS) return 1;
  const u = (t - INHALE_SECONDS - HOLD_SECONDS) / EXHALE_SECONDS;
  return 1 - 0.38 * (u * u * (3 - 2 * u));
}

// The words under the circle right now.
export function breathLabel(breath) {
  if (breath.done) return 'sleep well';
  const t = breath.elapsed;
  if (t < INHALE_SECONDS) return 'breathe in…';
  if (t < INHALE_SECONDS + HOLD_SECONDS) return 'hold…';
  return 'breathe out…';
}

// How far through the current breath the sound should swell: 0 at the
// edges, 1 at the fullest point. The pad follows it, so the quiet itself
// breathes.
export function breathSwell(breath) {
  return breathScale(breath);
}
