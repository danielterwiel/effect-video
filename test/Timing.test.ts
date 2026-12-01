import { describe, expect, it } from "vitest"
import { Easing, interpolate, spring } from "../src/Timing.ts"

describe("interpolate", () => {
  it("maps a value between ranges and clamps outside them by default", () => {
    expect(interpolate(5, [0, 10], [0, 100])).toBe(50)
    expect(interpolate(-5, [0, 10], [0, 100])).toBe(0)
    expect(interpolate(15, [0, 10], [0, 100])).toBe(100)
  })

  it("extrapolates when clamping is off", () => {
    expect(interpolate(15, [0, 10], [0, 100], { clamp: false })).toBe(150)
  })

  it("applies the easing to the progress", () => {
    expect(interpolate(5, [0, 10], [0, 100], { easing: Easing.inQuad })).toBe(25)
  })

  it("treats an empty input range as finished", () => {
    expect(interpolate(3, [3, 3], [0, 1])).toBe(1)
  })
})

describe("Easing", () => {
  it.each(Object.entries(Easing))("%s starts at 0 and ends at 1", (_, easing) => {
    expect(easing(0)).toBeCloseTo(0)
    expect(easing(1)).toBeCloseTo(1)
  })
})

describe("spring", () => {
  const fps = 30

  it("holds the start value before its delay", () => {
    expect(spring({ frame: 4, fps, delay: 5, from: 2, to: 9 })).toBe(2)
  })

  it.each([
    ["underdamped", 10],
    ["critically damped", 20],
    ["overdamped", 40]
  ])("settles on the target when %s", (_, damping) => {
    expect(spring({ frame: 10 * fps, fps, damping, from: 0, to: 1 })).toBeCloseTo(1, 3)
  })

  it("overshoots only when underdamped", () => {
    const peak = (damping: number) =>
      Math.max(...Array.from({ length: 60 }, (_, frame) => spring({ frame, fps, damping })))
    expect(peak(5)).toBeGreaterThan(1)
    expect(peak(40)).toBeLessThanOrEqual(1)
  })

  it("is continuous at the delay", () => {
    expect(spring({ frame: 5.001, fps, delay: 5 })).toBeCloseTo(0, 4)
  })
})
