import { Hono } from "hono"
import { event, reply, read, state, get, patch, put } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const Contact = z.object({
  name: z.string().trim().min(1, "Name is required."),
  email: z.email("Enter a valid email address.")
})

type Contact = z.infer<typeof Contact>

const contact = state("contact", { name: "", email: "" })
const request = state("_request", { fetching: false })
const fetching = request.refs.fetching

const initialRows: Contact[] = [
  { name: "Joe Smith", email: "joe@smith.org" },
  { name: "Angie MacDowell", email: "angie@macdowell.org" },
  { name: "Fuqua Tarkenton", email: "fuqua@tarkenton.org" },
  { name: "Kim Yee", email: "kim@yee.org" }
]

let rows = [...initialRows]

const DisplayRow = ({
  row,
  index,
  disabled
}: {
  row: Contact
  index: number
  disabled: boolean
}) => (
  <tr>
    <td>{row.name}</td>
    <td>{row.email}</td>
    <td>
      {disabled ? (
        <button
          class="small info"
          data-attr:disabled={true}
        >
          Edit
        </button>
      ) : (
        <button
          class="small info"
          data-on:click={get(`/examples/edit_row/${index}`)}
          data-indicator={fetching}
          data-attr:disabled={fetching}
        >
          Edit
        </button>
      )}
    </td>
  </tr>
)

const EditingRow = ({ index }: { index: number }) => (
  <tr>
    <td>
      <input
        type="text"
        required
        data-bind={contact.refs.name}
        data-attr:disabled={fetching}
      />
      <small
        class="field-error"
        style="display: none"
        data-show={contact.errors.name}
        data-text={contact.errors.name}
      ></small>
    </td>
    <td>
      <input
        type="email"
        required
        data-bind={contact.refs.email}
        data-attr:disabled={fetching}
      />
      <small
        class="field-error"
        style="display: none"
        data-show={contact.errors.email}
        data-text={contact.errors.email}
      ></small>
      <small
        class="field-error"
        style="display: none"
        data-show={contact.errors._form}
        data-text={contact.errors._form}
      ></small>
    </td>
    <td>
      <button
        class="small error"
        data-on:click={get("/examples/edit_row/cancel")}
        data-indicator={fetching}
        data-attr:disabled={fetching}
      >
        Cancel
      </button>{" "}
      <button
        class="small success"
        data-on:click={patch(`/examples/edit_row/${index}`)}
        data-indicator={fetching}
        data-attr:disabled={fetching}
      >
        Save
      </button>
    </td>
  </tr>
)

const EditRowTable = ({ editingIndex }: { editingIndex?: number }) => (
  <div id="demo">
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Email</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) =>
          editingIndex === index ? (
            <EditingRow index={index} />
          ) : (
            <DisplayRow
              row={row}
              index={index}
              disabled={editingIndex !== undefined}
            />
          )
        )}
      </tbody>
    </table>
    <div>
      <button
        class="warning"
        data-on:click={put("/examples/edit_row/reset")}
        data-indicator={fetching}
        data-attr:disabled={fetching}
      >
        Reset
      </button>
    </div>
  </div>
)

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Edit Row"
      slug="edit_row"
      summary="Replaces a single table row with an inline edit row and patches the saved result."
      source="https://data-star.dev/examples/edit_row"
    >
      <div data-signals={[contact, request]}>
        <EditRowTable />
      </div>
    </ExampleLayout>,
    {
      title: "Edit Row - Datastar Kit",
      head: pageHead()
    }
  )
)

example.get("/cancel", () =>
  reply.stream([event.signals(contact.reset()), event.patch(<EditRowTable />)])
)

example.get("/:index", (c) => {
  const index = Number(c.req.param("index"))
  const row = rows[index]
  if (row === undefined) return c.notFound()

  return reply.stream([
    event.signals(contact.reset(row)),
    event.patch(<EditRowTable editingIndex={index} />)
  ])
})

example.put("/reset", () => {
  rows = [...initialRows]
  return reply.stream([event.signals(contact.reset()), event.patch(<EditRowTable />)])
})

example.patch("/:index", async (c) => {
  const index = Number(c.req.param("index"))
  if (rows[index] === undefined) return c.notFound()

  const result = await read.validate(c.req.raw, contact, Contact)
  if (result.issues) return reply.signals(contact.invalid(result.issues))

  rows[index] = result.value
  return reply.stream([event.signals(contact.reset()), event.patch(<EditRowTable />)])
})
