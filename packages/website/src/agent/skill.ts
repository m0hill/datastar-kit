export const SKILL_NAME = "datastar-kit"

export const SKILL_DESCRIPTION =
  "Build server-driven UI in TypeScript with Datastar Kit: typed Datastar attributes in TSX, " +
  "signal decoding at the request boundary, and native Response helpers for pages, element patches, " +
  "signal patches, and SSE streams. Use when writing or reviewing code that imports the `datastar-kit` npm package."

export const SKILL_MD = `---
name: ${SKILL_NAME}
description: "${SKILL_DESCRIPTION}"
---

# Datastar Kit

Datastar Kit is a small TypeScript SDK for building server-driven UI with
[Datastar](https://data-star.dev/). It is a kit, not a framework: it owns the
Datastar-shaped pieces (typed attributes, signal decoding, response helpers) and
runs anywhere a Web Standard \`Request\` becomes a \`Response\` — Hono, Cloudflare
Workers, Bun, Deno, or Node.js. Bring your own router, auth, and database.

## Install and configure

\`\`\`sh
npm i datastar-kit
\`\`\`

For TSX, set the JSX runtime in \`tsconfig.json\`:

\`\`\`json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "datastar-kit"
  }
}
\`\`\`

Add the lint plugin. It reports code that compiles and renders but fails in the
browser: a server variable inside \`client(...)\`, JSX nesting the HTML parser
rewrites, and a misspelled Datastar or ARIA attribute.

\`\`\`sh
npm i -D @datastar-kit/oxlint-plugin
\`\`\`

\`\`\`json
{
  "jsPlugins": [{ "name": "datastar-kit", "specifier": "@datastar-kit/oxlint-plugin" }],
  "rules": {
    "datastar-kit/no-server-capture": "error",
    "datastar-kit/html-nesting": "error",
    "datastar-kit/attribute-names": "error"
  }
}
\`\`\`

Most code imports from the root package:

\`\`\`tsx
import { client, event, get, mod, post, read, ref, reply, state } from "datastar-kit"
\`\`\`

## Mental model

The server owns the application state. The loop is: **render** the first view as
HTML, **listen** by attaching Datastar attributes to elements, **handle** the
request by decoding signals and running normal TypeScript, then **patch** the
page by returning HTML or signals as native \`Response\` objects (over SSE).

## Authoring attributes (server-rendered TSX)

Write native Datastar attributes directly as TSX props. Attribute values are typed
values, never strings. Build fetch actions with
\`get\`/\`post\`/\`put\`/\`patch\`/\`del\`/\`query\`.

- By default, requests send public signals. For GET requests, use
  \`filterSignals: { include: search }\` to keep unrelated fields out of the URL.
  A stream that needs no signals uses \`filterSignals: { include: [] }\`.
- Wrap a value with \`mod(value, modifiers)\` when an attribute needs modifiers,
  e.g. \`data-on:input={mod(get("/search"), { debounce: "200ms" })}\`. Never write
  \`__modifier\` suffixes in the name.
- For valueless presence modifiers use the one-argument form:
  \`data-ignore={mod({ self: true })}\`.
- \`unsafeExpression("...")\` passes raw Datastar source. Use it only for what a
  typed value or \`client(...)\` cannot express.

## Browser code: \`client(states?, fn, args?)\`

When an attribute needs logic, write it as a TypeScript function. It runs in the
browser, and the attribute types it: \`data-on:keydown\` gives \`evt\` a
\`KeyboardEvent\`, \`el\` is the element, and \`data-show\` checks the return type.

\`\`\`tsx
<input
  data-bind={search.refs.q}
  data-on:input={client([search], ({ $, get }, { min }) => {
    if ($.search.q.length >= min) void get("/todos/search")
  }, { min: 2 })}
/>
\`\`\`

Pick the smallest tool that does the job:

- One assignment: no function. \`menu.refs.open.toggle()\`,
  \`form.refs.title.set("")\`.
- A request: no function. \`post("/todos")\`, with \`mod(...)\` for debounce or
  \`prevent\`.
- Browser logic: \`client(...)\`. A condition before a request, a key check,
  focus, a derived value for \`data-show\` or \`data-text\`, a handler with a
  few statements. It renders as short Datastar code, so in Datastar's CSP mode
  (\`reply.page(..., { nonce })\`) it needs no \`'unsafe-eval'\`.
- A browser library, setup and cleanup, or state kept between events: a custom
  element, described below. A \`client\` function cannot import, is never told
  when its element leaves, and starts fresh on every run. A long handler repeated
  on every row of a list also fits better in an element, whose code is sent once.
- If the server can decide it, let the server decide: send a request and patch
  the result, and write no browser logic.

Rules for a \`client\` function:

- \`$\` holds the listed states, writable: \`$.search.q\`. List every state the
  function reads or writes, and leave the list out when it uses none:
  \`client(({ el }) => el.focus())\`.
- The function cannot use server variables: the browser does not have them. Pass
  server values in \`args\`, which travel as JSON. The lint rule
  \`no-server-capture\` reports a captured variable. Without it, the mistake
  shows only in the browser console, when the function runs.
- It receives the fetch actions \`get\`, \`post\`, \`put\`, \`patch\`, \`del\` and
  \`query\`, with the same options as the top-level ones.
- \`ref(name, tag)\` names an element: \`const box = ref("searchBox", "input")\`,
  \`<input data-ref={box} />\`, then list \`box\` in \`client([box], ({ $ }) =>
  $.searchBox.focus())\`.
- A function cannot import modules. To use a browser library, such as a chart,
  wrap it in a custom element in a browser module: set it up in
  \`connectedCallback\`, clean up in \`disconnectedCallback\`, and dispatch DOM
  events that \`data-on:<event>\` handles. Type it with \`CustomJsxElements\` and
  \`CustomJsxEvents\` in that same file. Keep the file in the feature's folder,
  next to the routes and views that use the element, such as
  \`wishlist/board.client.ts\` beside \`wishlist/routes.tsx\`.

## State: one named \`state(...)\` per piece of UI

Every form, dialog, or widget gets its own \`state(name, fields)\`. All of its
signals live under that name (\`$signup.email\`), so resetting or patching one
piece of UI cannot touch another.

\`\`\`tsx
const signup = state("signup", { email: "" })

const Signup = () => (
  <form
    data-signals={signup}
    data-on:submit={mod(post("/signup"), { prevent: true })}
  >
    <input data-bind={signup.refs.email} />
    <small
      data-show={signup.errors.email}
      data-text={signup.errors.email}
    />
    <small data-text={signup.errors._form} />
  </form>
)
\`\`\`

- \`data-signals={signup}\` puts the state on the page. It sets initial values only
  where the browser has none, so a re-rendered element never wipes user input.
- When the first render needs backend values, such as a prefilled edit form, use
  \`data-signals={profile.from({ name: user.name })}\`. It sets starting values only, so it
  cannot change a value the browser already has; send \`reply.signals(profile.patch({...}))\`
  for that.
- \`signup.patch({...})\` and \`signup.reset({...})\` are complete signal payloads,
  already under the state's name. Pass them straight to \`reply.signals(...)\` or
  \`event.signals(...)\`.
- You pass \`patch\` and \`reset\` the state's own fields, without the name:
  \`signup.patch({ email: "" })\`.
- \`signup.refs.email\` is the typed ref for attributes.
- Names starting with \`_\` stay in the browser by default. Use that for UI
  state the server does not need, one field
  (\`state("search", { q: "", _open: false })\`) or a whole state
  (\`state("_menu", { open: false })\`). \`read.validate\` on a \`_\` state or
  field is a type error.
- Every state already holds one validation message per field the browser sends,
  plus \`_form\` for messages about the whole state: \`signup.errors.email\`,
  \`signup.errors._form\`. Never declare your own errors field; \`_errors\` throws.
  A browser-only state (name starting with \`_\`) has no messages.
- Never write a state's signal names by hand (\`event.signals({ email: "" })\`,
  \`"$email"\`, a filter regex). A hand-written name silently misses the state.
- Signal filters take refs and states:
  \`filterSignals: { include: [signup.refs.email] }\`, \`{ include: signup }\`.
  Each selects its own path and everything below it. Use a regex only for a
  pattern no list of refs can express. Typed exclusions preserve the default
  underscore filter. A custom exclude regex replaces it. Explicit payloads bypass
  the filter, and arrays travel whole, including any underscore keys inside items.
- The schema you pass to \`read.validate\` may only read fields the browser sends:
  the state's fields, minus the ones starting with \`_\`. A misspelled or local
  key is a type error even inside a nested object. Arrays travel whole, so an
  underscore inside an array item does not hide that field. Match the schema
  input to the signal, then transform it to the type the application needs.
- Field types come from the defaults. When a default cannot show the type, such as
  an empty array, give the field types first and call the result with the name:
  \`state<{ tags: string[] }>()("filters", { tags: [] })\`.
- A page with several pieces of UI lists their states: \`data-signals={[a, b]}\`.
  Two states on one page need different names; the same name twice throws at
  render. For UI repeated per row, put the row in the name:
  \`\`state(\`row\${id}\`, {...})\`\`.
- \`reply.page(...)\` throws \`UnplacedSignalError\` when the page reads a state it
  never puts on itself, or a \`ref(...)\` no element sets with \`data-ref\`. Fix it
  by adding the state to a \`data-signals\` on the page, not by removing the reader.
  It also throws when a state or ref is put on the page twice. Fragments sent
  with \`reply.patch(...)\` are not checked: a state a fragment reads must
  already be on the page.

## Reading signals at the request boundary

Read one state at a time, with the schema for that state's own fields:

\`\`\`ts
const Signup = z.object({ email: z.email("Enter a valid email") })

const result = await read.validate(c.req.raw, signup, Signup)
if (result.issues) return reply.signals(signup.invalid(result.issues))
result.value.email
\`\`\`

- \`read.validate(request, state, schema)\` takes any Standard Schema (Zod,
  Valibot, ArkType). Issue paths are relative to the state, so an issue at
  \`email\` shows in \`signup.errors.email\`.
- \`signup.invalid(issues)\` sets each field's first message, sends issues with
  no path to \`_form\`, and clears every other message, so stale messages cannot
  linger. \`signup.invalid([])\` clears them all; \`signup.reset()\` does too.
- Render \`signup.errors._form\` in every form that shows field messages
  (\`<small data-text={signup.errors._form} />\`): a message with no field, such
  as one from a schema's \`.refine()\`, goes there and shows nowhere else.
  \`reply.page\` throws when a page shows a field message without it.
- For a server-side failure no schema reports, pass your own issue:
  \`signup.invalid([{ message: "Taken", path: ["email"] }])\`, or omit \`path\`
  for a whole-form message.
- Use \`read.flattenIssues(issues)\` only when you need every message or full
  nested paths, such as messages for each item of an array.
- This is the only way to read a state. \`read.signals(request)\` returns every
  signal the request sent, for signals that belong to no state.
- Signals come from the \`datastar\` query param for GET/DELETE and the JSON body
  otherwise. Malformed input throws \`read.SignalParseError\` /
  \`read.SignalShapeError\`.
- Every reply that finishes a flow resets its state: \`signup.reset()\`.

## Replying with native Responses

\`reply\` helpers return native \`Response\` objects:

| Helper                            | Status         | Use                                              |
| --------------------------------- | -------------- | ------------------------------------------------ |
| \`reply.page(body, options?)\`      | caller-defined | Full HTML document.                              |
| \`reply.patch(elements, options?)\` | 200            | One SSE element patch.                           |
| \`reply.remove(selector)\` | 200 | Remove elements matching a CSS selector. |
| \`reply.signals(value, options?)\`  | 200            | One SSE signal patch.                            |
| \`reply.stream(events, options?)\`  | 200            | SSE stream from (async) iterables of chunks. |
| \`reply.live(changes, render)\`     | 200            | A page's long-lived stream: render now and after each change. |
| \`reply.done(init?)\`               | 204            | Finish an action with no body.                   |
| \`reply.navigate(url, options?)\`   | 200            | Safe client navigation.                          |

Action response helpers own their protocol status, so their \`init\` does not
accept \`status\`/\`statusText\`. Use \`reply.page(...)\` or a plain \`Response\` for
ordinary HTTP status semantics.

## Update a form and the page together

The installed package README includes a complete form handler with a character
count, server validation, error recovery and reset. For a single update use
\`reply.patch\` or \`reply.signals\`. To send both, return one stream of events.
Keep the target ID stable across renders.

\`\`\`tsx
return reply.stream([
  event.signals(signup.reset()),
  event.patch(<p id="status">Thanks for joining</p>)
])
\`\`\`

## Minimal example (Hono)

\`\`\`tsx
import { post, reply } from "datastar-kit"
import { Hono } from "hono"

let count = 0
const Count = () => <span id="count">{count}</span>

const app = new Hono()

app.get("/", () =>
  reply.page(
    <button data-on:click={post("/inc")}>
      Count: <Count />
    </button>,
    {
      head: <script type="module" src="https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js" />
    }
  )
)

app.post("/inc", () => {
  count += 1
  return reply.patch(<Count />)
})

export default app
\`\`\`

## Gotchas

- Datastar attributes are real \`data-*\` props; do not invent camelCase variants.
- Element patches target by element \`id\` (or a \`selector\` option) — give patched
  elements stable ids.
- Keep request state out of module globals: read signals from the request. The
  example's \`count\` stands in for a database.
- Patching an element that carries \`data-signals={state.from(...)}\` does not
  change signals the browser already has. Send \`reply.signals(state.patch(...))\`.

## Reference

- Docs: https://datastar-kit.dev/docs/introduction
- Full API: https://datastar-kit.dev/docs/reference/api
- Markdown for agents: append \`Accept: text/markdown\` to any docs URL.
`
