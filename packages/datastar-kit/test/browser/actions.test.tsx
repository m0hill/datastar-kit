import { describe, expect, it } from "vitest"
import { action, get, post, state } from "../../src/ds/index.js"
import { js, signal, rawSignals } from "../expr.js"
import { z } from "zod"
import { mount, query, signalValue } from "./datastar.js"
import { action as registerAction } from "datastar-runtime"

const inspected = (field: string): unknown => signalValue(`inspected.${field}`)

// The inspect route reports query strings and bodies as JSON text, so each response replaces the
// last instead of merging into it. The field is unset until the route has responded.
const InspectedJson = z
  .string()
  .transform((text): unknown => JSON.parse(text))
  .nullish()
const inspectedJson = (field: string): unknown => InspectedJson.parse(inspected(field)) ?? null

// Real Datastar running action expressions built by the `ds` helpers. The /fixtures/inspect route
// reports what reached the server.
describe("Datastar actions built by ds helpers", () => {
  it("sends headers and filtered signals, or an explicit payload", async () => {
    const count = signal<number, "count">("count")

    await mount(
      <main data-signals={rawSignals({ keepA: 1, keepB: 2, drop: 3, count: 4 })}>
        <button
          id="filtered"
          type="button"
          data-on:click={get("/fixtures/inspect", {
            headers: { "x-test": "sent" },
            filterSignals: { include: /^keep/ }
          })}
        />
        <button
          id="payload"
          type="button"
          data-on:click={post("/fixtures/inspect", { payload: { count, note: "hi" } })}
        />
      </main>
    )

    query("#filtered").click()
    await expect.poll(() => inspected("header")).toBe("sent")
    expect(inspectedJson("body")).toEqual({ keepA: 1, keepB: 2 })

    query("#payload").click()
    await expect.poll(() => inspectedJson("body")).toEqual({ count: 4, note: "hi" })
  })

  it("sends only the signals of the state a filter names", async () => {
    const sent = state("sent", { a: 1, nested: { b: 2 } })
    const sentOther = state("sentOther", { a: 3 })

    await mount(
      <main data-signals={[sent, sentOther]}>
        <button
          id="filtered-state"
          type="button"
          data-on:click={post("/fixtures/inspect", { filterSignals: { include: sent } })}
        />
      </main>
    )

    query("#filtered-state").click()
    await expect.poll(() => inspectedJson("body")).toEqual({ sent: { a: 1, nested: { b: 2 } } })
  })

  it("submits a selected form as URL-encoded form data", async () => {
    await mount(
      <main>
        <form id="profile">
          <input
            name="name"
            value="Ada Lovelace"
          />
        </form>
        <button
          id="submit"
          type="button"
          data-on:click={post("/fixtures/inspect", { contentType: "form", selector: "#profile" })}
        />
      </main>
    )

    query("#submit").click()
    await expect.poll(() => inspected("body")).toBe("name=Ada+Lovelace")
    expect(inspected("contentType")).toContain("application/x-www-form-urlencoded")
  })

  it("calls app-registered actions with serialized arguments", async () => {
    const calls: (readonly unknown[])[] = []
    registerAction({
      name: "record",
      apply: (_context, ...args) => {
        calls.push(args)
      }
    })
    const count = signal<number, "count">("count")

    await mount(
      <main data-signals={rawSignals({ count: 5 })}>
        <button
          id="record"
          type="button"
          data-on:click={action("record", "clicked", count, { nested: [1, null] })}
        />
      </main>
    )

    query("#record").click()

    expect(calls).toEqual([["clicked", 5, { nested: [1, null] }]])
  })
})
