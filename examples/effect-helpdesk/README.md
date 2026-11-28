# Effect helpdesk example

A small support-ticket app built with [Effect](https://effect.website) and `@datastar-kit/effect`: a ticket list, a "New ticket" dialog, status buttons, and a live view that every open tab shares.

Views and state are plain datastar-kit. Effect owns the rest: routing, the ticket service, error handling, and the server.

| File             | What it holds                                                               |
| ---------------- | --------------------------------------------------------------------------- |
| `src/tickets.ts` | The `Ticket` type, the `NewTicket` schema, and the `Tickets` service.       |
| `src/views.tsx`  | The two states (`board`, `ticketDialog`) and the TSX views.                 |
| `src/routes.tsx` | The four routes. This is the only file that imports `@datastar-kit/effect`. |
| `src/main.ts`    | The Node server.                                                            |

What to look at:

- **The dialog closes itself.** `ticketDialog` holds the fields, their error messages, and `_open`, which stays in the browser because the server never reads it. A successful `POST /tickets` replies with `ticketDialog.reset()`, which empties the form and closes the dialog in one patch.
- **Validation is a typed error.** `read.decode(ticketDialog, NewTicket)` fails with `SchemaError`, and `Effect.catchTag` turns it into error messages under `ticketDialog._errors`.
- **Routes catch only what the page shows.** A request the page cannot send, such as an unknown filter or status, fails with `SchemaError` or `SignalReadError`, and Effect answers `400` for both. Only the form's `SchemaError` is caught, because it becomes messages under the fields.
- **The live view is a `Stream`, and the only thing that draws the list.** `Tickets.changes` emits the tickets as soon as the page connects and again after every change, and `reply.stream` sends each one as a patch. The page itself ships an empty list. The filter is the `board` state: choosing another one reopens the stream, and Datastar cancels the old request, which interrupts the old stream.
- **The service is a layer.** `TicketsInMemory` is provided once in `main.ts`, so every request and every live view shares one store.

## Run

From the repository root:

```sh
pnpm run dev:effect-helpdesk
```

Open <http://localhost:3000> in two tabs to see the live view.
