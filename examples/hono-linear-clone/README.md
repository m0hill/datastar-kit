# Hono Linear clone

A small Linear-style issue tracker built with Hono, Datastar Kit, Drizzle ORM and Zod, running on Cloudflare Workers with D1 and a Durable Object.

Live demo: https://hono-linear-clone.mohil.workers.dev

There is no sign-up: each visitor becomes a guest with a random name, such as "Swift Otter", and joins one shared workspace. Open it in two browsers to see two guests edit the same board live.

## No sync engine

Linear is known for its sync engine: a client-side database that syncs with the server. This clone gets live multi-user updates without one:

- The server owns the data and renders HTML. The browser keeps no copy of the data, and the app has no client bundle, only Datastar from a CDN.
- When someone changes something, the server tells a Durable Object "something changed". That's 61 lines in `src/realtime/hub.ts`.
- Every open tab holds one server-sent events stream. On each change, it renders the board again and Datastar morphs the new HTML into the page.

The whole app is about 1,300 lines of TypeScript, including the database queries.

## Run

```sh
pnpm --filter @datastar-kit/example-hono-linear-clone dev
```

`dev` builds the CSS, applies the D1 migrations to a local database, and starts `wrangler dev`, which runs the Worker, D1 and the Durable Object locally.

To fill the workspace with a demo team, projects, issues and comments, run `db:seed:local`, or `db:seed:remote` for the deployed database. Seeding resets the workspace: it deletes everything first, guests included.

## Deploy

Create the database once, and put its id in `wrangler.jsonc`:

```sh
pnpm --filter @datastar-kit/example-hono-linear-clone exec wrangler d1 create linear-clone
```

Then deploy. `deploy` builds the CSS and applies the migrations to the remote database first:

```sh
pnpm --filter @datastar-kit/example-hono-linear-clone deploy
```

After changing `src/db/schema.ts`, run `db:generate`. It writes a Drizzle migration and copies it into `migrations/`, where Wrangler applies it.

## What it shows

- One named `state(...)` per piece of UI, with `_open` for the issue dialog kept in the browser.
- `read.validate(request, state, schema)` plus Zod at command boundaries.
- Server-rendered TSX patches for the board, sidebar, issue composer and issue detail panel.
- Live views with `reply.live(...)`: each command writes to D1 and tells the `LiveRoom` Durable Object, and every open stream renders the latest data again.
- Guest sessions: `/` creates a guest and a session cookie, and every workspace route requires one.

## Why a Durable Object

Cloudflare runs a Worker in many isolates, so an in-memory event bus only reaches tabs whose live stream happens to land in the same isolate as the change. Every isolate reaches the one `LiveRoom` named `workspace`, so a change made anywhere reaches every open tab. The room carries no HTML, only "something changed", and each stream reads D1 and renders for itself.

## Code organization

This example is organized around pages, not frontend/backend layers:

- `src/pages/workspace.tsx` keeps the main workspace page, project and issue creation, the new-issue dialog, and the live board and sidebar stream together.
- `src/pages/issue.tsx` keeps issue detail loading, status and priority updates, comments, and the live issue stream together.
- `src/app.tsx` holds what every page shares: the bindings, the page head, and the labeled `Field` with its error message.
- `src/auth/`, `src/db/` and `src/realtime/` contain infrastructure that no one page owns.
