import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, rename, writeFile } from "node:fs/promises"
import type { IncomingMessage } from "node:http"
import { resolve } from "node:path"
import { parseArgs, promisify } from "node:util"
import { chromium } from "playwright-core"
import { createServer, type Plugin } from "vite"

const usage = `usage: nub run render -- <composition> [--out file.mp4] [--props json] [--codec avc|hevc|vp9|av1]
       [--quality low|medium|high]
       [--acceleration no-preference|prefer-hardware|prefer-software] [--latency quality|realtime] [--from frame] [--to frame] [--browser chrome|chromium]
       [--audio file.wav | --mute]   (default audio: out/narration/<composition>.wav when it exists)`

const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((arg, index) => !(index === 0 && arg === "--")),
  allowPositionals: true,
  options: {
    out: { type: "string" },
    props: { type: "string" },
    codec: { type: "string" },
    quality: { type: "string" },
    acceleration: { type: "string" },
    latency: { type: "string" },
    from: { type: "string" },
    to: { type: "string" },
    browser: { type: "string", default: "chrome" },
    headed: { type: "boolean", default: false },
    audio: { type: "string" },
    mute: { type: "boolean", default: false },
    "browser-arg": { type: "string", multiple: true },
    help: { type: "boolean", short: "h" }
  }
})

const compositionId = positionals[0]
if (values.help === true || compositionId === undefined) {
  console.log(usage)
  process.exit(compositionId === undefined && values.help !== true ? 1 : 0)
}

const out = resolve(values.out ?? `out/${compositionId}.mp4`)
const root = resolve(import.meta.dirname, "..")
const endpoint = "/__effect-video/result"

const readBody = (request: IncomingMessage): Promise<Buffer> =>
  new Promise((done, fail) => {
    const chunks: Array<Buffer> = []
    request.on("data", (chunk: Buffer) => chunks.push(chunk))
    request.on("end", () => done(Buffer.concat(chunks)))
    request.on("error", fail)
  })

let received: Promise<void> | undefined
const receive: Plugin = {
  name: "effect-video-receive",
  configureServer: (server) => {
    server.middlewares.use(endpoint, (request, response) => {
      received = readBody(request).then(async (body) => {
        await mkdir(resolve(out, ".."), { recursive: true })
        await writeFile(out, body)
      })
      received.then(() => response.end("ok"), (error) => {
        response.statusCode = 500
        response.end(String(error))
      })
    })
  }
}

const int = (value: string | undefined) => (value === undefined ? undefined : Number.parseInt(value, 10))
const options = Object.fromEntries(
  Object.entries({
    codec: values.codec,
    quality: values.quality,
    acceleration: values.acceleration,
    latency: values.latency,
    from: int(values.from),
    to: int(values.to)
  }).filter(([, value]) => value !== undefined)
)

const server = await createServer({
  root,
  configFile: resolve(root, "vite.config.ts"),
  logLevel: "error",
  server: { host: "127.0.0.1", port: 0, strictPort: false },
  plugins: [receive]
})
await server.listen()
const address = server.httpServer?.address()
if (address === null || address === undefined || typeof address === "string") throw new Error("no server address")

const browser = await chromium.launch({
  headless: values.headed !== true,
  args: values["browser-arg"] ?? [],
  ...(values.browser === "chrome" ? { channel: "chrome" } : {})
})
try {
  const page = await browser.newPage()
  page.on("pageerror", (error) => console.error(`page error: ${error.message}`))
  let last = ""
  await page.exposeFunction("reportProgress", (frame: number, total: number, elapsedMs: number) => {
    const line = `\r${frame}/${total} frames · ${((frame / elapsedMs) * 1000).toFixed(0)} fps`
    if (line !== last && process.stdout.isTTY) process.stdout.write(line)
    last = line
  })
  await page.goto(`http://127.0.0.1:${address.port}/?headless`)
  await page.waitForFunction(() => "effectVideo" in window)
  const started = performance.now()
  const result = await page.evaluate(
    ([request, url]) => window.effectVideo.renderTo(request, url),
    [
      {
        compositionId,
        ...(values.props === undefined ? {} : { props: JSON.parse(values.props) as unknown }),
        options
      },
      endpoint
    ] as const
  )
  await received
  const audio = values.mute === true
    ? undefined
    : values.audio === undefined
    ? [resolve(root, "out", "narration", `${compositionId}.wav`)].find((path) => existsSync(path))
    : resolve(values.audio)
  if (audio !== undefined) {
    const fps = await page.evaluate((id) => window.effectVideo.fps(id), compositionId)
    const offset = (int(values.from) ?? 0) / fps
    const muxed = `${out}.muxing.mp4`
    await promisify(execFile)("ffmpeg", [
      "-v", "error", "-y", "-i", out, "-ss", offset.toFixed(3), "-i", audio,
      "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-af", "apad", "-shortest",
      "-movflags", "+faststart", muxed
    ])
    await rename(muxed, out)
    console.log(`muxed ${audio}`)
  }
  const wall = (performance.now() - started) / 1000
  if (process.stdout.isTTY) process.stdout.write("\n")
  console.log(
    `${out}\n${result.frames} frames, ${result.codec}, ${(result.bytes / 1_000_000).toFixed(2)} MB` +
      ` · encode ${(result.elapsedMs / 1000).toFixed(2)} s (${((result.frames / result.elapsedMs) * 1000).toFixed(0)} fps)` +
      ` · paint ${(result.paintMs / 1000).toFixed(2)} s · wall ${wall.toFixed(2)} s`
  )
} finally {
  await browser.close()
  await server.close()
}
