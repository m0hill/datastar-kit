# Worker Hono live todos

A Cloudflare Workers + Hono + D1 todo app using Datastar Kit for server-rendered UI and a Durable Object live room for fan-out.

## Architecture

Use this mental model for production Cloudflare apps with Datastar Kit:

- **D1 / your database** is the source of truth.
- **The Worker** owns HTTP routes, auth, validation, database writes/reads, and rendering Datastar patches.
- **A Durable Object room** tells open live streams that the todos changed. It sends no HTML.
- **Datastar** applies the live stream's patches in the browser.

The Durable Object is intentionally not the database here. This example models the production shape where durable app state stays in a database and Durable Objects coordinate live streams.

## Live room pattern

Use one generic Durable Object class for many named rooms, not one global Durable Object for the whole app.

```ts
env.LIVE_ROOMS.getByName(`workspace:${workspaceId}:board`)
env.LIVE_ROOMS.getByName(`issue:${issueId}`)
env.LIVE_ROOMS.getByName(`user:${userId}:notifications`)
```

This example has one shared room:

```ts
const TODO_ROOM = "todos"
const liveRoom = (env: CloudflareBindings) => env.LIVE_ROOMS.getByName(TODO_ROOM)
```

Choose room names by realtime/security boundaries: everyone listening to a room must be allowed to see the todos it announces changes to.

## Request flow

On page load:

1. `GET /` reads D1 and returns the HTML page.
2. `data-init={get("/live")}` opens a Datastar SSE stream.
3. `GET /live` is a `reply.live(...)` stream. It listens to the `todos` room, and renders the todo list from a fresh D1 read now and after each change.

On mutation:

1. The Worker validates Datastar signals and writes D1.
2. The Worker calls `room.publish()`, and replies with no list: only `newTodo.reset()` to clear the form, or `204` for a toggle or delete.
3. The room tells every open `/live` stream, including the one in the tab that made the change, and each one reads D1 and sends its tab the latest list.

The live stream is the only thing that redraws the list after the first render, so every tab, the one that made the change included, shows the same result of the same code.

## Why the room sends changes, not HTML

The room only says "the todos changed". Each `/live` stream then reads D1 and renders the whole list. So:

- a tab never shows a list older than what it already has, even if two publishes arrive out of order;
- no write is missed while a tab connects: `reply.live` listens before its first render, and the room's first byte means "now listening", which makes the stream render once more;
- the room keeps no cache and D1 stores no version.

The cost is one D1 read per open tab per change. That fits Datastar's fat-morph model; batch or debounce publishes if a room gets very busy.

## Run locally

From the repository root, apply the local D1 migration once:

```sh
pnpm --filter @datastar-kit/example-worker-hono-live-todos db:migrate:local
```

Start Wrangler:

```sh
pnpm run dev:worker-hono-live-todos
```

Open the Wrangler local URL in two tabs. Adding, toggling, or deleting a todo in either tab updates both.

## Deploy

Create/update the D1 database configured in `wrangler.jsonc` and replace `database_id` for your Cloudflare account, then apply remote migrations:

```sh
pnpm --filter @datastar-kit/example-worker-hono-live-todos db:migrate:remote
pnpm --filter @datastar-kit/example-worker-hono-live-todos deploy
```

## Typegen

This example uses Wrangler-generated `CloudflareBindings` types. Regenerate them after changing `wrangler.jsonc`:

```sh
pnpm --filter @datastar-kit/example-worker-hono-live-todos cf-typegen
```
