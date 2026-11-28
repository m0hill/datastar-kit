import { readEvents } from "datastar-kit/testing"
import type { Hono } from "hono"
import { describe, expect, it, vi } from "vitest"

const request = (path: string, init: RequestInit = {}): Request =>
  new Request(`http://test.local${path}`, init)

const datastarPost = (path: string, signals: unknown = {}): Request =>
  request(path, {
    method: "POST",
    headers: { "datastar-request": "true" },
    body: JSON.stringify(signals)
  })

const loadApp = async (): Promise<Hono> => {
  vi.resetModules()
  return (await import("./app.js")).app
}

const addTodo = async (app: Hono, title: string): Promise<Response> =>
  app.fetch(datastarPost("/todos", { todoForm: { title } }))

describe("Hono todos", () => {
  it("renders the initial page as ordinary HTML", async () => {
    const app = await loadApp()
    const response = await app.fetch(request("/"))
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(html).toContain("<h1>Hono todos</h1>")
    expect(html).toContain("No todos yet.")
  })

  it("adds a todo by calling the Hono app with a Datastar signal request", async () => {
    const app = await loadApp()
    const response = await app.fetch(datastarPost("/todos", { todoForm: { title: "Write tests" } }))

    const [signals, ...patches] = await readEvents(response)
    expect(signals).toMatchObject({
      type: "patch-signals",
      signals: { todoForm: { title: "", _errors: { title: "", _form: "" } } }
    })
    const html = patches.map((patch) => patch.type === "patch-elements" && patch.elements).join("")
    expect(html).toContain('<li id="todo-1" data-completed="false">')
    expect(html).toContain("Write tests")
    expect(html).toContain("1 of 1 remaining")
  })

  it("returns signal validation errors without a browser or framework mock", async () => {
    const app = await loadApp()
    const response = await app.fetch(datastarPost("/todos", { todoForm: { title: "   " } }))

    expect(await readEvents(response)).toEqual([
      expect.objectContaining({
        signals: { todoForm: { _errors: { title: "Enter a todo title.", _form: "" } } }
      })
    ])
  })

  it("patches the todo list after toggling and deleting items", async () => {
    const app = await loadApp()
    await addTodo(app, "Write docs")

    const toggled = await app.fetch(datastarPost("/todos/1/toggle"))
    const toggledBody = await toggled.text()

    expect(toggledBody).toContain('<li id="todo-1" data-completed="true">')
    expect(toggledBody).toContain("<s>Write docs</s>")
    expect(toggledBody).toContain("0 of 1 remaining")

    const deleted = await app.fetch(datastarPost("/todos/1/delete"))
    const deletedBody = await deleted.text()

    expect(deletedBody).toContain('<p id="empty-state">No todos yet.</p>')
    expect(deletedBody).toContain("0 of 0 remaining")
  })

  it("uses normal HTTP assertions for routes outside the Datastar contract", async () => {
    const app = await loadApp()
    const response = await app.fetch(datastarPost("/todos/999/toggle"))

    expect(response.status).toBe(404)
    await expect(response.text()).resolves.toBe("Not Found")
  })
})
