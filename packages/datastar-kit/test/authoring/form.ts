import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { chromium } from "playwright"

const root = fileURLToPath(new URL("../../", import.meta.url))
const runtime = "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"
const origin = "http://form.test"

const example = async () => {
  const readme = await readFile(join(root, "README.md"), "utf8")
  const source = /## Build a form\n[^]*?```tsx\n([^]*?)\n```/.exec(readme)?.[1]
  assert(source, "Missing TSX example under 'Build a form' in the package README")
  return source
}

// Inside the package, self-imports resolve through the public exports in package.json.
// Compile without the workspace's paths to avoid testing src in place of the built declarations.
type Handler = (request: Request) => Response | Promise<Response>

const compile = async (dir: string, source: string) => {
  await writeFile(join(dir, "app.tsx"), source)
  await writeFile(
    join(dir, "entry.ts"),
    `
    import { handle } from "./app.js"
    export const run: (request: Request) => Response | Promise<Response> = handle
  `
  )
  execFileSync(
    "tsc",
    [
      "--strict",
      "--exactOptionalPropertyTypes",
      "--noUncheckedIndexedAccess",
      "--skipLibCheck",
      "--module",
      "NodeNext",
      "--target",
      "ES2022",
      "--jsx",
      "react-jsx",
      "--jsxImportSource",
      "datastar-kit",
      "entry.ts"
    ],
    { cwd: dir, stdio: "inherit" }
  )
  console.log("PASS  TypeScript")
  const entry: { run: Handler } = await import(pathToFileURL(join(dir, "entry.js")).href)
  return entry.run
}

const evaluate = async (handle: Handler) => {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(4000)
    const errors: string[] = []
    const requests: string[] = []
    page.on("pageerror", (error) => errors.push(error.message))
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text())
    })
    await page.route("**/*", async (route) => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.href === runtime) {
        return route.fulfill({
          path: join(root, "test/browser/vendor/datastar-1.0.5.js"),
          contentType: "text/javascript"
        })
      }
      if (url.origin !== origin) return route.abort()
      const method = request.method()
      const body = request.postData()
      requests.push(`${method} ${url.pathname}`)
      const response = await handle(new Request(url, { method, headers: request.headers(), body }))
      const headers: Record<string, string> = {}
      response.headers.forEach((value, key) => {
        headers[key] = value
      })
      await route.fulfill({
        status: response.status,
        headers,
        body: await response.text()
      })
    })
    await page.goto(origin)
    const title = page.getByLabel("Title", { exact: true })
    const preview = page.getByRole("button", { name: "Preview", exact: true })
    const waitForText = async (id: string, text: string) => {
      console.log(`Checking #${id} for ${JSON.stringify(text)}`)
      await page.waitForFunction(
        (expected) => document.getElementById(expected.id)?.textContent === expected.text,
        { id, text }
      )
      await page.locator(`#${id}`).waitFor({ state: "visible" })
    }
    await page.evaluate(() => {
      document.documentElement.dataset.original = "yes"
    })
    await waitForText("count", "0")
    await title.fill(" x ")
    await waitForText("count", "3")
    assert.deepEqual(requests, ["GET /"])
    console.log("PASS  Count changes locally")

    await preview.click()
    await waitForText("error", "Enter at least two characters")
    assert.equal(await title.inputValue(), " x ")
    assert.deepEqual(requests, ["GET /", "POST /notes"])
    console.log("PASS  Invalid submission keeps the draft")

    await title.fill("  <b>A & B</b>  ")
    await preview.click()
    await waitForText("status", "<b>A & B</b>")
    await waitForText("count", "0")
    assert.equal(await title.inputValue(), "")
    assert.equal(await page.locator("#error").textContent(), "")
    console.log("PASS  Success shows trimmed text and resets the form")

    await preview.click()
    await waitForText("error", "Enter at least two characters")
    assert.equal(await page.locator("#status").textContent(), "")
    assert.deepEqual(requests, ["GET /", "POST /notes", "POST /notes", "POST /notes"])
    assert.equal(await page.locator("html").getAttribute("data-original"), "yes")
    assert.deepEqual(errors, [])
    console.log("PASS  Repeated submissions clear stale results without reloading")
  } finally {
    await browser.close()
  }
}

const input = process.argv[2]
const source = input === undefined ? await example() : await readFile(input, "utf8")
const dir = await mkdtemp(join(root, ".authoring-"))
try {
  await evaluate(await compile(dir, source))
} finally {
  await rm(dir, { recursive: true, force: true })
}
