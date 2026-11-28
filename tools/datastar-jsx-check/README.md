# Datastar JSX checker

Private workspace checker for JSX mistakes that TypeScript deliberately permits, especially unknown
attribute names containing hyphens, and element nesting that the browser's HTML parser rewrites.

```sh
pnpm check:jsx-attributes
```

The default CLI run checks all TypeScript projects under `packages/` and `examples/`; the root
`pnpm typecheck` command runs it after ordinary TypeScript checks. Pass explicit tsconfig paths to
check a selected project.

## Module shape

- `check.ts` is the functional core: `checkProgram(program)` returns structured diagnostics.
- `html-nesting.ts` holds the nesting rules: a `<div>` in a `<p>`, nested `<a>`, `<form>`, `<button>`,
  or `<li>`, table parts outside the table element that holds them, text or other elements inside
  table parts, and HTML tags such as `<div>` inside `<svg>`. Each is a case where the parser changes
  the tree, so the DOM no longer matches the server's HTML and Datastar patches can morph the wrong
  elements. Nesting the parser keeps as written is not reported. `html-nesting.browser.test.ts`
  checks the rules against Chromium's parser, which decides what counts as rewritten.
- `load-project.ts` adapts a tsconfig into a TypeScript `Program`.
- `cli.ts` owns workspace defaults, diagnostic rendering, and the process exit code.
- `attribute-name.ts` inspects rendered Datastar attribute names: canonical names, keys, modifier
  suffixes, and typo suggestions, from the SDK's attribute metadata.
- `fixtures/` and `check.test.ts` cover registrations, path mappings, runtime-safe direct and spread
  attributes, primitive datasets, typo suggestions, keys, modifier compatibility, unregistered custom-element references, HTML nesting (`fixtures/nesting.tsx`), and
  locations; `attribute-name.test.ts` covers name inspection.

The checker uses TypeScript's contextual JSX types, so module-augmented `CustomJsxAttributes` and
`CustomJsxElements` are the registration seam. It also rejects rich non-`data-*` values that the
server renderer cannot serialize. Canonical Datastar names, keys, and modifier compatibility come from
the same attribute metadata the JSX runtime and HTML renderer use. Modifier value-tag grammar is deferred until the runtime and checker can share one parser
instead of maintaining parallel rules.

The checker requires custom elements to be registered through `CustomJsxElements` before they use
`data-ref`; otherwise their loose JSX props cannot prove that the signal accepts the element value.

This remains workspace-private until its CLI, configuration, TypeScript compatibility, project
loading, performance, and diagnostic contracts are stable enough to publish.

## Diagnostics

Each diagnostic prints its code, a fix, and a link to its entry here:

```text
src/page.tsx:12:10 - error unknown-datastar-attribute: Unknown Datastar attribute "data-shwo". Did you mean "data-show"?
  fix: Correct the name, or register a Datastar plugin attribute in CustomJsxAttributes.
  docs: tools/datastar-jsx-check/README.md#unknown-datastar-attribute
```

### `unknown-aria-attribute`

The `aria-*` name is not a WAI-ARIA attribute, so assistive technology ignores it.

```tsx
<button aria-labl="Close" />  // before
<button aria-label="Close" /> // after
```

### `unknown-datastar-attribute`

The `data-*` name is close to a Datastar attribute but is not one, so Datastar ignores it.

```tsx
<div data-shwo={open} /> // before
<div data-show={open} /> // after
```

A Datastar plugin attribute is registered in `CustomJsxAttributes` instead:

```tsx
declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxAttributes {
    "data-focus-when"?: Expr<boolean>
  }
}
```

### `invalid-datastar-attribute`

Datastar would ignore or misread the name. The checker uses the same rules as rendering, which
throws `DatastarAttributeError` for these names, and the message names the fix: a missing or
forbidden `:key`, old syntax such as `data-on-click`, a `__modifier` suffix, an uppercase key, or a
keyed form that creates a signal with no typed ref.

```tsx
<button data-on={post("/save")} />                              // before: data-on needs an event
<button data-on:click={post("/save")} />                        // after

<button data-on-click={post("/save")} />                        // before: old syntax
<button data-on:click={post("/save")} />                        // after

<form data-on:submit__prevent={post("/save")} />                // before: suffix in the name
<form data-on:submit={mod(post("/save"), { prevent: true })} /> // after
```

### `unsupported-rich-attribute`

A non-`data-*` attribute that TypeScript does not type, such as a prop on an unregistered custom
element, gets an object, array, or expression. The server renderer can only write strings, numbers,
and booleans there.

```tsx
<status-widget config={{ mode: "compact" }} /> // before
<status-widget config="compact" />             // after
```

### `unregistered-rich-data-attribute`

A custom `data-*` attribute gets an object, array, or expression, but no registration says how it
renders.

```tsx
<div data-config={{ mode: "compact" }} />  // before
<div data-config="compact" />              // after, as a primitive
```

Or register it with its value type in `CustomJsxAttributes`.

### `unregistered-custom-element-ref`

`data-ref` on an unregistered custom element cannot know the element's type, so the signal type is
unchecked.

```tsx
<status-widget data-ref={widget} />
```

Register the element, and the same `data-ref` is typed:

```tsx
declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxElements {
    "status-widget": { mode: "compact" | "full" }
  }
}
```

### `unknown-vendor-attribute`

A hyphenated attribute that is not `aria-*` or `data-*`, such as one used by another library, is not
registered.

```tsx
<div hx-get="/fragment" />
```

Register it to accept it:

```tsx
declare module "datastar-kit/jsx-runtime" {
  interface CustomJsxAttributes {
    "hx-get"?: string
  }
}
```

### `invalid-html-nesting`

The browser's HTML parser rewrites this nesting, so the DOM no longer matches the HTML the server
sent and Datastar patches can morph the wrong elements.

```tsx
<p><div>Saved</div></p>     // before: the parser closes the <p> before the <div>
<p><span>Saved</span></p>   // after

<table><tr><td /></tr></table>                // before: the parser inserts a <tbody>
<table><tbody><tr><td /></tr></tbody></table> // after

<div><tr><td /></tr></div>                    // before: the parser drops <tr> outside a table
<table><tbody><tr><td /></tr></tbody></table> // after

<svg><div>Saved</div></svg>                                          // before: the parser closes the <svg>
<svg><foreignObject><div>Saved</div></foreignObject></svg>           // after
```
