import { Hono } from "hono"
import { z } from "zod"
import { event, mod, post, read, reply, state } from "datastar-kit"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

interface Todo {
  id: number
  title: string
  completed: boolean
}

const todosPath = "/todos"
const togglePath = <Id extends number | ":id">(id: Id) => `${todosPath}/${id}/toggle` as const
const deletePath = <Id extends number | ":id">(id: Id) => `${todosPath}/${id}/delete` as const

const todos: Todo[] = []
let nextId = 1

const newTodo = state("newTodo", { title: "" })

const NewTodo = z.object({
  title: z.string().trim().min(1, "Enter a todo title.")
})

const TodoList = (props: { todos: Todo[] }) => {
  const remaining = props.todos.filter((todo) => !todo.completed).length

  return (
    <section
      id="todos"
      aria-label="Todos"
    >
      <h2>Todos</h2>
      {props.todos.length === 0 ? (
        <p id="empty-state">No todos yet.</p>
      ) : (
        <ul>
          {props.todos.map((todo) => (
            <li
              id={`todo-${todo.id}`}
              data-completed={todo.completed}
            >
              <span>{todo.completed ? <s>{todo.title}</s> : todo.title}</span>{" "}
              <button
                type="button"
                aria-pressed={todo.completed}
                data-on:click={post(togglePath(todo.id))}
              >
                {todo.completed ? "Reopen" : "Complete"}
              </button>{" "}
              <button
                type="button"
                data-on:click={post(deletePath(todo.id))}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
      <p id="todo-count">
        {remaining} of {props.todos.length} remaining
      </p>
    </section>
  )
}

const TodoPage = (props: { todos: Todo[] }) => (
  <main>
    <h1>Hono todos</h1>
    <form
      id="todo-form"
      data-signals={newTodo}
      data-on:submit={mod(post(todosPath), { prevent: true })}
    >
      <label>
        New todo
        <input
          name="title"
          autocomplete="off"
          data-bind={newTodo.refs.title}
        />
      </label>
      <button type="submit">Add todo</button>
      <small
        id="title-error"
        style="display: none; color: crimson"
        data-show={newTodo.errors.title}
        data-text={newTodo.errors.title}
      ></small>
      <small
        id="form-error"
        style="display: none; color: crimson"
        data-show={newTodo.errors._form}
        data-text={newTodo.errors._form}
      ></small>
    </form>
    <TodoList todos={props.todos} />
  </main>
)

export const app = new Hono()

app.get("/", () =>
  reply.page(<TodoPage todos={todos} />, {
    title: "Hono todos",
    head: (
      <script
        type="module"
        src={DATASTAR_RUNTIME}
      />
    )
  })
)

app.post(todosPath, async (c) => {
  const result = await read.validate(c.req.raw, newTodo, NewTodo)
  if (result.issues) return reply.signals(newTodo.invalid(result.issues))

  todos.push({ id: nextId, title: result.value.title, completed: false })
  nextId += 1

  return reply.stream([event.signals(newTodo.reset()), event.patch(<TodoList todos={todos} />)])
})

app.post(togglePath(":id"), (c) => {
  const id = Number(c.req.param().id)
  const todo = todos.find((item) => item.id === id)

  if (todo === undefined) {
    return c.text("Not Found", 404)
  }

  todo.completed = !todo.completed
  return reply.patch(<TodoList todos={todos} />)
})

app.post(deletePath(":id"), (c) => {
  const id = Number(c.req.param().id)
  const index = todos.findIndex((todo) => todo.id === id)

  if (index === -1) {
    return c.text("Not Found", 404)
  }

  todos.splice(index, 1)
  return reply.patch(<TodoList todos={todos} />)
})

app.notFound((c) => c.text("Not Found", 404))
