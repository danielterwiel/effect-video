export type Easing = (t: number) => number

export const clamp01 = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t)

export const bezier = (x1: number, y1: number, x2: number, y2: number): Easing => {
  const cx = 3 * x1
  const bx = 3 * (x2 - x1) - cx
  const ax = 1 - cx - bx
  const cy = 3 * y1
  const by = 3 * (y2 - y1) - cy
  const ay = 1 - cy - by
  const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t
  const sampleY = (t: number) => ((ay * t + by) * t + cy) * t
  const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx
  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    let t = x
    for (let i = 0; i < 8; i++) {
      const error = sampleX(t) - x
      const slope = slopeX(t)
      if (Math.abs(error) < 1e-7) return sampleY(t)
      if (Math.abs(slope) < 1e-6) break
      t -= error / slope
    }
    let low = 0
    let high = 1
    t = x
    for (let i = 0; i < 30; i++) {
      const value = sampleX(t)
      if (Math.abs(value - x) < 1e-7) break
      if (value < x) low = t
      else high = t
      t = (low + high) / 2
    }
    return sampleY(t)
  }
}

export const Easing = {
  linear: (t: number) => t,
  inQuad: (t: number) => t * t,
  outQuad: (t: number) => t * (2 - t),
  inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t),
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inOutCubic: (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
  emilOut: bezier(0.23, 1, 0.32, 1),
  emilInOut: bezier(0.77, 0, 0.175, 1),
  drawer: bezier(0.32, 0.72, 0, 1),
  outBack: (t: number) => {
    const c1 = 1.70158
    const c3 = c1 + 1
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2
  }
} satisfies Record<string, Easing>

export interface InterpolateOptions {
  readonly easing?: Easing
  readonly clamp?: boolean
}

export const interpolate = (
  value: number,
  input: readonly [number, number],
  output: readonly [number, number],
  options: InterpolateOptions = {}
): number => {
  const [inStart, inEnd] = input
  const [outStart, outEnd] = output
  const raw = inEnd === inStart ? 1 : (value - inStart) / (inEnd - inStart)
  const t = options.clamp === false ? raw : clamp01(raw)
  return outStart + (outEnd - outStart) * (options.easing ?? Easing.linear)(t)
}

export interface SpringOptions {
  readonly frame: number
  readonly fps: number
  readonly from?: number
  readonly to?: number
  readonly stiffness?: number
  readonly damping?: number
  readonly mass?: number
  readonly delay?: number
}

export const spring = (options: SpringOptions): number => {
  const from = options.from ?? 0
  const to = options.to ?? 1
  const t = (options.frame - (options.delay ?? 0)) / options.fps
  if (t <= 0) return from
  const stiffness = options.stiffness ?? 100
  const damping = options.damping ?? 10
  const mass = options.mass ?? 1
  const omega = Math.sqrt(stiffness / mass)
  const zeta = damping / (2 * Math.sqrt(stiffness * mass))
  const x0 = from - to
  if (zeta < 1) {
    const omegaD = omega * Math.sqrt(1 - zeta * zeta)
    const decay = Math.exp(-zeta * omega * t)
    return to + decay *
        (x0 * Math.cos(omegaD * t) +
          ((zeta * omega * x0) / omegaD) * Math.sin(omegaD * t))
  }
  if (zeta === 1) return to + Math.exp(-omega * t) * (x0 + omega * x0 * t)
  const root = Math.sqrt(zeta * zeta - 1)
  const r1 = -omega * (zeta - root)
  const r2 = -omega * (zeta + root)
  const c1 = (-r2 * x0) / (r1 - r2)
  return to + c1 * Math.exp(r1 * t) + (x0 - c1) * Math.exp(r2 * t)
}

export const stagger = (index: number, count: number, total: number, easing: Easing = Easing.outQuad): number =>
  count <= 1 ? 0 : easing(index / (count - 1)) * total

export const window = (time: number, start: number, duration: number, easing: Easing = Easing.linear): number =>
  easing(clamp01((time - start) / duration))
