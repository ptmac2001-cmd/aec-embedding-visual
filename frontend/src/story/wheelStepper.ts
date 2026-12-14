/** Wheel distance (px) that counts as a scroll to the next step. Small, because a
 * single mouse-wheel notch on macOS can report only a few pixels. */
const WHEEL_THRESHOLD = 4
/** A pause this long between wheel events starts a new gesture. */
const GESTURE_GAP_MS = 200
/** Scroll that has not yet made a step is forgotten after this long. */
const FORGET_MS = 1000
/** While the wheel keeps turning, take another step this often. */
const REPEAT_MS = 650
/** Minimum time between two steps. */
const MIN_STEP_MS = 250

/**
 * Turns a stream of wheel events into single steps.
 *
 * - A new gesture (after a short pause, on a direction change, or when the
 *   wheel speeds up again) steps as soon as it has moved a few pixels, so
 *   one mouse notch is one step, in every browser and delta mode.
 * - A wheel that keeps turning takes another step every REPEAT_MS, as long as
 *   it is not slowing down. A trackpad flick's inertia tail slows down, so a
 *   flick is still exactly one step.
 *
 * Returns a function to call per wheel event with its time (ms) and deltas;
 * it answers 1 or -1 when the story should move, otherwise 0.
 */
export function createWheelStepper() {
  let lastWheel = -Infinity
  let lastAbs = 0
  let lastStep = -Infinity
  let peak = 0
  let acc = 0
  let accSince = -Infinity
  let stepped = false

  return (time: number, deltaY: number, deltaMode = 0): -1 | 0 | 1 => {
    const dy = deltaY * (deltaMode === 1 ? 40 : deltaMode === 2 ? 800 : 1)
    if (dy === 0) return 0
    const abs = Math.abs(dy)
    const flipped = acc !== 0 && Math.sign(dy) !== Math.sign(acc)
    const newGesture = time - lastWheel > GESTURE_GAP_MS || (abs > lastAbs * 1.6 && abs > 20) || flipped
    lastWheel = time
    lastAbs = abs
    if (flipped || time - accSince > FORGET_MS) {
      acc = 0
      accSince = time
    }
    if (newGesture) {
      stepped = false
      peak = 0
    }
    peak = Math.max(peak, abs)
    acc += dy
    if (time - lastStep < MIN_STEP_MS || Math.abs(acc) < WHEEL_THRESHOLD) return 0
    // Within a gesture that already stepped, only a wheel still turning at
    // full speed steps again
    if (stepped && (time - lastStep < REPEAT_MS || abs < peak * 0.6)) return 0
    stepped = true
    lastStep = time
    const dir = acc > 0 ? 1 : -1
    acc = 0
    accSince = time
    return dir
  }
}
