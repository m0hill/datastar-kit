import { client, client as browser, state } from "datastar-kit"
import * as ds from "datastar-kit"
import { limits } from "./limits"

enum Status {
  Open
}
const max = 5
const form = state("form", { title: "" })
const named = ({ evt }: { evt: Event }) => evt.type

export const Page = (props: { id: number }) => (
  <main>
    <input
      data-on:keydown={client([form], ({ $, post }) => {
        if ($.form.title.length > max) void post(`/issues/${props.id}`)
        document.title = String(Status.Open) + limits.title
      })}
    />
    <p data-on:click={client([form], named)} />
    <p
      data-on:click={client([form], () => (
        <span />
      ))}
    />
    <p data-on:click={client([form], () => import("./limits"))} />
  </main>
)

export class Widget {
  id = 1
  render() {
    return <p data-on:click={client([form], () => this.id)} />
  }
}

export const Renamed = () => (
  <main>
    <p data-on:click={browser([form], () => max)} />
    <p data-on:click={ds.client([form], () => max)} />
    <p data-on:click={client(() => max)} />
    <p data-on:click={client(named, { id: 1 })} />
  </main>
)
