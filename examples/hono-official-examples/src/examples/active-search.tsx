import { Hono } from "hono"
import { reply, read, state, get, mod } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

const search = state("search", { query: "" })

const people = [
  ["Elda", "Reynolds"],
  ["Trever", "Veum"],
  ["Xavier", "Nolan"],
  ["Celestino", "Schuppe"],
  ["Clementina", "Harvey"],
  ["Jacky", "Schultz"],
  ["Maximus", "Schultz"],
  ["Terrill", "Maggio"],
  ["Wilhelmine", "Kautzer"],
  ["Rosanna", "Nicolas"],
  ["Camila", "Schiller"],
  ["Jazmin", "Wilder"]
] as const

const Results = ({ query }: { query: string }) => {
  const term = query.trim().toLowerCase()
  const filtered = people.filter(([first, last]) => `${first} ${last}`.toLowerCase().includes(term))

  return (
    <tbody id="active-search-results">
      {filtered.length === 0 ? (
        <tr>
          <td
            colspan={2}
            class="muted"
          >
            No people match that search.
          </td>
        </tr>
      ) : (
        filtered.map(([first, last]) => (
          <tr>
            <td>{first}</td>
            <td>{last}</td>
          </tr>
        ))
      )}
    </tbody>
  )
}

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Active Search"
      slug="active_search"
      summary="Filters a server-rendered result set as the user types."
      source="https://data-star.dev/examples/active_search"
    >
      <div
        class="stack"
        data-signals={search}
      >
        <label>
          Search
          <input
            type="text"
            placeholder="Search..."
            data-bind={search.refs.query}
            data-on:input={mod(get("/examples/active_search/search"), { debounce: "200ms" })}
          />
        </label>
        <table>
          <thead>
            <tr>
              <th>First Name</th>
              <th>Last Name</th>
            </tr>
          </thead>
          <Results query="" />
        </table>
      </div>
    </ExampleLayout>,
    {
      title: "Active Search - Datastar Kit",
      head: pageHead()
    }
  )
)

example.get("/search", async (c) => {
  const result = await read.validate(c.req.raw, search, z.object({ query: z.string() }))
  if (result.issues) return new Response("Invalid search", { status: 400 })
  return reply.patch(<Results query={result.value.query} />)
})
