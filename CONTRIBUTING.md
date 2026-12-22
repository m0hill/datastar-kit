# Contributing

Thanks for your interest in Datastar Kit. This guide is for working on the SDK itself. If you only want to _use_ Datastar Kit, read the [documentation](https://datastar-kit.dev) instead.

## Prerequisites

- Node.js (current LTS or newer)
- [pnpm](https://pnpm.io) — the version is pinned in `package.json` (`packageManager`); run with [Corepack](https://nodejs.org/api/corepack.html) (`corepack enable`)

## Setup

```sh
pnpm install
pnpm --filter datastar-kit exec playwright install chromium
```

The second command downloads the headless Chromium used by the SDK's browser tests, which run in [Vitest Browser Mode](https://vitest.dev/guide/browser/).

This is a pnpm workspace. The SDK lives in `packages/datastar-kit`, its Effect bindings in `packages/effect`, its lint rules in `packages/oxlint-plugin`, the docs site in `packages/website`, and runnable integrations in `examples/*`.

## Common commands

Run these from the repository root:

| Command          | What it does                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------- |
| `pnpm test`      | Run the SDK unit and browser tests (Vitest) plus example tests.                                       |
| `pnpm typecheck` | Type-check the SDK, every example, and the website.                                                   |
| `pnpm build`     | Build the SDK and all example/website outputs.                                                        |
| `pnpm lint`      | Lint with oxlint (`pnpm lint:fix` to autofix).                                                        |
| `pnpm format`    | Format with oxfmt (`pnpm format:check` to only check).                                                |
| `pnpm check`     | Full gate: `format:check` + `build` + `typecheck` + `lint` + `test`. CI runs it on every push and PR. |

To work on a single package, filter to it, e.g. `pnpm --filter datastar-kit test` or `pnpm --filter datastar-kit typecheck`.

## Evaluate a form implementation

After building the SDK, run `pnpm eval:form` to compile the form in the package README against the public declarations and drive it in Chromium. This also runs in `pnpm check`. The browser loads the vendored Datastar 1.0.5 bundle and sends requests directly to the handler through Playwright. No CDN or listening port is needed.

To evaluate a trusted submission, run `pnpm eval:form /path/to/app.tsx`. This executes the submitted code locally with Node. Give the author this task in a fresh project with the built package, Zod 4 and strict TypeScript configured for Datastar Kit JSX.

> In a single TSX file export `handle(request: Request)` returning a Response or a promise of one. Use Datastar Kit and load the Datastar 1.0.5 module from the jsDelivr URL in the package README. GET / renders an input labeled Title, a Preview button, a local character count in #count, a validation message in #error and a result in #status. Start empty with count 0. Count the untrimmed text without requests. Each submit sends one POST to /notes without reloading. Trim the title on the server. For fewer than two characters show “Enter at least two characters”, retain the original input and clear the result. Otherwise show the trimmed title as plain text and clear the input, count and error. Use typed helpers throughout.

Record first-pass compilation and each browser step separately. The runner stops at the first failure. Count a full pass only when the original file passes every step. Review the code for server validation and use of typed helpers, since a working UI alone cannot prove either. The README is a worked example, so this measures finding and applying the documented pattern. To compare agent runs, hold the model, time budget, prompt and available tools fixed, record whether it saw the README, and keep retries separate.

## Running examples and the docs site

```sh
pnpm dev:website          # docs site at packages/website
pnpm dev:hono-counter     # smallest example
pnpm dev:hono-todos       # todo app with request/response tests
```

See the `dev:*` scripts in the root `package.json` for the full list (Hono, Elysia, Deno, Bun, and Cloudflare Workers examples).

## Repository layout

```
packages/datastar-kit   # the published SDK
packages/effect         # @datastar-kit/effect: read and reply as Effects
packages/oxlint-plugin  # @datastar-kit/oxlint-plugin: lint rules for apps
packages/website        # docs site (datastar-kit.dev)
examples/*              # standalone workspace packages, one integration each
```

Documentation pages live in `packages/website/content/docs/*.md` and are compiled to `packages/website/src/generated/docs.ts` by `scripts/build-docs.ts`. Edit the Markdown, not the generated file. Keep docs **user-facing** — contributor-only material (like this guide) stays at the repo root, not in the docs site.

## SDK source layout

`packages/datastar-kit/src` is organized by concern:

### Datastar protocol

- `sse.ts` — low-level Datastar SSE event and comment encoders.
- `event.ts` — renders HTML nodes into Datastar SSE chunks for streams.
- `reply.ts` — turns rendered HTML and SSE chunks into native `Response` objects, including the long-lived `reply.live` stream.
- `page.ts` — renders the full HTML document `reply.page` sends, and runs the page checks.
- `navigation.ts` — builds safe navigation scripts used by the navigation helpers.

### HTML, JSX, and h()

- `html.ts` — the internal HTML node model plus `renderToString` and `unsafeHtml`.
- `html-attributes.ts` — per-element attribute types and the list of known tags.
- `data-attributes.ts` — `dataAttrs`, for plain custom `data-*` attributes.
- `element.ts` — the element core shared by `h()` and JSX: prop normalization, components, `Fragment`, and `h`.
- `jsx-runtime.ts` / `jsx-dev-runtime.ts` — automatic JSX runtime entrypoints and the intrinsic element types.

### Datastar authoring (`src/ds`)

- `actions.ts` — the fetch actions (`get`, `post`, ...).
- `expression.ts` — Datastar expression serialization, and `unsafeExpression`.
- `client.ts` — `client(...)`: browser code written as TypeScript functions.
- `signals.ts` — signal refs, `ref(...)`, `set` and `toggle`, and name validation.
- `state.ts` — named, typed signal state for one piece of UI, with its validation messages.
- `signal-filter.ts` — signal filters built from states, refs, or a `RegExp`.
- `signal-reads.ts` — which signals a value reads, for the page checks.
- `page-signals.ts` — the page checks: every signal read is placed, placed once, and field messages come with `errors._form`.
- `attribute-names.ts` — which attribute names Datastar accepts, and the fix for each one it would ignore.
- `attributes.ts`, `attribute-metadata.ts`, `attribute-types.ts`, `modifiers.ts`, `modifier-rendering.ts` — `data-*` attribute typing and modifier rendering.
- `attribute-authoring.ts` — turns signal refs, `mod()` values, and expressions into rendered `data-*` attributes for the element core.

### Request boundary

- `read.ts` — decodes Datastar signal payloads from native `Request` values. Generic query params, form posts, multipart uploads, JSON APIs, auth, and request context stay in the consuming app.
- `standard-schema.ts` — the Standard Schema types `read.validate` accepts.

### Other

- `index.ts` / `types.ts` — public root exports and shared types. There is no internal barrel: `index.ts` lists every export.
- `values.ts` — the runtime type guards; lint allows `typeof` nowhere else.
- `lint.ts` — the `datastar-kit/lint` entry: the attribute-name rules, for the oxlint plugin.
- `testing.ts` — the `datastar-kit/testing` entry: decodes SSE responses in app tests.

## Design constraints

These keep the SDK small; please preserve them in new work:

- Public APIs stay close to Web Standard primitives: `Request`, `Response`, `Headers`, `URL`, and `ReadableStream`.
- Datastar remains the browser runtime and patch protocol. The SDK serializes typed values for native Datastar attributes and generates actions and SSE events — it does not ship its own browser runtime.
- Server-rendered HTML is the primary UI payload. TSX compiles to the small HTML node model; there is no virtual DOM or hydration.
- Every Datastar action response is SSE, matching Datastar's SDK spec and its official TypeScript SDK.
- Signals are browser-side input and feedback, not the durable state model for an application.
- Framework concerns (routing, auth, sessions, databases, deployment) stay outside the package.

### Before adding a public API

Name the mistake the API prevents or the substantial complexity it removes. Show the smallest
example using the existing SDK, ordinary TypeScript and the browser or app router. If that already
solves the problem clearly, improve the example or test instead. Otherwise include the failing
case and show how the proposed API handles it.

Keep shared examples portable. Show the core interaction with a plain `Request` and `Response`.
Keep router syntax, parameter inference and adapter-specific helpers in integration examples.

## Code style

`pnpm lint` enforces most of these; the lint message names the fix.

- Import and export names as they are declared. Write `import { signals } from "./reply.js"`, not
  `import { signals as replySignals }`. Rename an import only when the module already has that
  name, for example two modules that both export `example`. To group a module's functions under
  one name, use a namespace import: `import * as reply from "./reply.js"`. If a public export must
  have another name, rename it where it is declared; when that is impossible, disable
  `anti-slop/no-unneeded-import-alias` on the line and say why.

## Pull requests

1. Branch from `main`.
2. Make the change, with tests for new behavior.
3. Run `pnpm check` until clean.
4. If you changed public API or behavior, update the relevant docs under `packages/website/content/docs`.
5. Open a PR with a clear description of the change and its motivation.

MIT licensed. By contributing you agree your work is released under the same license.
</content>
