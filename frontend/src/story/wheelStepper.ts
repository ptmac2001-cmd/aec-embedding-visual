/** Wheel distance (px) within one gesture that counts as a scroll to the next step. */
const WHEEL_THRESHOLD = 30
/** A pause this long between wheel events starts a new gesture. */
const GESTURE_GAP_MS = 220
/** Minimum time between two steps, so one flick never skips a step. */
const MIN_STEP_MS = 250

/**
 * Turns a stream of wheel events into single steps. One gesture (a trackpad
 * flick with its long inertia tail, or a quick burst of mouse-wheel notches)
 * moves exactly one step. A gesture ends after a short pause, when the wheel
 * speeds up again (a new push during an inertia tail), or when the direction
 * flips. Line and page delta modes are normalized so one mouse notch is enough
 * in every browser.
 *
 * Returns a function to call per wheel event with its time (ms) and deltas;
 * it answers 1 or -1 when the story should move, otherwise 0.
 */
export function createWheelStepper() {
  let lastWheel = -Infinity
  let lastAbs = 0
  let lastStep = -Infinity
  let acc = 0
  let stepped = false

  return (time: number, deltaY: number, deltaMode = 0): -1 | 0 | 1 => {
    const dy = deltaY * (deltaMode === 1 ? 40 : deltaMode === 2 ? 800 : 1)
    if (dy === 0) return 0
    const abs = Math.abs(dy)
    const newGesture =
      time - lastWheel > GESTURE_GAP_MS ||
      (abs > lastAbs * 1.6 && abs > 20) ||
      (acc !== 0 && Math.sign(dy) !== Math.sign(acc))
    lastWheel = time
    lastAbs = abs
    if (newGesture) {
      acc = 0
      stepped = false
    }
    if (stepped) return 0
    acc += dy
    if (Math.abs(acc) >= WHEEL_THRESHOLD && time - lastStep >= MIN_STEP_MS) {
      stepped = true
      lastStep = time
      return acc > 0 ? 1 : -1
    }
    return 0
  }
}
