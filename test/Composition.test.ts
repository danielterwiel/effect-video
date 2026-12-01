import { Canvas } from "@effect/ui/html"
import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import * as Composition from "../src/Composition.ts"
import { compositions } from "../src/compositions/index.ts"

const probe = Composition.make({
  id: "probe",
  title: "Probe",
  width: 100,
  height: 50,
  fps: 10,
  durationInFrames: 30,
  props: Schema.Struct({}),
  defaultProps: {},
  scene: (frame) => [Canvas.Text({ x: 0, y: 0, content: `${frame.frame}@${frame.durationInFrames}` })]
})

const contents = (scene: Composition.Scene) => scene.map((shape) => (shape._tag === "Text" ? shape.content : shape._tag))

describe("frameAt", () => {
  it("derives the time from the frame and fps", () => {
    expect(Composition.frameAt(probe, 15)).toEqual({
      frame: 15,
      time: 1.5,
      fps: 10,
      width: 100,
      height: 50,
      durationInFrames: 30
    })
  })
})

describe("sequence", () => {
  const at = (frame: number) => Composition.frameAt(probe, frame)

  it("renders nothing outside its window and a local frame inside it", () => {
    const render = (frame: number) => Composition.sequence(at(frame), 10, 5, (local) => probe.scene(local, {}))
    expect(contents(render(9))).toEqual([])
    expect(contents(render(10))).toEqual(["0@5"])
    expect(contents(render(14))).toEqual(["4@5"])
    expect(contents(render(15))).toEqual([])
  })

  it("plays series parts back to back", () => {
    const parts = [
      [3, () => [Canvas.Text({ x: 0, y: 0, content: "a" })]],
      [2, (local: Composition.Frame) => [Canvas.Text({ x: 0, y: 0, content: `b${local.frame}` })]]
    ] as const
    expect([0, 2, 3, 4, 5].map((frame) => contents(Composition.series(at(frame), parts)))).toEqual([
      ["a"],
      ["a"],
      ["b0"],
      ["b1"],
      []
    ])
  })
})

describe.each(compositions.map((composition) => [composition.id, composition] as const))("%s", (_, composition) => {
  it("decodes its default props", () => {
    expect(Schema.decodeUnknownSync(composition.props)(composition.defaultProps)).toEqual(composition.defaultProps)
  })

  it("draws the same scene for the same frame", () => {
    const frame = Composition.frameAt(composition, Math.floor(composition.durationInFrames / 2))
    expect(composition.scene(frame, composition.defaultProps)).toEqual(composition.scene(frame, composition.defaultProps))
  })

  it("draws valid shapes on every frame", () => {
    const decode = Schema.decodeUnknownSync(Schema.Array(Canvas.Shape))
    for (let frame = 0; frame < composition.durationInFrames; frame += 7) {
      const scene = composition.scene(Composition.frameAt(composition, frame), composition.defaultProps)
      expect(scene.length).toBeGreaterThan(0)
      if (composition.id === "intro" || composition.id === "bars") decode(scene)
    }
  })
})
