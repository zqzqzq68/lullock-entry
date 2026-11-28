// The puzzle itself: one slow ring of seven wedges around a small moon.
// Each wedge carries a little constellation and belongs to one slot of the
// disc. Turning the ring one step is the only move; it is deliberately
// unhurried (about a second and a half per step), and a wedge settles into
// its slot with a soft chime the moment the ring comes to rest on it.
//
// Why seven wedges: with seven slots, the home of each wedge falls on a
// different ring position, so exactly one star settles per stop and the
// session is seven slow turns long. (With an even count that neat mapping
// does not exist.) One wedge begins already home, so the player finds six
// more; the session never fails and never rushes.

export const WEDGE_COUNT = 7;
export const STEP = (Math.PI * 2) / WEDGE_COUNT;

// Home slot of each wedge: wedge i belongs to slot HOME_SLOTS[i]. This is
// the doubling map on seven slots, so wedge i sits at home exactly when
// the ring offset equals (HOME_SLOTS[i] - i) mod 7, a different offset for
// every wedge.
export const HOME_SLOTS = [1, 3, 5, 0, 2, 4, 6];

// A soft pentatonic ladder, one note per wedge, low to high around the ring.
export const WEDGE_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66];

export const TURN_SECONDS = 1.4;

export function createPuzzle() {
  const puzzle = {
    // Integer ring position; wedge i rests at slot (i + offset) mod 7.
    offset: 0,
    // While a turn is running: { from, to, elapsed } with from/to integers.
    turn: null,
    // A turn queued while another is running (at most one waits).
    pending: 0,
    // settled[i] is true once wedge i has found its slot.
    settled: new Array(WEDGE_COUNT).fill(false),
    // The wedge that settled on the most recent stop, or -1.
    justSettled: -1,
  };
  // The wedge at home on the starting offset begins settled: one star is
  // already home when the session opens, and six remain to be found.
  for (let i = 0; i < WEDGE_COUNT; i += 1) {
    if ((i + puzzle.offset) % WEDGE_COUNT === HOME_SLOTS[i]) {
      puzzle.settled[i] = true;
    }
  }
  return puzzle;
}

// The slot wedge i currently occupies, counting a turn in progress as a
// fractional slide between its two end positions. Settled wedges stay put.
export function wedgeSlot(puzzle, i) {
  if (puzzle.settled[i]) return HOME_SLOTS[i];
  let slot = (i + puzzle.offset) % WEDGE_COUNT;
  if (puzzle.turn) {
    const t = easeInOut(Math.min(1, puzzle.turn.elapsed / TURN_SECONDS));
    slot += puzzle.turn.dir * t;
  }
  return ((slot % WEDGE_COUNT) + WEDGE_COUNT) % WEDGE_COUNT;
}

// The angle (radians, 0 at the top, clockwise) of a slot's centre.
export function slotAngle(slot) {
  return -Math.PI / 2 + slot * STEP;
}

// Ask the ring to turn one step: dir +1 clockwise, -1 the other way.
// Returns false when a turn is already running (the request waits instead)
// or when every wedge has settled.
export function requestTurn(puzzle, dir) {
  if (settledCount(puzzle) === WEDGE_COUNT) return false;
  if (puzzle.turn) {
    puzzle.pending = dir;
    return true;
  }
  puzzle.turn = { from: puzzle.offset, to: puzzle.offset + dir, dir, elapsed: 0 };
  return true;
}

// Advance the puzzle by dt seconds. Returns the wedge that settled on a
// stop this tick, or -1 when nothing settled.
export function updatePuzzle(puzzle, dt) {
  puzzle.justSettled = -1;
  if (!puzzle.turn) return -1;
  puzzle.turn.elapsed += dt;
  if (puzzle.turn.elapsed < TURN_SECONDS) return -1;
  puzzle.offset = ((puzzle.turn.to % WEDGE_COUNT) + WEDGE_COUNT) % WEDGE_COUNT;
  puzzle.turn = null;
  const settled = settleAtRest(puzzle);
  if (puzzle.pending !== 0) {
    const dir = puzzle.pending;
    puzzle.pending = 0;
    requestTurn(puzzle, dir);
  }
  return settled;
}

// At rest, any unsettled wedge sitting on its home slot settles there.
function settleAtRest(puzzle) {
  for (let i = 0; i < WEDGE_COUNT; i += 1) {
    if (!puzzle.settled[i] && (i + puzzle.offset) % WEDGE_COUNT === HOME_SLOTS[i]) {
      puzzle.settled[i] = true;
      puzzle.justSettled = i;
      return i;
    }
  }
  return -1;
}

export function settledCount(puzzle) {
  let n = 0;
  for (let i = 0; i < WEDGE_COUNT; i += 1) if (puzzle.settled[i]) n += 1;
  return n;
}

// The wedges that would settle if the ring turned one step in each
// direction from rest: the two slots a player might aim for next. Both are
// -1 while a turn is running.
export function nextSettlingWedges(puzzle) {
  if (puzzle.turn) return [-1, -1];
  const out = [];
  for (const dir of [1, -1]) {
    const next = ((puzzle.offset + dir) % WEDGE_COUNT + WEDGE_COUNT) % WEDGE_COUNT;
    let found = -1;
    for (let i = 0; i < WEDGE_COUNT; i += 1) {
      if (!puzzle.settled[i] && (i + next) % WEDGE_COUNT === HOME_SLOTS[i]) found = i;
    }
    out.push(found);
  }
  return out;
}

// Which wedge, if any, covers a point at polar coordinates (angle, radius)
// from the disc centre. Used for tap-to-hear: a tap on a wedge plays its
// note without moving anything.
export function wedgeAtPoint(puzzle, angle, radius, inner, outer) {
  if (radius < inner || radius > outer) return -1;
  const slot = Math.floor((((angle + Math.PI / 2) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / STEP);
  for (let i = 0; i < WEDGE_COUNT; i += 1) {
    const s = wedgeSlot(puzzle, i);
    const d = Math.abs(((s - slot) % WEDGE_COUNT + WEDGE_COUNT) % WEDGE_COUNT);
    const dist = Math.min(d, WEDGE_COUNT - d);
    if (dist < 0.5) return i;
  }
  return -1;
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
