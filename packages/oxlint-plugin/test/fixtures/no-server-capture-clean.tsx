import { client as browser, state } from "datastar-kit"

type Title = { readonly title: string }
const form = state("form", { title: "" })

export const Page = (props: { id: number }) => (
  <main>
    <input
      data-on:keydown={browser(
        [form],
        ({ evt, el, $, post }, { id, max }) => {
          const isTitle = (value: unknown): value is Title["title"] => typeof value === "string"
          const trimmed = $.form.title.trim()
          if (evt.key === "Escape") el.blur()
          if (evt.key === "Enter" && isTitle(trimmed) && trimmed.length <= max) {
            void post(`/issues/${id}/rename`)
          }
          document.title = window.location.pathname
          function local(this: { n: number }) {
            return this.n
          }
          void local.call({ n: 1 })
        },
        { id: props.id, max: 120 }
      )}
    />
    <p
      data-on:click={browser([form], function () {
        return [1].map(() => this)
      })}
    />
    <p data-on:click={browser(({ get }, { url }) => get(url), { url: `/issues/${props.id}` })} />
  </main>
)
