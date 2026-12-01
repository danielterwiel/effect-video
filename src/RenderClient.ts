import { Effect, Queue, Stream } from "effect"
import { EncodeError } from "./Encode.ts"
import type { RenderRequest, WorkerEvent } from "./Protocol.ts"

export type RenderEvent = Exclude<WorkerEvent, { readonly _tag: "Failed" }>

export const render = (request: RenderRequest): Stream.Stream<RenderEvent, EncodeError> =>
  Stream.callback<RenderEvent, EncodeError>((queue) =>
    Effect.gen(function*() {
      const worker = yield* Effect.acquireRelease(
        Effect.sync(() => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })),
        (worker) => Effect.sync(() => worker.terminate())
      )
      worker.addEventListener("message", (message: MessageEvent<WorkerEvent>) => {
        const event = message.data
        switch (event._tag) {
          case "Progress":
            Queue.offerUnsafe(queue, event)
            break
          case "Done":
            Queue.offerUnsafe(queue, event)
            Queue.endUnsafe(queue)
            break
          case "Failed":
            Effect.runFork(Queue.fail(queue, new EncodeError({ message: event.message })))
        }
      })
      worker.addEventListener("error", (error) => {
        Effect.runFork(Queue.fail(queue, new EncodeError({ message: `worker crashed: ${error.message}` })))
      })
      worker.postMessage(request)
    })
  )

export const renderToBytes = (request: RenderRequest, onProgress?: (event: RenderEvent & { _tag: "Progress" }) => void) =>
  render(request).pipe(
    Stream.runFold(
      () => undefined as (RenderEvent & { _tag: "Done" }) | undefined,
      (done, event) => {
        if (event._tag === "Progress") {
          onProgress?.(event)
          return done
        }
        return event
      }
    ),
    Effect.flatMap((done) =>
      done === undefined ? Effect.fail(new EncodeError({ message: "the worker ended without a video" })) : Effect.succeed(done)
    )
  )
