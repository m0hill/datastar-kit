# Datastar Kit

[![npm version](https://img.shields.io/npm/v/datastar-kit.svg)](https://www.npmjs.com/package/datastar-kit)

Datastar Kit is a small TypeScript SDK for building server-driven UI with [Datastar](https://data-star.dev/).

It provides the Datastar-shaped pieces of an application: typed attributes and actions, typed signal refs, server-rendered HTML/TSX, Datastar signal decoding from `Request`, native `Response` helpers for pages, patches, streams, navigation, and no-content commands.

It is not a framework. Bring your router, auth, database, validation, sessions, and runtime. Use it with Hono, Elysia, Bun, Deno, Cloudflare Workers, Node fetch adapters, or any app layer that can handle a `Request` and return a `Response`.

[Documentation](https://datastar-kit.dev) · [Examples](examples) · [Datastar](https://data-star.dev/)

For a complete form with live feedback, server validation and reset, see [Build a form](packages/datastar-kit/README.md#build-a-form).

## Example

```tsx
import { post, reply } from "datastar-kit"

const DATASTAR_RUNTIME =
  "https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"

let count = 0

const Counter = () => (
  <main>
    <button
      type="button"
      data-on:click={post("/increment")}
    >
      Increment
    </button>
    <output id="count">{count}</output>
  </main>
)

export function handle(request: Request): Response {
  const url = new URL(request.url)

  if (request.method === "GET" && url.pathname === "/") {
    return reply.page(<Counter />, {
      title: "Counter",
      head: (
        <script
          type="module"
          src={DATASTAR_RUNTIME}
        />
      )
    })
  }

  if (request.method === "POST" && url.pathname === "/increment") {
    count += 1
    return reply.patch(<output id="count">{count}</output>)
  }

  return new Response("Not Found", { status: 404 })
}
```

The stable `id` is the patch contract. The server returns new HTML for `#count`; Datastar applies it in the browser.

## Install

```sh
npm i datastar-kit
```

Datastar Kit does not bundle, install, or serve the Datastar browser runtime. Datastar Kit works with every Datastar `1.0.x` release, from `v1.0.0` to `v1.0.5`, and its browser tests run against each one. Use a pinned runtime URL or a self-hosted copy. A few features need a newer runtime:

| Feature                                                                                      | Needs Datastar |
| -------------------------------------------------------------------------------------------- | -------------- |
| `data-bind` with only `prop` or only `event` set in `mod(...)` (on 1.0.0, set both together) | `1.0.1`        |
| `viewTransitionSelector` on element patches (older runtimes ignore it)                       | `1.0.2`        |
| `reply.page(..., { nonce })` for Datastar's CSP mode (older runtimes ignore it)              | `1.0.3`        |
| `query(url)` for `@query()` requests                                                         | `1.0.4`        |

```html
<script
  type="module"
  src="https://cdn.jsdelivr.net/gh/starfederation/datastar@v1.0.5/bundles/datastar.js"
></script>
```

Write views in TSX or with plain `h.<tag>(props, ...children)` calls; both are typed the same way
and render the same HTML. For TSX views, set `jsxImportSource`:

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "datastar-kit"
  }
}
```

Add the lint rules. They report, while you type, code that compiles and renders but then fails in
the browser: a server variable inside a `client(...)` function, JSX nesting the HTML parser
rewrites, and a misspelled Datastar or ARIA attribute.

```sh
npm i -D @datastar-kit/oxlint-plugin
```

In `.oxlintrc.json` (the plugin also works in ESLint; see its README):

```json
{
  "jsPlugins": [{ "name": "datastar-kit", "specifier": "@datastar-kit/oxlint-plugin" }],
  "rules": {
    "datastar-kit/no-server-capture": "error",
    "datastar-kit/html-nesting": "error",
    "datastar-kit/attribute-names": "error"
  }
}
```

See [datastar-kit.dev](https://datastar-kit.dev) for the programming model, guides, API reference, and runnable examples.

## Repository

```sh
pnpm install
pnpm run check
```

- SDK package: [`packages/datastar-kit`](packages/datastar-kit)
- Documentation site: [`packages/website`](packages/website)
- Runnable examples: [`examples`](examples)

See [CONTRIBUTING.md](CONTRIBUTING.md) for the development workflow, source layout, and design constraints.

## License

[MIT](LICENSE) © Mohil
