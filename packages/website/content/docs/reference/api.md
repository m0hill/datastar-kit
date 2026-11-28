# API reference

Datastar Kit exposes a small root API plus explicit subpaths for low-level protocol and JSX runtime integration.

Most application code imports response namespaces and Datastar authoring helpers from the root package:

```tsx
import { event, get, js, mod, post, read, reply, state } from "datastar-kit"
```

TSX consumers should also set:

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "datastar-kit"
  }
}
```

## Datastar authoring helpers

The root package exports helpers for action expressions, signal refs, typed signal state, and expression serialization. Write Datastar attributes directly in TSX with native `data-*` names.

### State and signals

| API                              | Use                                                                                                                                                                                                                                |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state(name, defaults)`          | Create one named piece of signal state: typed leaf refs, partial patches, and reset payloads, all under `name`. Put it on a page with `data-signals={state}`, or `data-signals={state.from(values)}` to start from backend values. |
| `state.errors.<field>`           | Ref to the validation message for each field the browser sends, plus `state.errors._form` for messages about the whole state. Every state holds them; `data-signals={state}` starts them empty.                                    |
| `state.invalid(issues, values?)` | Signal patch that shows Standard Schema issues in `state.errors` (first message per top-level field, issues with no path on `_form`) and clears every other message. `[]` clears all; `values` patches fields too.                 |
| `signal(name)`                   | Create a standalone typed signal ref.                                                                                                                                                                                              |
| `local(name)`                    | Create an underscore-prefixed local/private signal ref.                                                                                                                                                                            |
| `computed(name)`                 | Create a read-only ref to a signal defined with `data-computed`.                                                                                                                                                                   |

### Actions

| API                        | Use                                                               |
| -------------------------- | ----------------------------------------------------------------- |
| `get(url, options?)`       | Build `@get(...)`.                                                |
| `post(url, options?)`      | Build `@post(...)`.                                               |
| `put(url, options?)`       | Build `@put(...)`.                                                |
| `patch(url, options?)`     | Build `@patch(...)`.                                              |
| `query(url, options?)`     | Build `@query(...)`. Requires Datastar 1.0.4+.                    |
| `del(url, options?)`       | Build `@delete(...)`.                                             |
| `peek(callable)`           | Build `@peek(...)`.                                               |
| `setAll(value, filter?)`   | Build `@setAll(...)`.                                             |
| `toggleAll(filter?)`       | Build `@toggleAll(...)`.                                          |
| `queryUrl(path, params)`   | Build a reactive URL expression with encoded query params.        |
| `action(name, ...args)`    | Call an app-defined or Datastar built-in browser action.          |
| `preserve(name, ...names)` | Build a `data-preserve-attr` space-separated attribute-name list. |

Fetch action options include `headers`, `contentType`, `filterSignals`, `payload`, retry settings, and request cancellation behavior.

Use `mod(value, modifiers)` when a value-bearing Datastar attribute needs `__modifier` suffixes. For valueless presence attributes, such as `data-ignore__self`, use the one-argument form: `data-ignore={mod({ self: true })}`.

### Datastar attributes in TSX

Use native Datastar attributes directly:

```tsx
<form
  data-signals={form}
  data-on:submit={mod(post("/signup"), { prevent: true })}
>
  <input data-bind={form.refs.email} />
  <small
    data-show={form.errors.email}
    data-text={form.errors.email}
  />
</form>
```

When a Datastar attribute needs modifiers, wrap the value with `mod(value, modifiers)`:

```tsx
<input data-on:input={mod(get("/search"), { debounce: "200ms" })} />
```

Use helpers for Datastar attributes that are defined as space-separated strings. For example,
`data-preserve-attr={preserve("open", "class")}` builds the correct `"open class"` value.

### Expressions

| API                    | Use                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `js`                   | Tagged template for Datastar expressions with safe serialization of refs and literals. |
| `regex(...)`           | Build a regular expression expression value.                                           |
| `RegexExpressionError` | Thrown when regex pattern or flags cannot create a `RegExp`.                           |

JSX attributes use semantic expression types rather than one universal expression union. Effect
sites require `DatastarEffectExpression`; text sites use `DatastarTextExpression`; truthy sites use
`DatastarTruthyExpression`; and dynamic attributes and styles use `DatastarAttributeExpression`
and `DatastarStyleExpression`. Static signal filters accept structured filter objects or raw strings,
not reactive expressions. Raw strings remain an escape hatch, and extracted `js(...)` expressions
can declare their result with `js<T>(...)`.

## `read`

`read` contains request-boundary helpers.

| API                                        | Use                                                                                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `read.signals(request)`                    | Decode every signal a native `Request` sent.                                                                                                                |
| `read.validate(request, state, schema)`    | Decode the signals of one `state(...)`, then validate them with any Standard Schema.                                                                        |
| `read.flattenIssues(issues)`               | Group validation issues into `{ form, fields }` by dot path, for every message and full nested paths. `state.invalid(issues)` covers one message per field. |
| `read.parseSignals({ method, url, body })` | Parse signal state from a request the server already read.                                                                                                  |
| `read.SignalParseError`                    | Thrown when signal payload JSON cannot be parsed.                                                                                                           |
| `read.SignalShapeError`                    | Thrown when parsed signals are not a JSON object signal tree.                                                                                               |

`GET` and `DELETE` actions read the `datastar` query parameter. Other methods read the request body as JSON.

`read.validate` accepts any [Standard Schema](https://standardschema.dev) validator, such as Zod, Valibot, or ArkType. It resolves to the schema's result: `{ value }` with the typed output on success, or `{ issues }` on failure. Validation failures are returned, not thrown; malformed payloads still throw `SignalParseError` or `SignalShapeError`. Show them with `reply.signals(state.invalid(result.issues))`.

## `reply`

`reply` returns native `Response` objects.

| API                                       | Status         | Use                                                                                                                               |
| ----------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `reply.page(body, options?, init?)`       | caller-defined | Render a full HTML document.                                                                                                      |
| `reply.patch(elements, options?, init?)`  | `200`          | Return one SSE element patch.                                                                                                     |
| `reply.signals(value, options?, init?)`   | `200`          | Return one SSE signal patch.                                                                                                      |
| `reply.remove(selector, options?, init?)` | `200`          | Return one SSE event that removes the elements matching `selector`.                                                               |
| `reply.stream(events, options?, init?)`   | `200`          | Return an SSE stream from an iterable or async iterable of chunks, or a function that builds one from a disconnect `AbortSignal`. |
| `reply.done(init?)`                       | `204`          | Complete a command with no body.                                                                                                  |
| `reply.navigate(url, options?, init?)`    | `200`          | Return one SSE event that safely navigates the browser.                                                                           |

Datastar action response helpers own their protocol status codes, so their native `init` type does not accept `status` or `statusText`. Use `reply.page(...)` or a plain `Response` for ordinary HTTP status semantics.

`reply.NavigationUrlError` is thrown when navigation URLs are malformed, unsafe, or disallowed by the provided navigation options. `reply.SseFieldError` (also `event.SseFieldError`) is thrown when an event field would corrupt the SSE stream: a line break in an `id` or `selector`, or a `retry` that is not a non-negative whole number of milliseconds.

## `event`

`event` returns framed SSE chunks for `reply.stream(...)`.

| API                                | Use                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------- |
| `event.patch(elements, options?)`  | Render HTML and encode one `datastar-patch-elements` event.                               |
| `event.remove(selector, options?)` | Encode one `datastar-patch-elements` event that removes the elements matching `selector`. |
| `event.signals(value, options?)`   | Encode one `datastar-patch-signals` event.                                                |
| `event.navigate(url, options?)`    | Encode a safe navigation event.                                                           |
| `event.script(code, options?)`     | Encode trusted JavaScript execution.                                                      |
| `event.comment(text?)`             | Encode an SSE comment chunk for manual heartbeats.                                        |

Use `event.*` when one response needs multiple events or a long-lived stream.

## HTML helpers

| API                                | Use                                                                   |
| ---------------------------------- | --------------------------------------------------------------------- |
| `h.<tag>(props, ...children)`      | Build an HTML or SVG element without JSX, typed like the JSX element. |
| `h(Component, props, ...children)` | Call a function component without JSX.                                |
| `h(tag, props, ...children)`       | Build a custom element or a tag chosen at runtime.                    |
| `Fragment`                         | Group children without a wrapper element.                             |
| `renderToString(node)`             | Serialize Datastar Kit HTML nodes, `h()` trees, and TSX output.       |
| `unsafeHtml(html)`                 | Mark trusted HTML as already safe.                                    |
| `dataAttrs(values)`                | Type-check a primitive custom `data-*` attribute spread bag.          |
| `HtmlNameError`                    | Thrown when a tag or attribute name cannot render safely.             |

Types exported from the root include `CustomJsxAttributes`, `CustomJsxElements`, `DataAttributes`,
`ElementFactory`, `HtmlChild`, `HtmlNode`, `HtmlProps`, `HtmlPropValue`, `IntrinsicElementProps`,
`SignalState`, and `SignalValue`. Augment `CustomJsxAttributes` and `CustomJsxElements` in
`datastar-kit/jsx-runtime` to register exact custom HTML or Datastar plugin attributes and
custom-element props; the registrations apply to both JSX and `h()`. Registered custom elements also retain
global HTML, ARIA, children, and typed Datastar attributes. Non-`data-*` custom attributes must use
primitive `HtmlPropValue` values so their static types match server-rendering behavior. Modifier
wrappers remain limited to built-in Datastar attributes with modifier metadata.

## Explicit subpaths

| Subpath                        | Use                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------ |
| `datastar-kit/testing`         | `readEvents()` decodes Datastar SSE responses into events for test assertions. |
| `datastar-kit/jsx-runtime`     | TypeScript automatic JSX runtime entrypoint.                                   |
| `datastar-kit/jsx-dev-runtime` | TypeScript automatic JSX development runtime entrypoint.                       |

Related guides: [Actions and responses](../guides/actions-and-responses.md), [Signals](../guides/signals.md), [HTML and JSX](../guides/html-and-jsx.md).
