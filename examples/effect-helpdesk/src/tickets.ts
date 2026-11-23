import { Context, Effect, Layer, Schema, type Stream, SubscriptionRef } from "effect"

export const priorities = ["low", "normal", "urgent"] as const
export const statuses = ["open", "pending", "solved"] as const

export type Status = (typeof statuses)[number]

export interface Ticket {
  readonly id: number
  readonly subject: string
  readonly requester: string
  readonly priority: (typeof priorities)[number]
  readonly status: Status
}

export const NewTicket = Schema.Struct({
  subject: Schema.Trim.check(
    Schema.isMinLength(3, { message: "Describe the problem in a few words" }),
    Schema.isMaxLength(80, { message: "Keep the subject under 80 characters" })
  ),
  requester: Schema.Trim.check(
    Schema.isPattern(/^\S+@\S+\.\S+$/, { message: "Enter the customer's email" })
  ),
  priority: Schema.Literals(priorities)
})

export class Tickets extends Context.Service<
  Tickets,
  {
    readonly open: (input: typeof NewTicket.Type) => Effect.Effect<void>
    readonly setStatus: (id: number, status: Status) => Effect.Effect<void>
    /** The current tickets, then the full list again after every change. */
    readonly changes: Stream.Stream<readonly Ticket[]>
  }
>()("helpdesk/Tickets") {}

const seed: readonly Ticket[] = [
  {
    id: 1,
    subject: "Cannot reset my password",
    requester: "ada@example.com",
    priority: "urgent",
    status: "open"
  },
  {
    id: 2,
    subject: "Invoice shows the wrong company name",
    requester: "grace@example.com",
    priority: "normal",
    status: "pending"
  },
  {
    id: 3,
    subject: "How do I export my data?",
    requester: "alan@example.com",
    priority: "low",
    status: "solved"
  }
]

export const TicketsInMemory = Layer.effect(
  Tickets,
  Effect.gen(function* () {
    const store = yield* SubscriptionRef.make(seed)

    return {
      open: (input) =>
        SubscriptionRef.update(store, (tickets): readonly Ticket[] => [
          { id: tickets.length + 1, status: "open", ...input },
          ...tickets
        ]),
      setStatus: (id, status) =>
        SubscriptionRef.update(store, (tickets) =>
          tickets.map((ticket) => (ticket.id === id ? { ...ticket, status } : ticket))
        ),
      changes: SubscriptionRef.changes(store)
    }
  })
)
