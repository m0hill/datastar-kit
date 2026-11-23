import { read, reply } from "@datastar-kit/effect"
import { event } from "datastar-kit"
import { Effect, Layer, Schema, Stream } from "effect"
import { HttpRouter } from "effect/http"
import { NewTicket, statuses, Tickets } from "./tickets.js"
import {
  board,
  boardFilters,
  HelpdeskPage,
  pageOptions,
  ticketDialog,
  TicketList
} from "./views.js"

// The page only sends filters and statuses from these lists. Anything else fails with
// SchemaError, which Effect answers with 400, so these routes leave it unhandled.
const BoardFilter = Schema.Struct({ status: Schema.Literals(boardFilters) })

const StatusChange = Schema.Struct({
  id: Schema.FiniteFromString,
  status: Schema.Literals(statuses)
})

const page = reply.page(<HelpdeskPage />, pageOptions)

// Closing the page, or choosing another filter, interrupts this stream.
const live = Effect.gen(function* () {
  const { status } = yield* read.decode(board, BoardFilter)
  const tickets = yield* Tickets
  return yield* reply.stream(
    tickets.changes.pipe(
      Stream.map((list) =>
        event.patch(
          <TicketList
            tickets={list}
            status={status}
          />
        )
      )
    ),
    { heartbeat: {} }
  )
})

const openTicket = Effect.gen(function* () {
  const input = yield* read.decode(ticketDialog, NewTicket)
  const tickets = yield* Tickets
  yield* tickets.open(input)
  return yield* reply.signals(ticketDialog.reset())
}).pipe(
  Effect.catchTag("SchemaError", (error) => {
    const { fields } = read.flattenError(error)
    return reply.signals(
      ticketDialog.patch({
        _errors: {
          subject: fields.subject?.[0] ?? "",
          requester: fields.requester?.[0] ?? ""
        }
      })
    )
  })
)

const changeStatus = Effect.gen(function* () {
  const { id, status } = yield* HttpRouter.schemaPathParams(StatusChange)
  const tickets = yield* Tickets
  yield* tickets.setStatus(id, status)
  return yield* reply.done()
})

export const routes = Layer.mergeAll(
  HttpRouter.add("GET", "/", page),
  HttpRouter.add("GET", "/tickets/live", live),
  HttpRouter.add("POST", "/tickets", openTicket),
  HttpRouter.add("POST", "/tickets/:id/status/:status", changeStatus)
)
