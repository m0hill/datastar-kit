# Actions and responses

Datastar actions turn browser events into HTTP requests. A page keeps one long-lived `get` stream open on its resource, and sends short writes, commands, when the user acts. Datastar Kit types both, and the responses Datastar applies.

## Author actions in TSX

Use native Datastar event attributes with a fetch action such as `get(...)` or `post(...)`:

```tsx
import { post } from "datastar-kit"

const addTodo = (
  <button
    type="button"
    data-on:click={post("/todos/add")}
  >
    Add todo
  </button>
)
```

The JSX runtime renders Datastar attributes such as:

```html
<button data-on:click='@post("/todos/add")'>Add todo</button>
```

A request sends the page's signals, so a search does not need its query in the URL. Bind the field and read the state on the server:

```tsx
import { client, get, state } from "datastar-kit"

const search = state("search", { q: "" })

<input
  type="search"
  data-bind={search.refs.q}
  data-on:input={get("/todos/search")}
/>
```

When browser code needs to build a request itself, call the fetch actions a `client(...)` function receives:

```tsx
<input
  type="search"
  data-bind={search.refs.q}
  data-on:input={client([search], ({ $, get }) => {
    if ($.search.q.length >= 2) void get("/todos/search")
  })}
/>
```

They have the same names and options as the top-level ones: `get`, `post`, `put`, `patch`, `del` and `query`.

A `get` sends the signals in its URL, where proxies and access logs keep them. When a request reads only some signals, send only those with `filterSignals`, and when it reads none, such as a live stream, send none:

```tsx
<input data-on:input={get("/search", { filterSignals: { include: search } })} />
<main data-init={get("/todos/live", { filterSignals: { include: [] } })} />
```

To omit one field, pass a ref. This sends the other public search fields while keeping `_menu`, `search._errors` and nested paths such as `search.filters._expanded` out of the URL.

```tsx
const search = state("search", { term: "", history: [""], filters: { _expanded: false } })
const results = get("/search", {
  filterSignals: { include: search, exclude: search.refs.history }
})
```

An explicit `exclude` regular expression **replaces** Datastar's default, including inside `client(...)`. Include `/(^|\.)_/` in that pattern to keep underscore paths local. An explicit `payload` bypasses signal filtering. Arrays travel as a single value, so filters cannot hide individual fields inside array items.

When an attribute needs Datastar modifiers, wrap the value with `mod(value, modifiers)`:

```tsx
import { mod, post } from "datastar-kit"

const signupForm = <form data-on:submit={mod(post("/signup"), { prevent: true })}>...</form>
```

## Handle a write

A write is a fetch action in the view and an ordinary route on the server. The route validates the state it needs with `read.validate` and, when validation fails, sends the messages back with `state.invalid(issues)`:

```tsx
import { mod, post, read, reply, state } from "datastar-kit"
import { z } from "zod"

const titleForm = state("titleForm", { title: "" })
const TitleSchema = z.object({ title: z.string().trim().min(1, "Name the issue") })

const RenameForm = ({ id }: { id: number }) => (
  <form
    data-signals={titleForm}
    data-on:submit={mod(post(`/issues/${id}/rename`), { prevent: true })}
  >
    <input data-bind={titleForm.refs.title} />
    <small data-text={titleForm.errors.title} />
    <small data-text={titleForm.errors._form} />
    <button type="submit">Rename</button>
  </form>
)

async function rename(request: Request, id: number): Promise<Response> {
  const result = await read.validate(request, titleForm, TitleSchema)
  if (result.issues) return reply.signals(titleForm.invalid(result.issues))

  await issues.rename(id, result.value.title)
  return reply.signals(titleForm.reset())
}
```

Register the POST route in your app. Check the route parameter and permissions, then pass the original `Request` and validated ID to `rename`. Leave the body unread for `read.validate`. See the [integration examples](examples.md) for route registration in each framework.

By default, Datastar sends the page’s public signals. Here `read.validate` reads only `titleForm`.

Use this order:

1. Decode the request input.
2. Validate shape and domain rules.
3. Check session, authorization, CSRF, and rate-limit policy.
4. Read or mutate backend resources.
5. Return a Datastar response or a normal HTTP response.

## Choose a response

| Response              | Use it when                                                        |
| --------------------- | ------------------------------------------------------------------ |
| `reply.page(...)`     | Rendering a full HTML document.                                    |
| `reply.done()`        | A command succeeded and the page does not need an immediate patch. |
| `reply.patch(...)`    | Returning server-rendered HTML for a page region.                  |
| `reply.signals(...)`  | Updating small browser-side signal state.                          |
| `reply.stream(...)`   | Sending one or more SSE events, including long-lived live views.   |
| `reply.navigate(...)` | Navigating the browser from a Datastar response.                   |

`reply.patch(...)`, `reply.signals(...)`, and `reply.stream(...)` return `200` SSE responses. `reply.done()` returns `204` with no body. Datastar fetch actions process patch bodies on `200` and treat `204` as successful completion.

`reply.page(...)` is normal HTTP and can use page-level statuses:

```tsx
return reply.page(<NotFoundPage />, { title: "Not found" }, { status: 404 })
```

## Patch after a command

Return a focused patch when the command should update the current view immediately:

```tsx
export async function toggleTodo(request: Request, id: string): Promise<Response> {
  const user = await requireUser(request)
  const todo = await todos.toggle({ id, ownerId: user.id })

  return reply.patch(<TodoItem todo={todo} />)
}
```

For the common case, the returned element carries the stable `id` Datastar should patch. Use selectors and patch modes for container operations such as append, prepend, inner replacement, or removal. See [element patches](patch-elements.md).

## Stream multiple events

Use `event.*` helpers when a response needs more than one Datastar event:

```tsx
import { event, reply } from "datastar-kit"

return reply.stream([event.signals(form.reset()), event.patch(<IssueDetails issue={issue} />)])
```

`event.navigate(...)` is the composable version of `reply.navigate(...)` when a stream should end by moving the browser to another URL.

## Forms and request bodies

Structured `get`, `post`, `put`, `patch`, and `del` actions use Datastar's default JSON signal transport.

For Datastar's form transport, pass `contentType: "form"` in the fetch action options and read the request with your platform's form or multipart APIs:

```tsx
import { mod, post } from "datastar-kit"

const uploadForm = (
  <form
    data-on:submit={mod(post("/upload", { contentType: "form", selector: null }), {
      prevent: true
    })}
  >
    <input
      type="file"
      name="avatar"
    />
    <button>Upload</button>
  </form>
)
```

`selector: null` tells Datastar to submit the closest form.

On the server, read the fields with `await request.formData()` and validate them with your schema.

## Browser libraries

Browser logic is `client(...)`, and setting one signal is `ref.set(value)` or `ref.toggle()`. When the code needs a browser library, such as a chart or drag-and-drop list, wrap it in a custom element in a browser TypeScript file. The element imports the library, sets it up in `connectedCallback`, cleans up in `disconnectedCallback`, and reports back with DOM events. The same file declares the element and its event for the server's JSX, so the two cannot drift apart:

```ts
// src/browser/sortable-list.ts, bundled for the browser with esbuild or any bundler
import SortableJS from "sortablejs"

type ReorderedDetail = { readonly orderInfo: string }

export class SortableList extends HTMLElement {
  #sortable: SortableJS | undefined

  connectedCallback() {
    this.#sortable = SortableJS.create(this, {
      onEnd: ({ oldIndex, newIndex }) => {
        if (oldIndex === undefined || newIndex === undefined) return
        const detail = { orderInfo: `Moved from ${oldIndex + 1} to ${newIndex + 1}` }
        this.dispatchEvent(new CustomEvent<ReorderedDetail>("reordered", { detail }))
      }
    })
  }

  disconnectedCallback() {
    this.#sortable?.destroy()
  }
}

customElements.define("sortable-list", SortableList)

declare global {
  interface HTMLElementTagNameMap {
    "sortable-list": SortableList
  }
}

declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxElements {
    "sortable-list": Record<never, never>
  }
  interface CustomJsxEvents {
    reordered: ReorderedDetail
  }
}
```

The page loads the bundle with a `<script type="module">` and uses the element like any other. `evt.detail` is typed from the event, and `el` is the element's own class:

```tsx
<sortable-list
  data-on:reordered={client([order], ({ $, evt }) => {
    $._order.info = evt.detail.orderInfo
  })}
>
  <button type="button">Item 1</button>
  <button type="button">Item 2</button>
</sortable-list>
```

The server's TypeScript project must include the browser file so it sees the declarations; it never imports or runs the code. See the SortableJS, web component, and custom event pages in `examples/hono-official-examples`.

Next: [Element patches](patch-elements.md).
