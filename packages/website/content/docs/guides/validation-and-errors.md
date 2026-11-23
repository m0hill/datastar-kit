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
  email: "",
  errors: {
    name: "",
    email: ""
  }
})

async function submitContact(request: Request): Promise<Response> {
  const result = await read.validate(request, contact, ContactInput)

  if (result.issues) {
    const { fields } = read.flattenIssues(result.issues)
    return reply.signals(
      contact.patch({ errors: { name: fields.name?.[0] ?? "", email: fields.email?.[0] ?? "" } })
    )
  }

  await contacts.create(result.value)
  return reply.done()
}
```

The schema describes the state's own fields, so `ContactInput` and `contact` share field names, and issue paths are relative to the state: an issue on `email` belongs to `contact.refs.errors.email`.

`result.value` has the schema's output type. Validation failures are returned as `issues` instead of thrown, because they are expected input that usually becomes a UI patch.

`read.flattenIssues(issues)` groups those issues by field, in the same shape as Zod's `flattenError`:

```ts
{
  form: ["Passwords must match"], // issues on the whole input, with no path
  fields: { email: ["Enter a valid email"], "address.city": ["Enter a city"] }
}
```

Nested fields use dot paths, and array items use their index, such as `"tags.1"`. Which messages go into which signals is up to you. Send `""` for every valid field, because Datastar merges signal patches, so a field you leave out keeps its old error.

`read.validate(request, state, schema)` still throws when the Datastar payload is malformed or not a JSON object signal tree. Schema validation handles valid JSON with the wrong shape or unacceptable values.

## Show field errors

Bind fields to signal refs and render validation text from the same state helper:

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
      data-text={contact.refs.errors.name}
      data-show={contact.refs.errors.name}
    />

    <label>
      Email
      <input
        name="email"
        data-bind={contact.refs.email}
      />
    </label>
    <small
      data-text={contact.refs.errors.email}
      data-show={contact.refs.errors.email}
    />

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
