import { describe, expect, it } from "vitest"
import * as Narration from "../src/Narration.ts"
import { cameraAt } from "../src/World.ts"

describe("align", () => {
  it("takes the heard timings when the words match", () => {
    const words = Narration.align("Painting is quick.", [
      { text: "Painting", start: 0.05, end: 0.42 },
      { text: "is", start: 0.42, end: 0.64 },
      { text: "quick,", start: 0.64, end: 1.12 }
    ], 1.3)
    expect(words.map((word) => [word.text, word.start])).toEqual([["Painting", 0.05], ["is", 0.42], ["quick.", 0.64]])
  })

  it("survives a misheard word by matching the closest one", () => {
    const words = Narration.align("Encoding is slow.", [
      { text: "and", start: 1.12, end: 1.17 },
      { text: "coding", start: 1.17, end: 1.57 },
      { text: "is", start: 1.57, end: 1.72 },
      { text: "slow.", start: 1.72, end: 2.18 }
    ], 2.3)
    expect(words.map((word) => word.start)).toEqual([1.17, 1.57, 1.72])
  })

  it("spreads unheard words between their heard neighbours", () => {
    const words = Narration.align("one two three", [
      { text: "one", start: 0, end: 1 },
      { text: "three", start: 3, end: 4 }
    ], 4)
    expect(words[1]).toEqual({ text: "two", start: 1, end: 3 })
  })

  it("estimates by letters when nothing was heard", () => {
    expect(Narration.align("aa b", [], 3).map((word) => word.end)).toEqual([2, 3])
  })
})

const script: Narration.Script = {
  voice: "Samantha",
  rate: 175,
  lead: 0.5,
  gap: 0.25,
  tail: 1,
  lines: [{ id: "first", text: "a dam holds" }, { id: "second", text: "water pushes", pause: 0.5 }]
}

const narration = Narration.layout(script, [
  { duration: 2, words: Narration.estimate("a dam holds", 0, 2) },
  { duration: 1, words: Narration.estimate("water pushes", 0, 1) }
])

describe("layout", () => {
  it("places lines after the lead with a gap between them and a tail at the end", () => {
    expect(narration.lines.map((line) => [line.start, line.end])).toEqual([[0.5, 2.5], [2.75, 3.75]])
    expect(narration.duration).toBe(4.75)
    expect(Narration.frames(narration, 60)).toBe(285)
  })

  it("finds the time a word is spoken", () => {
    expect(Narration.at(narration, "second")).toBe(2.75)
    expect(Narration.at(narration, "first", "dam")).toBeCloseTo(0.5 + 2 / 9)
    expect(() => Narration.at(narration, "first", "river")).toThrow()
  })
})

describe("chunks", () => {
  it("leans a short function word on the word after it", () => {
    expect(Narration.chunks(narration).map((chunk) => chunk.text)).toEqual(["a dam", "holds", "water", "pushes"])
  })

  it("shows nothing between lines once the last chunk lingered", () => {
    const all = Narration.chunks(narration)
    expect(Narration.chunkAt(all, 0.6)?.text).toBe("a dam")
    expect(Narration.chunkAt(all, 0.1)).toBeUndefined()
    expect(Narration.chunkAt(all, 4.5)).toBeUndefined()
  })
})

describe("cameraAt", () => {
  const shots = [{ at: 0, x: 0, y: 0, zoom: 1 }, { at: 1, x: 100, y: 0, zoom: 4, move: 2, easing: (t: number) => t }]

  it("holds a shot until the next one starts moving", () => {
    expect(cameraAt(0.5, shots)).toEqual({ at: 0, x: 0, y: 0, zoom: 1 })
  })

  it("arrives at the next shot after its move and zooms evenly in log space", () => {
    expect(cameraAt(3, shots).x).toBe(100)
    expect(cameraAt(2, shots).zoom).toBeCloseTo(2)
  })
})
