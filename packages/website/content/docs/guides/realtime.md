# Realtime

Realtime is one of the smallest things you do with Datastar Kit. There is no socket server to run, no client store to sync, and no message format to design. A handler renders the current view, then renders it again whenever something changes, and Datastar patches the open page.

```tsx
import { event, reply } from "datastar-kit"

app.get("/todos/live", () =>
  reply.live(
    (signal) => todos.changes(signal),
    async () => [event.patch(<TodoList todos={await todos.all()} />)]
  )
)
```

`reply.live(changes, render)` subscribes to `changes`, renders, and renders again after each change. The signal it passes aborts when the browser disconnects, so the subscription ends with the connection. Point the page at the route with `data-init`:

```tsx
import { get } from "datastar-kit"

const liveTodos = (
  <div
    id="todos"
    data-init={get("/todos/live")}
  />
)
```

That is a complete live view. Every browser on that route now reflects the current todo list, and a new tab is correct the moment it connects.

## Why it stays simple

A realtime view is the same view you already render, returned more than once. You reuse the component, the data loader, and the request handler you wrote for the first page load. The only new piece is a source that tells the stream when to render again.

A stream sends the current view on connect, then a fresh view on every change. It does not send diffs, deltas, or events the browser has to replay. The browser never accumulates state it could get out of sync with — it just receives finished HTML.

## Live view parts

| Part                | Responsibility                                                              |
| ------------------- | --------------------------------------------------------------------------- |
| Invalidation source | App-owned async source of "something changed" events.                       |
| Load function       | Reads current backend state.                                                |
| View function       | Renders that state to HTML.                                                 |
| Stream response     | `reply.live(...)` sends the view's events on connect and after each change. |

```tsx
return reply.live(
  (signal) => todoInvalidations.forUser(user.id, signal),
  async () => [event.patch(<TodoList todos={await todos.forUser(user.id)} />)],
  { heartbeat: { intervalMs: 15_000, comment: "todos" } }
)
```

The invalidation does not need to carry the update. It only wakes the stream so the handler can reload current backend state and render it.

## Subscribe before the first render

A stream written by hand often renders first and subscribes after. A change made while that first render reads the database is then lost: the render read the old data, and the subscription did not exist yet to hear about the change. The page stays stale until the next change.

`reply.live(...)` subscribes before it renders. Changes that arrive during a render mark the view stale once, and one more render shows all of them. Datastar morphs the whole view, so skipping the states in between loses nothing.

If `changes` ends on its own, such as a subscription the server closed, the stream sends one last render when a change is still waiting, then closes. Datastar does not reopen a closed stream by default. To reconnect, and so render and subscribe again, set `retry: "always"` on the action: `data-init={get("/todos/live", { retry: "always" })}`.

## Multi-tab and multi-user sync, for free

Because every stream renders current state, you get the behaviors people usually reach for a realtime framework to build:

- **Multi-tab**: open the same page twice; a change in one tab patches the other.
- **Multi-user**: a write from one user updates every connected viewer of that data.
- **Optimistic-free correctness**: there is no client cache to reconcile, so there is nothing to roll back.

A command and a live view share the same loader and view, so they cannot drift:

```tsx
// Command: mutate, then signal the change.
app.post("/todos", async (c) => {
  const result = await read.validate(c.req.raw, todoForm, TodoSchema)
  if (result.issues) return c.body(null, 400)
  await todos.create(result.value)
  todoInvalidations.publish() // wake the streams
  return reply.done()
})
```

The command does not render the list. It records the change and lets every open live view re-render itself.

## Invalidation sources

Anything that can become an `AsyncIterable`, `Iterable`, or `ReadableStream` works as a source: in-memory subscribers, Redis pub/sub, NATS, Postgres `LISTEN/NOTIFY`, queues, Cloudflare Durable Objects, or framework-specific channels.

Start with an in-memory hub for a single process, then swap in Redis or Durable Objects when you scale out — the handler does not change, only the source it loops over.

On Node, an `EventEmitter` is that hub. `events.on` turns one event name into a change feed, and leaves the emitter when the signal aborts:

```tsx
import { EventEmitter, on } from "node:events"

const changes = new EventEmitter().setMaxListeners(0)

app.get("/todos/live", () =>
  reply.live(
    (signal) => on(changes, "todos", { signal }),
    async () => [event.patch(<TodoList todos={await todos.all()} />)]
  )
)

// In a command, after the write:
changes.emit("todos")
```

Use one event name per resource, such as `user:${id}`, to wake only the streams that show it.

## Reconnect safety

The first event on a live connection should render current state. If a tab disconnects and reconnects, it must recover without needing the events it missed.

> A client recovers by reconnecting and rendering the latest backend state.

This is what keeps multi-tab and multi-process behavior simple: the stream always asks the backend what is true now, rather than replaying history.

## Back and Forward

Follow a regular link away from the live page. The browser may restore it from the back/forward cache or load it again. A restored document already ran `data-init`. Keep Datastar’s default visibility handling for the live GET and render the latest values on every connection. Adding another fetch on `pageshow` risks opening a second subscription.

Try `pnpm run dev:hono-live-counter` and open the counter in two tabs. Follow **View a snapshot** in one. Increment in the other, then go Back in the first. Check both that the missed increment appears and that the next increment arrives without a reload. The second check catches a page that looks current but lost its stream.

## Heartbeats

Heartbeat comments keep long-lived SSE connections alive across proxies and platforms:

```ts
return reply.live(changes, render, {
  heartbeat: {
    intervalMs: 15_000,
    initialDelayMs: 15_000,
    comment: "live"
  }
})
```

Heartbeats are response behavior, so they live on the options of `reply.live(...)` and `reply.stream(...)` instead of inside the render. If a source needs an ad-hoc SSE comment, yield `event.comment("note")`; prefer the `heartbeat` option for regular keepalives.

## Cancellation

When the browser disconnects, `reply.live(...)` aborts the signal it passed to `changes` and stops reading them. If you write a stream by hand with `reply.stream(...)`, it stops the source: a generator's `finally` block runs, and a custom async iterator's `return()` is called.

A generator that is waiting for its next event cannot be stopped from outside; it only notices once that event arrives, which for a quiet subscription may be never. Pass a function instead of an iterable, and `reply.stream(...)` calls it with an `AbortSignal` that aborts on disconnect. Hand that signal to whatever the generator waits on:

```ts
reply.stream((signal) => todoEvents(user.id, signal))
```

This signal works the same on every runtime. A request's own `signal` does not always abort when the client leaves, depending on the runtime and framework.

Datastar Kit writes the SSE response; your app owns the lifetime of database, broker, or in-memory subscriptions.

## Deployment

A live view usually means one SSE connection per browser tab or active view. Configure proxies to avoid buffering `text/event-stream`, keep idle timeouts longer than the heartbeat interval, and preserve streaming flush behavior. See [Deployment](deployment.md) for the proxy and timeout settings.

Next: [Security](security.md).
