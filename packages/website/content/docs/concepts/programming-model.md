# Programming model

Datastar Kit is built around one idea: the server can remain the source of truth for interactive UI.

Instead of moving application state and rendering logic into a large browser app, you render HTML on the server, let Datastar send small requests from browser events, and return patches that update the current document. The result still feels interactive, but the important decisions stay close to your database, session, authorization, and domain code.

## The loop

Most interactions follow the same loop:

1. A page renders HTML from backend state.
2. Datastar attributes describe browser behavior, such as `data-on:click={post("/todos/add")}`, which renders `@post("/todos/add")`.
3. The browser sends a Datastar action request.
4. Your handler reads input, checks policy, and reads or mutates backend resources.
5. The handler returns `reply.done()`, `reply.patch(...)`, `reply.signals(...)`, or `reply.stream(...)`.
6. Datastar applies the response in the browser.

Datastar Kit exists to make steps 2, 4, and 5 pleasant in TypeScript. It does not replace the rest of your application stack.

## The four shapes

Think in these four handler shapes before reaching for individual APIs:

| Shape     | What it does                                       | Typical response                  |
| --------- | -------------------------------------------------- | --------------------------------- |
| Page      | Renders the first document or a route-level page.  | `reply.page(...)`                 |
| Command   | Accepts user intent and may mutate backend state.  | `reply.done()` or a focused patch |
| Query     | Reads current backend state for a region.          | `reply.patch(...)`                |
| Live view | Keeps a region aligned with current backend state. | `reply.live(...)`                 |

Give each region one writer. A standalone command can patch its result. When a live view already renders the list, a command saves the change, wakes the stream and returns `reply.done()` or feedback for its own form. The stream renders the updated list for every tab, including the sender.

## Start with the browser

1. Use the HTML control that already owns the interaction. A dialog handles focus and Escape. A popover handles dismissal. A link opens a document.
2. For a local flag use a browser-only state and `.set(...)` or `.toggle()`. A `data-indicator` can show work in progress while the last confirmed result stays visible.
3. Use [`client(...)`](../guides/actions-and-responses.md) when an element needs a few lines of browser code, such as reading a selection.
4. For reusable behavior with setup and cleanup, wrap the browser code in a [custom element](../guides/actions-and-responses.md#browser-libraries) and emit typed DOM events.

The [Hono modal](../guides/examples.md#example-catalog) uses HTML for the entire open and close cycle. Only confirming an action sends a request. Only the server response changes the displayed result.

## Signals are input, not authority

Datastar signals are browser-side values. They are useful for form fields, filters, loading flags, and local validation feedback. Treat them like any other user input:

- decode and validate them with `read.validate(request, state, schema)`;
- use them to decide what the user requested;
- read trusted values from backend resources before making durable changes.

A signal can say "the user typed this title." It should not be the authority for "this issue belongs to this user" or "the current count is 42."

## Patches are the UI contract

An element patch sends server-rendered HTML back to Datastar. For the common case, the returned element has the same stable `id` as the element already on the page:

```tsx
const TodoCount = (props: { count: number }) => <output id="todo-count">{props.count}</output>

return reply.patch(<TodoCount count={count} />)
```

Use explicit selectors only when the target is a container, a sibling position, multiple matches, or an element to remove. The [element patches](../guides/patch-elements.md) guide covers each mode.

Live views follow a current-state rule: an invalidation only means "something changed," and the handler recovers by reloading and rendering the latest backend state. The [Realtime](../guides/realtime.md#reconnect-safety) guide covers why that keeps streams simple.

## Route naming

Clear route names make the model easier to maintain:

- `GET /todos` renders the page.
- `POST /todos/add` runs a command.
- `POST /todos/:id/toggle` runs a command.
- `GET /todos/list` returns a query patch.
- `GET /todos/live` returns a live stream.

Next: [Runtime boundaries](runtime-boundaries.md).
