import { EventEmitter, on } from "node:events"
import { createClient } from "redis"

const redisUrl = process.env.REDIS_URL ?? "redis://127.0.0.1:6379"
const channel =
  process.env.REDIS_INVALIDATION_CHANNEL ?? "datastar-kit:hono-live-counter:invalidations"
const countKey = process.env.REDIS_COUNT_KEY ?? "datastar-kit:hono-live-counter:count"

const events = new EventEmitter()
events.setMaxListeners(0)

const publisher = createClient({ url: redisUrl })
const subscriber = createClient({ url: redisUrl })

let publisherReady: Promise<void> | undefined
let subscriberReady: Promise<void> | undefined

publisher.on("error", (error) => {
  console.error("Redis publisher error", error)
})

subscriber.on("error", (error) => {
  console.error("Redis subscriber error", error)
})

async function connectPublisher() {
  publisherReady ??= publisher.connect().then(() => undefined)
  await publisherReady
}

async function connectSubscriber() {
  subscriberReady ??= subscriber
    .connect()
    .then(() => subscriber.subscribe(channel, () => events.emit("invalidate")))
    .then(() => undefined)

  await subscriberReady
}

async function* empty() {}

// The count lives in Redis, so every process renders the same value.
export const count = {
  async read() {
    await connectPublisher()
    return Number((await publisher.get(countKey)) ?? 0)
  },

  async increment() {
    await connectPublisher()
    return publisher.incr(countKey)
  }
}

export const invalidations = {
  async publish() {
    await connectPublisher()
    await publisher.publish(channel, "invalidate")
  },

  subscribe(signal?: AbortSignal): AsyncIterable<void> {
    if (signal?.aborted === true) return empty()

    const ready = connectSubscriber()
    const updates = on(events, "invalidate", { signal })

    async function* stream() {
      try {
        await ready
        // Listening now: render once more, so a change made while connecting still shows.
        yield

        for await (const _ of updates) {
          yield
        }
      } catch (error) {
        if (signal?.aborted !== true) throw error
      } finally {
        await updates.return?.()
      }
    }

    return stream()
  }
}
