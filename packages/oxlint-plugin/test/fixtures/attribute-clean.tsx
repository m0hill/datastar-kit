import { client, state } from "datastar-kit"

const panel = state("panel", { visible: false })
const visible = panel.refs.visible
const Card = (_props: { readonly "data-shwo": boolean }) => <div />

export const attributeClean = (
  <main>
    <div
      data-show={visible}
      aria-label="Panel"
      aria-hidden="true"
    />
    <li
      data-id="1"
      data-state="ready"
    />
    <input
      data-attr:title={visible}
      data-on:click={client([panel], ({ $ }) => {
        $.panel.visible = true
      })}
    />
    <my-widget
      data-class:open={visible}
      hx-get="/fragment"
    />
    <Card data-shwo />
  </main>
)
