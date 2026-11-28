import { DurableObject } from "cloudflare:workers"

// Workers RPC streams carry bytes, so each change is one byte. Its value is unused.
const CHANGE = new Uint8Array([10])

/**
 * Tells open live streams that the todos changed. It carries no rendered HTML: each stream
 * renders the latest todos itself, so a stream never shows a patch older than its own view.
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

  /** Tells every open stream to render again, and returns how many streams it told. */
  publish(): number {
    for (const listener of this.#listeners) listener.enqueue(CHANGE)
    return this.#listeners.size
  }
}
