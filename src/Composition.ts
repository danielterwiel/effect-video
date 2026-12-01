import type { Schema } from "effect"
import type * as Fx from "./Fx.ts"

export interface Frame {
  readonly frame: number
  readonly time: number
  readonly fps: number
  readonly width: number
  readonly height: number
  readonly durationInFrames: number
}

export type Scene = ReadonlyArray<Fx.Shape>

export interface Composition<Props> {
  readonly id: string
  readonly title: string
  readonly width: number
  readonly height: number
  readonly fps: number
  readonly durationInFrames: number
  readonly props: Schema.Codec<Props, unknown>
  readonly defaultProps: Props
  readonly images?: ReadonlyArray<string>
  readonly scene: (frame: Frame, props: Props) => Scene
}

export type Any = Composition<any>

export const make = <Props>(composition: Composition<Props>): Composition<Props> =>
  composition

export const frameAt = (composition: Any, frame: number): Frame => ({
  frame,
  time: frame / composition.fps,
  fps: composition.fps,
  width: composition.width,
  height: composition.height,
  durationInFrames: composition.durationInFrames
})

export const sequence = (
  frame: Frame,
  from: number,
  durationInFrames: number,
  render: (local: Frame) => Scene
): Scene => {
  const local = frame.frame - from
  if (local < 0 || local >= durationInFrames) return []
  return render({
    ...frame,
    frame: local,
    time: local / frame.fps,
    durationInFrames
  })
}

export const series = (
  frame: Frame,
  parts: ReadonlyArray<readonly [durationInFrames: number, render: (local: Frame) => Scene]>
): Scene => {
  let from = 0
  for (const [durationInFrames, render] of parts) {
    if (frame.frame < from + durationInFrames) {
      return sequence(frame, from, durationInFrames, render)
    }
    from += durationInFrames
  }
  return []
}

export const durationSeconds = (composition: Any): number =>
  composition.durationInFrames / composition.fps
