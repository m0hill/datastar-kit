import { EventEmitter, on } from "node:events"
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
  it("shows a change made while the first render reads its data", async () => {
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
            if (renders === 1 && step === 0) {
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
    await expect.poll(() => feed.listeners()).toBe(0)
  })

  it("unsubscribes at the next change a feed that ignores the abort signal", async () => {
    const feed = changeFeed()
    const stream = reader(
      reply.live(
        () => feed.changes(new AbortController().signal),
        () => ["v"]
      )
    )
    await stream.next()
    await stream.body.cancel()
    feed.publish()
    await expect.poll(() => feed.listeners()).toBe(0)
  })

  it("takes an event emitter as its change feed, and leaves it when the browser does", async () => {
    const emitter = new EventEmitter()
    let renders = 0
    const stream = reader(
      reply.live(
        (signal) => on(emitter, "change", { signal }),
        () => [`render ${++renders}`]
      )
    )
    expect(await stream.next()).toBe("render 1")
    emitter.emit("change")
    expect(await stream.next()).toBe("render 2")
    await stream.body.cancel()
    await expect.poll(() => emitter.listenerCount("change")).toBe(0)
  })

  it("closes after rendering the last change when the change feed ends", async () => {
    async function* oneChange() {
      yield
    }
    const stream = reader(
      reply.live(
        () => oneChange(),
        () => ["v"]
      )
    )

    expect([await stream.next(), await stream.next()]).toEqual(["v", "v"])
    await expect(stream.body.read()).resolves.toEqual({ done: true, value: undefined })
  })

  it("ends the stream with the change feed's error", async () => {
    let fail: (error: Error) => void = () => undefined
    async function* failing() {
      await new Promise<void>((_, reject) => {
        fail = reject
      })
      yield
    }
    const stream = reader(
      reply.live(
        () => failing(),
        () => ["v"]
      )
    )
    expect(await stream.next()).toBe("v")
    fail(new Error("feed lost"))
    await expect(stream.next()).rejects.toThrow("feed lost")
  })

  it("ends the stream with the render's error and unsubscribes", async () => {
    const feed = changeFeed()
    const stream = reader(
      reply.live(
        (signal) => feed.changes(signal),
        () => Promise.reject(new Error("database down"))
      )
    )
    await expect(stream.next()).rejects.toThrow("database down")
    await expect.poll(() => feed.listeners()).toBe(0)
  })
})
