import { Story } from "@effect/ui/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { initialModel, Studio, StudioMessage } from "../src/Studio.ts"

const frames = "@effect/ui/html/animationFrame"

describe("Studio", () => {
  it.effect("plays at the composition's fps, wraps at the end and pauses", () =>
    Effect.gen(function*() {
      const story = yield* Story.make(Studio, {})
      story.given({ ...initialModel("intro"), playing: true })
      assert.include(story.subscriptions, frames)
      story.subscription(frames, StudioMessage.TickedFrame({ delta: 100 }))
      assert.closeTo(story.model.position, 3, 1e-9)
      story.given({ ...initialModel("intro"), playing: true, position: 149 })
        .subscription(frames, StudioMessage.TickedFrame({ delta: 100 }))
      assert.closeTo(story.model.position, 2, 1e-9)
      story.send(StudioMessage.ClickedPlay())
      assert.notInclude(story.subscriptions, frames)
    }))

  it.effect("caps a long frame delta from a hidden tab", () =>
    Effect.gen(function*() {
      const story = yield* Story.make(Studio, {})
      story.given({ ...initialModel("intro"), playing: true })
        .subscription(frames, StudioMessage.TickedFrame({ delta: 60_000 }))
      assert.closeTo(story.model.position, 3, 1e-9)
    }))

  it.effect("seeking and stepping pause and stay inside the composition", () =>
    Effect.gen(function*() {
      const story = yield* Story.make(Studio, {})
      story.given({ ...initialModel("intro"), playing: true })
        .send(StudioMessage.Seeked({ frame: 40 }))
      assert.strictEqual(story.model.position, 40)
      assert.isFalse(story.model.playing)
      story.send(StudioMessage.SteppedFrame({ by: -41 }))
      assert.strictEqual(story.model.position, 149)
    }))

  it.effect("an export runs while it is wanted and each export is a new job", () =>
    Effect.gen(function*() {
      const story = yield* Story.make(Studio, {})
      story.given(initialModel("bars")).send(StudioMessage.ClickedExport())
      assert.strictEqual(story.model.status, "running")
      assert.strictEqual(story.model.progressTotal, 120)
      const first = story.subscriptions.find((key) => key.startsWith("export"))
      assert.isDefined(first)
      story.send(StudioMessage.ReportedProgress({ frame: 60, total: 120, elapsedMs: 250 }))
      assert.strictEqual(story.model.progressFrame, 60)
      story.send(StudioMessage.ClickedCancel())
      assert.isUndefined(story.subscriptions.find((key) => key.startsWith("export")))
      story.send(StudioMessage.ClickedExport())
      const second = story.subscriptions.find((key) => key.startsWith("export"))
      assert.isDefined(second)
      assert.notStrictEqual(second, first)
    }))

  it.effect("a finished export keeps the video and a failure keeps the reason", () =>
    Effect.gen(function*() {
      const story = yield* Story.make(Studio, {})
      story.given({ ...initialModel("bars"), status: "running", job: 1 })
        .send(StudioMessage.FinishedExport({ url: "blob:v", bytes: 1000, codec: "avc", frames: 120, elapsedMs: 500 }))
      assert.strictEqual(story.model.status, "finished")
      assert.strictEqual(story.model.videoUrl, "blob:v")
      assert.isUndefined(story.subscriptions.find((key) => key.startsWith("export")))
      story.given({ ...initialModel("bars"), status: "running", job: 2 })
        .send(StudioMessage.FailedExport({ message: "no codec" }))
      assert.strictEqual(story.model.status, "failed")
      assert.strictEqual(story.model.error, "no codec")
    }))
})
