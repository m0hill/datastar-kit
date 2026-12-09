import { describe, expect, it } from "vitest"
import { datastarAtLeast } from "./datastar.js"

// Loads the CSP fixture page, whose policy has no 'unsafe-eval', in a frame.
const cspPage = async () => {
  const frame = document.createElement("iframe")
  frame.src = `/fixtures/csp?version=${__DATASTAR_VERSION__}`
  const loaded = new Promise<void>((resolve) => frame.addEventListener("load", () => resolve()))
  document.body.replaceChildren(frame)
  await loaded
  const page = frame.contentDocument
  if (page === null) throw new Error("the CSP page did not load")
  const element = (id: string) => {
    const element = page.getElementById(id)
    if (element === null) throw new Error(`missing #${id}`)
    return element
  }
  // Datastar loads as a module after the document, so wait until it handles a click.
  await expect
    .poll(() => {
      element("expression").click()
      return element("expression").dataset.clicked
    })
    .toBe("yes")
  return element
}

// Datastar's CSP mode compiles expressions without eval, and a client(...) function is written into
// the attribute as Datastar code, so it needs no eval either.
describe.skipIf(!datastarAtLeast("1.0.3"))("client(...) under a Content-Security-Policy", () => {
  it("runs statement and value functions without 'unsafe-eval'", async () => {
    const element = await cspPage()
    element("expression-function").click()
    expect(element("expression-function").dataset.clicked).toBe("yes")
    element("statement-function").click()
    expect(element("statement-function").dataset.clicked).toBe("yes")
    expect(element("value-function").textContent).toBe("output ran")
  })
})
