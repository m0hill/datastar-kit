import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { serve } from "@hono/node-server"
import { chromium } from "playwright"
import { app } from "../src/app.js"

await test("the dialog closes locally and only a server reply confirms the action", async (t) => {
  const browser = await chromium.launch()
  t.after(() => browser.close())
  const page = await browser.newPage()
  const url = await new Promise<string>((resolve) => {
    const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 }, ({ port }) => {
      resolve(`http://127.0.0.1:${port}`)
    })
    t.after(() => {
      server.close()
    })
  })
  const runtime = new URL(
    "../../../packages/datastar-kit/test/browser/vendor/datastar-1.0.5.js",
    import.meta.url
  )
  await page.route("**/datastar.js", (route) => route.fulfill({ path: fileURLToPath(runtime) }))
  const writes: string[] = []
  let release!: () => void
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route("**/modal/confirm", async (route) => {
    writes.push(route.request().method())
    await held
    await route.continue()
  })

  await page.goto(url)
  const open = page.getByRole("button", { name: "Open dialog" })
  const dialog = page.getByRole("dialog")
  const confirm = page.getByRole("button", { name: "Confirm" })
  const focused = () => page.locator(":focus").innerText()
  await open.click()
  assert.equal(await focused(), "Cancel")
  await page.keyboard.press("Escape")
  await dialog.waitFor({ state: "hidden" })
  assert.equal(await focused(), "Open dialog")
  await open.click()
  await page.getByRole("button", { name: "Cancel" }).click()
  await dialog.waitFor({ state: "hidden" })
  await open.click()
  await page.mouse.click(4, 4)
  await dialog.waitFor({ state: "hidden" })
  assert.deepEqual(writes, [])

  await open.click()
  await confirm.click()
  await dialog.waitFor({ state: "hidden" })
  await page.getByText(/Waiting for the server/).waitFor()
  assert.equal(await page.locator("#last-action").textContent(), "No confirmation yet.")
  await open.click()
  assert.equal(await confirm.isDisabled(), true)
  await page.keyboard.press("Escape")
  release()
  await page.getByText(/Last confirmed at/).waitFor()
  assert.deepEqual(writes, ["POST"])
})
