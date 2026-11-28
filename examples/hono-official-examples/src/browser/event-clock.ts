// Browser code: esbuild bundles this file into public/build/event-clock.js.

/** Dispatches `myevent` every second, with the time as JSON, while it is on the page. */
export class EventClock extends HTMLElement {
  #timer: ReturnType<typeof setInterval> | undefined

  connectedCallback() {
    this.#timer = setInterval(() => {
      const detail = JSON.stringify({ eventTime: new Date().toLocaleTimeString() })
      this.dispatchEvent(new CustomEvent<string>("myevent", { detail }))
    }, 1000)
  }

  disconnectedCallback() {
    clearInterval(this.#timer)
  }
}

customElements.define("event-clock", EventClock)

declare global {
  interface HTMLElementTagNameMap {
    "event-clock": EventClock
  }
}

declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxElements {
    "event-clock": Record<never, never>
  }
  interface CustomJsxEvents {
    myevent: string
  }
}
