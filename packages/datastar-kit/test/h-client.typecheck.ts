// Type-only checks: client(...) inside h.<tag>(...) props is typed from the tag, as in JSX.
import { client } from "../src/ds/index.js"
import { h } from "../src/element.js"

export const viaTagFunction = h.input({
  "data-on:keydown": client([], ({ el, evt }) => {
    const input: HTMLInputElement = el
    const key: string = evt.key
    void input
    void key
  })
})
