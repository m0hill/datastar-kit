// A notes app in one file, showing the whole API: named states, browser-only state, typed browser
// code with client(), element refs, validation, and a live stream that updates every tab.
import { serve } from "@hono/node-server"
import { Hono } from "hono"
import { z } from "zod"
import { client, event, get, mod, post, read, ref, reply, state, type Signal } from "datastar-kit"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

// The server owns the data.
interface Note {
  id: number
  title: string
}
let notes: Note[] = [{ id: 1, title: "Try datastar-kit" }]
let nextId = 2

// A state is a named group of signals: $note.title, $search.query. Every request sends every
// signal on the page, and a route reads the states it needs.
const note = state("note", { title: "" })
const search = state("search", { query: "" })

// A name starting with _ stays in the browser: the server can set it, but never receives it, and
// it has no validation messages.
const ui = state("_ui", { help: false })

// A ref names an element, so browser code can reach it.
const searchBox = ref("searchBox", "input")

const NoteSchema = z.object({ title: z.string().trim().min(1, "Write something first.") })
const SearchSchema = z.object({ query: z.string() })

const matching = (query: string) =>
  notes.filter((item) => item.title.toLowerCase().includes(query.toLowerCase()))

// A live stream tells every open tab when the notes change.
const changes = new EventTarget()
async function* subscribe(signal: AbortSignal) {
  while (!signal.aborted) {
    await new Promise((resolve) => {
      changes.addEventListener("change", resolve, { once: true })
      signal.addEventListener("abort", resolve, { once: true })
    })
    yield
  }
}

const Field = (props: { label: string; value: Signal<string>; error: Signal<string> }) => (
  <label>
    {props.label}
    <input data-bind={props.value} />
    <small data-text={props.error}></small>
  </label>
)

// Browser code is a TypeScript function. It runs in the browser, so server values come in through
// the args object, and the attribute types `evt` and `el`.
const NoteList = (props: { items: Note[] }) => (
  <ul id="notes">
    {props.items.map((item) => (
      <li id={`note-${item.id}`}>
        {item.title}{" "}
        <button
          type="button"
          data-on:click={client(
            ({ del }, { url }) => {
              if (confirm("Delete this note?")) void del(url)
            },
            { url: `/notes/${item.id}` }
          )}
        >
          Delete
        </button>
      </li>
    ))}
  </ul>
)

const Total = () => <p id="total">{notes.length} notes in total</p>

const Page = () => (
  <main
    data-signals={[note, search, ui]}
    data-init={get("/live")}
    data-on:keydown={mod(
      client([searchBox], ({ evt, $ }) => {
        if (evt.key === "/" && document.activeElement !== $.searchBox) {
          evt.preventDefault()
          $.searchBox.focus()
        }
      }),
      { window: true }
    )}
  >
    <h1>Notes</h1>
    <Total />
    <form data-on:submit={mod(post("/notes"), { prevent: true })}>
      <Field
        label="New note"
        value={note.refs.title}
        error={note.errors.title}
      />
      {/* Messages about no one field land here, so every form shows it. */}
      <small data-text={note.errors._form}></small>
      <button type="submit">Add</button>
    </form>
    <input
      placeholder="Search (press /)"
      data-ref={searchBox}
      data-bind={search.refs.query}
      data-on:input={mod(get("/notes"), { debounce: "200ms" })}
    />
    <NoteList items={notes} />
    {/* Setting or flipping one signal needs no function. */}
    <button
      type="button"
      data-on:click={ui.refs.help.toggle()}
    >
      Help
    </button>
    <p data-show={ui.refs.help}>Press / to search. Help never leaves the browser.</p>
  </main>
)

const app = new Hono()

app.get("/", () =>
  reply.page(<Page />, {
    title: "datastar-kit tour",
    head: (
      <script
        type="module"
        src={DATASTAR_RUNTIME}
      />
    )
  })
)

// The page's long-lived stream: renders now, and again after every change, in every tab.
app.get("/live", () => reply.live(subscribe, () => [event.patch(<Total />)]))

app.get("/notes", async (c) => {
  const result = await read.validate(c.req.raw, search, SearchSchema)
  if (result.issues) return c.body(null, 400)
  return reply.patch(<NoteList items={matching(result.value.query)} />)
})

app.post("/notes", async (c) => {
  // One request, two states: the new note, and the search that decides what the list shows.
  const added = await read.validate(c.req.raw, note, NoteSchema)
  if (added.issues) return reply.signals(note.invalid(added.issues))
  const searched = await read.validate(c.req.raw, search, SearchSchema)
  if (searched.issues) return c.body(null, 400)

  notes.push({ id: nextId, title: added.value.title })
  nextId += 1
  changes.dispatchEvent(new Event("change"))
  return reply.stream([
    event.signals(note.reset()),
    event.patch(<NoteList items={matching(searched.value.query)} />)
  ])
})

app.delete("/notes/:id{[0-9]+}", (c) => {
  const id = Number(c.req.param("id"))
  notes = notes.filter((item) => item.id !== id)
  changes.dispatchEvent(new Event("change"))
  return reply.remove(`#note-${id}`)
})

serve({ fetch: app.fetch, port: 3000 }, () => {
  console.log("datastar-kit tour on http://localhost:3000")
})
