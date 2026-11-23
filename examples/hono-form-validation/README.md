# Hono form validation example

Minimal Hono + TSX example showing Datastar signal binding with server-side validation.

- A named `state(...)` keeps the form's fields, typed refs, reset payloads, and validation patches in one place.
- `data-bind` keeps form fields in the `signup.name` and `signup.email` signals.
- `@post('/signup')` sends the signals to the backend.
- `read.validate(request, state, schema)` decodes the form's signals and validates them with Zod.
- The response patches field errors back as signals, or clears the form on success.

## Run

From the repository root:

```sh
pnpm run dev:hono-form-validation
```

Open <http://localhost:3000>.
