import { Hono } from "hono"
import { client, reply, put, state } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const initialRows = [
  { name: "Joe Smith", email: "joe@smith.org" },
  { name: "Angie MacDowell", email: "angie@macdowell.org" },
  { name: "Fuqua Tarkenton", email: "fuqua@tarkenton.org" },
  { name: "Kim Yee", email: "kim@yee.org" }
]

let rows = initialRows
const request = state("_request", { fetching: false })

const DeleteRowTable = () => (
  <div
    id="demo"
    data-signals={request}
  >
    <table>
      <thead>
        <tr>
          <th>Name</th>
          <th>Email</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td
              colspan={3}
              class="muted"
            >
              No rows remain.
            </td>
          </tr>
        ) : (
          rows.map((row, index) => (
            <tr>
              <td>{row.name}</td>
              <td>{row.email}</td>
              <td>
                <button
                  class="error"
                  data-on:click={client(
                    [],
                    ({ del }, { url }) => {
                      if (confirm("Are you sure?")) void del(url)
                    },
                    { url: `/examples/delete_row/${index}` }
                  )}
                  data-indicator={request.refs.fetching}
                  data-attr:disabled={request.refs.fetching}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))
        )}
      </tbody>
    </table>
    <button
      class="warning"
      data-on:click={put("/examples/delete_row/reset")}
      data-indicator={request.refs.fetching}
    >
      Reset
    </button>
  </div>
)

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Delete Row"
      slug="delete_row"
      summary="Confirms a delete action and patches the remaining table rows from the server."
      source="https://data-star.dev/examples/delete_row"
    >
      <DeleteRowTable />
    </ExampleLayout>,
    {
      title: "Delete Row - Datastar Kit",
      head: pageHead()
    }
  )
)

example.delete("/:index", (c) => {
  const index = Number(c.req.param("index"))
  rows = rows.filter((_, rowIndex) => rowIndex !== index)
  return reply.patch(<DeleteRowTable />)
})

example.put("/reset", () => {
  rows = initialRows
  return reply.patch(<DeleteRowTable />)
})
