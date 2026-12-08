import { DurableObject } from "cloudflare:workers"
import { reply } from "datastar-kit"

type LiveIteratorResult = IteratorResult<string, undefined>

/** What one open stream is doing. */
type LiveSubscriberState =
  /** Events are queued for its next read; the queue may be empty. */
  | { readonly _tag: "buffering"; readonly queued: string[] }
  /** Its read is waiting for an event, so nothing is queued; `resolve` answers the read. */
  | { readonly _tag: "waiting"; readonly resolve: (result: LiveIteratorResult) => void }
  /** The browser left: it gets no more events. */
  | { readonly _tag: "closed" }

interface LiveSubscriber {
  state: LiveSubscriberState
}

interface CounterRow extends Record<string, SqlStorageValue> {
  count: number
}

export class VisitorCounter extends DurableObject<CloudflareBindings> {
  readonly #subscribers = new Set<LiveSubscriber>()

  constructor(ctx: DurableObjectState, env: CloudflareBindings) {
    super(ctx, env)

    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS counter (
        id INTEGER PRIMARY KEY,
        count INTEGER NOT NULL
      )
    `)
    ctx.storage.sql.exec("INSERT OR IGNORE INTO counter (id, count) VALUES (1, 0)")
  }

  getCount(): number {
    return this.#readCount()
  }

  bump(): number {
    this.ctx.storage.sql.exec("UPDATE counter SET count = count + 1 WHERE id = 1")
    return this.#readCount()
  }

  subscribe(initialEvents: string): Response {
    const subscriber: LiveSubscriber = { state: { _tag: "buffering", queued: [initialEvents] } }

    this.#subscribers.add(subscriber)

    return reply.stream(this.#events(subscriber), {
      heartbeat: { intervalMs: 15_000, comment: "live-counter" }
    })
  }

  publish(events: string): number {
    for (const subscriber of this.#subscribers) {
      this.#send(subscriber, events)
    }

    return this.#subscribers.size
  }

  #events(subscriber: LiveSubscriber): AsyncIterableIterator<string> {
    return {
      [Symbol.asyncIterator]() {
        return this
      },
      next: () => this.#next(subscriber),
      return: () => {
        this.#close(subscriber)
        return Promise.resolve({ done: true, value: undefined })
      }
    }
  }

  #next(subscriber: LiveSubscriber): Promise<LiveIteratorResult> {
    const { state } = subscriber
    if (state._tag === "closed") return Promise.resolve({ done: true, value: undefined })
    if (state._tag === "waiting") {
      return Promise.reject(new Error("A live stream reads one event at a time."))
    }

    const value = state.queued.shift()
    if (value !== undefined) return Promise.resolve({ done: false, value })

    return new Promise<LiveIteratorResult>((resolve) => {
      subscriber.state = { _tag: "waiting", resolve }
    })
  }

  #send(subscriber: LiveSubscriber, chunk: string) {
    const { state } = subscriber
    if (state._tag === "buffering") {
      state.queued.push(chunk)
    } else if (state._tag === "waiting") {
      subscriber.state = { _tag: "buffering", queued: [] }
      state.resolve({ done: false, value: chunk })
    }
  }

  #close(subscriber: LiveSubscriber) {
    const { state } = subscriber
    if (state._tag === "closed") return
    subscriber.state = { _tag: "closed" }
    if (state._tag === "waiting") state.resolve({ done: true, value: undefined })
    this.#subscribers.delete(subscriber)
  }

  #readCount(): number {
    const row = this.ctx.storage.sql
      .exec<CounterRow>("SELECT count FROM counter WHERE id = 1")
      .one()
    return row.count
  }
}
