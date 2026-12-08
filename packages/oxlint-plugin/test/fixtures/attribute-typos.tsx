import { state } from "datastar-kit"

const counter = state("counter", { count: 0 })
const count = counter.refs.count

export const attributeTypos = (
  <main>
    <div aria-labl="misspelled" />
    <div aria-zzzzz="unknown" />
    <div data-shwo:key={count} />
    <button data-on-click={count} />
    <div {...{ "data-shwo": count }} />
  </main>
)
