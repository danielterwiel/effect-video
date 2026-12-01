import { Canvas } from "@effect/ui/html"
import { Schema } from "effect"
import * as Composition from "../Composition.ts"
import { Easing, interpolate, spring } from "../Timing.ts"

const IntroProps = Schema.Struct({
  title: Schema.String,
  subtitle: Schema.String,
  accent: Schema.String
})

const palette = ["#f97316", "#facc15", "#22c55e", "#38bdf8", "#a78bfa", "#f472b6"]

export const Intro = Composition.make({
  id: "intro",
  title: "Intro",
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 150,
  props: IntroProps,
  defaultProps: {
    title: "Effect Video",
    subtitle: "Frames are a pure function of time",
    accent: "#38bdf8"
  },
  scene: (f, props) => {
    const cx = f.width / 2
    const cy = f.height / 2
    const enter = spring({ frame: f.frame, fps: f.fps, damping: 12 })
    const leave = interpolate(f.frame, [f.durationInFrames - 20, f.durationInFrames], [1, 0], {
      easing: Easing.inQuad
    })
    const orbit = palette.map((fill, i) => {
      const angle = f.time * 0.9 + (i / palette.length) * Math.PI * 2
      const radius = 330 * spring({ frame: f.frame, fps: f.fps, delay: i * 3, damping: 14 })
      return Canvas.Circle({
        x: cx + Math.cos(angle) * radius,
        y: cy + Math.sin(angle) * radius * 0.55,
        radius: 26 + 8 * Math.sin(f.time * 3 + i),
        fill
      })
    })
    return [
      Canvas.Rect({ x: 0, y: 0, width: f.width, height: f.height, fill: "#0b0f19" }),
      Canvas.Group({ opacity: leave, shapes: orbit }),
      Canvas.Group({
        translate: { x: cx, y: cy },
        scale: { x: enter, y: enter },
        opacity: leave,
        shapes: [
          Canvas.Text({
            x: 0,
            y: 0,
            content: props.title,
            font: "700 140px system-ui, sans-serif",
            fill: "#f8fafc",
            align: "center",
            baseline: "middle"
          })
        ]
      }),
      Canvas.Group({
        opacity: interpolate(f.frame, [20, 40], [0, 1]) * leave,
        translate: { x: 0, y: interpolate(f.frame, [20, 40], [24, 0], { easing: Easing.outCubic }) },
        shapes: [
          Canvas.Text({
            x: cx,
            y: cy + 120,
            content: props.subtitle,
            font: "400 48px system-ui, sans-serif",
            fill: "#94a3b8",
            align: "center",
            baseline: "middle"
          })
        ]
      }),
      Canvas.Rect({
        x: 0,
        y: f.height - 12,
        width: f.width * (f.frame / (f.durationInFrames - 1)),
        height: 12,
        fill: props.accent
      })
    ]
  }
})
