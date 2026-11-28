import { client, get, mod, post, state } from "datastar-kit"
import { priorities, statuses, type Ticket } from "./tickets.js"

export const boardFilters = ["all", ...statuses] as const

export const board = state("board", { status: "all" })

export const ticketDialog = state("ticketDialog", {
  _open: false,
  subject: "",
  requester: "",
  priority: "normal"
})

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

const styles = `
  body { font: 15px/1.5 system-ui, sans-serif; margin: 0; background: #f6f7f9; color: #1c2024; }
  main { max-width: 760px; margin: 0 auto; padding: 32px 16px; }
  header, .row, .actions { display: flex; gap: 12px; align-items: center; }
  header { justify-content: space-between; margin-bottom: 16px; }
  h1 { font-size: 22px; margin: 0; }
  ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
  li { background: #fff; border: 1px solid #dfe3e8; border-radius: 10px; padding: 12px 14px; }
  li .row { justify-content: space-between; }
  .meta { color: #68707a; font-size: 13px; }
  .tag { font-size: 12px; padding: 2px 8px; border-radius: 999px; background: #eef0f3; }
  .tag.urgent { background: #ffe1df; color: #a1261c; }
  button, select, input { font: inherit; padding: 6px 10px; border-radius: 8px; border: 1px solid #c9ced6; background: #fff; }
  button.primary { background: #1c2024; color: #fff; border-color: #1c2024; }
  button[aria-pressed="true"] { background: #1c2024; color: #fff; }
  dialog { border: 0; border-radius: 14px; padding: 24px; width: min(420px, 90vw); }
  dialog::backdrop { background: rgb(0 0 0 / 0.4); }
  form { display: grid; gap: 12px; }
  label { display: grid; gap: 4px; font-size: 13px; color: #454b54; }
  small { color: #a1261c; min-height: 18px; }
  .actions { justify-content: flex-end; }
`

export const pageOptions = {
  title: "Helpdesk",
  head: [
    <style>{styles}</style>,
    <script
      type="module"
      src={DATASTAR_RUNTIME}
    />
  ]
}

const TicketRow = ({ ticket }: { ticket: Ticket }) => (
  <li id={`ticket-${ticket.id}`}>
    <div class="row">
      <strong>{ticket.subject}</strong>
      <span class={`tag ${ticket.priority}`}>{ticket.priority}</span>
    </div>
    <div class="row">
      <span class="meta">
        #{ticket.id} · {ticket.requester}
      </span>
      <span class="actions">
        {statuses.map((status) => (
          <button
            type="button"
            aria-pressed={ticket.status === status ? "true" : "false"}
            data-on:click={post(`/tickets/${ticket.id}/status/${status}`)}
          >
            {status}
          </button>
        ))}
      </span>
    </div>
  </li>
)

const ticketListId = "tickets"

export const TicketList = (props: {
  tickets: readonly Ticket[]
  status: (typeof boardFilters)[number]
}) => {
  const shown = props.tickets.filter(
    (ticket) => props.status === "all" || ticket.status === props.status
  )
  return (
    <ul id={ticketListId}>
      {shown.length === 0 ? (
        <li class="meta">No tickets here.</li>
      ) : (
        shown.map((ticket) => <TicketRow ticket={ticket} />)
      )}
    </ul>
  )
}

const NewTicketDialog = () => (
  <dialog
    data-effect={client([ticketDialog], ({ $, el }) => {
      if ($.ticketDialog._open && !el.open) el.showModal()
      if (!$.ticketDialog._open && el.open) el.close()
    })}
    data-on:close={client([ticketDialog], ({ $ }) => {
      $.ticketDialog._open = false
    })}
  >
    <form data-on:submit={mod(post("/tickets"), { prevent: true })}>
      <h2>New ticket</h2>
      <label>
        Subject
        <input data-bind={ticketDialog.refs.subject} />
        <small data-text={ticketDialog.errors.subject} />
      </label>
      <label>
        Customer email
        <input data-bind={ticketDialog.refs.requester} />
        <small data-text={ticketDialog.errors.requester} />
      </label>
      <label>
        Priority
        <select data-bind={ticketDialog.refs.priority}>
          {priorities.map((priority) => (
            <option value={priority}>{priority}</option>
          ))}
        </select>
      </label>
      <div class="actions">
        <button
          type="button"
          data-on:click={client([ticketDialog], ({ $ }) => {
            $.ticketDialog._open = false
          })}
        >
          Cancel
        </button>
        <button
          type="submit"
          class="primary"
        >
          Create ticket
        </button>
      </div>
    </form>
  </dialog>
)

export const HelpdeskPage = () => (
  <main data-signals={[board, ticketDialog]}>
    <header>
      <h1>Helpdesk</h1>
      <div class="row">
        {/* Opening the live view from this element again cancels its previous stream. */}
        <select
          aria-label="Show"
          data-bind={board.refs.status}
          data-init={get("/tickets/live")}
          data-on:change={get("/tickets/live")}
        >
          {boardFilters.map((filter) => (
            <option value={filter}>{filter}</option>
          ))}
        </select>
        <button
          type="button"
          class="primary"
          data-on:click={client([ticketDialog], ({ $ }) => {
            $.ticketDialog._open = true
          })}
        >
          New ticket
        </button>
      </div>
    </header>
    <ul id={ticketListId}></ul>
    <NewTicketDialog />
  </main>
)
