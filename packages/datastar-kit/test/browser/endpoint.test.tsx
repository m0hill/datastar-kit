import { expect, it } from "vitest"
import { z } from "zod"
import { endpoint, state } from "../../src/index.js"
import { mount, query, signalValue } from "./datastar.js"

it("sends the whole public page state even when the endpoint reads one state", async () => {
  const comment = state("comment", { body: "hello", _preview: false })
  const search = state("search", { q: "open" })
  const add = endpoint("POST", "/fixtures/inspect/:id", comment)
  await mount(
    <button
      id="add"
      data-signals={[comment, search]}
      data-on:click={add.action({ id: 42 })}
    />
  )
  query("#add").click()
  await expect.poll(() => signalValue("inspected.path")).toBe("/fixtures/inspect/42")
  expect(signalValue("inspected.method")).toBe("POST")
  expect(JSON.parse(z.string().parse(signalValue("inspected.body")))).toEqual({
    comment: { body: "hello" },
    search: { q: "open" }
  })
})
