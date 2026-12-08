import { Hono } from "hono"
import { reply, get, post } from "datastar-kit"
import { ExampleLayout, pageHead } from "../layout.js"

const FormResult = ({ method, values }: { method: string; values: string[] }) => (
  <output
    id="form-data-result"
    class="event-output"
  >
    {values.length === 0 ? `${method}: no values submitted` : `${method}: ${values.join(", ")}`}
  </output>
)

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="Form Data"
      slug="form_data"
      summary="Submits ordinary form encoding through Datastar fetch actions."
      source="https://data-star.dev/examples/form_data"
    >
      <div class="stack">
        <form
          id="myform"
          class="checks"
        >
          {["foo", "bar", "baz"].map((value) => (
            <label>
              <input
                type="checkbox"
                name="checkboxes"
                value={value}
              />{" "}
              {value}
            </label>
          ))}
          <div role="group">
            <button
              type="button"
              data-on:click={get("/examples/form_data/data", { contentType: "form" })}
            >
              Submit GET request
            </button>
            <button
              type="button"
              data-on:click={post("/examples/form_data/data", { contentType: "form" })}
            >
              Submit POST request
            </button>
          </div>
        </form>
        <button
          type="button"
          data-on:click={get("/examples/form_data/data", {
            contentType: "form",
            selector: "#myform"
          })}
        >
          Submit GET request from outside the form
        </button>
        <FormResult
          method="Ready"
          values={[]}
        />
      </div>
    </ExampleLayout>,
    {
      title: "Form Data - Datastar Kit",
      head: pageHead()
    }
  )
)

// `contentType: "form"` sends the closest form (or `selector`) as ordinary form encoding:
// in the query string for GET, in the body for POST.
example.get("/data", (c) =>
  reply.patch(
    <FormResult
      method="GET"
      values={c.req.queries("checkboxes") ?? []}
    />
  )
)

example.post("/data", async (c) => {
  const form = await c.req.raw.formData()
  return reply.patch(
    <FormResult
      method="POST"
      values={form.getAll("checkboxes").map(String)}
    />
  )
})
