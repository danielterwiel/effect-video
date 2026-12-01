import { Command, Head, Subscription, UiSchema } from "@effect/ui"
import { Html, HtmlSubscription } from "@effect/ui/html"
import { Effect, Schema, Stream } from "effect"
import * as Composition from "./Composition.ts"
import { compositions, compositionById } from "./compositions/index.ts"
import { Codec } from "./Encode.ts"
import { Preview } from "./Preview.ts"
import * as RenderClient from "./RenderClient.ts"

export const CodecChoice = Schema.Literals(["auto", ...Codec.literals])
export type CodecChoice = typeof CodecChoice.Type

export const ExportStatus = Schema.Literals(["idle", "running", "finished", "failed"])

export const StudioModel = Schema.Struct({
  compositionId: Schema.String,
  position: Schema.Number,
  playing: Schema.Boolean,
  codec: CodecChoice,
  status: ExportStatus,
  job: Schema.Number,
  progressFrame: Schema.Number,
  progressTotal: Schema.Number,
  elapsedMs: Schema.Number,
  videoUrl: Schema.String,
  videoBytes: Schema.Number,
  videoCodec: Schema.String,
  error: Schema.String
})
export type StudioModel = typeof StudioModel.Type

export const StudioMessage = UiSchema.TaggedEnum({
  SelectedComposition: { id: Schema.String },
  SelectedCodec: { codec: CodecChoice },
  TickedFrame: { delta: Schema.Number },
  ClickedPlay: {},
  Seeked: { frame: Schema.Number },
  SteppedFrame: { by: Schema.Number },
  ClickedExport: {},
  ClickedCancel: {},
  ReportedProgress: { frame: Schema.Number, total: Schema.Number, elapsedMs: Schema.Number },
  FinishedExport: {
    url: Schema.String,
    bytes: Schema.Number,
    codec: Schema.String,
    frames: Schema.Number,
    elapsedMs: Schema.Number
  },
  FailedExport: { message: Schema.String }
})

export const RevokeVideoUrl = Command.make(
  "RevokeVideoUrl",
  { args: { url: Schema.String } },
  ({ url }) => Effect.sync(() => URL.revokeObjectURL(url))
)

const maxFrameMs = 100

const fallback = compositions[0]!

const current = (model: StudioModel): Composition.Any =>
  compositionById(model.compositionId) ?? fallback

const wrap = (position: number, duration: number): number =>
  ((position % duration) + duration) % duration

const currentFrame = (model: StudioModel): number => Math.floor(model.position)

export const initialModel = (compositionId: string = fallback.id): StudioModel => ({
  compositionId,
  position: 0,
  playing: false,
  codec: "auto",
  status: "idle",
  job: 0,
  progressFrame: 0,
  progressTotal: 0,
  elapsedMs: 0,
  videoUrl: "",
  videoBytes: 0,
  videoCodec: "",
  error: ""
})

const exportStream = (compositionId: string, codec: CodecChoice): Stream.Stream<typeof StudioMessage.Type> => {
  const composition = compositionById(compositionId) ?? fallback
  return RenderClient.render({
    compositionId,
    props: composition.defaultProps,
    options: codec === "auto" ? {} : { codec }
  }).pipe(
    Stream.map((event) =>
      event._tag === "Progress"
        ? StudioMessage.ReportedProgress(event)
        : StudioMessage.FinishedExport({
          url: URL.createObjectURL(new Blob([event.bytes as Uint8Array<ArrayBuffer>], { type: "video/mp4" })),
          bytes: event.bytes.byteLength,
          codec: event.codec,
          frames: event.frames,
          elapsedMs: event.elapsedMs
        })
    ),
    Stream.catch((error) => Stream.make(StudioMessage.FailedExport({ message: error.message })))
  )
}

const forgetVideo = { videoUrl: "", videoBytes: 0, videoCodec: "", error: "" }

const formatBytes = (bytes: number): string =>
  bytes > 1_000_000 ? `${(bytes / 1_000_000).toFixed(1)} MB` : `${(bytes / 1000).toFixed(0)} kB`

export const Studio = Html.component({
  name: "Studio",
  model: StudioModel,
  message: StudioMessage
}).make({
  init: () => initialModel(),
  update: {
    SelectedComposition: ($, { id }) => {
      const step = $.evolve({ ...initialModel(id), codec: $.model.codec })
      return $.model.videoUrl === "" ? step : step.run(RevokeVideoUrl.make({ url: $.model.videoUrl }).pipe(Command.asNoop))
    },
    SelectedCodec: ($, { codec }) => $.evolve({ codec }),
    TickedFrame: ($, { delta }) => {
      const composition = current($.model)
      const advance = (Math.min(delta, maxFrameMs) / 1000) * composition.fps
      return $.evolve({ position: (position) => wrap(position + advance, composition.durationInFrames) })
    },
    ClickedPlay: ($) => $.evolve({ playing: (playing) => !playing }),
    Seeked: ($, { frame }) => $.evolve({ position: wrap(frame, current($.model).durationInFrames), playing: false }),
    SteppedFrame: ($, { by }) =>
      $.evolve({
        position: (position) => wrap(Math.floor(position) + by, current($.model).durationInFrames),
        playing: false
      }),
    ClickedExport: ($) => {
      if ($.model.status === "running") return $.model
      const step = $.evolve({
        ...forgetVideo,
        status: "running",
        job: (job) => job + 1,
        progressFrame: 0,
        progressTotal: current($.model).durationInFrames,
        elapsedMs: 0
      })
      return $.model.videoUrl === "" ? step : step.run(RevokeVideoUrl.make({ url: $.model.videoUrl }).pipe(Command.asNoop))
    },
    ClickedCancel: ($) => $.evolve({ status: "idle" }),
    ReportedProgress: ($, { elapsedMs, frame, total }) =>
      $.evolve({ progressFrame: frame, progressTotal: total, elapsedMs }),
    FinishedExport: ($, { bytes, codec, elapsedMs, frames, url }) =>
      $.evolve({
        status: "finished",
        videoUrl: url,
        videoBytes: bytes,
        videoCodec: codec,
        progressFrame: frames,
        progressTotal: frames,
        elapsedMs
      }),
    FailedExport: ($, { message }) => $.evolve({ status: "failed", error: message })
  },
  subscriptions: ({ model }) => [
    model.playing && HtmlSubscription.onAnimationFrame((delta) => StudioMessage.TickedFrame({ delta })),
    model.status === "running" &&
    Subscription.make(
      "export",
      [model.job, model.compositionId, model.codec],
      ([, compositionId, codec]) => exportStream(compositionId, codec)
    ),
    HtmlSubscription.shortcuts([
      { key: " ", message: StudioMessage.ClickedPlay() },
      { key: "ArrowLeft", message: StudioMessage.SteppedFrame({ by: -1 }) },
      { key: "ArrowRight", message: StudioMessage.SteppedFrame({ by: 1 }) }
    ])
  ],
  head: ({ model }) => [Head.title(`${current(model).title} · Effect Video`)],
  view: (h, model) => {
    const composition = current(model)
    const frame = currentFrame(model)
    const running = model.status === "running"
    const fps = model.elapsedMs > 0 ? (model.progressFrame / model.elapsedMs) * 1000 : 0
    return h.main.class("studio").children(
      h.header.class("bar").children(
        h.h1.children("Effect Video"),
        h.label.class("field").children(
          "Composition",
          h.select
            .value(composition.id)
            .on("change", ({ value }) => StudioMessage.SelectedComposition({ id: value }))
            .children(...compositions.map((c) => h.option.attr("value", c.id).children(c.title)))
        ),
        h.span.class("meta").children(
          `${composition.width}×${composition.height} · ${composition.fps} fps · ${
            Composition.durationSeconds(composition).toFixed(1)
          } s`
        )
      ),
      h.section.class("stage").children(
        h.canvas
          .class("preview")
          .attr("width", String(composition.width))
          .attr("height", String(composition.height))
          .onMount(Preview({ compositionId: composition.id, frame }))
          .attr("aria-label", `${composition.title} preview`)
      ),
      h.div.class("transport").children(
        h.button
          .on("click", StudioMessage.ClickedPlay())
          .attr("aria-label", model.playing ? "Pause" : "Play")
          .children(model.playing ? "Pause" : "Play"),
        h.input
          .attr("type", "range")
          .attr("min", "0")
          .attr("max", String(composition.durationInFrames - 1))
          .attr("aria-label", "Frame")
          .value(String(frame))
          .on("input", ({ value }) => StudioMessage.Seeked({ frame: Number(value) })),
        h.span.class("counter").children(`${frame} / ${composition.durationInFrames - 1}`)
      ),
      h.section.class("export").children(
        h.label.class("field").children(
          "Codec",
          h.select
            .value(model.codec)
            .disabled(running)
            .on("change", ({ value }) =>
              StudioMessage.SelectedCodec({ codec: Schema.decodeUnknownSync(CodecChoice)(value) }))
            .children(...CodecChoice.literals.map((codec) => h.option.attr("value", codec).children(codec)))
        ),
        running
          ? h.button.class("secondary").on("click", StudioMessage.ClickedCancel()).children("Cancel")
          : h.button.class("primary").on("click", StudioMessage.ClickedExport()).children("Export MP4"),
        running || model.status === "finished"
          ? h.div.class("progress").children(
            h.progress
              .attr("max", String(Math.max(1, model.progressTotal)))
              .attr("value", String(model.progressFrame)),
            h.span.children(
              `${model.progressFrame}/${model.progressTotal} frames · ${fps.toFixed(0)} fps · ${
                (model.elapsedMs / 1000).toFixed(2)
              } s`
            )
          )
          : null,
        model.status === "finished"
          ? h.a
            .attr("href", model.videoUrl)
            .attr("download", `${composition.id}.mp4`)
            .children(`Download ${formatBytes(model.videoBytes)} (${model.videoCodec})`)
          : null,
        model.status === "failed" ? h.p.class("error").attr("role", "alert").children(model.error) : null
      ),
      model.status === "finished"
        ? h.video.class("result").attr("src", model.videoUrl).attr("controls", "").attr("loop", "")
        : null
    )
  }
})
