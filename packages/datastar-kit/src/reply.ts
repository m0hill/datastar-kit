import * as event from "./event.js"
import type { HtmlChild } from "./html.js"
import { renderPage, type PageOptions } from "./page.js"
import type { PatchElementsOptions, PatchSignalsOptions } from "./sse.js"
import type { SignalState } from "./types.js"

export type { PageOptions } from "./page.js"
export { NavigationUrlError } from "./navigation.js"
export { SseFieldError } from "./sse.js"

/**
 * Safe network configuration for Datastar action helpers.
 *
 * @remarks
 * Datastar action helpers own their protocol status codes, so `status` and `statusText` are not
 * accepted here. Use `reply.page()` or a plain `Response` for ordinary HTTP status semantics.
 */
export type StreamResponseInit = Omit<ResponseInit, "status" | "statusText">

/**
 * Options for periodic SSE comment heartbeats in `reply.stream()`.
 */
export interface SseHeartbeatOptions {
  /** Interval between heartbeat comments in milliseconds. @defaultValue `15000` */
  readonly intervalMs?: number
  /** Delay before the first heartbeat comment in milliseconds. Defaults to `intervalMs`. */
  readonly initialDelayMs?: number
  /** Comment text sent after the SSE `:` heartbeat prefix. @defaultValue `"heartbeat"` */
  readonly comment?: string
}

/** Element patch options for `reply.patch()`. */
export type PatchOptions = PatchElementsOptions

/** Signal patch options for `reply.signals()`. */
export type SignalsOptions = PatchSignalsOptions

/** Element removal options for `reply.remove()`. */
export type RemoveOptions = event.RemoveOptions

/**
 * SSE stream options for `reply.stream()`.
 */
export interface SseStreamOptions {
  /** Optional heartbeat comments that keep long-lived SSE streams active. */
  readonly heartbeat?: SseHeartbeatOptions
}

/** Safe navigation response options. */
export type NavigateOptions = event.NavigateOptions

type SseChunkInput = string | Uint8Array

/**
 * Input accepted by `reply.stream()` for Datastar SSE responses: a list, generator, or other
 * iterable of chunks. A lone string is not one; pass `[event]`.
 */
export type SseStreamInput = (Iterable<SseChunkInput> | AsyncIterable<SseChunkInput>) & object

/** Event source factory for `reply.stream()`. `signal` aborts when the client disconnects. */
export type SseStreamSource = (signal: AbortSignal) => SseStreamInput

const textEncoder = new TextEncoder()
type Timer = ReturnType<typeof setTimeout>

const isSetCookieHeader = (name: string): boolean => name.toLowerCase() === "set-cookie"

const copyHeaders = (target: Headers, headers: HeadersInit | undefined): void => {
  if (headers === undefined) {
    return
  }

  const source = new Headers(headers)

  source.forEach((value, key) => {
    if (!isSetCookieHeader(key)) target.set(key, value)
  })

  for (const cookie of source.getSetCookie()) {
    target.append("set-cookie", cookie)
  }
}

const mergeHeaders = (defaults: HeadersInit, headers: HeadersInit | undefined): Headers => {
  const merged = new Headers()
  copyHeaders(merged, defaults)
  copyHeaders(merged, headers)
  return merged
}

const sseHeaders = {
  "cache-control": "no-cache",
  "content-type": "text/event-stream"
} as const

const sseResponse = (body: BodyInit, init: StreamResponseInit): Response =>
  new Response(body, { status: 200, headers: mergeHeaders(sseHeaders, init.headers) })

const encodeChunk = (chunk: SseChunkInput): Uint8Array =>
  chunk instanceof Uint8Array ? chunk : textEncoder.encode(chunk)

/** Where a response stream is in its life. A heartbeat state holds the timer it must clear. */
type StreamState =
  /** Created; the browser has not asked for a chunk yet. */
  | { readonly _tag: "unread" }
  /** Being read, with no heartbeat. */
  | { readonly _tag: "open" }
  /** Being read; the first heartbeat goes out when its delay passes. */
  | { readonly _tag: "firstHeartbeatDue"; readonly timer: Timer }
  /** Being read; a heartbeat goes out every interval. */
  | { readonly _tag: "heartbeating"; readonly timer: Timer }
  /** Finished, failed, or cancelled: no timer runs and nothing more is sent. */
  | { readonly _tag: "closed" }

const readableStreamFrom = (
  events: SseStreamInput | SseStreamSource,
  heartbeat?: SseHeartbeatOptions
): ReadableStream<Uint8Array> => {
  const disconnected = new AbortController()
  const source =
    Symbol.asyncIterator in events || Symbol.iterator in events
      ? events
      : events(disconnected.signal)
  // The source's own iterator, not a wrapping generator: a generator queues return() behind a
  // pending next(), so an idle source would not hear about the disconnect until its next event.
  const iterator =
    Symbol.asyncIterator in source ? source[Symbol.asyncIterator]() : source[Symbol.iterator]()
  let state: StreamState = { _tag: "unread" }
  const isClosed = (): boolean => state._tag === "closed"

  const close = () => {
    if (state._tag === "firstHeartbeatDue") clearTimeout(state.timer)
    if (state._tag === "heartbeating") clearInterval(state.timer)
    state = { _tag: "closed" }
  }

  // Closes the stream and tells the source to stop.
  const release = () => {
    close()
    disconnected.abort()
    void iterator.return?.()
  }

  // The state a stream enters at its first read, which is when its heartbeat starts.
  const opened = (controller: ReadableStreamDefaultController<Uint8Array>): StreamState => {
    if (heartbeat === undefined) return { _tag: "open" }
    const comment = encodeChunk(event.comment(heartbeat.comment ?? "heartbeat"))
    const intervalMs = heartbeat.intervalMs ?? 15_000
    const beat = () => {
      if ((controller.desiredSize ?? 0) > 0) controller.enqueue(comment)
    }
    return {
      _tag: "firstHeartbeatDue",
      timer: setTimeout(() => {
        beat()
        state = { _tag: "heartbeating", timer: setInterval(beat, intervalMs) }
      }, heartbeat.initialDelayMs ?? intervalMs)
    }
  }

  return new ReadableStream({
    async pull(controller) {
      if (state._tag === "unread") state = opened(controller)

      try {
        const result = await iterator.next()
        if (isClosed()) return
        if (result.done === true) {
          close()
          controller.close()
          return
        }
        controller.enqueue(encodeChunk(result.value))
      } catch (error) {
        // An errored stream is never cancelled, so release the source here.
        release()
        throw error
      }
    },
    cancel() {
      release()
    }
  })
}

/**
 * Creates a full HTML document response.
 *
 * @param body Children rendered inside the document `<body>`.
 * @param options Document rendering options.
 * @param init Native response options such as `status` and `headers`.
 * @returns A native HTML `Response`.
 */
export const page = (
  body: HtmlChild | readonly HtmlChild[],
  options: PageOptions = {},
  init: ResponseInit = {}
): Response =>
  new Response(renderPage(body, options), {
    ...init,
    headers: mergeHeaders({ "content-type": "text/html; charset=utf-8" }, init.headers)
  })

/**
 * Creates a Datastar SSE element patch response.
 *
 * @param elements HTML child tree to patch into the browser document.
 * @param options Datastar patch options.
 * @param init Native response options excluding status fields.
 * @returns A `200` SSE `Response` containing one patch-elements event.
 */
export const patch = (
  elements: HtmlChild,
  options: PatchOptions = {},
  init: StreamResponseInit = {}
): Response => sseResponse(event.patch(elements, options), init)

/**
 * Creates a Datastar SSE response that removes elements from the browser document.
 *
 * @param selector CSS selector for the elements to remove.
 * @param options Event options such as `id` and view transitions.
 * @param init Native response options excluding status fields.
 * @returns A `200` SSE `Response` containing one remove-mode patch-elements event.
 */
export const remove = (
  selector: string,
  options: RemoveOptions = {},
  init: StreamResponseInit = {}
): Response => sseResponse(event.remove(selector, options), init)

/**
 * Creates a Datastar SSE signal patch response.
 *
 * @param value Signal state to patch.
 * @param options Datastar signal patch options.
 * @param init Native response options excluding status fields.
 * @returns A `200` SSE `Response` containing one patch-signals event.
 */
export const signals = (
  value: SignalState,
  options: SignalsOptions = {},
  init: StreamResponseInit = {}
): Response => sseResponse(event.signals(value, options), init)

/**
 * Creates a Datastar SSE stream response from event chunks.
 *
 * @param events Event chunks, iterables, async iterables, or a source factory that receives a
 *   disconnect `AbortSignal`.
 * @param options SSE stream options.
 * @param init Native response options excluding status fields.
 * @returns A `200` SSE streaming `Response`. Client disconnect calls the source iterator's `return()`.
 */
export const stream = (
  events: SseStreamInput | SseStreamSource,
  options: SseStreamOptions = {},
  init: StreamResponseInit = {}
): Response => sseResponse(readableStreamFrom(events, options.heartbeat), init)

/**
 * Creates a Datastar command-completion response with no body.
 *
 * @param init Native response options excluding status fields.
 * @returns A `204` no-content `Response`.
 */
export const done = (init: StreamResponseInit = {}): Response =>
  new Response(null, { status: 204, headers: new Headers(init.headers) })

/**
 * Creates a Datastar SSE response that safely navigates the browser.
 *
 * @param url Relative or allowlisted absolute URL to navigate to.
 * @param options Navigation and event options.
 * @param init Native response options excluding status fields.
 * @returns A `200` SSE `Response` with one script event that schedules a `window.location.href`
 * assignment.
 * @throws {@link NavigationUrlError} When the URL is malformed, non-HTTP(S), or cross-origin without being allowlisted.
 */
export const navigate = (
  url: string | URL,
  options: NavigateOptions = {},
  init: StreamResponseInit = {}
): Response => sseResponse(event.navigate(url, options), init)

/** What one render of a live stream sends: its events, in order. */
export type LiveRender = readonly SseChunkInput[]

/** Changes to the resource a live stream shows. Each item means "render again"; its value is unused. */
export type LiveChanges = (signal: AbortSignal) => AsyncIterable<unknown>

/** What the change feed of a live stream has done. */
type LiveFeed =
  | { readonly _tag: "open" }
  /** No more changes will come: the feed finished, or the browser left. */
  | { readonly _tag: "ended" }
  | { readonly _tag: "failed"; readonly error: unknown }

/** What the browser's read of a live stream is doing. */
type LiveReader =
  | { readonly _tag: "busy" }
  /** Parked in next() until a change arrives or the feed ends; `wake` resumes it. */
  | { readonly _tag: "waiting"; readonly wake: () => void }

/** What a live stream does next. */
type LiveStep =
  | { readonly _tag: "send"; readonly chunk: SseChunkInput }
  | { readonly _tag: "fail"; readonly error: unknown }
  | { readonly _tag: "render" }
  | { readonly _tag: "wait" }
  | { readonly _tag: "finish" }

// A hand-written iterator rather than a generator, so a disconnect ends an idle stream at once
// instead of waiting behind a pending next().
const liveEvents = (
  changes: AsyncIterable<unknown>,
  render: () => LiveRender | Promise<LiveRender>,
  signal: AbortSignal
): AsyncIterator<SseChunkInput> => {
  const source = changes[Symbol.asyncIterator]()
  // Rendered events not yet sent.
  const queue: SseChunkInput[] = []
  let feed: LiveFeed = { _tag: "open" }
  // Whether the browser has the latest data. Nothing is rendered at first, so it starts stale.
  let view: "stale" | "current" = "stale"
  let reader: LiveReader = { _tag: "busy" }

  const wake = () => {
    if (reader._tag === "busy") return
    const { wake: resume } = reader
    reader = { _tag: "busy" }
    resume()
  }
  // A failed feed stays failed, so ending it afterwards cannot hide the error.
  const endFeed = () => {
    if (feed._tag === "open") feed = { _tag: "ended" }
    wake()
  }

  const pump = async () => {
    try {
      for (;;) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await source.next()
        if (result.done === true) break
        view = "stale"
        wake()
      }
    } catch (error) {
      // A feed that stops with the browser's signal, such as `events.on(..., { signal })`, ended
      // because the browser left; anything else is a failure.
      if (!signal.aborted) feed = { _tag: "failed", error }
    } finally {
      endFeed()
    }
  }
  void pump()

  // Rendered events go out first, then a failure. A stale view is rendered even after the feed
  // ended, so its last change still reaches the browser.
  const nextStep = (): LiveStep => {
    const chunk = queue.shift()
    if (chunk !== undefined) return { _tag: "send", chunk }
    if (feed._tag === "failed") return { _tag: "fail", error: feed.error }
    if (signal.aborted) return { _tag: "finish" }
    if (view === "stale") return { _tag: "render" }
    if (feed._tag === "ended") return { _tag: "finish" }
    return { _tag: "wait" }
  }

  return {
    async next() {
      for (;;) {
        const step = nextStep()
        switch (step._tag) {
          case "send":
            return { done: false, value: step.chunk }
          case "fail":
            throw step.error
          case "finish":
            return { done: true, value: undefined }
          case "render":
            view = "current"
            // oxlint-disable-next-line no-await-in-loop
            queue.push(...(await render()))
            break
          case "wait":
            // oxlint-disable-next-line no-await-in-loop
            await new Promise<void>((resolve) => {
              reader = { _tag: "waiting", wake: resolve }
            })
            break
        }
      }
    },
    async return() {
      endFeed()
      // Ends a source that ignores the abort signal at its next change, instead of never.
      await source.return?.()
      return { done: true, value: undefined }
    }
  }
}

/**
 * Creates the long-lived SSE stream of a page: it renders the resource now, and again after each
 * change, until the browser disconnects.
 *
 * It subscribes to `changes` before the first render, so a change made while the first render
 * reads its data still reaches the browser. Changes that arrive during a render are folded into
 * one more render, which shows the latest state: Datastar morphs the whole view, so skipped
 * intermediate states do not matter.
 *
 * If `changes` ends, the stream sends one last render when a change is still waiting, then closes.
 * Datastar does not reopen a closed stream unless the action sets `retry: "always"`.
 *
 * @example
 * ```tsx
 * app.get("/workspace/live", () =>
 *   reply.live(
 *     (signal) => invalidations.subscribe(signal),
 *     async () => [event.patch(<Board issues={await readIssues()} />)]
 *   )
 * )
 * ```
 *
 * @param changes Subscribes to changes of the resource; the signal aborts when the browser
 *   disconnects.
 * @param render Renders the whole view from the current data, as a list of events.
 * @param options SSE stream options, such as heartbeats.
 * @param init Native response options excluding status fields.
 * @returns A `200` SSE streaming `Response`. An error from `changes` or `render` ends the stream.
 */
export const live = (
  changes: LiveChanges,
  render: () => LiveRender | Promise<LiveRender>,
  options: SseStreamOptions = {},
  init: StreamResponseInit = {}
): Response =>
  stream(
    (signal) => ({ [Symbol.asyncIterator]: () => liveEvents(changes(signal), render, signal) }),
    options,
    init
  )
