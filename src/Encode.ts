import type { Canvas } from "@effect/ui/html"
import { Effect, Exit, Schema } from "effect"
import {
  BufferTarget,
  CanvasSource,
  canEncodeVideo,
  Mp4OutputFormat,
  Output,
  Quality,
  QUALITY_HIGH,
  QUALITY_LOW,
  QUALITY_MEDIUM,
  type VideoCodec
} from "mediabunny"
import * as Composition from "./Composition.ts"
import * as Fx from "./Fx.ts"

export const Codec = Schema.Literals(["avc", "hevc", "vp9", "av1"])
export type Codec = typeof Codec.Type

export const QualityLevel = Schema.Literals(["low", "medium", "high"])
export type QualityLevel = typeof QualityLevel.Type

export const Acceleration = Schema.Literals(["no-preference", "prefer-hardware", "prefer-software"])
export type Acceleration = typeof Acceleration.Type

export const LatencyMode = Schema.Literals(["quality", "realtime"])
export type LatencyMode = typeof LatencyMode.Type

export const EncodeOptions = Schema.Struct({
  codec: Schema.optional(Codec),
  acceleration: Schema.optional(Acceleration),
  latency: Schema.optional(LatencyMode),
  quality: Schema.optional(QualityLevel),
  from: Schema.optional(Schema.Int),
  to: Schema.optional(Schema.Int)
})
export type EncodeOptions = typeof EncodeOptions.Type

export class EncodeError extends Schema.TaggedError<EncodeError>()("EncodeError", {
  message: Schema.String
}) {}

export interface Progress {
  readonly frame: number
  readonly total: number
  readonly elapsedMs: number
}

export interface Encoded {
  readonly bytes: Uint8Array<ArrayBuffer>
  readonly codec: Codec
  readonly frames: number
  readonly elapsedMs: number
  readonly paintMs: number
}

const fallbackOrder: ReadonlyArray<Codec> = ["avc", "hevc", "vp9", "av1"]

const qualities: Record<QualityLevel, Quality> = {
  low: QUALITY_LOW,
  medium: QUALITY_MEDIUM,
  high: QUALITY_HIGH
}

const attempt = <A>(what: string, run: () => Promise<A>) =>
  Effect.tryPromise({
    try: run,
    catch: (cause) =>
      new EncodeError({ message: `${what}: ${cause instanceof Error ? cause.message : String(cause)}` })
  })

const loadImages = (sources: ReadonlyArray<string>) =>
  Effect.forEach(
    sources,
    (src) =>
      attempt(`load image ${src}`, async () => {
        const response = await fetch(src)
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        return [src, await createImageBitmap(await response.blob())] as const
      }),
    { concurrency: "unbounded" }
  ).pipe(Effect.map((entries) => new Map<string, Canvas.ImageSource>(entries)))

const defaultAcceleration: ReadonlyArray<Acceleration> = ["prefer-software", "no-preference"]

export interface Choice {
  readonly codec: Codec
  readonly acceleration: Acceleration
}

const pickCodec = (composition: Composition.Any, options: EncodeOptions, quality: Quality) =>
  Effect.gen(function*() {
    const codecs = options.codec === undefined
      ? fallbackOrder
      : [options.codec, ...fallbackOrder.filter((codec) => codec !== options.codec)]
    const accelerations = options.acceleration === undefined ? defaultAcceleration : [options.acceleration]
    const candidates = accelerations.flatMap((acceleration) => codecs.map((codec) => ({ codec, acceleration })))
    const supported = yield* attempt("probe codecs", () =>
      Promise.all(candidates.map(({ acceleration, codec }) =>
        canEncodeVideo(codec as VideoCodec, {
          width: composition.width,
          height: composition.height,
          frameRate: composition.fps,
          quality,
          hardwareAcceleration: acceleration
        })
      )))
    const choice = candidates.find((_, i) => supported[i])
    if (choice === undefined) {
      return yield* new EncodeError({
        message: `this browser can encode none of ${codecs.join(", ")} at ${composition.width}x${composition.height}`
      })
    }
    return choice satisfies Choice
  })

const progressIntervalMs = 100

export const encode = Effect.fn("encode")(function*(
  composition: Composition.Any,
  props: unknown,
  options: EncodeOptions,
  onProgress: (progress: Progress) => void = () => {}
) {
  const start = Math.max(0, options.from ?? 0)
  const end = Math.min(composition.durationInFrames, options.to ?? composition.durationInFrames)
  if (end <= start) return yield* new EncodeError({ message: `empty frame range ${start}..${end}` })
  const quality = qualities[options.quality ?? "high"]
  const images = yield* loadImages(composition.images ?? [])
  const { acceleration, codec } = yield* pickCodec(composition, options, quality)

  const { width, height, fps } = composition
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext("2d", { alpha: false })
  if (context === null) return yield* new EncodeError({ message: "no 2D context on OffscreenCanvas" })

  const target = new BufferTarget()
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target })
  const source = new CanvasSource(canvas, {
    codec,
    quality,
    keyFrameInterval: 2,
    latencyMode: options.latency ?? "quality",
    hardwareAcceleration: acceleration
  })
  output.addVideoTrack(source, { frameRate: fps })

  yield* Effect.acquireRelease(
    attempt("start output", () => output.start()),
    (_, exit) => Exit.isSuccess(exit) ? Effect.void : Effect.promise(() => output.cancel())
  )

  const lookup = (src: string) => images.get(src)
  const began = performance.now()
  let reported = began
  const total = end - start
  let paintMs = 0
  for (let frame = start; frame < end; frame++) {
    const paintStart = performance.now()
    Fx.paint(
      context,
      { width, height, shapes: composition.scene(Composition.frameAt(composition, frame), props) },
      lookup
    )
    paintMs += performance.now() - paintStart
    yield* attempt(`encode frame ${frame}`, () => source.add((frame - start) / fps, 1 / fps))
    const now = performance.now()
    if (now - reported >= progressIntervalMs) {
      reported = now
      onProgress({ frame: frame - start + 1, total, elapsedMs: now - began })
    }
  }
  yield* attempt("finalize", () => output.finalize())
  const elapsedMs = performance.now() - began
  onProgress({ frame: total, total, elapsedMs })
  const buffer = target.buffer
  if (buffer === null) return yield* new EncodeError({ message: "the muxer wrote no bytes" })
  return { bytes: new Uint8Array(buffer), codec, frames: total, elapsedMs, paintMs } satisfies Encoded
}, Effect.scoped)
