# @datastar-kit/oxlint-plugin

Lint rules for [datastar-kit](https://datastar-kit.dev) apps. Each one catches code that compiles and renders without an error, then fails in the browser. They run in [Oxlint](https://oxc.rs/docs/guide/usage/linter) through `jsPlugins`, and in ESLint as a regular plugin.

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

## `html-nesting`

The server sends the markup as written, but the browser's HTML parser rewrites some nestings: it closes a `<p>` before a `<div>`, inserts the `<tbody>` a `<tr>` needs, and moves text out of a `<tr>`. The browser's DOM then differs from the JSX, so Datastar morphs and selectors find elements where the code did not put them.

```tsx
// Reported: the parser closes the <p> before the <div>.
<p>
  <div>Saved</div>
</p>

// Fine.
<p>
  <span>Saved</span>
</p>
```

The rule follows elements through fragments, `{...}` expressions and callbacks such as `rows.map(...)`. It stops at a component, since what renders around a component is unknown where it is defined.

## `attribute-names`

An attribute name that is misspelled, or that Datastar would misread, renders fine and then does nothing in the browser. The rule reports:

- a misspelled Datastar attribute, such as `data-shwo`, with the name it likely meant;
- an `aria-*` name that is not in WAI-ARIA, such as `aria-labl`;
- a Datastar name Datastar would ignore or misread, such as `data-on-click` or a `__` modifier, with the fix.

Other `data-*` names are custom attributes and are fine. Components are skipped, since they take props, not attributes.

## Setup

```sh
pnpm add -D @datastar-kit/oxlint-plugin
```

Oxlint, in `.oxlintrc.json`:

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

ESLint, in `eslint.config.js`:

```js
import datastarKit from "@datastar-kit/oxlint-plugin"

export default [
  {
    plugins: { "datastar-kit": datastarKit },
    rules: {
      "datastar-kit/no-server-capture": "error",
      "datastar-kit/html-nesting": "error",
      "datastar-kit/attribute-names": "error"
    }
  }
]
```
