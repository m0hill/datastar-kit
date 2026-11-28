# Datastar syntax check

A syntax playground with no server: one TSX file that uses many Datastar attributes, so their types and rendered output can be checked in one place.

It puts three states on one page, `signup`, `search`, and the browser-only `_ui`, and reads them through refs, `errors`, signal filters, and `client(...)` functions.

```tsx
import { client, get, mod, post } from "datastar-kit"

data-on:submit={mod(post("/signup"), { prevent: true })}
data-on:input={mod(get("/search"), { debounce: "200ms" })}
data-signals={[signup, search, ui]}
data-ignore={mod({ self: true })}
data-text={client([search], ({ $ }) => `Search: ${$.search.query}`)}
```

Use one-argument `mod({ ... })` only for presence attributes with no explicit value, such as `data-ignore__self`. Use `mod(value, { ... })` for value-bearing attributes.

Run the type check with:

```sh
pnpm --filter @datastar-kit/example-syntax-check typecheck
```
