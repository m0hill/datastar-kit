import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"
import { serve } from "@hono/node-server"
import { chromium } from "playwright"
import { app } from "../src/app.js"

await test("Back catches up on missed changes and keeps the counter live", async (t) => {
  const browser = await chromium.launch({
    channel: "chromium",
    ignoreDefaultArgs: ["--disable-back-forward-cache"]
  })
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
  await page.addInitScript(() => {
    window.addEventListener("pageshow", (event) => {
      document.body.dataset.restored = String(event.persisted)
    })
  })
  const connected = page.waitForResponse(`${url}/live*`)
  await page.goto(url)
  await connected
  await page.getByRole("link", { name: "View a snapshot" }).click()
  await page.waitForURL(`${url}/snapshot`)
  const increment = async () => {
    const result = await page.request.post(`${url}/increment`)
    assert.equal(result.ok(), true)
  }
  await increment()
  assert.equal(await page.locator("output").innerText(), "0")
  await page.goBack({ waitUntil: "commit" })
  const count = page.locator("#count")
  await count.filter({ hasText: /^1$/ }).waitFor()
  t.diagnostic(
    `Back restored a cached document: ${await page.locator("body").getAttribute("data-restored")}`
  )
  await increment()
  await count.filter({ hasText: /^2$/ }).waitFor()
})
