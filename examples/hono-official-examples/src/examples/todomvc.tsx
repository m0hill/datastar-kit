import { Hono } from "hono"
import { client, event, reply, read, state, del, get, mod, post, put } from "datastar-kit"
import { z } from "zod"
import { ExampleLayout, pageHead } from "../layout.js"

// The text being typed, for a new todo or the one being edited.
const draft = state("draft", { text: "" })
const Draft = z.object({ text: z.string() })

interface Todo {
  text: string
  completed: boolean
}

const initialTodos: Todo[] = [
  { text: "Learn any backend language", completed: true },
  { text: "Learn Datastar", completed: false },
  { text: "???", completed: false },
  { text: "Profit", completed: false }
]

// Which todos the list shows.
const filters = ["all", "pending", "completed"] as const
type Filter = (typeof filters)[number]

let filter: Filter = "all"
let editingIndex: number | undefined
let todos: Todo[] = structuredClone(initialTodos)

const visibleTodos = () =>
  todos
    .map((todo, index) => ({ todo, index }))
    .filter(({ todo }) => {
      if (filter === "pending") return !todo.completed
      if (filter === "completed") return todo.completed
      return true
    })

const TodoItem = ({ todo, index }: { todo: Todo; index: number }) => {
  if (editingIndex === index) {
    return (
      <li>
        <input
          id="edit-todo"
          type="text"
          data-bind={draft.refs.text}
          data-init={client(({ el }) => el.focus())}
          data-on:blur={put("/examples/todomvc/cancel")}
          data-on:keydown={client(
            [draft],
            ({ $, el, evt, patch }, { url }) => {
              if (evt.key === "Escape") {
                el.blur()
              } else if (evt.key === "Enter" && $.draft.text.trim()) {
                void patch(url)
              }
            },
            { url: `/examples/todomvc/${index}` }
          )}
        />
      </li>
    )
  }

  return (
    <li
      class={todo.completed ? "completed" : undefined}
      role="button"
      tabindex="0"
      data-on:dblclick={client(
        ({ el, evt, get }, { url }) => {
          if (evt.target === el) void get(url)
        },
        { url: `/examples/todomvc/${index}` }
      )}
    >
      <input
        id={`todo-checkbox-${index}`}
        type="checkbox"
        data-init={client(
          ({ el }, { checked }) => {
            el.checked = checked
          },
          { checked: todo.completed }
        )}
        data-on:click={mod(post(`/examples/todomvc/${index}/toggle`), { prevent: true })}
      />
      <label for={`todo-checkbox-${index}`}>
        <span>{todo.text}</span>
      </label>
      <button
        class="error small"
        data-on:click={del(`/examples/todomvc/${index}`)}
      >
        ×
      </button>
    </li>
  )
}

const FilterButton = ({ value, label }: { value: Filter; label: string }) => (
  <button
    class={filter === value ? "small info" : "small"}
    data-on:click={put(`/examples/todomvc/filter/${value}`)}
  >
    {label}
  </button>
)

const TodoMvc = () => {
  const pending = todos.filter((todo) => !todo.completed).length
  const completed = todos.length - pending
  const allCompleted = todos.length > 0 && pending === 0

  return (
    <section
      id="todomvc"
      class="todo-shell"
      data-signals={draft}
      data-init={get("/examples/todomvc/updates")}
    >
      <header
        id="todo-header"
        class="todo-header"
      >
        <input
          type="checkbox"
          aria-label="Toggle all todos"
          data-init={client(
            ({ el }, { checked }) => {
              el.checked = checked
            },
            { checked: allCompleted }
          )}
          data-on:click={mod(post("/examples/todomvc/-1/toggle"), { prevent: true })}
        />
        {editingIndex === undefined ? (
          <input
            id="new-todo"
            type="text"
            placeholder="What needs to be done?"
            data-bind={draft.refs.text}
            data-on:keydown={client([draft], ({ $, evt, patch }) => {
              if (evt.key === "Enter" && $.draft.text.trim()) void patch("/examples/todomvc/-1")
            })}
          />
        ) : (
          <input
            id="new-todo"
            type="text"
            placeholder="What needs to be done?"
          />
        )}
      </header>
      <ul
        id="todo-list"
        class="todo-list"
      >
        {visibleTodos().map(({ todo, index }) => (
          <TodoItem
            todo={todo}
            index={index}
          />
        ))}
      </ul>
      <div
        id="todo-actions"
        class="todo-actions"
      >
        <span>
          <strong>{pending}</strong> items pending
        </span>
        <FilterButton
          value="all"
          label="All"
        />
        <FilterButton
          value="pending"
          label="Pending"
        />
        <FilterButton
          value="completed"
          label="Completed"
        />
        <button
          class="error small"
          disabled={completed === 0}
          data-on:click={del("/examples/todomvc/-1")}
        >
          Delete
        </button>
        <button
          class="warning small"
          data-on:click={put("/examples/todomvc/reset")}
        >
          Reset
        </button>
      </div>
    </section>
  )
}

export const example = new Hono()

example.get("/", () =>
  reply.page(
    <ExampleLayout
      title="TodoMVC"
      slug="todomvc"
      summary="Implements the classic TodoMVC interactions with server-owned state and Datastar patches."
      source="https://data-star.dev/examples/todomvc"
    >
      <TodoMvc />
    </ExampleLayout>,
    {
      title: "TodoMVC - Datastar Kit",
      head: pageHead()
    }
  )
)

example.get("/updates", () => reply.patch(<TodoMvc />))

example.patch("/-1", async (c) => {
  const result = await read.validate(c.req.raw, draft, Draft)
  if (result.issues) return new Response(null, { status: 400 })
  const text = result.value.text.trim()
  if (text.length > 0) {
    todos = [...todos, { text, completed: false }]
  }
  editingIndex = undefined
  return reply.stream([event.signals(draft.reset()), event.patch(<TodoMvc />)])
})

example.post("/-1/toggle", () => {
  const shouldComplete = todos.some((todo) => !todo.completed)
  for (const todo of todos) {
    todo.completed = shouldComplete
  }
  editingIndex = undefined
  return reply.patch(<TodoMvc />)
})

example.post("/:id/toggle", (c) => {
  const index = Number(c.req.param("id"))
  const todo = todos[index]
  if (todo !== undefined) {
    todo.completed = !todo.completed
  }
  editingIndex = undefined
  return reply.patch(<TodoMvc />)
})

example.get("/:id", (c) => {
  const index = Number(c.req.param("id"))
  const todo = todos[index]
  if (todo !== undefined) {
    editingIndex = index
    return reply.stream([event.signals(draft.reset({ text: todo.text })), event.patch(<TodoMvc />)])
  }
  return reply.patch(<TodoMvc />)
})

example.patch("/:id", async (c) => {
  const index = Number(c.req.param("id"))
  const result = await read.validate(c.req.raw, draft, Draft)
  if (result.issues) return new Response(null, { status: 400 })
  const text = result.value.text.trim()
  const todo = todos[index]
  if (text.length > 0 && todo !== undefined) {
    todo.text = text
  }
  editingIndex = undefined
  return reply.stream([event.signals(draft.reset()), event.patch(<TodoMvc />)])
})

example.put("/cancel", () => {
  editingIndex = undefined
  return reply.stream([event.signals(draft.reset()), event.patch(<TodoMvc />)])
})

example.put("/filter/:filter", (c) => {
  const requested = filters.find((name) => name === c.req.param("filter"))
  if (requested === undefined) return c.notFound()
  filter = requested
  editingIndex = undefined
  return reply.patch(<TodoMvc />)
})

example.delete("/-1", () => {
  todos = todos.filter((todo) => !todo.completed)
  editingIndex = undefined
  return reply.patch(<TodoMvc />)
})

example.delete("/:id", (c) => {
  const index = Number(c.req.param("id"))
  todos = todos.filter((_, todoIndex) => todoIndex !== index)
  editingIndex = undefined
  return reply.patch(<TodoMvc />)
})

example.put("/reset", () => {
  todos = structuredClone(initialTodos)
  filter = "all"
  editingIndex = undefined
  return reply.stream([event.signals(draft.reset()), event.patch(<TodoMvc />)])
})
