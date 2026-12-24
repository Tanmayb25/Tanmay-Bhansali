import { Quaternion, Vector3, MathUtils } from 'three'

export const R = 0.55 // ball radius, in world units (about 5 units to the metre)
export const SUMMIT = 184
export const END = SUMMIT // the ball stops here; scrolling on opens the gallery
// On the trail the ball covers more ground for each bit of scrolling
const FOOT = 121, PACE = 2
const SAVED = (SUMMIT - FOOT) * (1 - 1 / PACE)
export const runAt = (u) => (u < FOOT ? u : u < SUMMIT - SAVED ? FOOT + (u - FOOT) * PACE : u + SAVED)
export const scrollFor = (run) => (run < FOOT ? run : run < SUMMIT ? FOOT + (run - FOOT) / PACE : run - SAVED)
export const CONES = [26, 32, 38, 44, 50]
export const CONE_Z = 0.1
export const TITLE_X = 14
export const AFTER_X = 66

// The staircase: grass stops at EDGE, then STEPS treads lead down to the court
export const EDGE = 76
export const RUN = 9
export const RISE = 1.7
export const STEPS = 5
export const COURT_X = EDGE + STEPS * RUN
export const COURT_Y = -(STEPS + 1) * RISE
export const stepX = (i) => EDGE + (i + 0.5) * RUN
export const floorAt = (x) => (x < EDGE ? 0 : -(Math.min(STEPS, Math.floor((x - EDGE) / RUN)) + 1) * RISE)

const { smoothstep, clamp } = MathUtils

// The trail: height gained above the foot of the stairs, and how the path wanders
export const STONES = [156, 166, 175] // rocks the ball skips over
export function climb(x) {
  const t = clamp((x - 127) / (SUMMIT - 128), 0, 1)
  const over = Math.max(0, x - SUMMIT - 1)
  return 16 * (0.35 * t + 0.65 * t * t * (3 - 2 * t)) + 1.3 * Math.sin(x * 0.55) * t * (1 - t) - 0.5 * over ** 1.2
}
export const trailZ = (x) => 1.4 + 0.75 * Math.sin((x - 128) * 0.2) * smoothstep(x, 128, 138) * (1 - smoothstep(x, 168, 180))

// The ball's whole run is a pure function of s, so scrolling back rewinds it exactly.
export function ballAt(s, startX, out) {
  const x = s + startX * (1 - smoothstep(s, 0, 11))
  const inDrill = smoothstep(s, 19, 24) * (1 - smoothstep(s, 52, 57))
  const base = MathUtils.lerp(1.3, CONE_Z, smoothstep(s, 6, 22)) + 1.3 * smoothstep(s, 53, 62)
  // small push-and-catch-up, like a touch on the ball between cones
  const touch = 0.22 * Math.sin((Math.PI * (s - 26)) / 3) * inDrill
  if (x > COURT_X) {
    let hop = 0
    for (const r of STONES) { const k = (x - r) / 2.1; if (Math.abs(k) < 1) hop = 1.15 * (1 - k * k) }
    return out.set(x, COURT_Y + climb(x) + R + bounce(x) + hop, trailZ(x))
  }
  out.set(x + touch, floorAt(x) + R + bounce(x), base + 1.5 * Math.cos((Math.PI * (s - 26)) / 6) * inDrill)
  return out
}

// Height above the tread: drop off the edge, two dying bounces, then roll to the next edge
function bounce(x) {
  if (x < EDGE) return 0
  const u = x - EDGE - Math.min(STEPS, Math.floor((x - EDGE) / RUN)) * RUN
  if (u < 2.1) return RISE * (1 - (u / 2.1) ** 2)
  const arc = (from, len, h) => { const k = (u - from) / len; return 4 * h * k * (1 - k) }
  if (u < 4.9) return arc(2.1, 2.8, 0.95)
  if (u < 6.4) return arc(4.9, 1.5, 0.26)
  return 0
}

// Rolling without slipping: accumulate rotation along the path once, then look it up.
export function buildRoll(startX) {
  const step = 0.04
  const n = Math.ceil(END / step) + 2
  const table = [new Quaternion()]
  const a = new Vector3(), b = new Vector3(), axis = new Vector3(), dq = new Quaternion()
  ballAt(0, startX, a)
  for (let i = 1; i < n; i++) {
    ballAt(i * step, startX, b)
    const dx = b.x - a.x, dz = b.z - a.z
    const d = Math.hypot(dx, dz)
    if (d > 1e-7) dq.setFromAxisAngle(axis.set(dz / d, 0, -dx / d), d / R)
    else dq.identity()
    table.push(dq.clone().multiply(table[i - 1]).normalize())
    a.copy(b)
  }
  return (s, out) => {
    const f = MathUtils.clamp(s / step, 0, n - 1.001)
    const i = Math.floor(f)
    return out.slerpQuaternions(table[i], table[i + 1], f - i)
  }
}
