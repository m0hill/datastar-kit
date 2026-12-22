// Type-only checks: client(...) inside h.<tag>(...) props is typed from the tag, as in JSX.
import { client } from "../src/index.js"
import { h } from "../src/element.js"

export const viaTagFunction = h.input({
  "data-on:keydown": client(({ el, evt }) => {
    const input: HTMLInputElement = el
    const key: string = evt.key
    void input
    void key
  })
})

export const styled = h.input({
  "data-style:color": client(({ el }) => el.value),
  "data-attr": client(({ el }) => ({ title: el.value }))
})
