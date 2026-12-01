import { Component, Mount } from "@effect/ui"
import { Effect, Schema, Stream } from "effect"
import * as Composition from "./Composition.ts"
import { compositionById } from "./compositions/index.ts"
import * as Fx from "./Fx.ts"

interface Args {
  readonly compositionId: string
  readonly frame: number
}

const draw = (canvas: HTMLCanvasElement, { compositionId, frame }: Args) => {
  const composition = compositionById(compositionId)
  if (composition === undefined) return
  if (canvas.width !== composition.width) canvas.width = composition.width
  if (canvas.height !== composition.height) canvas.height = composition.height
  const context = canvas.getContext("2d", { alpha: false })
  if (context === null) return
  Fx.paint(context, {
    width: composition.width,
    height: composition.height,
    shapes: composition.scene(Composition.frameAt(composition, frame), composition.defaultProps)
  })
}

export const Preview = Mount.make(
  "Preview",
  { args: { compositionId: Schema.String, frame: Schema.Number } },
  (canvas: HTMLCanvasElement, initial, changes) =>
    Effect.gen(function*() {
      draw(canvas, initial)
      yield* Stream.runForEach(changes, (args) => Effect.sync(() => draw(canvas, args)))
      return Component.noop
    })
)
