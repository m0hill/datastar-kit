# Signals

Datastar signals are browser-side values. Use them for sparse input and local UI feedback: form fields, filters, loading state, temporary messages, and validation text.

Do not treat signals as durable application state. Decode and validate them at the request boundary, then read trusted data from backend resources when authority matters.

## Start with `state`

Give each piece of UI, such as a form, a dialog, or a filter bar, its own named state:

```tsx
import { state } from "datastar-kit"

const signup = state("signup", {
  name: "",
  email: "",
  errors: {
    email: ""
  }
})
```

Every signal of a state lives under its name. This one owns `$signup.name`, `$signup.email`, and `$signup.errors.email`, and nothing else. Two states can both have an `email` field, and resetting one never touches the other.

There are five things you do with a state, and one way to do each:

| Step             | Write                                                                                          |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| Declare it       | `state("signup", { ... })`                                                                     |
| Put it on a page | `data-signals={signup}`, or `data-signals={signup.from({ ... })}` to start from backend values |
| Point at a field | `signup.refs.email`                                                                            |
| Read it          | `read.validate(request, signup, schema)`                                                       |
| Change it        | `signup.patch({ ... })` or `signup.reset({ ... })`                                             |

`patch(...)` and `reset(...)` return complete signal payloads, already under the state's name. You pass them the state's own fields, and they return `{ signup: { ... } }`, ready for `reply.signals(...)` or `event.signals(...)`.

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

    <small data-text={signup.refs.errors.email} />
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

Fields you leave out keep the values from the declaration.

A page with several pieces of UI lists their states:

```tsx
<main data-signals={[signup, search]} />
```

Two states on one page need different names, because states with the same name share signals. Listing two with the same name throws when the page renders. When the same piece of UI appears several times, such as an edit form per row, put the row in the name: ``state(`row${id}`, { ... })``.

Change a state's signals only through its helpers. A signal name written by hand, such as `reply.signals({ email: "" })`, creates a separate top-level `$email` and leaves `$signup.email` as it was.

## Patch signal state

Return signal patches for small browser-side state changes:

```ts
return reply.signals(signup.patch({ errors: { email: "Enter a valid email" } }))
```

Use `null` to remove a signal through Datastar's patch semantics:

```ts
return reply.signals(signup.patch({ errors: { email: null } }))
```

Reset a form back to defaults:

```ts
return reply.signals(signup.reset())
```

Signal patches are best for messages, validation, toggles, and UI flags. If visible HTML depends on backend state, render HTML and use `reply.patch(...)`.

## Standalone signals

Use `signal(...)` for one top-level signal that belongs to no state, such as a ref to an element or a flag shared by the whole page:

```tsx
import { signal } from "datastar-kit"

const query = signal<string>("query")

<input type="search" data-bind={query} />
```

Use `local(...)` for underscore-prefixed local/private signal refs:

```tsx
import { local } from "datastar-kit"

const saving = local<boolean>("saving")

<button data-attr:disabled={saving}>Save</button>
```

Standalone refs can initialize their own signal value:

```tsx
import { mod } from "datastar-kit"

const savingSignal = <div data-signals:_saving={mod(false, { ifMissing: true })} />
```

Private names are a convention, not a security boundary. The browser still controls browser state.

## Computed signals

`data-computed:<name>` defines a signal Datastar derives from other signals. Refer to it with `computed(...)`:

```tsx
import { computed, js, state } from "datastar-kit"

const cart = state("cart", { price: 10, qty: 2 })
const total = computed<number>("total")

<div data-computed:total={js`${cart.refs.price} * ${cart.refs.qty}`}>
  <output data-text={total} />
</div>
```

A computed ref reads like any signal, but attributes that write to signals reject it. Datastar ignores writes to a computed signal, so `<input data-bind={total} />` would show what the user typed while `$total` kept its computed value. To let users edit the value, bind the signals it is computed from.

## Expressions

For anything beyond a bare signal ref, use `js` so signal refs and JavaScript literals are serialized consistently:

```tsx
import { js, signal } from "datastar-kit"

const count = signal<number>("count")

<button data-attr:disabled={js`${count} >= ${10}`}>+</button>
```

For signal mutation in event handlers, write the assignment as an explicit expression:

```tsx
import { js, signal } from "datastar-kit"

const open = signal<boolean>("open")

<button data-on:click={js`${open} = false`}>Close</button>
```

## Read signal payloads

A Datastar action request carries the page's signals as JSON. Read one state at a time, with a schema for that state's own fields:

```ts
import { read } from "datastar-kit"

const result = await read.validate(request, signup, SignupInput)
if (result.issues) {
  return reply.signals(signup.patch({ errors: { email: result.issues[0]?.message ?? "" } }))
}

result.value.email
```

`read.validate(request, state, schema)` accepts any [Standard Schema](https://standardschema.dev) validator. A request that sent none of the state's signals fails validation. For signals that belong to no state, `read.signals(request)` returns every signal the request sent.

Datastar Kit decodes the transport and verifies that the payload is a JSON object signal tree. Your application still owns schema validation and domain validation. See [Validation and errors](validation-and-errors.md).

`GET` and `DELETE` actions read the `datastar` query parameter. Other methods read the request body as JSON. For ordinary HTML forms, multipart uploads, and non-Datastar APIs, use platform or framework readers instead.

## Signal names

Pass Datastar signal names or refs as attribute values, not raw HTML attribute suffixes:

```tsx
<input data-bind="projectName" />
```

Datastar Kit renders case-preserving forms where needed because HTML attribute names are case-insensitive. Grouped initialization is usually simplest:

```tsx
<div data-signals={{ projectName: "", projectKey: "" }} />
```

If you write raw keyed Datastar attributes by hand, use Datastar's DOM-safe keyed spelling:

```html
<input data-bind:project-name />
```

Both bind the Datastar signal `$projectName`.

Next: [Actions and responses](actions-and-responses.md).
