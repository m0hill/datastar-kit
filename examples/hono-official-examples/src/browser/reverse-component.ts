// Browser code: esbuild bundles this file into public/build/reverse-component.js.

type ReverseDetail = { readonly value: string }

/** Reverses its `name` attribute and dispatches the result as `reverse`. */
export class ReverseComponent extends HTMLElement {
  static observedAttributes = ["name"]

  attributeChangedCallback(_name: string, _oldValue: string | null, newValue: string | null) {
    // Reverse by user-visible character, so an emoji or accented letter stays whole.
    const characters = new Intl.Segmenter().segment(newValue ?? "")
    const value = Array.from(characters, ({ segment }) => segment)
      .toReversed()
      .join("")
    this.dispatchEvent(new CustomEvent<ReverseDetail>("reverse", { detail: { value } }))
  }
}

customElements.define("reverse-component", ReverseComponent)

declare global {
  interface HTMLElementTagNameMap {
    "reverse-component": ReverseComponent
  }
}

declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxElements {
    "reverse-component": { name?: string }
  }
  interface CustomJsxEvents {
    reverse: ReverseDetail
  }
}
