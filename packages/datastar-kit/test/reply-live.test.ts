import { describe, expect, it } from "vitest"
import * as reply from "../src/reply.js"

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

// A change feed that registers only when first read, like an async generator over a pub/sub
// channel: the hardest case for subscribing before the first render.
const changeFeed = () => {
  const listeners = new Set<() => void>()
  return {
    publish: () => {
      for (const listener of listeners) listener()
    },
    listeners: () => listeners.size,
    async *changes(signal: AbortSignal) {
      let pending = 0
      let wake: (() => void) | undefined
      const listener = () => {
        pending += 1
        wake?.()
      }
      listeners.add(listener)
      try {
        while (!signal.aborted) {
          if (pending > 0) {
            pending = 0
            yield
            continue
          }
          // oxlint-disable-next-line no-await-in-loop
          await new Promise<void>((resolve) => {
            wake = resolve
            signal.addEventListener("abort", () => resolve(), { once: true })
          })
          wake = undefined
        }
      } finally {
        listeners.delete(listener)
      }
    }
  }
}

const reader = (response: Response) => {
  const body = response.body?.getReader()
  if (body === undefined) throw new Error("expected a body")
  const decoder = new TextDecoder()
  return {
    body,
    next: async () => {
      const { value } = await body.read()
      return decoder.decode(value)
    }
  }
}

describe("reply.live", () => {
  it.each([0, 1, 2, 3])("shows a change made at step %i of the first render", async (changeAt) => {
    const feed = changeFeed()
    let value = 0
    let renders = 0
    const stream = reader(
      reply.live(
        (signal) => feed.changes(signal),
        async () => {
          renders += 1
          const read = value
          for (let step = 0; step < 4; step += 1) {
            if (renders === 1 && step === changeAt) {
              value = 1
              feed.publish()
            }
            // oxlint-disable-next-line no-await-in-loop
            await tick()
          }
          return [`v${read}`]
        }
      )
    )

    expect(await stream.next()).toBe("v0")
    expect(await stream.next()).toBe("v1")
    await stream.body.cancel()
  })

  it("folds changes made during one render into one more render", async () => {
    const feed = changeFeed()
    let value = 0
    let renders = 0
    const stream = reader(
      reply.live(
        (signal) => feed.changes(signal),
        async () => {
          renders += 1
          const read = value
          if (renders === 1) {
            for (const next of [1, 2, 3]) {
              value = next
              feed.publish()
              // oxlint-disable-next-line no-await-in-loop
              await tick()
            }
          }
          return [`v${read}`]
        }
      )
    )

    expect([await stream.next(), await stream.next()]).toEqual(["v0", "v3"])
    await tick()
    expect(renders).toBe(2)
    await stream.body.cancel()
  })

  it("sends every event of a render in order", async () => {
    const feed = changeFeed()
    const stream = reader(
      reply.live(
        (signal) => feed.changes(signal),
        () => ["a", "b"]
      )
    )
    expect([await stream.next(), await stream.next()]).toEqual(["a", "b"])
    await stream.body.cancel()
  })

  it("unsubscribes when an idle browser disconnects", async () => {
    const feed = changeFeed()
    const stream = reader(
      reply.live(
        (signal) => feed.changes(signal),
        () => ["v"]
      )
    )
    await stream.next()
    expect(feed.listeners()).toBe(1)
    await stream.body.cancel()
    await tick()
    expect(feed.listeners()).toBe(0)
  })

  it("ends the stream with the render's error", async () => {
    const feed = changeFeed()
    const stream = reader(
      reply.live(
        (signal) => feed.changes(signal),
        () => Promise.reject(new Error("database down"))
      )
    )
    await expect(stream.next()).rejects.toThrow("database down")
  })
})
