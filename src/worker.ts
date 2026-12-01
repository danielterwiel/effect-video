import { Effect, Schema } from "effect"
import { compositionById } from "./compositions/index.ts"
import { encode, EncodeError } from "./Encode.ts"
import { RenderRequest, type WorkerEvent } from "./Protocol.ts"

const post = (event: WorkerEvent, transfer: Array<Transferable> = []) =>
  (globalThis as unknown as Worker).postMessage(event, transfer)

const run = (data: unknown) =>
  Effect.gen(function*() {
    const request = yield* Schema.decodeUnknownEffect(RenderRequest)(data).pipe(
      Effect.mapError((error) => new EncodeError({ message: `bad request: ${error.message}` }))
    )
    const composition = compositionById(request.compositionId)
    if (composition === undefined) {
      return yield* new EncodeError({ message: `no composition "${request.compositionId}"` })
    }
    const props = yield* Schema.decodeUnknownEffect(composition.props)(
      request.props ?? composition.defaultProps
    ).pipe(Effect.mapError((error) => new EncodeError({ message: `bad props: ${error.message}` })))
    const encoded = yield* encode(composition, props, request.options, (progress) =>
      post({ _tag: "Progress", ...progress }))
    post({ _tag: "Done", ...encoded }, [encoded.bytes.buffer])
  }).pipe(
    Effect.catchTag("EncodeError", (error) => Effect.sync(() => post({ _tag: "Failed", message: error.message })))
  )

globalThis.addEventListener("message", (event: MessageEvent) => {
  Effect.runFork(run(event.data))
})
