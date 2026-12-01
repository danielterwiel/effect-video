import { BrowserHost } from "@effect/ui/html"
import { Effect, Layer } from "effect"
import { compositionById } from "./compositions/index.ts"
import type { RenderRequest } from "./Protocol.ts"
import * as RenderClient from "./RenderClient.ts"
import { Studio } from "./Studio.ts"

declare global {
  interface Window {
    effectVideo: {
      readonly fps: (compositionId: string) => number
      readonly renderTo: (request: RenderRequest, endpoint: string) => Promise<{
        readonly codec: string
        readonly frames: number
        readonly elapsedMs: number
        readonly paintMs: number
        readonly bytes: number
      }>
    }
    reportProgress?: (frame: number, total: number, elapsedMs: number) => void
  }
}

window.effectVideo = {
  fps: (compositionId) => compositionById(compositionId)?.fps ?? 30,
  renderTo: (request, endpoint) =>
    RenderClient.renderToBytes(request, (progress) =>
      window.reportProgress?.(progress.frame, progress.total, progress.elapsedMs)).pipe(
        Effect.tap((done) =>
          Effect.promise(() => fetch(endpoint, { method: "POST", body: done.bytes as Uint8Array<ArrayBuffer> }))
        ),
        Effect.map((done) => ({
          codec: done.codec,
          frames: done.frames,
          elapsedMs: done.elapsedMs,
          paintMs: done.paintMs,
          bytes: done.bytes.byteLength
        })),
        Effect.runPromise
      )
}

const root = document.getElementById("root")
if (root !== null && !new URLSearchParams(location.search).has("headless")) {
  Layer.launch(BrowserHost.mount(Studio, {}, root)).pipe(Effect.runFork)
}
