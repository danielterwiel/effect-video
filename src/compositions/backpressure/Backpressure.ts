import { Schema } from "effect"
import { callout, caption, rounded } from "../../Caption.ts"
import * as Composition from "../../Composition.ts"
import * as Fx from "../../Fx.ts"
import * as Narration from "../../Narration.ts"
import { clamp01, Easing, window } from "../../Timing.ts"
import { arrow, cameraAt, type Shot, stamp, view } from "../../World.ts"
import {
  CAPACITY,
  type Card,
  CHUTE_BOTTOM,
  CHUTE_TOP,
  ENCODER_Y,
  FILE_Y,
  flooding,
  PAINTER_Y,
  place,
  throttled,
  waiting
} from "./flow.ts"
import { narration } from "./narration.ts"

const W = 1080
const H = 1920
const FPS = 60

const ink = "#1d1d24"
const color = {
  skyTop: "#8ec9ee",
  skyLow: "#d4ecf8",
  sand: "#e2bd8c",
  clay: "#c9975f",
  soil: "#8b5a2e",
  rock: "#5f636c",
  cream: "#f5ead2",
  roof: "#e7c98f",
  glass: "#cfeaf7",
  steel: "#d5dbe4",
  gear: "#8a94a6",
  red: "#f07167",
  lime: "#c8f53c",
  green: "#2fbf5b",
  orange: "#ff9f1c",
  blue: "#3a8fd9",
  sun: "#ffc21a"
} as const

const at = (id: string, word?: string) => Narration.at(narration, id, word)

const cue = {
  canvas: at("painter", "canvas"),
  speeds: at("speeds"),
  quick: at("speeds", "quick"),
  slow: at("speeds", "slow"),
  pileup: at("pileup"),
  memory: at("pileup", "memory"),
  rewind: at("await"),
  awaits: at("await", "awaits"),
  source: at("await", "source"),
  room: at("await", "room"),
  name: at("name"),
  backpressure: at("name", "backpressure")
}

const flood = flooding(cue.canvas, cue.quick, cue.rewind - 0.3)
const steady = throttled(cue.awaits + 0.2, narration.duration + 2)
const chunks = Narration.chunks(narration)

const shots: ReadonlyArray<Shot> = [
  { at: 0, x: 540, y: 330, zoom: 1.9 },
  { at: cue.speeds - 0.1, x: 540, y: 900, zoom: 1, move: 1.2 },
  { at: cue.pileup, x: 540, y: 560, zoom: 1.4, move: 1 },
  { at: cue.rewind, x: 540, y: 900, zoom: 1, move: 0.9 },
  { at: cue.name - 0.2, x: 540, y: 470, zoom: 1.6, move: 1.2 }
]

const box = (x: number, y: number, width: number, height: number, fill: Fx.Fill, radius = 26): Fx.Shape =>
  Fx.roundRect({ x, y, width, height, radius, fill, stroke: ink, lineWidth: 6 })

const plaque = (x: number, y: number, name: string, code: string, codeY: number): Array<Fx.Shape> => [
  Fx.label({ x, y, content: name, font: `800 40px ${rounded}`, fill: ink, align: "center", baseline: "middle" }),
  Fx.label({ x, y: codeY, content: code, font: `600 24px "SF Mono", ui-monospace, Menlo, monospace`, fill: "#5b5b66", align: "center", baseline: "middle" })
]

const backdrop = (): Array<Fx.Shape> => [
  Fx.roundRect({ x: -1200, y: -1200, width: 3480, height: 2700, radius: 0, fill: Fx.linear(0, -400, 0, 1500, [[0, color.skyTop], [1, color.skyLow]]) }),
  Fx.roundRect({ x: -1200, y: 1500, width: 3480, height: 120, radius: 0, fill: color.sand, stroke: ink, lineWidth: 5 }),
  Fx.roundRect({ x: -1200, y: 1620, width: 3480, height: 140, radius: 0, fill: color.clay }),
  Fx.roundRect({ x: -1200, y: 1760, width: 3480, height: 220, radius: 0, fill: color.soil }),
  Fx.roundRect({ x: -1200, y: 1980, width: 3480, height: 1200, radius: 0, fill: color.rock })
]

const miniScene = (scale: number): Array<Fx.Shape> => [
  Fx.roundRect({ x: -48 * scale, y: -22 * scale, width: 96 * scale, height: 44 * scale, radius: 6 * scale, fill: color.skyLow }),
  Fx.roundRect({ x: -48 * scale, y: 6 * scale, width: 96 * scale, height: 16 * scale, radius: 0, fill: color.clay }),
  Fx.disc({ x: 24 * scale, y: -8 * scale, radius: 9 * scale, fill: color.sun })
]

const card = (placed: { x: number; y: number; scale: number; rotate: number; opacity: number }, tint: number): Fx.Shape =>
  Fx.layer({
    translate: { x: placed.x, y: placed.y },
    rotate: placed.rotate,
    scale: placed.scale,
    opacity: placed.opacity,
    shapes: [
      Fx.roundRect({ x: -66, y: -32, width: 132, height: 64, radius: 10, fill: "#ffffff", stroke: ink, lineWidth: 5 }),
      ...miniScene(1),
      Fx.roundRect({ x: -66, y: -32, width: 132, height: 64, radius: 10, fill: `rgba(240,113,103,${(0.55 * tint).toFixed(3)})` })
    ]
  })

const cards = (all: ReadonlyArray<Card>, t: number, tintFrom: number): Array<Fx.Shape> => {
  const shapes: Array<Fx.Shape> = []
  all.forEach((_, index) => {
    const placed = place(all, index, t)
    if (placed === undefined) return
    const over = placed.y < CHUTE_TOP ? 1 : 0
    shapes.push(card(placed, over * window(t, tintFrom, 0.4)))
  })
  return shapes
}

const rewound = (t: number): Array<Fx.Shape> => {
  if (t < cue.rewind) return cards(flood, t, cue.pileup)
  const p = window(t, cue.rewind, 0.6, Easing.emilInOut)
  if (p >= 1) return []
  const frozen = cue.rewind
  const shapes: Array<Fx.Shape> = []
  flood.forEach((item, index) => {
    const placed = place(flood, index, frozen)
    if (placed === undefined || item.accepted <= frozen) return
    shapes.push(card({ ...placed, y: placed.y + (PAINTER_Y - placed.y) * p, scale: 1 - 0.5 * p, opacity: 1 - p }, 1 - p))
  })
  return shapes
}

const emitting = (t: number): number => {
  const all = t < cue.rewind ? flood : steady
  const near = all.some((item) => t >= item.emitted - 0.35 && t <= item.emitted + 0.05)
  return near ? 1 : 0
}

const painter = (t: number): Array<Fx.Shape> => {
  const build = window(t, 0.2, 0.9, Easing.emilOut)
  const swing = Math.sin(t * 26) * 0.45 * emitting(t)
  return [
    Fx.layer({
      opacity: clamp01(build * 2),
      translate: { x: 0, y: (1 - build) * 60 },
      shapes: [
        box(300, 200, 480, 240, color.cream),
        Fx.trace({ commands: [Fx.moveTo(280, 205), Fx.lineTo(540, 110), Fx.lineTo(800, 205), Fx.close], stroke: ink, lineWidth: 6, fill: color.roof }),
        ...plaque(540, 168, "paint", "Fx.paint", 232),
        Fx.layer({ translate: { x: 470, y: 320 }, shapes: [Fx.roundRect({ x: -62, y: -36, width: 124, height: 72, radius: 8, fill: "#ffffff", stroke: ink, lineWidth: 5 }), ...miniScene(1.1)] }),
        Fx.layer({
          translate: { x: 660, y: 270 },
          rotate: -0.6 + swing,
          shapes: [
            Fx.trace({ commands: [Fx.moveTo(0, 0), Fx.lineTo(0, 120)], stroke: ink, lineWidth: 16 }),
            Fx.trace({ commands: [Fx.moveTo(0, 0), Fx.lineTo(0, 120)], stroke: "#b07a3c", lineWidth: 8 }),
            Fx.roundRect({ x: -14, y: 110, width: 28, height: 36, radius: 10, fill: color.blue, stroke: ink, lineWidth: 5 })
          ]
        }),
        box(470, 420, 140, 40, color.roof, 10)
      ]
    })
  ]
}

const chute = (t: number): Array<Fx.Shape> => {
  const build = window(t, cue.speeds - 0.1, 0.8, Easing.emilOut)
  const pile = t < cue.rewind ? waiting(flood, t) : 0
  const danger = clamp01((pile - CAPACITY + 1) / 3) * (1 - window(t, cue.rewind, 0.4))
  const height = (CHUTE_BOTTOM - CHUTE_TOP) * Math.max(build, t < cue.speeds ? 0.12 : 0)
  return [
    Fx.roundRect({ x: 450, y: CHUTE_TOP - 10, width: 180, height: height + 10, radius: 18, fill: color.glass, stroke: ink, lineWidth: 6 }),
    Fx.roundRect({ x: 450, y: CHUTE_TOP - 10, width: 180, height: height + 10, radius: 18, fill: `rgba(240,113,103,${(0.7 * danger).toFixed(3)})` })
  ]
}

const encoder = (t: number): Array<Fx.Shape> => {
  const build = window(t, cue.speeds + 0.2, 0.8, Easing.emilOut)
  if (build <= 0) return []
  const spin = t * 1.6
  const teeth: Array<Fx.Shape> = []
  for (let i = 0; i < 10; i++) {
    const a = spin + (i / 10) * Math.PI * 2
    teeth.push(Fx.layer({
      rotate: a,
      shapes: [Fx.roundRect({ x: -9, y: -64, width: 18, height: 24, radius: 4, fill: color.gear, stroke: ink, lineWidth: 4 })]
    }))
  }
  return [
    Fx.layer({
      opacity: clamp01(build * 2),
      translate: { x: 0, y: (1 - build) * 60 },
      shapes: [
        box(320, ENCODER_Y - 120, 440, 240, color.steel),
        Fx.layer({
          translate: { x: 700, y: ENCODER_Y - 30 },
          shapes: [...teeth, Fx.disc({ x: 0, y: 0, radius: 46, fill: color.gear, stroke: ink, lineWidth: 5 }), Fx.disc({ x: 0, y: 0, radius: 14, fill: color.steel, stroke: ink, lineWidth: 4 })]
        }),
        ...plaque(470, ENCODER_Y + 40, "encoder", "CanvasSource", ENCODER_Y + 82)
      ]
    })
  ]
}

const file = (t: number): Array<Fx.Shape> => {
  const build = window(t, cue.speeds + 0.4, 0.8, Easing.emilOut)
  if (build <= 0) return []
  const done = [...flood.filter((item) => item.done <= Math.min(t, cue.rewind)), ...steady.filter((item) => item.done <= t)].length
  const strips: Array<Fx.Shape> = []
  for (let i = 0; i < Math.min(done, 9); i++) {
    strips.push(Fx.roundRect({ x: 476 + i * 15, y: FILE_Y + 20, width: 10, height: 30, radius: 2, fill: color.blue }))
  }
  return [
    Fx.layer({
      opacity: clamp01(build * 2),
      translate: { x: 0, y: (1 - build) * 60 },
      shapes: [
        Fx.trace({
          commands: [Fx.moveTo(450, FILE_Y - 50), Fx.lineTo(600, FILE_Y - 50), Fx.lineTo(630, FILE_Y - 20), Fx.lineTo(630, FILE_Y + 70), Fx.lineTo(450, FILE_Y + 70), Fx.close],
          fill: "#ffffff",
          stroke: ink,
          lineWidth: 6
        }),
        Fx.label({ x: 540, y: FILE_Y - 8, content: "MP4", font: `800 34px ${rounded}`, fill: ink, align: "center", baseline: "middle" }),
        ...strips
      ]
    })
  ]
}

const gate = (t: number): Array<Fx.Shape> => {
  const show = window(t, cue.awaits, 0.35, Easing.outBack)
  if (show <= 0) return []
  const open = steady.some((item) => t >= item.emitted - 0.12 && t <= item.emitted + 0.18) ? 1 : 0
  const glow = 1 - window(t, cue.awaits + 0.8, 0.8)
  return [
    Fx.layer({
      translate: { x: 540, y: CHUTE_TOP - 6 },
      scale: Math.max(0, show),
      glow: { color: color.lime, blur: 40 * glow },
      shapes: [
        Fx.roundRect({ x: -112, y: -16, width: 224 - open * 150, height: 32, radius: 10, fill: color.lime, stroke: ink, lineWidth: 5 })
      ]
    })
  ]
}

const forces = (t: number): Array<Fx.Shape> => {
  const fade = 1 - window(t, cue.pileup, 0.4)
  if (fade <= 0) return []
  return [
    Fx.layer({
      opacity: fade,
      shapes: [
        ...arrow({ x0: 740, y0: 470, x1: 740, y1: 740, width: 40, fill: color.green, progress: window(t, cue.quick, 0.45, Easing.emilOut) }),
        ...arrow({ x0: 830, y0: ENCODER_Y - 60, x1: 830, y1: ENCODER_Y + 10, width: 40, fill: color.orange, progress: window(t, cue.slow, 0.45, Easing.emilOut) }),
        ...pill(790, 820, "paint: 0.4 s of 4.4 s", window(t, cue.quick + 0.2, 0.3, Easing.emilOut))
      ]
    })
  ]
}

const pill = (x: number, y: number, text: string, p: number): Array<Fx.Shape> => {
  if (p <= 0) return []
  const f = `700 38px ${rounded}`
  const width = Fx.measure(f, text) + 40
  return [
    Fx.layer({
      translate: { x, y },
      scale: 0.8 + 0.2 * p,
      opacity: p,
      shapes: [
        Fx.roundRect({ x: -width / 2, y: -34, width, height: 68, radius: 34, fill: "#ffffff", stroke: ink, lineWidth: 4 }),
        Fx.label({ x: 0, y: 1, content: text, font: f, fill: ink, align: "center", baseline: "middle" })
      ]
    })
  ]
}

const code = (t: number): Array<Fx.Shape> => {
  const p = window(t, cue.source, 0.35, Easing.emilOut) * (1 - window(t, cue.name, 0.3))
  if (p <= 0) return []
  const f = `600 30px "SF Mono", ui-monospace, Menlo, monospace`
  const text = "await source.add"
  const width = Fx.measure(f, text) + 44
  return [
    Fx.layer({
      translate: { x: 820, y: CHUTE_TOP + 90 + (1 - p) * 20 },
      opacity: p,
      shapes: [
        Fx.roundRect({ x: -width / 2, y: -34, width, height: 68, radius: 14, fill: ink }),
        Fx.label({ x: 0, y: 1, content: text, font: f, fill: color.lime, align: "center", baseline: "middle" }),
        Fx.label({ x: 0, y: 58, content: "Encode.ts:167", font: `600 22px "SF Mono", ui-monospace, Menlo, monospace`, fill: ink, align: "center", baseline: "middle" })
      ]
    })
  ]
}

const rewindIcon = (t: number): Array<Fx.Shape> => {
  const p = window(t, cue.rewind, 0.2) * (1 - window(t, cue.rewind + 0.6, 0.2))
  if (p <= 0) return []
  const tri = (x: number) => Fx.trace({ commands: [Fx.moveTo(x, 0), Fx.lineTo(x + 46, -30), Fx.lineTo(x + 46, 30), Fx.close], fill: color.sun, stroke: ink, lineWidth: 4 })
  return [Fx.layer({ translate: { x: 70, y: 150 }, opacity: p, shapes: [tri(0), tri(40)] })]
}

const redWash = (t: number): Array<Fx.Shape> => {
  const p = window(t, cue.memory, 0.3) * (1 - window(t, cue.rewind, 0.3))
  if (p <= 0) return []
  return [Fx.roundRect({ x: 0, y: 0, width: W, height: H, radius: 0, fill: `rgba(229,72,77,${(0.28 * p).toFixed(3)})` })]
}

export const Backpressure = Composition.make({
  id: "backpressure",
  title: "Backpressure (codebase video sample)",
  width: W,
  height: H,
  fps: FPS,
  durationInFrames: Narration.frames(narration, FPS),
  props: Schema.Struct({}),
  defaultProps: {},
  scene: (f) => {
    const t = f.time
    const camera = cameraAt(t, shots)
    const world = [
      ...backdrop(),
      ...chute(t),
      ...(t < cue.rewind + 0.6 ? rewound(t) : []),
      ...cards(steady, t, Infinity),
      ...encoder(t),
      ...file(t),
      ...painter(t),
      ...gate(t),
      ...forces(t),
      ...code(t),
      ...stamp("check", 690, CHUTE_TOP - 6, 34, t, cue.backpressure + 0.3)
    ]
    return [
      view(f, camera, world),
      ...redWash(t),
      ...rewindIcon(t),
      ...callout({ x: W / 2, y: 1260, text: "Backpressure", time: t, start: cue.backpressure, size: 104 }),
      ...caption(chunks, t, { x: W / 2, y: 1640 })
    ]
  }
})
