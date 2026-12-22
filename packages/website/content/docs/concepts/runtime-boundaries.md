# Runtime boundaries

Datastar Kit is intentionally narrow. It speaks Datastar from ordinary fetch-compatible handlers and leaves application policy to your app.

```ts
const result = await read.validate(request, todoForm, TodoSchema)
if (result.issues) return new Response("Invalid signals", { status: 400 })

await todos.create({ ownerId: user.id, title: result.value.title })

return reply.done()
```

The handler is still yours. Datastar Kit only handles the Datastar-specific parts around it.

## What the SDK owns

Use Datastar Kit for:

| Area                            | API                                                                                                        |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Datastar attributes and actions | Native `data-*` TSX attributes, `state(...)`, `client(...)`, `get(...)`                                    |
| Server HTML                     | TSX, `renderToString`, `unsafeHtml`                                                                        |
| Signal request decoding         | `read.validate(request, state, schema)`                                                                    |
| Datastar responses              | `reply.page(...)`, `reply.patch(...)`, `reply.signals(...)`, `reply.stream(...)`, `reply.done(...)`        |
| Stream chunks                   | `event.patch(...)`, `event.signals(...)`, `event.navigate(...)`, `event.script(...)`, `event.comment(...)` |

The public APIs stay close to Web Standards: `Request`, `Response`, `Headers`, `URL`, `ReadableStream`, and plain objects.

## What your app owns

Keep these concerns outside the SDK:

- routing and middleware;
- auth, sessions, CSRF, ownership checks, and rate limits;
- databases, caches, queues, brokers, and subscriptions;
- validation schemas and domain error mapping;
- request-local context;
- logging, tracing, metrics, and deployment lifecycle.

That boundary is what lets the same SDK work in Hono, Elysia, Bun, Deno, Cloudflare Workers, Node adapters, and custom fetch routers.

## Moving between pages

Use ordinary links for destinations. Return a complete document from each URL so it also works on a direct visit, a reload or in a new tab. The browser handles history. Reserve `reply.navigate(...)` for a Datastar action whose **server** decides the destination, such as creating an issue and opening its new URL.

Use a normal GET form when the user should be able to bookmark a selection. For example, this form navigates to `/issues?status=open` or `/issues?status=closed`:

```tsx
const Issues = ({ status }: { status: "open" | "closed" }) => (
  <form
    action="/issues"
    method="get"
  >
    <label>
      Status
      <select name="status">
        <option
          value="open"
          selected={status === "open"}
        >
          Open
        </option>
        <option
          value="closed"
          selected={status === "closed"}
        >
          Closed
        </option>
      </select>
    </label>
    <button type="submit">Filter</button>
  </form>
)
```

Read `new URL(request.url).searchParams.get("status")` on the server, check the value and render the corresponding page. For an update that stays on the current page, such as search suggestions, use a Datastar action and a patch.

For a visual transition between same-origin documents, include this CSS on both pages. The links also work without it.

```css
@media (prefers-reduced-motion: no-preference) {
  @view-transition {
    navigation: auto;
  }
}
```

The [live counter example](../guides/realtime.md#back-and-forward) demonstrates leaving a live page and returning with Back.

## Request input

Use `read.validate(request, state, schema)` when a Datastar action sends JSON signal state. It reads the signals of that one `state(...)` and validates them with your schema:

```ts
const result = await read.validate(request, search, SearchSchema)
```

Use platform APIs for everything else:

```ts
const url = new URL(request.url)
const form = await request.formData()
const json = await request.json()
```

Datastar signals, HTML forms, query params, JSON APIs, and multipart uploads are different request inputs. Choose the reader that matches the route.

## Response output

Use `reply.*` when the browser should receive Datastar-aware responses:

```tsx
return reply.page(<TodosPage todos={todos} />)
return reply.patch(<TodoList todos={todos} />)
return reply.signals({ saved: true })
return reply.stream(events, { heartbeat: { intervalMs: 15_000 } })
return reply.navigate("/dashboard")
return reply.done()
```

Use plain `Response` objects for ordinary HTTP routes and non-Datastar clients.

Next: [HTML and JSX](../guides/html-and-jsx.md).
