import { DurableObject } from "cloudflare:workers"

// Workers RPC streams carry bytes, so each change is one byte. Its value is unused.
const CHANGE = new Uint8Array([10])

/**
 * Tells open live streams that the workspace changed. Every Worker isolate reaches this one object
 * by name, so a change made in any request reaches every open tab. It carries no rendered HTML:
 * each stream renders the latest data itself.
 */
export class LiveRoom extends DurableObject<CloudflareBindings> {
  readonly #listeners = new Set<ReadableStreamDefaultController<Uint8Array>>()

  /**
   * A stream of changes. Its first byte arrives once the stream is listening, so a render after
   * that byte cannot miss a change.
   */
  changes(): ReadableStream<Uint8Array> {
    const listeners = this.#listeners
    let listener: ReadableStreamDefaultController<Uint8Array> | undefined

    return new ReadableStream<Uint8Array>({
      start(controller) {
        listener = controller
        listeners.add(controller)
        controller.enqueue(CHANGE)
      },
      cancel() {
        if (listener !== undefined) listeners.delete(listener)
      }
    })
  }

  /** Tells every open stream to render again. */
  publish(): void {
    for (const listener of this.#listeners) listener.enqueue(CHANGE)
  }
}

// The whole workspace is one room: everyone signed in sees the same projects and issues.
const room = (env: CloudflareBindings) => env.LIVE_ROOMS.getByName("workspace")

export const publishChange = (env: CloudflareBindings) => room(env).publish()

/** The room's changes, for `reply.live`, until the browser disconnects. */
export async function* roomChanges(env: CloudflareBindings, signal: AbortSignal) {
  const reader = (await room(env).changes()).getReader()
  const stop = () => void reader.cancel()
  signal.addEventListener("abort", stop, { once: true })
  try {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop
      const { done } = await reader.read()
      if (done) return
      yield
    }
  } finally {
    signal.removeEventListener("abort", stop)
    stop()
  }
}
