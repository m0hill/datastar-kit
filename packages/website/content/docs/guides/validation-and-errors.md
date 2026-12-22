# Validation

Datastar Kit decodes Datastar signal transport. Your app owns the schema that validates the decoded data.

Datastar Kit depends on no validator. Schemas, transforms, and domain rules stay in application code, where they belong.

## Decode, then validate

Use `read.validate(request, state, schema)` at the Datastar boundary. It decodes the Datastar signals, takes the ones that belong to that state, and validates them with any [Standard Schema](https://standardschema.dev) validator, such as Zod, Valibot, or ArkType:

```tsx
import { z } from "zod"
import { read, reply, state } from "datastar-kit"

const ContactInput = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  email: z.string().trim().email("Enter a valid email")
})

const contact = state("contact", {
  name: "",
  email: ""
})

async function submitContact(request: Request): Promise<Response> {
  const result = await read.validate(request, contact, ContactInput)

  if (result.issues) {
    return reply.signals(contact.invalid(result.issues))
  }

  await contacts.create(result.value)
  return reply.done()
}
```

The schema describes the state's own fields, so `ContactInput` and `contact` share field names, and issue paths are relative to the state: an issue on `email` shows in `contact.errors.email`.

TypeScript checks the schema's **input** against the state. For a checkout with `address.city`, a schema that reads `address.ctiy` reports that path in `fieldsNotSent`. A text signal cannot satisfy `z.number()` directly. Use a numeric signal, or validate the text and transform it. The schema can read a subset of the fields and narrow a string to an enum. Validators with unknown input still check the value at runtime.

By default, Datastar leaves out object paths such as `address._expanded`. Arrays travel as whole values, so `items[0]._label` **is sent**. The same checks apply to the encoded input of Effect's `read.decode`.

`result.value` has the schema's output type. Validation failures are returned as `issues` instead of thrown, because they are expected input that usually becomes a UI patch.

`read.validate(request, state, schema)` still throws when the Datastar payload is malformed or not a JSON object signal tree. Schema validation handles valid JSON with the wrong shape or unacceptable values.

## Validation messages

Every state the server reads already holds its validation messages, so you never declare an errors field. A browser-only state, whose name starts with `_`, has none. `contact.errors.name` and `contact.errors.email` are refs to the message for each field the browser sends (fields not starting with `_`), and `contact.errors._form` holds messages about the whole state. Each is `""` when there is no message, and `data-signals={contact}` puts them on the page empty. Declaring a field named `_errors` throws. The messages live under `_errors`, so the browser never sends them back.

`contact.invalid(issues)` returns a signal patch that shows those issues and clears every other message, so a message from an earlier attempt cannot linger:

- Each field shows its first message.
- An issue on a nested field, such as `address.city`, shows on its top-level field, `errors.address`.
- An issue with no path, or with a path that is not a field of the state, shows on `errors._form`. Render it in every form, with `<small data-text={contact.errors._form} />`: a message that lands there shows nowhere else. `reply.page` throws when a page shows a field message of a state without it.

Pass your own issues for failures no schema reports, such as an email that is already registered:

```ts
return reply.signals(
  contact.invalid([{ message: "That email is already registered", path: ["email"] }])
)
return reply.signals(contact.invalid([{ message: "Something went wrong, try again" }])) // errors._form
```

`contact.invalid([])` clears every message, and `contact.reset()` clears them along with the fields.

With `@datastar-kit/effect`, `read.issues(error)` turns a `Schema.SchemaError` into issues: `reply.signals(contact.invalid(read.issues(error)))`.

## Every message and nested paths

When one message per top-level field is not enough, such as showing every message for a field or one message per array item, `read.flattenIssues(issues)` groups the issues by full path, in the same shape as Zod's `flattenError`:

```ts
{
  form: ["Passwords must match"], // issues on the whole input, with no path
  fields: { email: ["Enter a valid email"], "address.city": ["Enter a city"] }
}
```

Nested fields use dot paths, and array items use their index, such as `"tags.1"`. Which messages go into which signals is then up to you. Send `""` for every valid field, because Datastar merges signal patches, so a field you leave out keeps its old error.

## Show field errors

Bind fields to signal refs and render validation messages from the same state helper:

```tsx
import { mod, post } from "datastar-kit"

const ContactForm = () => (
  <form
    data-signals={contact}
    data-on:submit={mod(post("/contact"), { prevent: true })}
  >
    <label>
      Name
      <input
        name="name"
        data-bind={contact.refs.name}
      />
    </label>
    <small
      data-text={contact.errors.name}
      data-show={contact.errors.name}
    />

    <label>
      Email
      <input
        name="email"
        data-bind={contact.refs.email}
      />
    </label>
    <small
      data-text={contact.errors.email}
      data-show={contact.errors.email}
    />

    <small data-text={contact.errors._form} />

    <button type="submit">Send</button>
  </form>
)
```

Recoverable validation errors should usually return successful Datastar responses so the browser applies the UI update. Do not rely on non-`200` response bodies to patch the page.

## Combine signal and element feedback

Use `reply.stream(...)` when one response should update signal state and patch HTML:

```tsx
import { event, reply } from "datastar-kit"

return reply.stream([
  event.signals(contact.reset()),
  event.patch(<p id="contact-result">Thanks, we will reply soon.</p>)
])
```

## Error categories

| Category         | Typical handling                                                          |
| ---------------- | ------------------------------------------------------------------------- |
| Validation error | Return `200` with signal or element patches near the relevant fields.     |
| Domain error     | Return a predictable UI patch when the current action can recover.        |
| Decode error     | Return `400`, or convert to a UI patch when that is better for the flow.  |
| Security error   | Return normal HTTP auth/permission responses and avoid revealing details. |
| Fatal error      | Log or trace it in app middleware and return a generic safe response.     |

Keep expected validation and domain failures close to the handler so it is obvious which UI patch they produce. Use app-level middleware for generic decode, security, and fatal failures.

Next: [Realtime](realtime.md).
