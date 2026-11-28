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

Most code imports from the root package:

\`\`\`tsx
import { get, js, mod, post, read, reply, state } from "datastar-kit"
\`\`\`

## Mental model

The server owns the application state. The loop is: **render** the first view as
HTML, **listen** by attaching Datastar attributes to elements, **handle** the
request by decoding signals and running normal TypeScript, then **patch** the
page by returning HTML or signals as native \`Response\` objects (over SSE).

## Authoring attributes (server-rendered TSX)

Write native Datastar attributes directly as TSX props. Build action expressions
with \`get\`/\`post\`/\`put\`/\`patch\`/\`del\`.

- Wrap a value with \`mod(value, modifiers)\` when an attribute needs \`__modifier\`
  suffixes, e.g. \`data-on:input={mod(get("/search"), { debounce: "200ms" })}\`.
- For valueless presence modifiers use the one-argument form:
  \`data-ignore={mod({ self: true })}\`.
- Use the \`js\` tagged template for inline Datastar expressions; it safely
  serializes signal refs and literals.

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
- \`signup.refs.email\` is the typed ref for attributes and \`js\` templates.
- Every state already holds one validation message per field the browser sends,
  plus \`_form\` for messages about the whole state: \`signup.errors.email\`,
  \`signup.errors._form\`. Never declare your own errors field; \`_errors\` throws.
- Never write a state's signal names by hand (\`event.signals({ email: "" })\`,
  \`"$email"\`, a filter regex). A hand-written name silently misses the state.
- Signal filters take refs and states:
  \`filterSignals: { include: [signup.refs.email] }\`, \`{ include: signup }\`.
  Each selects its own path and everything below it. Use a regex only for a
  pattern no list of refs can express, such as every underscore signal.
- The schema you pass to \`read.validate\` may only read fields the browser sends:
  the state's fields, minus the ones starting with \`_\`. A misspelled or local
  top-level schema key is a type error. Nested keys are not checked.
- Field types come from the defaults. When a default cannot show the type, such as
  an empty array, pass the fields and the name as type arguments:
  \`state<{ tags: string[] }, "filters">("filters", { tags: [] })\`.
- A page with several pieces of UI lists their states: \`data-signals={[a, b]}\`.
  Two states on one page need different names; the same name twice throws at
  render. For UI repeated per row, put the row in the name:
  \`\`state(\`row\${id}\`, {...})\`\`.
- \`reply.page(...)\` throws \`UnplacedSignalError\` when the page reads a state it
  never puts on itself, or a \`ref(...)\` no element sets with \`data-ref\`. Fix it
  by adding the state to a \`data-signals\` on the page, not by removing the reader.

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
| \`reply.signals(value, options?)\`  | 200            | One SSE signal patch.                            |
| \`reply.stream(events, options?)\`  | 200            | SSE stream from (async) iterables of chunks. |
| \`reply.done(init?)\`               | 204            | Complete a command with no body.                 |
| \`reply.navigate(url, options?)\`   | 200            | Safe client navigation.                          |

Action response helpers own their protocol status, so their \`init\` does not
accept \`status\`/\`statusText\`. Use \`reply.page(...)\` or a plain \`Response\` for
ordinary HTTP status semantics.

## Minimal example (Hono)

\`\`\`tsx
import { post, reply } from "datastar-kit"
import { Hono } from "hono"

const Count = ({ n }: { n: number }) => <span id="count">{n}</span>

const app = new Hono()

app.get("/", () =>
  reply.page(
    <button data-on:click={post("/inc")}>
      Count: <Count n={0} />
    </button>
  )
)

app.post("/inc", (c) => reply.patch(<Count n={Number(c.req.query("n")) + 1} />))

export default app
\`\`\`

## Gotchas

- Datastar attributes are real \`data-*\` props; do not invent camelCase variants.
- Element patches target by element \`id\` (or a \`selector\` option) — give patched
  elements stable ids.
- Keep handlers stateless: read signals from the request, never from module
  globals, so the same code works on edge runtimes.

## Reference

- Docs: https://datastar-kit.dev/docs/introduction
- Full API: https://datastar-kit.dev/docs/reference/api
- Markdown for agents: append \`Accept: text/markdown\` to any docs URL.
`
