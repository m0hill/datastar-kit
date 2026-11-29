# Hono Linear clone

A small Linear-style issue tracker built with Hono, Datastar Kit, Drizzle ORM, SQLite, Drizzle Kit, and Zod.

The example intentionally starts with no data. Create an account in the UI, then create projects, issues, and comments from there.

## Run

```sh
pnpm --filter @datastar-kit/example-hono-linear-clone dev
```

The `dev` script runs the TSX source directly. Run migrations separately when the schema changes:

```sh
pnpm --filter @datastar-kit/example-hono-linear-clone db:migrate
```

## What it shows

- One named `state(...)` per piece of UI.
- `read.validate(request, state, schema)` plus Zod at command boundaries.
- Server-rendered TSX patches for the board, sidebar, issue composer, and issue detail panel.
- Realtime current-state rendering with an in-memory invalidation hub and `reply.live(...)`.
- Authenticated access to one shared company workspace.
- Drizzle schema in `src/db/schema.ts`, managed through Drizzle Kit.

## Code organization

This example is organized around pages, not frontend/backend layers:

- `src/pages/login.tsx` and `src/pages/signup.tsx` keep each auth page's signals, schema, view, and routes together.
- `src/pages/workspace.tsx` keeps the main workspace page, project and issue creation, the new-issue dialog, and the live board/sidebar stream together.
- `src/pages/issue.tsx` keeps issue detail loading, status and priority updates, comments, and the live issue stream together.
- `src/app.tsx` holds what every page shares: the page head and the labeled `Field` with its error message.
- `src/auth/`, `src/db/`, and `src/realtime/` contain infrastructure that is not owned by one page.

The page files are intentionally a little longer. The goal is that a reader can open one file and follow the Datastar flow in order: render signals, read signals, validate input, mutate backend state, then patch signals or server-rendered HTML.
