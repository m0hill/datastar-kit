import { expect, it } from "vitest"
import { client } from "../../src/index.js"
import { mount, query } from "./datastar.js"

it("exposes the browser's form data while it is being collected", async () => {
  await mount(
    <form
      id="compose"
      data-on:formdata={client(({ evt, el }) => {
        evt.formData.set("source", el.id)
      })}
    />
  )
  const form = query("#compose")
  if (!(form instanceof HTMLFormElement)) throw new Error("missing form")
  expect(new FormData(form).get("source")).toBe("compose")
})
