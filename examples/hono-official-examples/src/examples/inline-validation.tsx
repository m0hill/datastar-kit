import { Hono } from "hono"
import { event, reply, read, state, mod, post } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const schema = z.object({
  email: z
    .email("Enter a valid email address.")
    .refine((email) => email === "test@test.com", "Use test@test.com."),
  firstName: z.string().trim().min(1, "First name is required."),
  lastName: z.string().trim().min(1, "Last name is required.")
})

const validationState = state("validation", {
  email: "",
  firstName: "",
  lastName: "",
  errors: {
    email: "",
    firstName: "",
    lastName: ""
  }
})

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
        data-signals={validationState}
      >
        <label>
          Email Address
          <input
            type="email"
            required
            aria-describedby="email-info"
            data-bind={validationState.refs.email}
            data-on:keydown={mod(post("/examples/inline_validation/validate"), {
              debounce: "500ms"
            })}
          />
        </label>
        <p
          id="email-info"
          class="muted"
        >
          The only valid email address is "test@test.com".
        </p>
        <small
          class="field-error"
          style="display:none"
          data-show={validationState.refs.errors.email}
          data-text={validationState.refs.errors.email}
        ></small>
        <label>
          First Name
          <input
            type="text"
            required
            data-bind={validationState.refs.firstName}
            data-on:keydown={mod(post("/examples/inline_validation/validate"), {
              debounce: "500ms"
            })}
          />
        </label>
        <small
          class="field-error"
          style="display:none"
          data-show={validationState.refs.errors.firstName}
          data-text={validationState.refs.errors.firstName}
        ></small>
        <label>
          Last Name
          <input
            type="text"
            required
            data-bind={validationState.refs.lastName}
            data-on:keydown={mod(post("/examples/inline_validation/validate"), {
              debounce: "500ms"
            })}
          />
        </label>
        <small
          class="field-error"
          style="display:none"
          data-show={validationState.refs.errors.lastName}
          data-text={validationState.refs.errors.lastName}
        ></small>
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
  const result = await read.validate(c.req.raw, validationState, schema)

  if (!result.issues) {
    return reply.signals(validationState.reset(result.value))
  }

  const { fields: fieldErrors } = read.flattenIssues(result.issues)
  return reply.signals(
    validationState.patch({
      errors: {
        email: fieldErrors.email?.[0] ?? "",
        firstName: fieldErrors.firstName?.[0] ?? "",
        lastName: fieldErrors.lastName?.[0] ?? ""
      }
    })
  )
})

example.post("/", async (c) => {
  const result = await read.validate(c.req.raw, validationState, schema)

  if (result.issues) {
    const { fields: fieldErrors } = read.flattenIssues(result.issues)
    return reply.stream([
      event.signals(
        validationState.patch({
          errors: {
            email: fieldErrors.email?.[0] ?? "",
            firstName: fieldErrors.firstName?.[0] ?? "",
            lastName: fieldErrors.lastName?.[0] ?? ""
          }
        })
      ),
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
    event.signals(validationState.reset()),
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
