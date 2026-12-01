import { Canvas } from "@effect/ui/html"
import { Schema } from "effect"
import * as Composition from "../Composition.ts"
import { Easing, interpolate, spring } from "../Timing.ts"

const Bar = Schema.Struct({ label: Schema.String, value: Schema.Number, color: Schema.String })

const BarsProps = Schema.Struct({
  heading: Schema.String,
  bars: Schema.Array(Bar)
})

export const Bars = Composition.make({
  id: "bars",
  title: "Bar chart",
  width: 1280,
  height: 720,
  fps: 30,
  durationInFrames: 120,
  props: BarsProps,
  defaultProps: {
    heading: "Encode speed, 1080p intro (frames per second)",
    bars: [
      { label: "H.264 hardware", value: 45, color: "#64748b" },
      { label: "VP9 software", value: 232, color: "#a78bfa" },
      { label: "H.264 software", value: 241, color: "#38bdf8" }
    ]
  },
  scene: (f, props) => {
    const left = 360
    const top = 180
    const rowHeight = 120
    const maxWidth = f.width - left - 160
    const max = Math.max(1, ...props.bars.map((bar) => bar.value))
    const rows = props.bars.flatMap((bar, i) => {
      const grow = spring({ frame: f.frame, fps: f.fps, delay: 10 + i * 8, damping: 15 })
      const width = (bar.value / max) * maxWidth * grow
      const y = top + i * rowHeight
      return [
        Canvas.Text({
          x: left - 24,
          y: y + 40,
          content: bar.label,
          font: "500 30px system-ui, sans-serif",
          fill: "#cbd5e1",
          align: "right",
          baseline: "middle"
        }),
        Canvas.Rect({ x: left, y, width, height: 80, fill: bar.color }),
        Canvas.Text({
          x: left + width + 16,
          y: y + 40,
          content: String(Math.round(bar.value * grow)),
          font: "700 30px system-ui, sans-serif",
          fill: "#f8fafc",
          baseline: "middle"
        })
      ]
    })
    return [
      Canvas.Rect({ x: 0, y: 0, width: f.width, height: f.height, fill: "#0f172a" }),
      Canvas.Group({
        opacity: interpolate(f.frame, [0, 15], [0, 1], { easing: Easing.outQuad }),
        shapes: [
          Canvas.Text({
            x: 80,
            y: 90,
            content: props.heading,
            font: "700 48px system-ui, sans-serif",
            fill: "#f8fafc",
            baseline: "middle"
          })
        ]
      }),
      ...rows
    ]
  }
})
