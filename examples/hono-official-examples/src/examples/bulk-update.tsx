import { Hono } from "hono"
import { client, event, reply, read, state, put } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const contacts = state<{ selected: boolean[]; _fetching: boolean }, "contacts">("contacts", {
  selected: [],
  _fetching: false
})

type BulkStatus = "Active" | "Inactive"

interface BulkRow {
  name: string
  email: string
  status: BulkStatus
}

let rows: BulkRow[] = [
  { name: "Joe Smith", email: "joe@smith.org", status: "Active" },
  { name: "Angie MacDowell", email: "angie@macdowell.org", status: "Inactive" },
  { name: "Fuqua Tarkenton", email: "fuqua@tarkenton.org", status: "Inactive" },
  { name: "Kim Yee", email: "kim@yee.org", status: "Active" }
]

const BulkTable = ({ highlightedRows }: { highlightedRows?: Set<number> } = {}) => (
  <div
    id="demo"
    class="stack"
    data-signals={contacts}
  >
    <table id="bulk-update">
      <thead>
        <tr>
          <th>
            <input
              type="checkbox"
              aria-label="Select all rows"
              data-on:change={client([contacts], ({ $, el }) => {
                $.contacts.selected = $.contacts.selected.map(() => el.checked)
              })}
              data-effect={client([contacts], ({ $, el }) => {
                el.checked = $.contacts.selected.every(Boolean)
              })}
              data-attr:disabled={contacts.refs._fetching}
            />
          </th>
          <th>Name</th>
          <th>Email</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr id={`contact-${index}`}>
            <td>
              <input
                type="checkbox"
                aria-label={`Select ${row.name}`}
                data-bind={contacts.refs.selected}
                data-attr:disabled={contacts.refs._fetching}
              />
            </td>
            <td>{row.name}</td>
            <td>{row.email}</td>
            <td
              class={
                highlightedRows === undefined
                  ? row.status === "Inactive"
                    ? "inactive"
                    : undefined
                  : highlightedRows.has(index)
                    ? row.status.toLowerCase()
                    : undefined
              }
            >
              {row.status}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    <div role="group">
      <button
        class="success"
        data-indicator={contacts.refs._fetching}
        data-attr:disabled={contacts.refs._fetching}
        data-on:click={put("/examples/bulk_update/activate")}
      >
        Activate
      </button>
      <button
        class="error"
        data-indicator={contacts.refs._fetching}
        data-attr:disabled={contacts.refs._fetching}
        data-on:click={put("/examples/bulk_update/deactivate")}
      >
        Deactivate
      </button>
    </div>
  </div>
)

const updateSelectedRows = async (request: Request, status: BulkStatus): Promise<Response> => {
  const result = await read.validate(
    request,
    contacts,
    z.object({ selected: z.array(z.boolean()) })
  )
  if (result.issues) return new Response("Invalid signals", { status: 400 })
  const { selected } = result.value
  const updated = new Set<number>()

  rows = rows.map((row, index) => {
    if (selected[index] !== true) return row
    updated.add(index)
    return { ...row, status }
  })

  return reply.stream([
    event.signals(contacts.patch({ selected: rows.map(() => false) })),
    event.patch(<BulkTable highlightedRows={updated} />)
  ])
}

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Bulk Update"
      slug="bulk_update"
      summary="Uses checkbox signals to update selected rows on the server."
      source="https://data-star.dev/examples/bulk_update"
    >
      <BulkTable />
    </ExampleLayout>,
    {
      title: "Bulk Update - Datastar Kit",
      head: pageHead()
    }
  )
)

example.put("/activate", (c) => updateSelectedRows(c.req.raw, "Active"))
example.put("/deactivate", (c) => updateSelectedRows(c.req.raw, "Inactive"))
