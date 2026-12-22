# Signals

Datastar signals are browser-side values. Use them for sparse input and local UI feedback: form fields, filters, loading state, temporary messages, and validation text.

Do not treat signals as durable application state. Decode and validate them at the request boundary, then read trusted data from backend resources when authority matters.

## Start with `state`

Give each piece of UI, such as a form, a dialog, or a filter bar, its own named state:

```tsx
import { state } from "datastar-kit"

const signup = state("signup", {
  name: "",
  email: ""
})
```

Every signal of a state lives under its name. This one owns `$signup.name` and `$signup.email`, plus one validation message per field under `$signup._errors`, and nothing else. Two states can both have an `email` field, and resetting one never touches the other.

There are six things you do with a state, and one way to do each:

| Step             | Write                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| Declare it       | `state("signup", { ... })`                                                                     |
| Put it on a page | `data-signals={signup}`, or `data-signals={signup.from({ ... })}` to start from backend values |
| Point at a field | `signup.refs.email`                                                                            |
| Read it          | `read.validate(request, signup, schema)`                                                       |
| Change it        | `signup.patch({ ... })` or `signup.reset({ ... })`                                             |
| Show what failed | `signup.errors.email`, filled by `signup.invalid(issues)`                                      |

`patch(...)` and `reset(...)` return complete signal payloads, already under the state's name. You pass them the state's own fields, and they return `{ signup: { ... } }`, ready for `reply.signals(...)` or `event.signals(...)`. `reset()` returns the state's starting values: the defaults, or for `signup.from(values)`, those values.

Put the state on the page and use its refs in Datastar attributes:

```tsx
import { mod, post } from "datastar-kit"

const SignupForm = () => (
  <form
    data-signals={signup}
    data-on:submit={mod(post("/signup"), { prevent: true })}
  >
    <label>
      Name
      <input
        name="name"
        data-bind={signup.refs.name}
      />
    </label>

    <label>
      Email
      <input
        name="email"
        data-bind={signup.refs.email}
      />
    </label>

    <small data-text={signup.errors.email} />
    <small data-text={signup.errors._form} />
  </form>
)
```

`data-signals={signup}` sets the state's initial values only where the browser has none. If the
server sends that element again, such as in a live update, what the user already typed stays. To
overwrite values on purpose, send `reply.signals(signup.reset({ ... }))`.

When the starting values come from backend data, such as a form prefilled from the database, use `from`:

```tsx
<form data-signals={profile.from({ name: user.name })} />
```

Fields you leave out keep the values from the declaration. Select the fields the browser needs when using a backend record.

```ts
const profile = state("profile", { name: "" })
const account = { name: "Ada", internalId: 17 }

profile.from({ name: account.name })
```

Passing `account` directly is a type error because `internalId` would also reach the browser. TypeScript checks known extra keys in `from`, `patch`, `reset` and explicitly typed defaults, including object spreads and array items. These helpers do not strip properties at runtime. If a type has already hidden extra fields, select the values explicitly before sending them.

`from` sets starting values, so it follows the same rule: once the browser holds the state, a
later `profile.from({ ... })` in a patched element changes nothing. To change a value after the
page has loaded, send it: `reply.signals(profile.patch({ name: "Grace" }))`.

A page with several pieces of UI lists their states:

```tsx
<main data-signals={[signup, search]} />
```

`reply.page(...)` checks that the page puts every state it reads on itself, and every `ref(...)` it reads is set by a `data-ref`. A state counts as read when an attribute points at one of its refs, a `client(...)` function lists it, or a fetch action's `filterSignals` or `payload` names it. A page that reads one it never puts there throws `UnplacedSignalError`, naming it, instead of reading `undefined` in the browser. It also throws when the page puts one state or ref on itself twice, since both placements name one signal, and when it shows a state's field messages without `errors._form`. Fragments sent with `reply.patch(...)` get none of these checks, since they land on a page the server cannot see: a fragment that reads a state the page never placed reads `undefined` in the browser.

If two views independently declare a state called `form`, a field ref from one can point at a missing field in the other. For example, if the page places `form.address.region` but binds an input to `form.address.city`, the error names `$form.address.city`. Use refs from the state you placed. A `client(...)` function lists whole states, so the page can only check their names.

Two states on one page need different names, because states with the same name share signals. Listing two with the same name throws when the page renders. When the same piece of UI appears several times, such as an edit form per row, put the row in the name: ``state(`row${id}`, { ... })``.

Change a state's signals only through its helpers. A signal name written by hand, such as `reply.signals({ email: "" })`, creates a separate top-level `$email` and leaves `$signup.email` as it was.

## Patch signal state

Return signal patches for small browser-side state changes:

```ts
return reply.signals(signup.patch({ email: user.email }))
```

Show validation messages with `invalid(...)`, which fills `signup.errors`:

```ts
return reply.signals(signup.invalid([{ message: "Enter a valid email", path: ["email"] }]))
```

Reset a form back to defaults:

```ts
return reply.signals(signup.reset())
```

Signal patches are best for messages, validation, toggles, and UI flags. If visible HTML depends on backend state, render HTML and use `reply.patch(...)`.

## Page-wide flags

A flag shared by the whole page, such as whether a menu is open, is a state too. Start its name with an underscore and Datastar omits it from requests by default. Typed exclusions preserve this behavior. An explicit payload or a custom exclusion regex can override it. See [request filters](./actions-and-responses.md#author-actions-in-tsx).

```tsx
const ui = state("_ui", { menuOpen: false })

<main data-signals={ui}>…</main>
```

Private names are a convention, not a security boundary. The browser still controls browser state.

## Element refs

`ref(name, tag)` declares a signal that holds an element. The tag types it, so `data-ref` fits only that element:

```tsx
import { ref } from "datastar-kit"

const search = ref("searchInput", "input")

<input type="search" data-ref={search} />
```

A `client(...)` function that lists the ref gets the element as `$.searchInput`.

## Browser code

An attribute takes a state ref when it only reads or binds one signal. To set or flip one signal, use the ref's `set(value)` or `toggle()`:

```tsx
<button data-on:click={menu.refs.open.toggle()}>Menu</button>
<button data-on:click={form.refs.title.set("")}>Clear</button>
```

For anything more, write the browser code as a TypeScript function with `client(states?, fn, args?)`:

```tsx
import { client, state } from "datastar-kit"

const counter = state("counter", { count: 0 })

<button
  data-attr:disabled={client([counter], ({ $ }) => $.counter.count >= 10)}
  data-on:click={client([counter], ({ $ }) => {
    $.counter.count += 1
  })}
>
  +
</button>
```

Leave out the states when the function uses no signals: `data-init={client(({ el }) => el.focus())}`.

The attribute types the function. `data-on:<event>` gives `evt` that event, every attribute gives `el` the element it sits on, and `data-show`, `data-text`, `data-attr:*`, `data-class:*`, and `data-style:*` check what it returns. `$` holds the states (and refs) you list, writable.

The function runs in the browser, so it cannot use variables from the server code around it. Pass server values in through `args`, which are sent as JSON:

```tsx
<small
  data-text={client([signup], ({ $ }, { max }) => `${$.signup.name.length} / ${max}`, { max: 40 })}
/>
```

Turn on `datastar-kit/no-server-capture` from `@datastar-kit/oxlint-plugin` to catch a server variable while you type.

A value derived from other signals, such as a cart total, is a `client` value function where you show it. It reruns when the signals it reads change:

```tsx
<output data-text={client([cart], ({ $ }) => $.cart.price * $.cart.qty)} />
```

For raw Datastar source that typed values cannot express, `unsafeExpression("...")` passes it through unchecked. The long name makes every use easy to find, so keep it rare.

## Read signal payloads

A Datastar action request carries the page's signals as JSON. Read one state at a time, with a schema for that state's own fields:

```ts
import { read } from "datastar-kit"

const result = await read.validate(request, signup, SignupInput)
if (result.issues) {
  return reply.signals(signup.invalid(result.issues))
}

result.value.email
```

`read.validate(request, state, schema)` accepts any [Standard Schema](https://standardschema.dev) validator. A request that sent none of the state's signals fails validation. For signals that belong to no state, `read.signals(request)` returns every signal the request sent.

Datastar Kit decodes the transport and verifies that the payload is a JSON object signal tree. Your application still owns schema validation and domain validation. See [Validation and errors](validation-and-errors.md).

`GET` and `DELETE` actions read the `datastar` query parameter. Other methods read the request body as JSON. A request gives its body out once, so after `read.validate` or `read.signals` nothing else can read it: `request.json()`, `request.clone()` and a framework's own body helpers fail. If you need the body text too, read it first and pass it to `read.parseSignals({ method, url, body })`. For ordinary HTML forms, multipart uploads, and non-Datastar APIs, use platform or framework readers instead.

## Signal names

Attributes take refs, never signal names written as strings. A ref follows its state when the state is renamed, and TypeScript checks it:

```tsx
<input data-bind={project.refs.name} />
```

Datastar Kit renders the case-preserving forms Datastar needs, because HTML attribute names are case-insensitive.

Next: [Actions and responses](actions-and-responses.md).
