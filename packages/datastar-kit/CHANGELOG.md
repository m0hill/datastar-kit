# Changelog

## 0.9.0 - 2026-12-23

State is now named, and there is one way to do each thing with it: declare it, put it on a page, point at a field, read it, and change it.

### Changed

- **Breaking:** Write `data-preserve-attr="open class"` directly in place of `preserve("open", "class")`. For dynamic names use `names.join(" ")`. Rendering checks the individual names. A space separates two names.
- **Breaking:** Use `SignalFilter` and `DatastarReadableExpression` in place of the identical types `DatastarSignalFilterInput` and `DatastarTruthyExpression`.
- **Breaking:** `state(name, fields)` takes a name, and every signal of the state lives under it. `state("signup", { email: "" })` owns `$signup.email`, so two states can share field names, and patching or resetting one cannot touch another. `patch(...)` and `reset(...)` still take the state's own fields, and now return payloads under the name (`{ signup: { ... } }`). Signal names written by hand, such as in `event.signals({ email: "" })` or a filter regex, need the state's name too.
- **Breaking:** `data-signals` takes a state, or a list of states: `data-signals={signup}` or `data-signals={[projectForm, issueDialog]}`. It sets initial values only where the browser has none, which is what `mod(state.defaults, { ifMissing: true })` did. Listing two states with the same name throws at render, because they would share signals. To start from backend values, such as a prefilled form, use `data-signals={state.from(values)}`. `State.defaults` is removed; `reset()` returns the same values when you need them.
- **Breaking:** `read.validate(request, state, schema)` takes the state to read. It validates only that state's signals, so the schema describes the state's own fields and issue paths line up with its keys. A request that sent none of them fails validation, since the schema receives `undefined`. To validate signals that belong to no state, pass `await read.signals(request)` to your schema yourself.
- **Breaking:** the schema passed to `read.validate` may only read what the browser sends: the state's fields, minus the ones starting with `_`, which Datastar leaves out by default. A key outside those, such as a misspelling, is now a type error that names its path, inside nested objects and array items too. An array travels whole, so a `_` key inside an array item is sent. So is a schema input that cannot match the field's type, such as `z.number()` for a text field: use `z.coerce.number()` or a transform. So is passing a state whose name starts with `_`, such as `state("_menu", ...)`, since the browser sends none of it.
- **Breaking:** to give a state's field types, such as a union or an empty array, write them first and call the result with the name: `state<{ tags: string[] }>()("filters", { tags: [] })`. `state<Fields>(name, ...)` with one type argument lost the refs' exact paths.
- **Breaking:** Datastar attributes no longer take plain strings as code or signal names. `data-on:click="$count++"`, `data-show="$open"`, `data-bind="email"` and string filters are type errors, and rendering one from untyped code throws `DatastarAttributeError`. Use a state ref, a `client(...)` function, or a fetch action such as `post(url)`; `unsafeExpression("...")` is the one escape hatch. Strings that are plain text, such as `data-preserve-attr`, and your own `data-*` attributes are unchanged.
- **Breaking:** removed `js`, `regex`, `RegexExpressionError`, `signal`, `local`, `computed`, `Computed`, `peek`, `setAll`, `toggleAll`, `queryUrl` and `DatastarFunction`. Write browser logic in `client(...)`, where it is plain TypeScript: `$.form.a = $.form.b = false` instead of `setAll`, and `get("/search?q=" + encodeURIComponent($.search.q))` instead of `queryUrl`. Free-standing signals become fields of a named state, and element signals come from `ref(name, tag)`. Signal filters take states, refs, or a `RegExp`.
- **Breaking:** rendering throws `DatastarAttributeError`, with the fix in the message, for attribute names Datastar would ignore or misread: old syntax such as `data-on-click`, modifiers written into the name such as `data-on:click__once` (use `mod(...)`), uppercase keys, and `data-attr:` writing another Datastar attribute. Keyed `data-bind:<name>`, `data-signals:<name>`, `data-indicator:<name>` and `data-ref:<name>` are removed, since each creates a signal no typed ref points at: declare the field in a state, or use `ref(name, tag)`.
- **Breaking:** fetch actions such as `get(url)` take a string URL. Build a URL from signals inside `client(...)`.
- **Breaking:** removed `action(name, ...args)` and `ActionNameError`. Write browser logic with `client(...)`, set one signal with `ref.set(value)` or `ref.toggle()`, and wrap a browser library in a custom element.
- **Breaking:** `data-computed` is no longer supported, in any form. Its signals had no typed ref, so nothing typed could read them. Rendering it throws `DatastarAttributeError`; derive the value where it is read with `client(...)`.
- **Breaking:** React-style prop names such as `className`, `htmlFor`, `maxLength` and `readOnly` are removed. Write the HTML names: `class`, `for`, `maxlength`, `readonly`.
- **Breaking:** `Signal` is exported as a type only. Constructing one made a free-standing signal with no state; declare signals with `state(...)` or `ref(...)`. `Signal.path(key)` is removed; a state's refs already nest, as `form.refs.profile.name`.
- **Breaking:** `data-signals` takes only states. Plain objects and `unsafeExpression(...)` create signals with no typed refs, so they are type errors and throw at render time, and so do modifiers, since a state already sets values only where the browser has none. The `ifMissing` modifier is removed for the same reason.
- **Breaking:** `reply.page(...)` throws `UnplacedSignalError` when the page reads a state it never puts on itself with `data-signals`, or a `ref(...)` no element sets with `data-ref`. A ref to a field the placed state lacks, such as one from another state with the same name, throws too and names the path. Before, Datastar read `undefined` in the browser. Fragments sent with `reply.patch(...)` are not checked.
- **Breaking:** `reply.page(...)` throws when the page puts the same state or ref on itself twice, such as `data-signals={form}` on two elements. Both name one signal, so the second `data-signals` set no values and the second `data-ref` replaced the first element. Put each on the page once; a component that places its own state can be rendered once per page.
- **Breaking:** `reply.page(...)` throws when the page shows a state's field messages, such as `data-text={form.errors.email}`, but never `form.errors._form`. A message about no one field, such as one from a schema's `.refine()` or a request that sent none of the state's signals, goes to `_form` and showed nowhere. Add `<small data-text={form.errors._form} />` to the form. Fragments sent with `reply.patch(...)` are not checked.
- **Breaking:** turning an expression into a string, such as `` `Hello ${form.refs.name}` `` or an expression as a child, throws `ExpressionTextError`, because the page would show the expression's source. Serializing `NaN`, `Infinity`, a `Date`, or another class instance throws instead of rendering `null` or `{}`.
- **Breaking:** `patch(...)`, `reset(...)` and `from(...)` take `null` only for a field whose type includes it. Datastar removes a signal patched to `null`, so `form.patch({ name: null })` left `form.refs.name`, typed as a string, pointing at nothing. Declare the field as `string | null` to clear it.
- **Breaking:** `patch(...)`, `reset(...)`, `from(...)` and defaults with explicit field types reject fields the state does not declare, also through a variable or a spread, such as `profile.from(account)` when `account` has an `internalId`. Before, the extra fields reached the browser. Pick the fields you need: `profile.from({ name: account.name })`. The check is in the types only; nothing is stripped at runtime.
- **Breaking:** excluding signals from a request by ref or state, such as `filterSignals: { exclude: search.refs.history }`, also keeps out signals whose name starts with `_`. Before, any `exclude` replaced Datastar's default pattern, so UI state and validation messages were sent, in the URL for a `get`. A `RegExp` in `exclude` still replaces the default; to send a `_` signal on purpose, use `payload`.
- `DatastarEventName` and the event types of `data-on:<event>` come from TypeScript's `HTMLElementEventMap`, so events the old list missed, such as `formdata`, are suggested and typed.
- `SignalNameError` says why a name fails and suggest one that works, such as `Use "firstName" instead.` for `state("first-name", ...)`. `mod(...)` on an attribute without modifiers throws `DatastarAttributeError`, not `TypeError`, and lists the attributes that take modifiers.

### Added

- `datastar-kit/lint` exposes the attribute-name rules rendering applies, for `@datastar-kit/oxlint-plugin`'s `attribute-names` rule. App code does not need it.
- `client(states, fn, args?)` writes browser code as a real TypeScript function instead of an expression string: `data-on:keydown={client([form], ({ evt, el, $, post }, { url }) => { if (evt.key === "Enter") post(url) }, { url })}`. The attribute types the function: `data-on:<event>` gives `evt` that event, every attribute gives `el` the element it sits on, and `data-show`, `data-text`, `data-attr:*`, `data-class:*` and `data-style:*` check what it returns. `data-attr`, `data-class` and `data-style` also take a function that returns the whole map, or one per entry. A value attribute rejects an async function, since Datastar would show or test the promise itself; event handlers may be async. `$` holds the listed states, writable. Server values go in `args` as JSON, since the function runs in the browser and cannot use server variables. The browser runtime stays stock Datastar. A function the browser cannot run throws `ClientFunctionError` at render: a method shorthand, a bound function, or one a bundler added helper code to, other than esbuild's `__name`. `data-on-interval`, `data-on-intersect` and `data-on-signal-patch` take one too. `$.<state>._errors` holds the state's validation messages, so a function can clear one. On `data-on-signal-patch`, `evt` is the patch Datastar applied. Register your custom events and their `detail` in `CustomJsxEvents`, and `data-on:<name>` types `evt.detail`; an unregistered one's detail is `unknown`. Unregistered custom elements type `client(...)` functions too, with `el` as an `HTMLElement`. The attribute holds the function's body, with what it destructures bound in front, so `({ el }) => el.focus()` renders as `el.focus()`, and Datastar compiles it like any expression: in Datastar's CSP mode, a page needs no `'unsafe-eval'` for it. A function on a value attribute such as `data-text` that calls its own `(() => { ... })()` throws `ClientFunctionError` at render, since Datastar would split it at its semicolons. A tagged template such as `String.raw` sees `$name` and `@name(` in its raw text as the escapes `\u0024name` and `\u0040name(`. A server variable used inside the function fails only in the browser, when the function runs, with a `ReferenceError` that names it. Turn on `datastar-kit/no-server-capture` from the new `@datastar-kit/oxlint-plugin` to catch it while you type.
- A `client(...)` function's fetch actions match the top-level ones: `get`, `post`, `put`, `patch`, `del` and `query`, with the same options, such as `retry` and `requestCancellation`. `del` replaces `delete`, a reserved word a function cannot destructure.
- A signal ref's `set(value)` and `toggle()` are actions for one assignment, with no function: `data-on:click={menu.refs.open.toggle()}`, `data-on:click={form.refs.title.set("")}`. `set` checks the value against the signal's type; `toggle` exists only on boolean signals.
- `client(fn, args?)` takes no states list when the function uses no signals: `data-init={client(({ el }) => el.focus())}`.
- A custom element registered in `CustomJsxElements` and declared in `HTMLElementTagNameMap` is its own class to `el` in a `client(...)` function and to `data-ref`, instead of `HTMLElement`.
- `read.validate` and `read.signals` can be called any number of times on one request, so a route can read two states. Each call parses its own copy.
- A `client(...)` function stored in a variable fits any attribute: unless you annotate `evt`, its event type is `unknown` instead of `undefined`.
- A browser-only state, whose name starts with `_`, holds no validation messages: `data-signals` and `reset()` leave out `_errors`, `$._menu` in a `client(...)` function shows only the fields, and `errors` or `invalid(...)` on it is a type error that says why.
- `ref(name, tag)` declares a signal that holds an element: `const search = ref("searchInput", "input")`. `data-ref={search}` fits only an `<input>`, and a `client([search], ({ $ }) => $.searchInput.focus())` function gets the element, typed.
- `reply.live(changes, render)` creates a page's long-lived stream: it renders the resource, then renders again after each change, until the browser disconnects. It subscribes before the first render, so a change made while that render reads its data still reaches the browser, and it folds changes that arrive during a render into one more render. A hand-written stream that renders first and subscribes after can miss such a change.
- `unsafeExpression("...")` passes raw Datastar expression source to any attribute, for what typed values cannot express, such as an action from your own Datastar plugin. Nothing checks it, and the long name makes every use easy to find.
- Every state holds one validation message per field the browser sends, plus `_form` for the whole state, under `$name._errors`. Read them with `state.errors.<field>`, fill them with `reply.signals(state.invalid(result.issues))` after `read.validate(...)`, and clear them with `state.invalid([])` or `state.reset()`. They start empty wherever the state is placed, and Datastar does not send them back. Declaring an `_errors` field yourself throws.
- Signal filters take signal refs and states in `include` and `exclude`: `filterSignals: { include: [form.refs.email] }` or `{ include: form }`. Each selects its own path and every path below it, so a filter follows its state when the state is renamed. This works in fetch actions, `data-json-signals`, `data-on-signal-patch-filter`, `data-persist`, and `data-query-string`. Regular expressions still work, for patterns no list of refs can express.
- A state exposes its `name`. `AnyState` is the type `data-signals` and the request readers accept.
- `data-on:datastar-fetch` types `evt.detail` as the new `DatastarFetchDetail`: the fetch's `type` (`started`, `finished`, `error`, `retrying` or `retries-failed`) and the `el` that started it.
- `read.Issue` names one validation problem, as `read.validate` returns it and `state.invalid` takes it, for building one by hand, such as for a taken username.
- `<button command>` suggests the built-in commands, such as `show-modal` and `close`. Custom commands still work.
- The package ships its TypeScript source and declaration maps. Its source maps now resolve, and editors jump from a type to its real source.

### Fixed

- Strings in Datastar expressions, such as a state's values or an action's arguments, reach the browser unchanged. Before, Datastar misread a backslash followed later by a `;`, which broke the attribute, and on 1.0.0–1.0.3 it ran `@name(` inside a string as an action.
- `popover={false}` leaves the attribute out, and `popover={true}` renders it bare. Before, they rendered `popover="false"` and `popover="true"`, which the browser reads as a popover.
- When a `reply.stream(...)` source fails, the stream now aborts the source's signal and calls its `return()`, as it does when the browser disconnects. Before, a subscription behind the source stayed open after the response failed.
- `reply.stream(event.signals(...))`, which threw a `TypeError` at runtime, is now a type error: a lone string is not a stream. Pass `[event]`.

## 0.8.0 - 2026-11-21

### Added

- Added `read.parseSignals({ method, url, body })`, which parses Datastar signals from a request a server has already read, such as one with a cached body. `read.signals(request)` uses it, so both find signals in the same place and report the same errors.

- Added `reply.RemoveOptions`, the options type of `reply.remove(...)`.

## 0.7.1 - 2026-11-15

### Added

- Added `read.flattenIssues(issues)`, which groups Standard Schema issues from any validator into `{ form, fields }`: messages with no path under `form`, and the rest keyed by dot path, such as `"address.city"`. The shape matches Zod's `flattenError`.

- `reply.stream(...)` accepts a function that builds the event source from an `AbortSignal`. The signal aborts when the client disconnects, on every runtime, so a generator waiting for its next event can stop instead of waiting forever.

### Fixed

- When a client disconnects from `reply.stream(...)` while the source is waiting for its next event, a custom async iterator's `return()` is now called right away. Before, it ran only after the next event arrived, so a quiet subscription could stay open indefinitely.

## 0.7.0 - 2026-11-14

### Added

- Added `computed<T>(name)`, a read-only ref to a signal defined with `data-computed:<name>`. It reads like any signal in `data-text`, `data-show`, and `js` expressions, but `data-bind`, `data-indicator`, and `data-ref` reject it: Datastar ignores writes to a computed signal, so a bound input would silently stop updating it. Its type is exported as `Computed`.
- Typed `<template>` attributes for declarative shadow DOM (`shadowrootmode`, `shadowrootclonable`, `shadowrootdelegatesfocus`, `shadowrootserializable`, `shadowrootcustomelementregistry`, `shadowrootslotassignment`), `webkitdirectory` on file inputs, and `credentialless` on iframes.
- Elements accept React-style names for multi-word attributes, such as `maxLength`, `readOnly`, `tabIndex`, `autoComplete`, and `colSpan`, alongside `className` and `htmlFor`. Each alias renders as its HTML attribute and is accepted only on elements that have that attribute. When both names are written, the HTML name wins.
- Added first-class function views: `h.<tag>(props, ...children)` for every HTML and SVG tag, `h(Component, props, ...children)` for components, and `h("my-element", props, ...children)` for custom elements and dynamic tags. `h()` and JSX share one element core, so props are typed by the same element types (including `CustomJsxAttributes` and `CustomJsxElements` registrations) and render identical HTML. Because props are object literals, `h()` also rejects misspelled attributes that JSX accepts. `Fragment`, `ElementFactory`, `ElementTagFunctions`, and `IntrinsicElementProps` are exported from the root.
- Exported `HtmlNameError` from the root and `SseFieldError` from `event` and `reply`, so callers can catch the errors these helpers throw with `instanceof`.
- Added `query(url, options?)`, which builds Datastar's `@query()` action for HTTP `QUERY` requests with signals in the request body. `read.signals(request)` already reads `QUERY` bodies. Requires Datastar 1.0.4.
- Added a `nonce` option to `reply.page(...)`. It renders `data-nonce` on `<html>`, which turns on Datastar's CSP mode so pages can run without `unsafe-eval`. Requires Datastar 1.0.3.

### Fixed

- Radio inputs and single selects accept `data-bind` signals typed as a union of their values, such as `signal<"light" | "dark">`. They write back one of the rendered values, so the signal no longer has to accept any string. Signals typed `string | number` still bind.
- Fixed JSX elements whose `key` comes after a spread, such as `<li {...props} key={id} />`, failing to load: TypeScript and esbuild compile them to `createElement` imported from `datastar-kit`, which the package now exports.
- `debounce` and `throttle` options no longer drop flags silently. Each accepts only its own flags (`leading`/`noTrailing` for debounce, `noLeading`/`trailing` for throttle), in the types and at runtime. `TimingModifierOptions` is now the union of the new `DebounceModifierOptions` and `ThrottleModifierOptions`.
- An SSE `retry` that is not a non-negative whole number of milliseconds now throws `SseFieldError` instead of writing a line `EventSource` ignores.
- `js` and the other expression helpers now throw a `TypeError` for functions and symbols instead of rendering them as strings, and render bigints as bigint literals (`10n`).
- A malformed or non-HTTP(S) entry in `allowedOrigins` now throws a `TypeError` naming it, instead of never matching.
- `readEvents` reads a field line without a colon as a field with an empty value, as the SSE spec does, and reports invalid signal JSON as a `DatastarEventError`.

### Changed

- `h(tag, props, ...children)` now type-checks props against the element's attributes and normalizes Datastar values like JSX does. Before, it took only primitive props and rendered `mod(...)` and objects as `[object Object]`, signal refs in `data-bind` as `$name`, and `className` as a literal attribute. Arbitrary `data-*` props now go through `...dataAttrs({...})`, as in JSX.
- Documented support for every Datastar `1.0.x` release, from `1.0.0` to `1.0.5`, with the minimum Datastar version for each feature that needs a newer runtime. The browser tests now run against every Datastar release from 1.0.0 to 1.0.5.
- Examples and docs now load Datastar `v1.0.5`.
- `reply.navigate(...)` now sends its navigation script as an SSE event instead of a `text/javascript` response, so every Datastar action reply is SSE. Calls stay the same. `NavigateOptions` is now the same type as `event.NavigateOptions`.

### Removed

- `true` no longer renders as a bare attribute for obsolete HTML boolean attributes (`compact`, `declare`, `nohref`, `noresize`, `nowrap`, `scoped`, `truespeed`, `typemustmatch`, `allowpaymentrequest`). No element type accepts them.
- Removed the deprecated `DatastarExpression` and `DatastarExpressionValue` types. Use the semantic expression type for the attribute instead: `DatastarReadableExpression`, `DatastarTruthyExpression`, or `DatastarEffectExpression`.
- Removed `reply.directHtml`, `reply.directSignals`, and `reply.directScript` and their option types. They sent the same updates as `reply.patch`, `reply.signals`, and `event.script` in a second, non-SSE format, and offered nothing the SSE replies lack: an SSE reply can opt into browser caching with a `Cache-Control` header in `init` just the same. Datastar's SDK spec and its official TypeScript SDK send only SSE as well.
- Removed the `datastar-kit/sse` subpath. It duplicated `event.*`: use `event.patch`, `event.signals`, `event.script`, and `event.comment` inside `reply.stream(...)`. For an HTML string from another template engine, pass `unsafeHtml(html)` to `event.patch`.

## 0.6.0 - 2026-10-18

### Added

- Added `read.validate(request, schema)`, which decodes Datastar signals and validates them with any [Standard Schema](https://standardschema.dev) validator (Zod, Valibot, ArkType, and others). It returns the schema result with a typed `value` or `issues` instead of throwing on validation failure.
- Added `reply.remove(selector)` and `event.remove(selector)` for removing elements. They require the selector that Datastar needs for remove patches, which `reply.patch("", { mode: "remove" })` could leave out.
- Added `readEvents(response, { count })` in the new `datastar-kit/testing` subpath. It decodes Datastar SSE responses into typed `patch-elements` and `patch-signals` events with defaults filled in, skips comments, and cancels long-lived streams after `count` events.

### Changed

- Narrowed whole-map expressions: `data-class` expression maps must produce booleans, and `data-attr` expression maps must produce JSON values instead of any object.
- Unregistered hyphenated custom elements now accept only props the JSX runtime can render, matching the runtime error for other values.
- `reply.stream(...)` accepts iterables and async iterables of chunks. Pass a single event as `[chunk]`. A `ReadableStream` still works where it is async-iterable (Workers, Node, Bun, Deno); its TypeScript type needs the `DOM.AsyncIterable` lib or the platform's types.
- Datastar expressions are recognized by class instead of by a `toDatastarExpression` method, so only expressions created by Datastar Kit helpers are treated as expressions.

### Removed

- Removed the `datastar-kit/debugger` subpath and its Web Component. The debugger is no longer part of Datastar Kit.

## 0.5.0 - 2026-07-25

### Added

- Added `dataAttrs(...)` for type-safe primitive custom dataset spreads and `CustomJsxAttributes`/`CustomJsxElements` module-augmentation seams for exact custom attributes and elements.
- Added a browser-installed debugger Web Component with timeline snapshots for restoring earlier page HTML and browser signal state during development.

### Removed

- Removed the server-rendered `DatastarDebugger` component. Load the development-only Web Component from `datastar-kit/debugger` instead.
- Removed `state(...).ref(path)` and its `StatePathError`/path helper types; use `state(...).refs` for known leaf refs or `Signal.path(...)` for dynamic child refs.

### Fixed

- Preserved `Expr<T>` and `Signal<T>` value types during assignment, preventing incompatible signals and expressions from being passed to typed helpers.
- Checked signal write types for mutating attributes: `data-indicator` requires a boolean-capable target, known-element `data-ref` values use the concrete DOM element type, and native `data-bind` adapters require readable and writable signals compatible with the input type or select multiplicity.
- Tightened JSX authoring so normal attribute typos and non-hyphenated unknown elements fail type checking, registered custom elements retain typed global attributes, input types use valid keywords, and `data-on:*` typed expressions must produce `void`.
- Separated Datastar JSX expressions by semantics: effect and lifecycle attributes require `Expr<void>`, text and dynamic attributes reject values their browser renderers cannot serialize, styles require CSS-compatible values, computed maps require callable leaves, static filters reject reactive expressions, and signal attributes require structured values.
- Constrained registered custom attributes and elements to renderer-safe values, and excluded modifier wrappers from custom data plugins without modifier metadata.
- Preserved repeated `Set-Cookie` headers when `reply.*` helpers merge default and caller-provided response headers.
- Rendered `executeScript(...)` script attributes with the shared HTML attribute serializer, including correct boolean attribute semantics.
- Avoided treating plain signal-state objects with a `toDatastarExpression` key as Datastar expression instances.

## 0.4.0 - 2026-06-15

### Added

- Exposed the low-level `h(tag, props, ...children)` hyperscript factory from the root package for building `HtmlNode`s without JSX.
- Added the `datastar-kit/debugger` subpath with a compact development-only `DatastarDebugger` TSX component for inspecting current signals and searchable Datastar event activity.
- Added `state(...).ref(path)` for typed refs to any known state path, including object-valued paths.
- Added `event.comment(...)` and `datastar-kit/sse` `comment(...)` for manual SSE heartbeat comments in streams.

### Fixed

- Render bare boolean HTML children as empty strings, so `true` no longer leaks visible text into serialized markup.
- Escaped `</script>` and `<!--` sequences in `executeScript(...)` SSE output to prevent script element breakout while preserving trusted JavaScript semantics.
- Rejected control characters in SSE `id`, `selector`, and `viewTransitionSelector` fields to prevent malformed or injected event stream lines.
- Aligned SSE event helpers with Datastar defaults by omitting `retry: 1000`, ignoring `viewTransitionSelector` unless `useViewTransition` is enabled, and allowing remove-mode element patches without an elements payload.
- Split multiline SSE data payloads on CRLF, bare CR, and bare LF while preserving legitimate multiline `elements` and `signals` payloads.
- Deep-froze exposed `state(...).defaults` so runtime mutation cannot change the reset baseline.
- Preserved explicit literal unions in `state(...)` patches while still widening singleton literal defaults.
- Allowed `null` in typed `state(...).patch(...)` and `state(...).reset(...)` overrides to remove signals through Datastar patch semantics.

## 0.3.0 - 2026-06-07

### Added

- Added typed serialization for native Datastar `data-*` attributes in TSX.
- Added `mod(value, modifiers)` for native Datastar attribute modifiers, such as `data-on:submit={mod(post("/signup"), { prevent: true })}`.
- Added concise named Datastar authoring imports from the root package.
- Added `RegexExpressionError` for invalid `regex(...)` patterns or flags.

### Changed

- `regex(pattern, flags?)` now renders `new RegExp(...)` expressions instead of slash-delimited literals, so callers can pass ordinary `RegExp` constructor inputs without managing literal escaping.
- `state(...)` now exposes `defaults` for direct `data-signals={mod(state.defaults, { ifMissing: true })}` usage instead of returning attribute prop fragments.
- `queryUrl(...)` now inserts generated query parameters before URL fragments and preserves open query separators.
- `executeScript(...)` now validates generated script attribute names with the same HTML name guard used by the renderer.

### Removed

- Removed the root `ds` namespace export; import Datastar authoring helpers directly from `datastar-kit`.
- Removed the `expr(...)` public alias; use `js(...)` / `js\`...\``.
- Removed the Datastar attribute prop-fragment DSL: write native `data-*` Datastar attributes in TSX instead.
- Removed `state.attrs()`; use `data-signals={mod(state.defaults, { ifMissing: true })}`.
- Removed shallow expression aliases `sequence(...)`, `when(...)`, `peek(...)`, `setAll(...)`, and `toggleAll(...)`; use `js(...)` / `js\`...\``or`action(...)`.
- Removed public root exports for `h`, `mergeProps`, and `HtmlNameError`; TSX is the public HTML authoring path.
- Removed the unused `reply.SseChunk` wrapper shape from `reply.stream(...)`; stream chunks are now strings or `Uint8Array` values.
- Removed the awkward `delete` export alias for `del(...)`; use `del(...)` for Datastar `@delete(...)` actions.
- Removed the `state(...).$` alias; use the readable `state(...).refs` property for typed signal references.
- Removed `set(signal, value)`; write assignments with `js\`${signal} = ${value}\`` instead.

## 0.2.0 - 2026-05-27

### Added

- Added `event.navigate(url, options)` for safe browser navigation from Datastar SSE event streams.
- Exported `event.NavigationUrlError`, matching the existing `reply.NavigationUrlError` for rejected navigation targets.

### Changed

- `ds.bind()`, `ds.ref()`, and `ds.indicator()` now emit Datastar's value-form attributes by default, such as `data-bind="count"`, instead of keyed boolean attributes like `data-bind:count` when no case modifier is needed.
- `ds.dataSignal()` and `ds.dataComputed()` now preserve camelCase signal names by emitting Datastar-compatible kebab-case keyed attributes when safe, while falling back to object-valued `data-signals` or `data-computed` for names that cannot round-trip safely.
- Explicit `case` modifiers still use Datastar's native keyed syntax, preserving opt-in control over keyed attribute casing.

## 0.1.0 - 2026-05-22

- Initial public npm release of `datastar-kit`.
- Includes typed Datastar attribute/action/signal helpers, TSX/HTML rendering, signal readers, native `Response` helpers, and SSE event helpers.
