import { describe, expect, it } from "vitest"
import { action, get, post, state } from "../../src/index.js"
import { signal } from "../expr.js"
import { z } from "zod"
import { mount, query, signalValue } from "./datastar.js"
import { action as registerAction } from "datastar-runtime"

const inspected = (field: string): unknown => signalValue(`inspected.${field}`)

// The inspect route reports bodies as JSON text, so each response replaces the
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
      <main>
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
      </main>,
      { keepA: 1, keepB: 2, drop: 3, count: 4 }
    )

    query("#filtered").click()
    await expect.poll(() => inspected("header")).toBe("sent")
    expect(inspectedJson("body")).toEqual({ keepA: 1, keepB: 2 })

    query("#payload").click()
    await expect.poll(() => inspectedJson("body")).toEqual({ count: 4, note: "hi" })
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
      <main>
        <button
          id="record"
          type="button"
          data-on:click={action("record", "clicked", count, { nested: [1, null] })}
        />
      </main>,
      { count: 5 }
    )

    query("#record").click()

    expect(calls).toEqual([["clicked", 5, { nested: [1, null] }]])
  })
})
