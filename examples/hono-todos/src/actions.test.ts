import { fileURLToPath } from "node:url"
import { serve } from "@hono/node-server"
import { chromium, type Locator } from "playwright"
import { expect, it } from "vitest"
import { app } from "./app.js"

it(
  "routes the rendered form and the second row's actions to their handlers",
  { timeout: 15_000 },
  async ({ onTestFinished }) => {
    const browser = await chromium.launch()
    onTestFinished(() => browser.close())
    const page = await browser.newPage()
    const url = await new Promise<string>((resolve) => {
      const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 }, ({ port }) => {
        resolve(`http://127.0.0.1:${port}`)
      })
      onTestFinished(() => {
        server.close()
      })
    })
    const runtime = new URL(
      "../../../packages/datastar-kit/test/browser/vendor/datastar-1.0.5.js",
      import.meta.url
    )
    await page.route("**/datastar.js", (route) => route.fulfill({ path: fileURLToPath(runtime) }))
    await page.goto(url)

    const submit = async (button: Locator, path: string) => {
      const response = page.waitForResponse((result) => result.request().resourceType() === "fetch")
      await button.click()
      const result = await response
      expect([result.request().method(), new URL(result.url()).pathname, result.status()]).toEqual([
        "POST",
        path,
        200
      ])
      return result.request()
    }

    const title = page.getByLabel("New todo")
    const add = page.getByRole("button", { name: "Add todo" })
    await title.fill("First")
    await submit(add, "/todos")
    await page.getByText("First", { exact: true }).waitFor()
    await title.fill("Second")
    await submit(add, "/todos")
    const second = page.getByRole("listitem").filter({ hasText: "Second" })
    await second.waitFor()
    await title.fill("Unfinished draft")
    const toggle = await submit(second.getByRole("button", { name: "Complete" }), "/todos/2/toggle")
    expect(toggle.postDataJSON()).toEqual({ newTodo: { title: "Unfinished draft" } })
    await second.getByRole("button", { name: "Reopen" }).waitFor()
    await submit(second.getByRole("button", { name: "Delete" }), "/todos/2/delete")
    await second.waitFor({ state: "detached" })
    expect(await title.inputValue()).toBe("Unfinished draft")
    expect(await page.locator("#todo-count").innerText()).toBe("1 of 1 remaining")
    expect(await page.getByRole("listitem").innerText()).toContain("First")
  }
)
