// Browser code: esbuild bundles this file, with SortableJS, into public/build/sortable-list.js.
import SortableJS from "sortablejs"

type ReorderedDetail = { readonly orderInfo: string }

/** A list whose children can be dragged into a new order. Each move dispatches `reordered`. */
export class SortableList extends HTMLElement {
  #sortable: SortableJS | undefined

  connectedCallback() {
    this.#sortable = SortableJS.create(this, {
      animation: 150,
      ghostClass: "dragging",
      onEnd: ({ oldIndex, newIndex }) => {
        if (oldIndex === undefined || newIndex === undefined) return
        const detail = { orderInfo: `Moved from position ${oldIndex + 1} to ${newIndex + 1}` }
        this.dispatchEvent(new CustomEvent<ReorderedDetail>("reordered", { detail }))
      }
    })
  }

  // Datastar can patch the list away; SortableJS keeps listeners until it is destroyed.
  disconnectedCallback() {
    this.#sortable?.destroy()
    this.#sortable = undefined
  }
}

customElements.define("sortable-list", SortableList)

// The server's JSX gets the element and its event from here, so the two cannot drift apart.
declare global {
  interface HTMLElementTagNameMap {
    "sortable-list": SortableList
  }
}

declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxElements {
    "sortable-list": Record<never, never>
  }
  interface CustomJsxEvents {
    reordered: ReorderedDetail
  }
}
