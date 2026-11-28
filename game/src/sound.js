// Sound for Lullock, made entirely in the browser with WebAudio: a low,
// slow pad that hums underneath the session and a soft chime each time a
// star settles. There are no audio files. The sound starts only after the
// player presses Begin (browsers require a gesture), and it quiets as the
// scene dims: the pad falls to a whisper and the chimes grow softer, never
// louder, as the night deepens.

export function createSound() {
  return {
    ctx: null,
    master: null,
    padGain: null,
    muted: false,
    // 0 when the scene is bright, 1 when it is fully dimmed.
    quiet: 0,
  };
}

// Build the audio graph on the first user gesture. Safe to call twice.
export function ensureSound(sound) {
  if (sound.ctx) {
    if (sound.ctx.state === 'suspended') sound.ctx.resume();
    return;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = sound.muted ? 0 : 0.9;
  master.connect(ctx.destination);

  // The pad: two low sines a fifth apart through a dark lowpass, with a
  // very slow wobble on the filter so the hum never sits perfectly still.
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  filter.Q.value = 0.6;
  const padGain = ctx.createGain();
  padGain.gain.value = 0.05;
  filter.connect(padGain);
  padGain.connect(master);
  for (const freq of [110, 164.81]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    osc.detune.value = freq === 110 ? -4 : 3;
    osc.connect(filter);
    osc.start();
  }
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.05;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 140;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  lfo.start();

  sound.ctx = ctx;
  sound.master = master;
  sound.padGain = padGain;
  applyQuiet(sound, 1);
}

// The dimming curve, applied to the pad: from a soft hum down to a
// whisper. swell (0..1) lets the pad breathe with the closing cue.
export function applyQuiet(sound, swell = 1) {
  if (!sound.ctx) return;
  const q = sound.quiet;
  const level = 0.05 * (1 - 0.62 * q) * (0.82 + 0.28 * swell);
  sound.padGain.gain.setTargetAtTime(level, sound.ctx.currentTime, 0.8);
}

// One soft chime: a sine with a faint overtone, fading over three slow
// seconds. The note comes from the wedge that settled; the volume falls
// as the night deepens, so later chimes are quieter than the first.
export function chime(sound, freq) {
  if (!sound.ctx || sound.muted) return;
  const ctx = sound.ctx;
  const now = ctx.currentTime;
  const gain = ctx.createGain();
  const peak = 0.11 * (1 - 0.35 * sound.quiet);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(peak, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0004, now + 3);
  gain.connect(sound.master);
  for (const [f, a] of [[freq, 1], [freq * 2, 0.22]]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = f;
    const og = ctx.createGain();
    og.gain.value = a;
    osc.connect(og);
    og.connect(gain);
    osc.start(now);
    osc.stop(now + 3.1);
  }
}

export function setMuted(sound, muted) {
  sound.muted = muted;
  if (sound.master && sound.ctx) {
    sound.master.gain.setTargetAtTime(muted ? 0 : 0.9, sound.ctx.currentTime, 0.1);
  }
}
