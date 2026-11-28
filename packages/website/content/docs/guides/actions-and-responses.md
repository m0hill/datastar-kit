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

When an attribute needs Datastar modifiers, wrap the value with `mod(value, modifiers)`:

```tsx
import { mod, post } from "datastar-kit"

const signupForm = <form data-on:submit={mod(post("/signup"), { prevent: true })}>...</form>
```

## Commands

`command(method, path, { state, input })` declares a write once, for both the view and the server:

```tsx
import { command, mod, reply, state } from "datastar-kit"
import { z } from "zod"

const titleForm = state("titleForm", { title: "" })

const RenameIssue = command("post", "/issues/:id/rename", {
  state: titleForm,
  input: z.object({ title: z.string().trim().min(1, "Name the issue") })
})

<form data-on:submit={mod(RenameIssue.at({ id: issue.id }), { prevent: true })}>…</form>

app.post(RenameIssue.path, (c) =>
  RenameIssue.handle(c.req.raw, async ({ params, input }) => {
    await issues.rename(Number(params.id), input.title)
    return reply.signals(titleForm.reset())
  })
)
```

`.at(params)` fills the path's `:params`, URL-encoded and typed from the path, and sends only the command's own state. `.handle(request, fn)` reads the params, validates the state with the schema, and replies with `titleForm.invalid(issues)` by itself when validation fails, so `fn` only sees valid input. A command without options sends no signals.

A `client(...)` function sends a command it gets in its args:

```tsx
<input
  data-bind={titleForm.refs.title}
  data-on:keydown={client(
    [titleForm],
    ({ evt, send }, { rename }) => {
      if (evt.key === "Enter") void send(rename)
    },
    { rename: RenameIssue.at({ id: issue.id }) }
  )}
/>
```

## Command handlers

A command handler receives user intent and may mutate backend resources. Written by hand, without `command(...)`, it looks like this:

```ts
import { read, reply } from "datastar-kit"

export async function addTodo(request: Request): Promise<Response> {
  const user = await requireUser(request)
  const result = await read.validate(request, todoForm, TodoSchema)
  if (result.issues) return new Response("Invalid signals", { status: 400 })

  await todos.create({ ownerId: user.id, title: result.value.title })

  return reply.done()
}
```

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

A form command declares the same thing once, for both sides. It sends the closest form's fields, and `handle` validates them with the schema before your handler runs. Each field arrives as a string or a `File`, and a field sent more than once as a list:

```tsx
const UpdateIssue = command("patch", "/issues/:id", {
  form: z.object({ status: z.enum(["todo", "done"]).optional() })
})

<form data-on:change={UpdateIssue.at({ id: issue.id })}>
  <select name="status">…</select>
</form>

app.patch(UpdateIssue.path, (c) =>
  UpdateIssue.handle(c.req.raw, async ({ params, input }) => {
    await issues.update(Number(params.id), input)
    return reply.done()
  })
)
```

A form command has no state to show validation messages in, so an invalid form gets an empty `400`. When the user needs to see what failed, use a state command instead.

## Custom browser actions and plugins

`client(...)` covers most browser-only behavior, including DOM APIs and branching. When the same behavior is shared across pages, or needs a library, register a Datastar action or plugin in a browser module and call it from TSX with `action(...)` or the plugin's native `data-*` attribute:

```tsx
import { action, client, state, type Expr } from "datastar-kit"

declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxAttributes {
    "data-focus-when"?: Expr<boolean>
  }
}

const dialog = state("dialog", { open: false })

<button
  data-on:click={client([dialog], ({ $ }) => {
    $.dialog.open = true
  })}
>
  Open
</button>
<dialog data-effect={action("syncDialog", dialog.refs.open)} />
<button data-focus-when={dialog.refs.open}>Cancel</button>
```

For anything else Datastar can run but typed values cannot express, `unsafeExpression("...")` passes raw Datastar source. Nothing checks it, and the long name makes every use easy to find.

See `examples/hono-custom-actions` for a complete example.

Next: [Element patches](patch-elements.md).
