import { Hono } from "hono"
import { z } from "zod"
import { event, read, reply, state, del, get, mod, patch, post } from "datastar-kit"
import type { Todo } from "./realtime/hub.js"

export { TodoRoom } from "./realtime/hub.js"

const app = new Hono<{ Bindings: CloudflareBindings }>()
const TODO_ROOM = "todos"

const NewTodo = z.object({
  title: z.string().trim().min(1, "Enter a todo title.")
})

const newTodo = state("newTodo", { title: "" })

const TodoForm = () => (
  <form
    class="panel"
    data-on:submit={mod(post("/todos"), { prevent: true })}
  >
    <label for="todo-title">New todo</label>
    <div class="new-todo-row">
      <input
        id="todo-title"
        type="text"
        placeholder="Ship the Datastar example"
        data-bind={newTodo.refs.title}
      />
      <button type="submit">Add</button>
    </div>
    <p
      class="error"
      data-show={newTodo.errors.title}
      data-text={newTodo.errors.title}
    ></p>
    <p
      class="error"
      data-show={newTodo.errors._form}
      data-text={newTodo.errors._form}
    ></p>
  </form>
)

const TodoList = ({ todos }: { readonly todos: readonly Todo[] }) => (
  <section
    id="todos"
    class="panel"
  >
    <h2>{todos.length === 1 ? "1 todo" : `${todos.length} todos`}</h2>
    {todos.length === 0 ? (
      <p class="muted">No todos yet. Add one above and every open tab will update.</p>
    ) : (
      <ul>
        {todos.map((todo) => (
          <li class={todo.completed ? "done" : undefined}>
            <input
              type="checkbox"
              checked={todo.completed}
              data-on:change={patch(`/todos/${todo.id}/toggle`)}
            />
            <span class="todo-title">{todo.title}</span>
            <button
              type="button"
              class="secondary"
              data-on:click={del(`/todos/${todo.id}`)}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    )}
  </section>
)

const TodosPage = ({ todos }: { readonly todos: readonly Todo[] }) => (
  <main
    data-signals={newTodo}
    data-init={get("/live")}
  >
    <header>
      <h1>Worker DO Hono live todos</h1>
      <p class="muted">
        A named Durable Object stores todos in SQLite and fans out Datastar SSE patches to open
        tabs.
      </p>
    </header>
    <TodoForm />
    <TodoList todos={todos} />
  </main>
)

const todoRoom = (env: CloudflareBindings) => env.TODO_ROOMS.getByName(TODO_ROOM)

// Relays the room's changes until the browser disconnects. The room's first byte means "now
// listening", so reply.live renders once more after it, and a write made while the stream was
// connecting still shows.
async function* roomChanges(env: CloudflareBindings, signal: AbortSignal) {
  const reader = (await todoRoom(env).changes()).getReader()
  const stop = () => void reader.cancel()
  signal.addEventListener("abort", stop, { once: true })
  try {
    for (;;) {
      // oxlint-disable-next-line no-await-in-loop
      const { done } = await reader.read()
      if (done) return
      yield
    }
  } finally {
    signal.removeEventListener("abort", stop)
    stop()
  }
}

app.get("/", async (c) => {
  const todos = await todoRoom(c.env).getTodos()

  return reply.page(<TodosPage todos={todos} />, {
    title: "Worker DO Hono live todos",
    head: [
      <meta
        name="viewport"
        content="width=device-width, initial-scale=1"
      />,
      <link
        href="/styles.css"
        rel="stylesheet"
      />,
      <script
        type="module"
        src="https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"
      />
    ]
  })
})

app.get("/live", (c) =>
  reply.live(
    (signal) => roomChanges(c.env, signal),
    async () => [event.patch(<TodoList todos={await todoRoom(c.env).getTodos()} />)],
    { heartbeat: { intervalMs: 15_000, comment: "live-room" } }
  )
)

app.post("/todos", async (c) => {
  const result = await read.validate(c.req.raw, newTodo, NewTodo)
  if (result.issues) return reply.signals(newTodo.invalid(result.issues))

  await todoRoom(c.env).createTodo(result.value.title)
  return reply.signals(newTodo.reset())
})

app.patch("/todos/:id/toggle", async (c) => {
  await todoRoom(c.env).toggleTodo(c.req.param("id"))
  return reply.done()
})

app.delete("/todos/:id", async (c) => {
  await todoRoom(c.env).deleteTodo(c.req.param("id"))
  return reply.done()
})

app.notFound((c) => c.text("Not Found", 404))

export default app
