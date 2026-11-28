# @datastar-kit/oxlint-plugin

Lint rules for [datastar-kit](https://datastar-kit.dev) apps. They run in [Oxlint](https://oxc.rs/docs/guide/usage/linter) through `jsPlugins`, and in ESLint as a regular plugin.

## `no-server-capture`

A `client(...)` function runs in the browser: datastar-kit sends its source there. A server variable it uses does not exist in the browser, so the function fails with a `ReferenceError`, and only once a user triggers it. Some bundlers fold a captured constant into the source, so the same code can work on one runtime and fail on another.

```tsx
const max = 120

// Reported: `max` and `issue` are server variables.
client([form], ({ $, post }) => {
  if ($.form.title.length <= max) void post(`/issues/${issue.id}/rename`)
})

// Fine: server values travel in the args object, as JSON.
client(
  [form],
  ({ $, post }, { id, max }) => {
    if ($.form.title.length <= max) void post(`/issues/${id}/rename`)
  },
  { id: issue.id, max }
)
```

The rule also reports:

- a function passed by name, such as `client([form], onKey)`, since its source cannot be checked where it is used;
- `this` inside an arrow function, which is the server's `this`;
- JSX, which needs the server's JSX runtime;
- `import()`.

Parameters, the function's own locals, browser globals such as `document` and `window`, and types are fine.

## Setup

```sh
pnpm add -D @datastar-kit/oxlint-plugin
```

Oxlint, in `.oxlintrc.json`:

```json
{
  "jsPlugins": [{ "name": "datastar-kit", "specifier": "@datastar-kit/oxlint-plugin" }],
  "rules": { "datastar-kit/no-server-capture": "error" }
}
```

ESLint, in `eslint.config.js`:

```js
import datastarKit from "@datastar-kit/oxlint-plugin"

export default [
  {
    plugins: { "datastar-kit": datastarKit },
    rules: { "datastar-kit/no-server-capture": "error" }
  }
]
```
