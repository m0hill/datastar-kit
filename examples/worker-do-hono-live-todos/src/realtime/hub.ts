import { DurableObject } from "cloudflare:workers"

export interface Todo {
  id: string
  title: string
  completed: boolean
  createdAt: number
  updatedAt: number
}

interface TodoMutationResult {
  changed: boolean
  todos: Todo[]
}

interface TodoRow extends Record<string, SqlStorageValue> {
  id: string
  title: string
  completed: number
  created_at: number
  updated_at: number
}

// Workers RPC streams carry bytes, so each change is one byte. Its value is unused.
const CHANGE = new Uint8Array([10])

export class TodoRoom extends DurableObject<CloudflareBindings> {
  readonly #listeners = new Set<ReadableStreamDefaultController<Uint8Array>>()

  constructor(ctx: DurableObjectState, env: CloudflareBindings) {
    super(ctx, env)

    ctx.storage.sql.exec(`
      CREATE TABLE IF NOT EXISTS todos (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        completed INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `)
  }

  getTodos(): Todo[] {
    return this.#readTodos()
  }

  createTodo(title: string): Todo[] {
    const now = Date.now()

    this.ctx.storage.sql.exec(
      `
        INSERT INTO todos (id, title, completed, created_at, updated_at)
        VALUES (?, ?, 0, ?, ?)
      `,
      crypto.randomUUID(),
      title,
      now,
      now
    )

    return this.#readTodos()
  }

  toggleTodo(id: string): TodoMutationResult {
    const result = this.ctx.storage.sql.exec(
      `
        UPDATE todos
        SET completed = CASE completed WHEN 0 THEN 1 ELSE 0 END,
            updated_at = ?
        WHERE id = ?
      `,
      Date.now(),
      id
    )

    return {
      changed: result.rowsWritten > 0,
      todos: this.#readTodos()
    }
  }

  deleteTodo(id: string): TodoMutationResult {
    const result = this.ctx.storage.sql.exec("DELETE FROM todos WHERE id = ?", id)

    return {
      changed: result.rowsWritten > 0,
      todos: this.#readTodos()
    }
  }

  /**
   * A stream of changes to the todos. Its first byte arrives once the stream is listening, so a
   * render after that byte cannot miss a change.
   */
  changes(): ReadableStream<Uint8Array> {
    const listeners = this.#listeners
    let listener: ReadableStreamDefaultController<Uint8Array> | undefined

    return new ReadableStream<Uint8Array>({
      start(controller) {
        listener = controller
        listeners.add(controller)
        controller.enqueue(CHANGE)
      },
      cancel() {
        if (listener !== undefined) listeners.delete(listener)
      }
    })
  }

  /** Tells every open stream to render again, and returns how many streams it told. */
  publish(): number {
    for (const listener of this.#listeners) listener.enqueue(CHANGE)
    return this.#listeners.size
  }

  #readTodos(): Todo[] {
    const rows = this.ctx.storage.sql
      .exec<TodoRow>(`
        SELECT id, title, completed, created_at, updated_at
        FROM todos
        ORDER BY created_at ASC, id ASC
      `)
      .toArray()

    return rows.map((row) => ({
      id: row.id,
      title: row.title,
      completed: row.completed === 1,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    }))
  }
}
