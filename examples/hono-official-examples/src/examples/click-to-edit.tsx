import { Hono } from "hono"
import { event, reply, read, state, get, patch, put, type Signal } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const schema = z.object({
  firstName: z.string().trim().min(1, "First name is required."),
  lastName: z.string().trim().min(1, "Last name is required."),
  email: z.email("Enter a valid email address.")
})

type Contact = z.infer<typeof schema>

const editForm = state("editForm", {
  firstName: "",
  lastName: "",
  email: ""
})
const request = state("_request", { fetching: false })

const originalContact: Contact = {
  firstName: "John",
  lastName: "Doe",
  email: "joe@blow.com"
}

let contact = { ...originalContact }

const ContactView = () => (
  <div id="demo">
    <p>First Name: {contact.firstName}</p>
    <p>Last Name: {contact.lastName}</p>
    <p>Email: {contact.email}</p>
    <div role="group">
      <button
        class="info"
        data-indicator={request.refs.fetching}
        data-attr:disabled={request.refs.fetching}
        data-on:click={get("/examples/click_to_edit/edit")}
      >
        Edit
      </button>
      <button
        class="warning"
        data-indicator={request.refs.fetching}
        data-attr:disabled={request.refs.fetching}
        data-on:click={patch("/examples/click_to_edit/reset")}
      >
        Reset
      </button>
    </div>
  </div>
)

const Field = (props: {
  label: string
  field: Signal<string>
  error: Signal<string>
  type?: "text" | "email"
}) => (
  <label>
    {props.label}
    <input
      type={props.type ?? "text"}
      required
      data-bind={props.field}
      data-attr:disabled={request.refs.fetching}
    />
    <small
      class="field-error"
      style="display: none"
      data-show={props.error}
      data-text={props.error}
    ></small>
  </label>
)

const ContactForm = () => (
  <div id="demo">
    <Field
      label="First Name"
      field={editForm.refs.firstName}
      error={editForm.errors.firstName}
    />
    <Field
      label="Last Name"
      field={editForm.refs.lastName}
      error={editForm.errors.lastName}
    />
    <Field
      label="Email"
      type="email"
      field={editForm.refs.email}
      error={editForm.errors.email}
    />
    <small data-text={editForm.errors._form}></small>
    <div role="group">
      <button
        class="success"
        data-indicator={request.refs.fetching}
        data-attr:disabled={request.refs.fetching}
        data-on:click={put("/examples/click_to_edit")}
      >
        Save
      </button>
      <button
        class="error"
        data-indicator={request.refs.fetching}
        data-attr:disabled={request.refs.fetching}
        data-on:click={get("/examples/click_to_edit/cancel")}
      >
        Cancel
      </button>
    </div>
  </div>
)

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Click To Edit"
      slug="click_to_edit"
      summary="Swaps a read-only record for an edit form and saves the signal payload server-side."
      source="https://data-star.dev/examples/click_to_edit"
    >
      <div data-signals={[editForm, request]}>
        <ContactView />
      </div>
    </ExampleLayout>,
    {
      title: "Click To Edit - Datastar Kit",
      head: pageHead()
    }
  )
)

example.get("/edit", () =>
  reply.stream([event.signals(editForm.reset(contact)), event.patch(<ContactForm />)])
)

example.get("/cancel", () =>
  reply.stream([event.signals(editForm.reset()), event.patch(<ContactView />)])
)

example.patch("/reset", () => {
  contact = { ...originalContact }
  return reply.patch(<ContactView />)
})

example.put("/", async (c) => {
  const result = await read.validate(c.req.raw, editForm, schema)
  if (result.issues) return reply.signals(editForm.invalid(result.issues))

  contact = result.value
  return reply.stream([event.signals(editForm.reset()), event.patch(<ContactView />)])
})
