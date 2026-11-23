# Realtime

Realtime is one of the smallest things you do with Datastar Kit. There is no socket server to run, no client store to sync, and no message format to design. A handler renders the current view, then renders it again whenever something changes, and Datastar patches the open page.

```tsx
import { event, reply } from "datastar-kit"

async function* todoEvents(signal: AbortSignal) {
  yield event.patch(<TodoList todos={await todos.all()} />)

  for await (const _ of todos.changes(signal)) {
    yield event.patch(<TodoList todos={await todos.all()} />)
  }
}

app.get("/todos/live", () => reply.stream(todoEvents))
```

`reply.stream(...)` calls `todoEvents` with a signal that aborts when the browser disconnects, so the subscription ends with the connection. Point the page at the route with `data-on:load`:

```tsx
import { get } from "datastar-kit"

const liveTodos = (
  <div
    id="todos"
    data-on:load={get("/todos/live")}
  />
)
```

That is a complete live view. Every browser on that route now reflects the current todo list, and a new tab is correct the moment it connects.

## Why it stays simple

A realtime view is the same view you already render, returned more than once. You reuse the component, the data loader, and the request handler you wrote for the first page load. The only new piece is a source that tells the stream when to render again.

A stream sends the current view on connect, then a fresh view on every change. It does not send diffs, deltas, or events the browser has to replay. The browser never accumulates state it could get out of sync with — it just receives finished HTML.

## Live view parts

| Part                | Responsibility                                               |
| ------------------- | ------------------------------------------------------------ |
| Invalidation source | App-owned async source of "something changed" events.        |
| Load function       | Reads current backend state.                                 |
| View function       | Renders that state to HTML.                                  |
| Stream response     | Sends `event.patch(...)` chunks through `reply.stream(...)`. |

```tsx
async function* todoEvents(userId: string, signal: AbortSignal) {
  yield event.patch(<TodoList todos={await todos.forUser(userId)} />)

  for await (const _ of todoInvalidations.forUser(userId, signal)) {
    yield event.patch(<TodoList todos={await todos.forUser(userId)} />)
  }
}

return reply.stream((signal) => todoEvents(user.id, signal), {
  heartbeat: { intervalMs: 15_000, comment: "todos" }
})
```

The invalidation does not need to carry the update. It only wakes the stream so the handler can reload current backend state and render it.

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

## Reconnect safety

The first event on a live connection should render current state. If a tab disconnects and reconnects, it must recover without needing the events it missed.

> A client recovers by reconnecting and rendering the latest backend state.

This is what keeps multi-tab and multi-process behavior simple: the stream always asks the backend what is true now, rather than replaying history.

## Heartbeats

Heartbeat comments keep long-lived SSE connections alive across proxies and platforms:

```ts
return reply.stream(events, {
  heartbeat: {
    intervalMs: 15_000,
    initialDelayMs: 15_000,
    comment: "live"
  }
})
```

Heartbeats are response behavior, so they live on `reply.stream(...)` options instead of inside the event generator. If a source needs an ad-hoc SSE comment, yield `event.comment("note")`; prefer the `heartbeat` option for regular keepalives.

## Cancellation

When the browser disconnects, `reply.stream(...)` stops the source: a generator's `finally` block runs, and a custom async iterator's `return()` is called.

A generator that is waiting for its next event cannot be stopped from outside; it only notices once that event arrives, which for a quiet subscription may be never. Pass a function instead of an iterable, and `reply.stream(...)` calls it with an `AbortSignal` that aborts on disconnect. Hand that signal to whatever the generator waits on:

```ts
reply.stream((signal) => todoEvents(user.id, signal))
```

This signal works the same on every runtime. A request's own `signal` does not always abort when the client leaves, depending on the runtime and framework.

Datastar Kit writes the SSE response; your app owns the lifetime of database, broker, or in-memory subscriptions.

## Deployment

A live view usually means one SSE connection per browser tab or active view. Configure proxies to avoid buffering `text/event-stream`, keep idle timeouts longer than the heartbeat interval, and preserve streaming flush behavior. See [Deployment](deployment.md) for the proxy and timeout settings.

Next: [Security](security.md).
