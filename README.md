# Effect Video

Code-driven video with [Effect UI](https://github.com/Effect-TS/ui). A composition is a pure
function from a frame number to a scene of `Canvas` shapes. The Studio previews it as an Effect UI
component, and the encoder paints each frame on an `OffscreenCanvas` in a Web Worker and encodes it
with WebCodecs into an MP4 ([mediabunny](https://mediabunny.dev) muxes it). No DOM, no screenshots.

Needs Node 24 or later (the scripts are TypeScript run by Node) and Google Chrome for rendering.
`nub` is the task runner here; `npm install` and `npm run …` work too.

```sh
nub install
nub run dev                      # Studio at http://localhost:5173
nub run render -- intro          # out/intro.mp4 via headless Chrome
nub run check                    # typecheck, tests, production build
nub run smoke                    # drives the Studio in Chrome, screenshots in out/
```

## A composition

```ts
import { Canvas } from "@effect/ui/html"
import { Schema } from "effect"
import * as Composition from "./Composition.ts"
import { spring } from "./Timing.ts"

export const Hello = Composition.make({
  id: "hello",
  title: "Hello",
  width: 1280,
  height: 720,
  fps: 30,
  durationInFrames: 90,
  props: Schema.Struct({ name: Schema.String }),
  defaultProps: { name: "world" },
  scene: (f, props) => [
    Canvas.Rect({ x: 0, y: 0, width: f.width, height: f.height, fill: "#111" }),
    Canvas.Group({
      translate: { x: f.width / 2, y: f.height / 2 },
      scale: { x: spring({ frame: f.frame, fps: f.fps }), y: spring({ frame: f.frame, fps: f.fps }) },
      shapes: [Canvas.Text({ x: 0, y: 0, content: `Hello ${props.name}`, fill: "#fff", align: "center" })]
    })
  ]
})
```

Add it to `src/compositions/index.ts`, or keep it out of git in `src/compositions/local/<folder>/`
with an `index.ts` that exports `compositions` (the folder is ignored and picked up automatically). Shapes are `Rect`, `Circle`, `Path`, `Text`, `Image` and a
nestable `Group` (translate, rotate, scale, opacity). List the image URLs a composition draws in
`images`: the encoder loads them before the first frame.

`Timing.ts` has `interpolate`, `Easing` and a closed-form `spring` (no per-frame state, so any frame
renders on its own). `Composition.sequence` and `Composition.series` place parts on the timeline
with a local frame count.

## Rendering

```sh
nub run render -- bars --props '{"heading":"Q3","bars":[{"label":"A","value":3,"color":"#38bdf8"}]}'
nub run render -- particles --codec vp9 --quality medium --from 0 --to 120 --out out/clip.mp4
```

Options: `--codec avc|hevc|vp9|av1`, `--quality low|medium|high`, `--acceleration
no-preference|prefer-hardware|prefer-software`, `--latency quality|realtime`, `--from`/`--to`
(frame range), `--browser chrome|chromium`, `--headed`. The CLI serves the app with Vite, renders
in headless Chrome, and the page POSTs the finished bytes back to the CLI process.

The encoder picks the first codec the browser can encode, in the order asked for and then
`avc, hevc, vp9, av1`. It tries software encoding first and falls back to whatever the browser has.

## How fast

Measured on an 8-core Apple Silicon Mac, Chrome headless:

| Composition                      | Encoder               | Encode speed |
| -------------------------------- | --------------------- | ------------ |
| intro, 1080p30, 150 frames       | H.264 software        | 206–263 fps  |
| intro                            | VP9 software          | 232–305 fps  |
| intro                            | H.264 hardware (VT)   | 44–47 fps    |
| particles, 1080p60, 2000 circles | H.264 software        | 135–143 fps  |
| particles                        | H.264 hardware (VT)   | 102–105 fps  |
| particles                        | AV1 software          | 55 fps       |

Painting is a few percent of the time (0.4 s of 4.4 s for the particles). Chrome's VideoToolbox
path runs at about 1.5× real time, so software is the default. Four browsers rendering a quarter
each were slower in total than one, and a CPU-backed canvas (`willReadFrequently`) was slower than
the default GPU canvas.

## Codebase videos (agent skill)

`skills/codebase-video/` is an agent skill that turns code into a short narrated vertical video: one
illustrated world of the system, a camera moving over it, a synthesized voice, one caption chunk at
a time, and an analogy part when one passes the skill's test. It works on any repository; the video
is built in a checkout of this engine (the working directory, `$EFFECT_VIDEO`, or `~/code/effect-video`).

Install it for Claude Code in another project (or globally under `~/.claude/skills/`):

```sh
git clone https://github.com/danielterwiel/effect-video ~/code/effect-video
cd ~/code/effect-video && nub install
ln -s ~/code/effect-video/skills/codebase-video ~/.claude/skills/codebase-video
```

Inside this repository it is already available through `.claude/skills/`. Then ask for "a video
explaining how X works in this codebase". `src/compositions/backpressure/` is the worked example.

Narration needs:

- [uv](https://docs.astral.sh/uv/) for the default voice, Kokoro-82M (Apache 2.0) via mlx-audio,
  which runs on Apple Silicon. Elsewhere, or with any other voice name, it falls back to macOS `say`.
- `whisper-cli` from [whisper.cpp](https://github.com/ggml-org/whisper.cpp) and a `ggml-*.bin`
  model (`--model`, `$WHISPER_MODEL`, or `~/.local/share/whisper.cpp/models`) for word timings.
  Without it, timings are estimated from letter counts.
- `ffmpeg` for inspecting renders.

```sh
nub run narrate -- backpressure  # out/narration/backpressure.wav and narration.ts
nub run render -- backpressure   # out/backpressure.mp4 with the voice muxed in
```

## Layout

| File                   | Holds                                                                  |
| ---------------------- | ---------------------------------------------------------------------- |
| `src/Composition.ts`   | The composition type, `frameAt`, `sequence`, `series`                  |
| `src/Timing.ts`        | `interpolate`, `Easing`, `spring`                                      |
| `src/Narration.ts`     | Narration script and timing types, word alignment, caption chunks      |
| `src/Caption.ts`       | One-chunk-at-a-time caption and the yellow callout                     |
| `src/World.ts`         | Camera shots over a persistent world, force arrows, check/cross stamps |
| `src/Encode.ts`        | The encode loop: paint, `CanvasSource.add` with backpressure, finalize |
| `src/worker.ts`        | The worker that runs one encode per request                            |
| `src/RenderClient.ts`  | The worker as an Effect `Stream`; interrupting it terminates the worker |
| `src/Studio.ts`        | The Effect UI Studio: preview, transport, export as a keyed Subscription |
| `scripts/render.ts`    | The CLI; muxes `out/narration/<id>.wav` into the MP4 when it exists    |
| `scripts/narrate.ts`   | Kokoro-82M (or `say`) + `whisper-cli`: `script.ts` to timed narration  |
| `scripts/kokoro.py`    | Speaks narration lines with Kokoro-82M via mlx-audio (`uv run`)        |
| `scripts/smoke.ts`     | Plays, seeks, exports and cancels in the Studio                        |

Effect UI is installed from a [pkg.pr.new snapshot](https://pkg.pr.new/~/Effect-TS/ui) (commit
`6679263`), since it is not on npm yet.

## License

MIT
