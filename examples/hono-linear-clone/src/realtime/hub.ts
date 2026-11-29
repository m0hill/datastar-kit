/** What one subscriber is doing. */
type SubscriberState =
  /** Between reads: `pending` changes arrived that it has not rendered for yet. */
  | { readonly _tag: "counting"; readonly pending: number }
  /** Waiting for the next change; `wake` resumes it. */
  | { readonly _tag: "waiting"; readonly wake: () => void }
  /** Left, or the bus closed: it gets no more changes. */
  | { readonly _tag: "closed" }

interface Subscriber {
  state: SubscriberState
}

const closeSubscriber = (subscriber: Subscriber): void => {
  const before = subscriber.state
  subscriber.state = { _tag: "closed" }
  if (before._tag === "waiting") before.wake()
}

export class InvalidationBus {
  readonly #subscribers = new Set<Subscriber>()
  #closed = false

  publish() {
    if (this.#closed) return

    for (const subscriber of this.#subscribers) {
      const { state } = subscriber
      if (state._tag === "waiting") {
        subscriber.state = { _tag: "counting", pending: 0 }
        state.wake()
      } else if (state._tag === "counting") {
        subscriber.state = { _tag: "counting", pending: state.pending + 1 }
      }
    }
  }

  close() {
    if (this.#closed) return
    this.#closed = true

    for (const subscriber of this.#subscribers) closeSubscriber(subscriber)
  }

  subscribe(signal?: AbortSignal): AsyncIterable<void> {
    if (this.#closed || signal?.aborted === true) {
      return {
        async *[Symbol.asyncIterator]() {}
      }
    }

    const subscriber: Subscriber = { state: { _tag: "counting", pending: 0 } }
    const subscribers = this.#subscribers
    const leave = () => closeSubscriber(subscriber)

    signal?.addEventListener("abort", leave, { once: true })
    subscribers.add(subscriber)

    return {
      async *[Symbol.asyncIterator]() {
        try {
          for (;;) {
            const { state } = subscriber
            if (state._tag === "closed") return

            if (state._tag === "counting" && state.pending > 0) {
              subscriber.state = { _tag: "counting", pending: state.pending - 1 }
              yield
              continue
            }

            // Whoever wakes this, publish() or a close, sets the next state first.
            // oxlint-disable-next-line no-await-in-loop
            await new Promise<void>((wake) => {
              subscriber.state = { _tag: "waiting", wake }
            })

            if (subscriber.state._tag !== "closed") yield
          }
        } finally {
          signal?.removeEventListener("abort", leave)
          leave()
          subscribers.delete(subscriber)
        }
      }
    }
  }
}

export const invalidations = new InvalidationBus()
