# datastar-kit

`datastar-kit` is a small TypeScript SDK for building server-driven UI with [Datastar](https://data-star.dev/).

It provides typed helpers for Datastar actions, expressions, and signal refs; native Datastar attributes in server-rendered TSX; signal payload reads from `Request`; native `Response` helpers for Datastar pages, patches, streams, navigation, and command completion.

It is not a framework. Bring your router, auth, database, validation, sessions, and runtime.

[Documentation](https://datastar-kit.dev) · [GitHub](https://github.com/m0hill/datastar-kit) · [Datastar](https://data-star.dev/)

## Install

```sh
npm i datastar-kit
```

Datastar Kit does not bundle, install, or serve the Datastar browser runtime. Datastar Kit works with every Datastar `1.0.x` release, from `v1.0.0` to `v1.0.5`, and its browser tests run against each one. Use a pinned runtime URL or a self-hosted copy. A few features need a newer runtime:

| Feature                                                                                      | Needs Datastar |
| -------------------------------------------------------------------------------------------- | -------------- |
| `data-bind` with only `prop` or only `event` set in `mod(...)` (on 1.0.0, set both together) | `1.0.1`        |
| `viewTransitionSelector` on element patches (older runtimes ignore it)                       | `1.0.2`        |
| `reply.page(..., { nonce })` for Datastar's CSP mode (older runtimes ignore it)              | `1.0.3`        |
| `query(url)` for `@query()` requests                                                         | `1.0.4`        |

```html
<script
  type="module"
  src="https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"
></script>
```

Write views in TSX or with plain `h.<tag>(props, ...children)` calls; both are typed the same way
and render the same HTML. For TSX views, set `jsxImportSource`:

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "datastar-kit"
  }
}
```

Add the lint rules. They report, while you type, code that compiles and renders but then fails in
the browser: a server variable inside a `client(...)` function, JSX nesting the HTML parser
rewrites, and a misspelled Datastar or ARIA attribute.

```sh
npm i -D @datastar-kit/oxlint-plugin
```

In `.oxlintrc.json` (the plugin also works in ESLint; see its README):

```json
{
  "jsPlugins": [{ "name": "datastar-kit", "specifier": "@datastar-kit/oxlint-plugin" }],
  "rules": {
    "datastar-kit/no-server-capture": "error",
    "datastar-kit/html-nesting": "error",
    "datastar-kit/attribute-names": "error"
  }
}
```

## Build a form

Start with one named state per form. Put it on the page once. Use its refs when you render, validate its fields on the server, and let the response update the page.

| What the UI needs                | What to write                                                        |
| -------------------------------- | -------------------------------------------------------------------- |
| Display or edit a field          | `data-text={note.refs.title}` or `data-bind={note.refs.title}`       |
| Change one field locally         | `note.refs.title.set("")` or a boolean ref's `.toggle()`             |
| Calculate a value in the browser | `client([note], ({ $ }) => $.note.title.length)`                     |
| Send a request                   | `post("/notes")`. Wrap the action in `mod(...)` for event modifiers. |
| Replace one element              | `reply.patch(...)` with the same element ID                          |
| Update fields and HTML together  | `reply.stream([event.signals(...), event.patch(...)])`               |

This complete handler uses Zod 4 (`npm i zod`). Mount it in a server that accepts a Web `Request` and returns a `Response`. Try submitting a single space, then a title. The character count runs locally. The server trims and checks the title.

```tsx
import { client, event, mod, post, read, reply, state } from "datastar-kit"
import { z } from "zod"

const runtime = "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"
const note = state("note", { title: "" })
const Note = z.object({ title: z.string().trim().min(2, "Enter at least two characters") })

const Status = ({ title = "" }: { title?: string }) => (
  <p
    id="status"
    role="status"
  >
    {title}
  </p>
)

const Form = () => (
  <form
    data-signals={note}
    data-on:submit={mod(post("/notes"), { prevent: true })}
  >
    <label for="title">Title</label>
    <input
      id="title"
      data-bind={note.refs.title}
    />
    <output
      id="count"
      data-text={client([note], ({ $ }) => $.note.title.length)}
    />
    <small
      id="error"
      data-text={note.errors.title}
    />
    <small data-text={note.errors._form} />
    <button type="submit">Preview</button>
    <Status />
  </form>
)

export async function handle(request: Request): Promise<Response> {
  const { pathname } = new URL(request.url)
  if (request.method === "GET" && pathname === "/") {
    return reply.page(<Form />, {
      title: "Preview a note",
      head: (
        <script
          type="module"
          src={runtime}
        />
      )
    })
  }
  if (request.method === "POST" && pathname === "/notes") {
    const result = await read.validate(request, note, Note)
    if (result.issues) {
      return reply.stream([event.signals(note.invalid(result.issues)), event.patch(<Status />)])
    }
    return reply.stream([
      event.signals(note.reset()),
      event.patch(<Status title={result.value.title} />)
    ])
  }
  return new Response("Not Found", { status: 404 })
}
```

`invalid` keeps the input and replaces all messages. Render `errors._form` as well as field errors so a form-wide issue always has somewhere to appear. `reset` clears both input and errors. Returning HTML alone leaves existing browser signals intact.

## Patch a counter

```tsx
import { post, reply } from "datastar-kit"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

let count = 0

const Counter = () => (
  <main>
    <button
      type="button"
      data-on:click={post("/increment")}
    >
      Increment
    </button>
    <output id="count">{count}</output>
  </main>
)

export function handle(request: Request): Response {
  const url = new URL(request.url)

  if (request.method === "GET" && url.pathname === "/") {
    return reply.page(<Counter />, {
      title: "Counter",
      head: (
        <script
          type="module"
          src={DATASTAR_RUNTIME}
        />
      )
    })
  }

  if (request.method === "POST" && url.pathname === "/increment") {
    count += 1
    return reply.patch(<output id="count">{count}</output>)
  }

  return new Response("Not Found", { status: 404 })
}
```

The stable `id` is the patch contract. The server returns new HTML for `#count`; Datastar applies it in the browser.

See [datastar-kit.dev](https://datastar-kit.dev) for guides, API reference, and examples.

## License

[MIT](LICENSE) © Mohil
