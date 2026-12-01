import { Canvas } from "@effect/ui/html"
import { Schema } from "effect"
import * as Composition from "../Composition.ts"

const ParticlesProps = Schema.Struct({ count: Schema.Int, seed: Schema.Int })

const hash = (n: number): number => {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return ((x ^ (x >>> 16)) >>> 0) / 0xffffffff
}

const hues = ["#f97316", "#facc15", "#22c55e", "#38bdf8", "#a78bfa", "#f472b6"]

export const Particles = Composition.make({
  id: "particles",
  title: "Particles (stress test)",
  width: 1920,
  height: 1080,
  fps: 60,
  durationInFrames: 600,
  props: ParticlesProps,
  defaultProps: { count: 2000, seed: 7 },
  scene: (f, props) => {
    const shapes: Array<Canvas.Shape> = [
      Canvas.Rect({ x: 0, y: 0, width: f.width, height: f.height, fill: "#05060a" })
    ]
    for (let i = 0; i < props.count; i++) {
      const k = props.seed * 100_003 + i * 4
      const speed = 0.2 + hash(k) * 0.8
      const phase = hash(k + 1) * Math.PI * 2
      const orbit = 60 + hash(k + 2) * 480
      const angle = phase + f.time * speed
      shapes.push(
        Canvas.Circle({
          x: f.width / 2 + Math.cos(angle) * orbit * 1.6,
          y: f.height / 2 + Math.sin(angle * 1.3) * orbit,
          radius: 2 + hash(k + 3) * 6,
          fill: hues[i % hues.length]!
        })
      )
    }
    return shapes
  }
})
