# Hono Official Datastar Examples

A single Hono Node app that ports the official Datastar examples to Datastar Kit.

```sh
pnpm --filter @datastar-kit/example-hono-official-examples dev
```

The server listens on `http://localhost:3000` by default. Set `PORT` to use a different port.

Browser code that is not a `client(...)` function, such as the custom elements on the SortableJS,
web component and custom event pages, lives in `src/browser/`. `pnpm run build:browser` bundles it
into `public/build/` with esbuild; `dev` and `build` run it for you. Each file also declares its
element and events for the server's JSX, so the page is type-checked against the real component.
