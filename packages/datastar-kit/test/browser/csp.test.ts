import { describe, expect, it } from "vitest"
import { datastarAtLeast } from "./datastar.js"

// Loads the CSP fixture page in a frame.
const cspPage = async () => {
  const frame = document.createElement("iframe")
  frame.src = `/fixtures/csp?version=${__DATASTAR_VERSION__}`
  const loaded = new Promise<void>((resolve) => frame.addEventListener("load", () => resolve()))
  document.body.replaceChildren(frame)
  await loaded
  const page = frame.contentDocument
  if (page === null) throw new Error("the CSP page did not load")
  return (id: string) => {
    const element = page.getElementById(id)
    if (element === null) throw new Error(`missing #${id}`)
    return element
  }
}

// Datastar's CSP mode compiles expressions without eval, but a client(...) function is built in
// the browser from its source, which needs 'unsafe-eval'.
describe.skipIf(!datastarAtLeast("1.0.3"))("client(...) under a Content-Security-Policy", () => {
  it("runs when the policy allows 'unsafe-eval'", async () => {
    const button = await cspPage()
    // Datastar loads as a module after the document, so wait until it handles a click.
    await expect
      .poll(() => {
        button("expression").click()
        return button("expression").dataset.clicked
      })
      .toBe("yes")
    button("client").click()
    expect(button("client").dataset.clicked).toBe("yes")
  })
})
