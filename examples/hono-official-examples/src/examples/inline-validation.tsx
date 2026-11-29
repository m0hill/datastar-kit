import { Hono } from "hono"
import { event, reply, read, state, mod, post, type HtmlChild, type Signal } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const Signup = z.object({
  email: z
    .email("Enter a valid email address.")
    .refine((email) => email === "test@test.com", "Use test@test.com."),
  firstName: z.string().trim().min(1, "First name is required."),
  lastName: z.string().trim().min(1, "Last name is required.")
})

const signup = state("signup", { email: "", firstName: "", lastName: "" })

const Field = ({
  label,
  field,
  error,
  type = "text",
  describedBy,
  children
}: {
  label: string
  field: Signal<string>
  error: Signal<string>
  type?: "text" | "email"
  describedBy?: string
  children?: HtmlChild
}) => (
  <>
    <label>
      {label}
      <input
        type={type}
        required
        aria-describedby={describedBy}
        data-bind={field}
        data-on:keydown={mod(post("/examples/inline_validation/validate"), { debounce: "500ms" })}
      />
    </label>
    {children}
    <small
      class="field-error"
      style="display:none"
      data-show={error}
      data-text={error}
    ></small>
  </>
)

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Inline Validation"
      slug="inline_validation"
      summary="Posts signal state for validation while the form is being edited."
      source="https://data-star.dev/examples/inline_validation"
    >
      <div
        id="inline-validation-demo"
        class="stack"
        data-signals={signup}
      >
        <Field
          label="Email Address"
          type="email"
          field={signup.refs.email}
          error={signup.errors.email}
          describedBy="email-info"
        >
          <p
            id="email-info"
            class="muted"
          >
            The only valid email address is "test@test.com".
          </p>
        </Field>
        <Field
          label="First Name"
          field={signup.refs.firstName}
          error={signup.errors.firstName}
        />
        <Field
          label="Last Name"
          field={signup.refs.lastName}
          error={signup.errors.lastName}
        />
        <small data-text={signup.errors._form}></small>
        <button
          class="success"
          data-on:click={post("/examples/inline_validation")}
        >
          Sign Up
        </button>
        <output id="inline-validation-result"></output>
      </div>
    </ExampleLayout>,
    {
      title: "Inline Validation - Datastar Kit",
      head: pageHead()
    }
  )
)

example.post("/validate", async (c) => {
  const result = await read.validate(c.req.raw, signup, Signup)
  return reply.signals(signup.invalid(result.issues ?? []))
})

example.post("/", async (c) => {
  const result = await read.validate(c.req.raw, signup, Signup)

  if (result.issues) {
    return reply.stream([
      event.signals(signup.invalid(result.issues)),
      event.patch(
        <output
          id="inline-validation-result"
          class="field-error"
        >
          Please fix the form.
        </output>
      )
    ])
  }

  return reply.stream([
    event.signals(signup.reset()),
    event.patch(
      <output
        id="inline-validation-result"
        class="success-text"
      >
        Signed up successfully.
      </output>
    )
  ])
})
