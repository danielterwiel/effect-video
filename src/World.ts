import type * as Composition from "./Composition.ts"
import * as Fx from "./Fx.ts"
import { clamp01, Easing, window } from "./Timing.ts"

export interface Camera {
  readonly x: number
  readonly y: number
  readonly zoom: number
}

export interface Shot extends Camera {
  readonly at: number
  readonly move?: number
  readonly easing?: Easing
}

const blend = (from: Camera, to: Camera, p: number): Camera => ({
  x: from.x + (to.x - from.x) * p,
  y: from.y + (to.y - from.y) * p,
  zoom: Math.exp(Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * p)
})

export const cameraAt = (time: number, shots: ReadonlyArray<Shot>): Camera => {
  const first = shots[0]
  if (first === undefined) throw new Error("cameraAt needs at least one shot")
  let camera: Camera = first
  for (const shot of shots.slice(1)) {
    if (time < shot.at) break
    camera = blend(camera, shot, window(time, shot.at, shot.move ?? 1, shot.easing ?? Easing.emilInOut))
  }
  return camera
}

export const view = (frame: Composition.Frame, camera: Camera, shapes: ReadonlyArray<Fx.Shape>): Fx.Shape =>
  Fx.layer({
    translate: { x: frame.width / 2 - camera.x * camera.zoom, y: frame.height / 2 - camera.y * camera.zoom },
    scale: camera.zoom,
    shapes
  })

export const toScreen = (frame: Composition.Frame, camera: Camera, x: number, y: number): { x: number; y: number } => ({
  x: frame.width / 2 + (x - camera.x) * camera.zoom,
  y: frame.height / 2 + (y - camera.y) * camera.zoom
})

export interface ArrowOptions {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
  readonly width: number
  readonly fill: Fx.Fill
  readonly ink?: string
  readonly progress?: number
}

export const arrow = (options: ArrowOptions): Array<Fx.Shape> => {
  const p = clamp01(options.progress ?? 1)
  const length = Math.hypot(options.x1 - options.x0, options.y1 - options.y0) * p
  if (length < 1) return []
  const angle = Math.atan2(options.y1 - options.y0, options.x1 - options.x0)
  const half = options.width / 2
  const head = Math.min(length, options.width * 1.6)
  const shaft = length - head
  return [
    Fx.layer({
      translate: { x: options.x0, y: options.y0 },
      rotate: angle,
      shapes: [
        Fx.trace({
          commands: [
            Fx.moveTo(0, -half),
            Fx.lineTo(shaft, -half),
            Fx.lineTo(shaft, -half * 2.1),
            Fx.lineTo(length, 0),
            Fx.lineTo(shaft, half * 2.1),
            Fx.lineTo(shaft, half),
            Fx.lineTo(0, half),
            Fx.close
          ],
          fill: options.fill,
          stroke: options.ink ?? "#1d1d24",
          lineWidth: Math.max(2, options.width * 0.18)
        })
      ]
    })
  ]
}

export type Mark = "check" | "cross"

export const stamp = (mark: Mark, x: number, y: number, radius: number, time: number, start: number): Array<Fx.Shape> => {
  const pop = window(time, start, 0.3, Easing.outBack)
  if (pop <= 0) return []
  const draw = window(time, start + 0.12, 0.25, Easing.emilOut)
  const r = radius * 0.5
  const strokes = mark === "check"
    ? [[Fx.moveTo(-r, 0), Fx.lineTo(-r * 0.25, r * 0.7), Fx.lineTo(r, -r * 0.7)]]
    : [[Fx.moveTo(-r, -r), Fx.lineTo(r, r)], [Fx.moveTo(r, -r), Fx.lineTo(-r, r)]]
  return [
    Fx.layer({
      translate: { x, y },
      scale: Math.max(0, pop),
      shapes: [
        Fx.disc({ x: 0, y: 0, radius, fill: mark === "check" ? "#2fbf5b" : "#e5484d", stroke: "#1d1d24", lineWidth: radius * 0.12 }),
        ...strokes.map((commands) => Fx.trace({ commands, stroke: "#ffffff", lineWidth: radius * 0.26, to: draw }))
      ]
    })
  ]
}
