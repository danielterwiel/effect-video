import type { Canvas } from "@effect/ui/html"

export type Stop = readonly [offset: number, color: string]

export interface Linear {
  readonly _tag: "Linear"
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
  readonly stops: ReadonlyArray<Stop>
}

export interface Radial {
  readonly _tag: "Radial"
  readonly x: number
  readonly y: number
  readonly radius: number
  readonly stops: ReadonlyArray<Stop>
}

export type Fill = string | Linear | Radial

export interface RoundRect {
  readonly _tag: "RoundRect"
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly radius: number
  readonly fill?: Fill
  readonly stroke?: Fill
  readonly lineWidth?: number
}

export interface Disc {
  readonly _tag: "Disc"
  readonly x: number
  readonly y: number
  readonly radius: number
  readonly fill?: Fill
  readonly stroke?: Fill
  readonly lineWidth?: number
}

export interface Trace {
  readonly _tag: "Trace"
  readonly commands: ReadonlyArray<Canvas.PathCommand>
  readonly stroke: Fill
  readonly lineWidth: number
  readonly from?: number
  readonly to?: number
  readonly dash?: ReadonlyArray<number>
  readonly dashOffset?: number
  readonly lineCap?: CanvasLineCap
  readonly lineJoin?: CanvasLineJoin
  readonly fill?: Fill
}

export interface Label {
  readonly _tag: "Label"
  readonly x: number
  readonly y: number
  readonly content: string
  readonly font: string
  readonly fill: Fill
  readonly align?: CanvasTextAlign
  readonly baseline?: CanvasTextBaseline
  readonly letterSpacing?: number
}

export interface Clip {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly radius?: number
}

export interface Glow {
  readonly color: string
  readonly blur: number
  readonly x?: number
  readonly y?: number
}

export interface Layer {
  readonly _tag: "Layer"
  readonly shapes: ReadonlyArray<Shape>
  readonly translate?: Canvas.Point
  readonly rotate?: number
  readonly scale?: number | Canvas.Point
  readonly opacity?: number
  readonly blend?: GlobalCompositeOperation
  readonly glow?: Glow
  readonly clip?: Clip
}

export type Shape = Canvas.Shape | RoundRect | Disc | Trace | Label | Layer

export const linear = (x0: number, y0: number, x1: number, y1: number, stops: ReadonlyArray<Stop>): Linear => ({
  _tag: "Linear",
  x0,
  y0,
  x1,
  y1,
  stops
})

export const radial = (x: number, y: number, radius: number, stops: ReadonlyArray<Stop>): Radial => ({
  _tag: "Radial",
  x,
  y,
  radius,
  stops
})

export const roundRect = (fields: Omit<RoundRect, "_tag">): RoundRect => ({ _tag: "RoundRect", ...fields })
export const disc = (fields: Omit<Disc, "_tag">): Disc => ({ _tag: "Disc", ...fields })
export const trace = (fields: Omit<Trace, "_tag">): Trace => ({ _tag: "Trace", ...fields })
export const label = (fields: Omit<Label, "_tag">): Label => ({ _tag: "Label", ...fields })
export const layer = (fields: Omit<Layer, "_tag">): Layer => ({ _tag: "Layer", ...fields })

export const moveTo = (x: number, y: number): Canvas.PathCommand => ({ _tag: "MoveTo", x, y })
export const lineTo = (x: number, y: number): Canvas.PathCommand => ({ _tag: "LineTo", x, y })
export const bezierTo = (
  cp1x: number,
  cp1y: number,
  cp2x: number,
  cp2y: number,
  x: number,
  y: number
): Canvas.PathCommand => ({ _tag: "BezierTo", cp1x, cp1y, cp2x, cp2y, x, y })
export const close: Canvas.PathCommand = { _tag: "Close" }

const lengths = new WeakMap<ReadonlyArray<Canvas.PathCommand>, number>()

const bezierSamples = 24

export const pathLength = (commands: ReadonlyArray<Canvas.PathCommand>): number => {
  const known = lengths.get(commands)
  if (known !== undefined) return known
  let total = 0
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  for (const command of commands) {
    switch (command._tag) {
      case "MoveTo":
        x = startX = command.x
        y = startY = command.y
        break
      case "LineTo":
        total += Math.hypot(command.x - x, command.y - y)
        x = command.x
        y = command.y
        break
      case "QuadTo":
      case "BezierTo": {
        const [c1x, c1y, c2x, c2y] = command._tag === "QuadTo"
          ? [command.cpx, command.cpy, command.cpx, command.cpy]
          : [command.cp1x, command.cp1y, command.cp2x, command.cp2y]
        let px = x
        let py = y
        for (let i = 1; i <= bezierSamples; i++) {
          const t = i / bezierSamples
          const u = 1 - t
          const qx = u * u * u * x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * command.x
          const qy = u * u * u * y + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * command.y
          total += Math.hypot(qx - px, qy - py)
          px = qx
          py = qy
        }
        x = command.x
        y = command.y
        break
      }
      case "Close":
        total += Math.hypot(startX - x, startY - y)
        x = startX
        y = startY
    }
  }
  lengths.set(commands, total)
  return total
}

export const pointAt = (
  commands: ReadonlyArray<Canvas.PathCommand>,
  progress: number
): Canvas.Point & { readonly angle: number } => {
  const target = pathLength(commands) * Math.min(1, Math.max(0, progress))
  let walked = 0
  let x = 0
  let y = 0
  let startX = 0
  let startY = 0
  let angle = 0
  const step = (nx: number, ny: number): Canvas.Point & { readonly angle: number } | undefined => {
    const length = Math.hypot(nx - x, ny - y)
    if (length > 0) angle = Math.atan2(ny - y, nx - x)
    if (walked + length >= target && length > 0) {
      const t = (target - walked) / length
      return { x: x + (nx - x) * t, y: y + (ny - y) * t, angle }
    }
    walked += length
    x = nx
    y = ny
    return undefined
  }
  for (const command of commands) {
    switch (command._tag) {
      case "MoveTo":
        x = startX = command.x
        y = startY = command.y
        break
      case "LineTo": {
        const hit = step(command.x, command.y)
        if (hit) return hit
        break
      }
      case "QuadTo":
      case "BezierTo": {
        const [c1x, c1y, c2x, c2y] = command._tag === "QuadTo"
          ? [command.cpx, command.cpy, command.cpx, command.cpy]
          : [command.cp1x, command.cp1y, command.cp2x, command.cp2y]
        const ox = x
        const oy = y
        for (let i = 1; i <= bezierSamples; i++) {
          const t = i / bezierSamples
          const u = 1 - t
          const hit = step(
            u * u * u * ox + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * command.x,
            u * u * u * oy + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * command.y
          )
          if (hit) return hit
        }
        break
      }
      case "Close": {
        const hit = step(startX, startY)
        if (hit) return hit
      }
    }
  }
  return { x, y, angle }
}

let measurer: OffscreenCanvasRenderingContext2D | null | undefined

const widths = new Map<string, number>()

export const measure = (font: string, text: string, letterSpacing = 0): number => {
  const key = `${font}|${letterSpacing}|${text}`
  const known = widths.get(key)
  if (known !== undefined) return known
  if (measurer === undefined) {
    measurer = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1, 1).getContext("2d")
  }
  let width: number
  if (measurer === null) {
    const size = Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16)
    width = text.length * (size * 0.56 + letterSpacing)
  } else {
    measurer.font = font
    measurer.letterSpacing = `${letterSpacing}px`
    width = measurer.measureText(text).width
  }
  widths.set(key, width)
  return width
}

export type Context2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const gradients = new WeakMap<Linear | Radial, CanvasGradient>()

const fillStyle = (context: Context2D, fill: Fill): string | CanvasGradient => {
  if (typeof fill === "string") return fill
  const known = gradients.get(fill)
  if (known !== undefined) return known
  const gradient = fill._tag === "Linear"
    ? context.createLinearGradient(fill.x0, fill.y0, fill.x1, fill.y1)
    : context.createRadialGradient(fill.x, fill.y, 0, fill.x, fill.y, fill.radius)
  for (const [offset, color] of fill.stops) gradient.addColorStop(offset, color)
  gradients.set(fill, gradient)
  return gradient
}

const commandsPath = (context: Context2D, commands: ReadonlyArray<Canvas.PathCommand>) => {
  context.beginPath()
  for (const command of commands) {
    switch (command._tag) {
      case "MoveTo":
        context.moveTo(command.x, command.y)
        break
      case "LineTo":
        context.lineTo(command.x, command.y)
        break
      case "QuadTo":
        context.quadraticCurveTo(command.cpx, command.cpy, command.x, command.y)
        break
      case "BezierTo":
        context.bezierCurveTo(command.cp1x, command.cp1y, command.cp2x, command.cp2y, command.x, command.y)
        break
      case "Close":
        context.closePath()
    }
  }
}

const fillAndStroke = (
  context: Context2D,
  shape: { readonly fill?: Fill | undefined; readonly stroke?: Fill | undefined; readonly lineWidth?: number | undefined }
) => {
  if (shape.fill !== undefined) {
    context.fillStyle = fillStyle(context, shape.fill)
    context.fill()
  }
  if (shape.stroke !== undefined) {
    context.strokeStyle = fillStyle(context, shape.stroke)
    if (shape.lineWidth !== undefined) context.lineWidth = shape.lineWidth
    context.stroke()
  }
}

export type Images = (src: string) => Canvas.ImageSource | undefined

const paintShape = (context: Context2D, shape: Shape, images: Images | undefined): void => {
  if (shape._tag === "Layer" || shape._tag === "Group") {
    if (shape.opacity !== undefined && shape.opacity <= 0) return
    context.save()
    if (shape.opacity !== undefined) context.globalAlpha *= shape.opacity
    if (shape.translate !== undefined) context.translate(shape.translate.x, shape.translate.y)
    if (shape.rotate !== undefined) context.rotate(shape.rotate)
    if (shape.scale !== undefined) {
      const scale = typeof shape.scale === "number" ? { x: shape.scale, y: shape.scale } : shape.scale
      context.scale(scale.x, scale.y)
    }
    if (shape._tag === "Layer") {
      if (shape.blend !== undefined) context.globalCompositeOperation = shape.blend
      if (shape.clip !== undefined) {
        const { height, radius, width, x, y } = shape.clip
        context.beginPath()
        context.roundRect(x, y, width, height, radius ?? 0)
        context.clip()
      }
      if (shape.glow !== undefined) {
        context.shadowColor = shape.glow.color
        context.shadowBlur = shape.glow.blur
        context.shadowOffsetX = shape.glow.x ?? 0
        context.shadowOffsetY = shape.glow.y ?? 0
      }
    }
    for (const child of shape.shapes) paintShape(context, child, images)
    context.restore()
    return
  }
  context.save()
  switch (shape._tag) {
    case "Rect":
      if (shape.fill !== undefined) {
        context.fillStyle = shape.fill
        context.fillRect(shape.x, shape.y, shape.width, shape.height)
      }
      if (shape.stroke !== undefined) {
        context.strokeStyle = shape.stroke
        if (shape.lineWidth !== undefined) context.lineWidth = shape.lineWidth
        context.strokeRect(shape.x, shape.y, shape.width, shape.height)
      }
      break
    case "RoundRect":
      if (shape.width > 0 && shape.height > 0) {
        context.beginPath()
        context.roundRect(
          shape.x,
          shape.y,
          shape.width,
          shape.height,
          Math.min(shape.radius, shape.width / 2, shape.height / 2)
        )
        fillAndStroke(context, shape)
      }
      break
    case "Circle":
    case "Disc":
      if (shape.radius > 0) {
        context.beginPath()
        context.arc(shape.x, shape.y, shape.radius, 0, Math.PI * 2)
        fillAndStroke(context, shape)
      }
      break
    case "Path":
      commandsPath(context, shape.commands)
      if (shape.lineCap !== undefined) context.lineCap = shape.lineCap
      if (shape.lineJoin !== undefined) context.lineJoin = shape.lineJoin
      fillAndStroke(context, shape)
      break
    case "Trace": {
      const from = shape.from ?? 0
      const to = shape.to ?? 1
      if (to <= from && shape.dash === undefined) break
      commandsPath(context, shape.commands)
      if (shape.fill !== undefined) {
        context.fillStyle = fillStyle(context, shape.fill)
        context.fill()
      }
      context.lineWidth = shape.lineWidth
      context.lineCap = shape.lineCap ?? "round"
      context.lineJoin = shape.lineJoin ?? "round"
      context.strokeStyle = fillStyle(context, shape.stroke)
      if (shape.dash !== undefined) {
        context.setLineDash([...shape.dash])
        context.lineDashOffset = shape.dashOffset ?? 0
      } else if (from > 0 || to < 1) {
        const length = pathLength(shape.commands)
        context.setLineDash([Math.max(0.001, (to - from) * length), length + 1])
        context.lineDashOffset = -from * length
      }
      context.stroke()
      break
    }
    case "Text":
      if (shape.font !== undefined) context.font = shape.font
      if (shape.align !== undefined) context.textAlign = shape.align
      if (shape.baseline !== undefined) context.textBaseline = shape.baseline
      if (shape.fill !== undefined) {
        context.fillStyle = shape.fill
        context.fillText(shape.content, shape.x, shape.y)
      }
      break
    case "Label":
      context.font = shape.font
      context.letterSpacing = `${shape.letterSpacing ?? 0}px`
      context.textAlign = shape.align ?? "left"
      context.textBaseline = shape.baseline ?? "alphabetic"
      context.fillStyle = fillStyle(context, shape.fill)
      context.fillText(shape.content, shape.x, shape.y)
      break
    case "Image": {
      const image = images?.(shape.src)
      if (image === undefined) break
      if (shape.smoothing !== undefined) context.imageSmoothingEnabled = shape.smoothing
      if (shape.width === undefined && shape.height === undefined) context.drawImage(image, shape.x, shape.y)
      else {
        context.drawImage(image, shape.x, shape.y, shape.width ?? image.width, shape.height ?? image.height)
      }
    }
  }
  context.restore()
}

export const paint = (
  context: Context2D,
  scene: { readonly width: number; readonly height: number; readonly shapes: ReadonlyArray<Shape> },
  images?: Images
): void => {
  context.save()
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.globalAlpha = 1
  context.globalCompositeOperation = "source-over"
  context.fillStyle = "#000"
  context.fillRect(0, 0, scene.width, scene.height)
  context.restore()
  for (const shape of scene.shapes) paintShape(context, shape, images)
}
