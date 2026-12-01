import { Schema } from "effect"
import { Codec, EncodeOptions } from "./Encode.ts"

export const RenderRequest = Schema.Struct({
  compositionId: Schema.String,
  props: Schema.optional(Schema.Unknown),
  options: EncodeOptions
})
export type RenderRequest = typeof RenderRequest.Type

export const WorkerEvent = Schema.Union([
  Schema.TaggedStruct("Progress", {
    frame: Schema.Number,
    total: Schema.Number,
    elapsedMs: Schema.Number
  }),
  Schema.TaggedStruct("Done", {
    bytes: Schema.Uint8Array,
    codec: Codec,
    frames: Schema.Number,
    elapsedMs: Schema.Number,
    paintMs: Schema.Number
  }),
  Schema.TaggedStruct("Failed", { message: Schema.String })
])
export type WorkerEvent = typeof WorkerEvent.Type
