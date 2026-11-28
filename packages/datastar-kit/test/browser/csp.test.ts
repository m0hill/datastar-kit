import { describe, expect, it } from "vitest"
import { datastarAtLeast } from "./datastar.js"

// Loads the CSP fixture page in a frame and clicks both buttons once Datastar has started.
const clicks = async (allowEval: boolean) => {
  const frame = document.createElement("iframe")
  frame.src = `/fixtures/csp?version=${__DATASTAR_VERSION__}&eval=${allowEval ? 1 : 0}`
  const loaded = new Promise<void>((resolve) => frame.addEventListener("load", () => resolve()))
  document.body.replaceChildren(frame)
  await loaded
  const page = frame.contentDocument
  if (page === null) throw new Error("the CSP page did not load")
  const button = (id: string) => {
    const element = page.getElementById(id)
    if (element === null) throw new Error(`missing #${id}`)
    return element
  }
  // Datastar loads as a module after the document, so wait until it handles a click.
  await expect
    .poll(() => {
      button("expression").click()
      return button("expression").dataset.clicked
    })
    .toBe("yes")
  // The click runs the function at once, or the browser blocks building it and reports a violation.
  const blocked = new Promise<void>((resolve) =>
    page.addEventListener("securitypolicyviolation", () => resolve(), { once: true })
  )
  button("client").click()
  if (button("client").dataset.clicked === "yes") return { client: "yes" }
  await blocked
  return { client: "no" }
}

// Datastar's CSP mode compiles expressions without eval, but a client(...) function is built in
// the browser from its source, which needs 'unsafe-eval'.
describe.skipIf(!datastarAtLeast("1.0.3"))("client(...) under a Content-Security-Policy", () => {
  it("runs only when the policy allows 'unsafe-eval'", async () => {
    expect(await clicks(false)).toEqual({ client: "no" })
    expect(await clicks(true)).toEqual({ client: "yes" })
  })
})
