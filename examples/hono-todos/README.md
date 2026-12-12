# Hono todos

A small Datastar Kit todo app mounted in Hono with focused request/response tests.

This example starts from the same shape as `examples/hono-counter`: Hono owns routing, Datastar Kit owns TSX rendering, signal decoding, and Datastar responses. The difference is that this app includes tests that call the same Hono `app.fetch(...)` boundary used in production.

## What it demonstrates

- server-rendered TSX with `jsxImportSource: "datastar-kit"`;
- shared paths for the views and Hono routes. `togglePath(":id")` registers the route, and `togglePath(todo.id)` builds a URL for one numeric ID. The literal return type lets Hono check `c.req.param().id`;
- Hono route handlers returning native `Response` objects from Datastar Kit;
- `read.validate(...)` for Datastar action payloads;
- `reply.page(...)`, `reply.patch(...)`, `reply.signals(...)`, and `reply.stream(...)`;
- a backend-owned todo list;
- tests that inspect HTML, status codes, headers, and SSE response bodies directly.

## Run it

From the repository root:

```sh
pnpm run dev:hono-todos
```

Or from this directory:

```sh
pnpm install
pnpm run dev
```

Open <http://127.0.0.1:3000>.

## Test it

From the repository root:

```sh
pnpm --filter @datastar-kit/example-hono-todos test
```

The handler tests call `app.fetch(...)` directly. They can pass even when a button posts to the wrong route. The Chromium test adds two todos and clicks Complete and Delete on the second one, checking the requests, the resulting list and the unfinished draft left in the form. It uses the workspace’s vendored Datastar runtime. Install Chromium once with `pnpm exec playwright install chromium` from the repository root.
