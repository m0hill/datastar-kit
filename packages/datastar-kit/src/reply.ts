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
  let closed = false
  let started = false
  let initial: Timer | undefined
  let interval: Timer | undefined

  const cleanup = () => {
    closed = true
    clearTimeout(initial)
    clearInterval(interval)
  }

  return new ReadableStream({
    async pull(controller) {
      if (heartbeat !== undefined && !started) {
        started = true
        const comment = event.comment(heartbeat.comment ?? "heartbeat")
        const intervalMs = heartbeat.intervalMs ?? 15_000
        const tick = () => {
          if (!closed && (controller.desiredSize ?? 0) > 0) controller.enqueue(encodeChunk(comment))
        }
        initial = setTimeout(() => {
          initial = undefined
          tick()
          if (!closed) interval = setInterval(tick, intervalMs)
        }, heartbeat.initialDelayMs ?? intervalMs)
      }

      try {
        const result = await iterator.next()
        if (closed) return
        if (result.done === true) {
          cleanup()
          controller.close()
          return
        }
        controller.enqueue(encodeChunk(result.value))
      } catch (error) {
        // An errored stream is never cancelled, so release the source here.
        cleanup()
        disconnected.abort()
        void iterator.return?.()
        throw error
      }
    },
    cancel() {
      cleanup()
      disconnected.abort()
      void iterator.return?.()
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

// A hand-written iterator rather than a generator, so a disconnect ends an idle stream at once
// instead of waiting behind a pending next().
const liveEvents = (
  changes: AsyncIterable<unknown>,
  render: () => LiveRender | Promise<LiveRender>,
  signal: AbortSignal
): AsyncIterator<SseChunkInput> => {
  const source = changes[Symbol.asyncIterator]()
  const queue: SseChunkInput[] = []
  let stale = true
  let ended = false
  let failure: { readonly error: unknown } | undefined
  let waiting: (() => void) | undefined

  const wake = () => {
    const current = waiting
    waiting = undefined
    current?.()
  }
  const end = () => {
    ended = true
    wake()
  }

  const pump = async () => {
    try {
      for (;;) {
        // oxlint-disable-next-line no-await-in-loop
        const result = await source.next()
        if (result.done === true) break
        stale = true
        wake()
      }
    } catch (error) {
      failure = { error }
    } finally {
      end()
    }
  }
  void pump()

  return {
    async next() {
      for (;;) {
        const chunk = queue.shift()
        if (chunk !== undefined) return { done: false, value: chunk }
        if (failure !== undefined) throw failure.error
        if (signal.aborted || (ended && !stale)) return { done: true, value: undefined }
        if (stale) {
          stale = false
          // oxlint-disable-next-line no-await-in-loop
          queue.push(...(await render()))
          continue
        }
        // oxlint-disable-next-line no-await-in-loop
        await new Promise<void>((resolve) => {
          waiting = resolve
        })
      }
    },
    async return() {
      end()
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
