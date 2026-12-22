import { describe, expect, it } from "vitest"
import { get, post, state } from "../../src/index.js"
import { signal } from "../expr.js"
import { z } from "zod"
import { mount, query, signalValue } from "./datastar.js"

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

  it("filters nested local signals but sends an array as one value", async () => {
    const checkout = state("checkout", {
      address: { city: "Tokyo", _expanded: true },
      items: [{ sku: "pen", _label: "Pen" }]
    })
    await mount(
      <button
        id="checkout"
        data-signals={checkout}
        data-on:click={post("/fixtures/inspect", { filterSignals: { include: checkout } })}
      />
    )
    query("#checkout").click()
    await expect
      .poll(() => inspectedJson("body"))
      .toEqual({
        checkout: { address: { city: "Tokyo" }, items: [{ sku: "pen", _label: "Pen" }] }
      })
  })

  it("sends no signals for an empty include list", async () => {
    await mount(
      <main>
        <button
          id="none"
          type="button"
          data-on:click={post("/fixtures/inspect", { filterSignals: { include: [] } })}
        />
      </main>,
      { keep: 1, nested: { value: 2 } }
    )

    query("#none").click()
    await expect.poll(() => inspectedJson("body")).toEqual({})
  })

  it("keeps local signals out of requests when excluding typed paths", async () => {
    const search = state("search", {
      term: "tea",
      history: ["coffee"],
      historySize: 1,
      filters: { region: "east", _expanded: true }
    })
    const menu = state("_menu", { open: true })
    const include = [search, menu]
    await mount(
      <main data-signals={include}>
        <button
          id="without-history"
          data-on:click={get("/fixtures/inspect", {
            filterSignals: { include, exclude: search.refs.history }
          })}
        />
        <button
          id="all-public"
          data-on:click={post("/fixtures/inspect", {
            filterSignals: { include, exclude: [] }
          })}
        />
      </main>
    )

    const fields = { term: "tea", historySize: 1, filters: { region: "east" } }
    query("#without-history").click()
    await expect.poll(() => inspectedJson("body")).toEqual({ search: fields })
    query("#all-public").click()
    await expect
      .poll(() => inspectedJson("body"))
      .toEqual({
        search: { ...fields, history: ["coffee"] }
      })
  })
})
