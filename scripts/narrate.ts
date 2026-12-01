import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises"
import { homedir, tmpdir } from "node:os"
import { join, relative, resolve } from "node:path"
import { parseArgs, promisify } from "node:util"
import * as Narration from "../src/Narration.ts"

const run = promisify(execFile)

const usage = `usage: nub run narrate -- <composition folder> [--voice name | kokoro:<voice>] [--rate wpm] [--speed x] [--model ggml.bin] [--estimate]
  a voice "kokoro:af_heart" uses the open Kokoro-82M model through mlx-audio (uv installs it on first use); other voices use macOS say
  reads src/compositions/<folder>/script.ts (or src/compositions/local/<folder>/), writes narration.ts next to it and out/narration/<folder>.wav`

const { values, positionals } = parseArgs({
  args: process.argv.slice(2).filter((arg, index) => !(index === 0 && arg === "--")),
  allowPositionals: true,
  options: {
    voice: { type: "string" },
    rate: { type: "string" },
    speed: { type: "string" },
    model: { type: "string" },
    estimate: { type: "boolean", default: false },
    help: { type: "boolean", short: "h" }
  }
})

const folder = positionals[0]
if (values.help === true || folder === undefined) {
  console.log(usage)
  process.exit(folder === undefined && values.help !== true ? 1 : 0)
}

const root = resolve(import.meta.dirname, "..")
const shared = join(root, "src", "compositions", folder)
const source = existsSync(shared) ? shared : join(root, "src", "compositions", "local", folder)
const { script: written } = (await import(join(source, "script.ts"))) as { script: Narration.Script }
const script: Narration.Script = {
  ...written,
  ...(values.voice === undefined ? {} : { voice: values.voice }),
  ...(values.rate === undefined ? {} : { rate: Number(values.rate) })
}

const sampleRate = 48000

const findModel = async (): Promise<string | undefined> => {
  if (values.estimate === true) return undefined
  if (values.model !== undefined) return values.model
  if (process.env.WHISPER_MODEL !== undefined) return process.env.WHISPER_MODEL
  const dir = join(homedir(), ".local", "share", "whisper.cpp", "models")
  if (!existsSync(dir)) return undefined
  const models = (await readdir(dir)).filter((name) => name.startsWith("ggml-") && name.endsWith(".bin")).sort()
  const preferred = models.find((name) => name.includes("turbo")) ?? models.at(-1)
  return preferred === undefined ? undefined : join(dir, preferred)
}

const hasWhisper = async (): Promise<boolean> =>
  run("which", ["whisper-cli"]).then(() => true, () => false)

const model = (await hasWhisper()) ? await findModel() : undefined
console.log(model === undefined ? "word timings: estimated from letter counts" : `word timings: whisper-cli ${model}`)

interface WhisperSegment {
  readonly offsets: { readonly from: number; readonly to: number }
  readonly text: string
}

const listen = async (wav: string, base: string, path: string): Promise<Array<Narration.Heard>> => {
  await run("whisper-cli", ["-m", path, "-f", wav, "-ml", "1", "-sow", "-oj", "-of", base, "-np", "-l", "en"])
  const json = JSON.parse(await readFile(`${base}.json`, "utf8")) as { transcription: ReadonlyArray<WhisperSegment> }
  return json.transcription.map((segment) => ({
    text: segment.text.trim(),
    start: segment.offsets.from / 1000,
    end: segment.offsets.to / 1000
  }))
}

const kokoroVoice = script.voice.startsWith("kokoro:") ? script.voice.slice("kokoro:".length) : undefined

const synthesizeAll = async (dir: string): Promise<Array<string>> => {
  if (kokoroVoice === undefined) {
    const files: Array<string> = []
    for (const [index, line] of script.lines.entries()) {
      const aiff = join(dir, `${index}.aiff`)
      await run("say", ["-v", script.voice, "-r", String(script.rate), "-o", aiff, line.text])
      files.push(aiff)
    }
    return files
  }
  const files = script.lines.map((_, index) => join(dir, `${index}.tts.wav`))
  const request = join(dir, "kokoro.json")
  await writeFile(
    request,
    JSON.stringify({
      voice: kokoroVoice,
      speed: values.speed === undefined ? (script.speed ?? 1) : Number(values.speed),
      lines: script.lines.map((line, index) => ({ text: line.text, out: files[index] }))
    })
  )
  console.log(`voice: Kokoro-82M ${kokoroVoice} (mlx-audio)`)
  await run("uv", ["run", "--quiet", join(root, "scripts", "kokoro.py"), request], { maxBuffer: 1 << 26 })
  return files
}

const work = await mkdtemp(join(tmpdir(), `narrate-${folder}-`))
try {
  const takes: Array<{ pcm: Buffer; duration: number; words: Array<Narration.Word> }> = []
  const spoken = await synthesizeAll(work)
  for (const [index, line] of script.lines.entries()) {
    const aiff = spoken[index]!
    const { stdout: pcm } = await run(
      "ffmpeg",
      ["-v", "error", "-i", aiff, "-f", "s16le", "-acodec", "pcm_s16le", "-ar", String(sampleRate), "-ac", "1", "-"],
      { encoding: "buffer", maxBuffer: 1 << 30 }
    )
    const duration = pcm.length / 2 / sampleRate
    let words: Array<Narration.Word>
    if (model === undefined) words = Narration.estimate(line.text, 0, duration)
    else {
      const wav = join(work, `${index}.wav`)
      await run("ffmpeg", ["-v", "error", "-i", aiff, "-ar", "16000", "-ac", "1", wav])
      words = Narration.align(line.text, await listen(wav, join(work, String(index)), model), duration)
    }
    takes.push({ pcm, duration, words })
    const wpm = (Narration.words(line.text).length / duration) * 60
    console.log(`${line.id.padEnd(16)} ${duration.toFixed(2)} s  ${wpm.toFixed(0)} wpm  ${line.text}`)
  }

  const narration = Narration.layout(script, takes)
  const mix = Buffer.alloc(Math.ceil(narration.duration * sampleRate) * 2)
  narration.lines.forEach((timed, index) => {
    takes[index]!.pcm.copy(mix, Math.round(timed.start * sampleRate) * 2)
  })
  const header = Buffer.alloc(44)
  header.write("RIFF", 0)
  header.writeUInt32LE(36 + mix.length, 4)
  header.write("WAVEfmt ", 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * 2, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write("data", 36)
  header.writeUInt32LE(mix.length, 40)
  const audio = join(root, "out", "narration", `${folder}.wav`)
  await mkdir(join(root, "out", "narration"), { recursive: true })
  await writeFile(audio, Buffer.concat([header, mix]))

  const round = (value: number) => Math.round(value * 1000) / 1000
  const rounded: Narration.Narration = {
    voice: narration.voice,
    duration: round(narration.duration),
    lines: narration.lines.map((timed) => ({
      ...timed,
      start: round(timed.start),
      end: round(timed.end),
      words: timed.words.map((word) => ({ text: word.text, start: round(word.start), end: round(word.end) }))
    }))
  }
  await writeFile(
    join(source, "narration.ts"),
    `import type { Narration } from "${relative(source, join(root, "src", "Narration.ts"))}"\n\nexport const narration: Narration = ${
      JSON.stringify(rounded, null, 2)
    }\n`
  )
  const total = script.lines.reduce((sum, line) => sum + Narration.words(line.text).length, 0)
  console.log(
    `${join(source, "narration.ts")}\n${audio}\n${rounded.duration.toFixed(2)} s, ${total} words, ${
      ((total / rounded.duration) * 60).toFixed(0)
    } wpm overall`
  )
} finally {
  await rm(work, { recursive: true, force: true })
}
