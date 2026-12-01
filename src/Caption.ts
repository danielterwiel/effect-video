import * as Fx from "./Fx.ts"
import type { Chunk } from "./Narration.ts"
import { chunkAt } from "./Narration.ts"
import { clamp01, Easing, window } from "./Timing.ts"

export const rounded = `"SF Pro Rounded", "Arial Rounded MT Bold", "Helvetica Neue", system-ui, sans-serif`

const outlined = (
  x: number,
  y: number,
  content: string,
  font: string,
  fill: string,
  ink: string,
  thickness: number
): Array<Fx.Shape> => {
  const ring: Array<Fx.Shape> = []
  const steps = 16
  for (let i = 0; i < steps; i++) {
    const angle = (i / steps) * Math.PI * 2
    ring.push(Fx.label({
      x: x + Math.cos(angle) * thickness,
      y: y + Math.sin(angle) * thickness,
      content,
      font,
      fill: ink,
      align: "center",
      baseline: "middle"
    }))
  }
  return [...ring, Fx.label({ x, y, content, font, fill, align: "center", baseline: "middle" })]
}

export interface CaptionOptions {
  readonly x: number
  readonly y: number
  readonly size?: number
  readonly fill?: string
  readonly ink?: string
}

export const caption = (chunks: ReadonlyArray<Chunk>, time: number, options: CaptionOptions): Array<Fx.Shape> => {
  const chunk = chunkAt(chunks, time)
  if (chunk === undefined) return []
  const size = options.size ?? 64
  const pop = window(time, chunk.start, 0.16, Easing.emilOut)
  return [
    Fx.layer({
      translate: { x: options.x, y: options.y },
      scale: 0.86 + 0.14 * pop,
      opacity: clamp01(pop * 2),
      glow: { color: "rgba(0,0,0,0.45)", blur: size * 0.3, y: size * 0.05 },
      shapes: outlined(0, 0, chunk.text, `800 ${size}px ${rounded}`, options.fill ?? "#ffffff", options.ink ?? "#1d1d24", size * 0.06)
    })
  ]
}

export interface CalloutOptions {
  readonly x: number
  readonly y: number
  readonly text: string
  readonly time: number
  readonly start: number
  readonly end?: number
  readonly size?: number
  readonly fill?: string
  readonly ink?: string
  readonly rotate?: number
}

export const callout = (options: CalloutOptions): Array<Fx.Shape> => {
  const enter = window(options.time, options.start, 0.32, Easing.outBack)
  const leave = window(options.time, options.end ?? Infinity, 0.2, Easing.emilOut)
  if (enter <= 0 || leave >= 1) return []
  const size = options.size ?? 72
  const font = `900 ${size}px ${rounded}`
  const rows = options.text.toUpperCase().split("\n")
  const shapes = rows.flatMap((row, index) =>
    outlined(0, (index - (rows.length - 1) / 2) * size * 1.08, row, font, options.fill ?? "#ffc21a", options.ink ?? "#2a1f05", size * 0.08)
  )
  return [
    Fx.layer({
      translate: { x: options.x, y: options.y },
      rotate: options.rotate ?? -0.04,
      scale: Math.max(0, enter) * (1 - 0.3 * leave),
      opacity: clamp01(enter * 3) * (1 - leave),
      shapes
    })
  ]
}
