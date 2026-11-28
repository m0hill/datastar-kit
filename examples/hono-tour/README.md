# Hono tour

A notes app in one file, [`src/index.tsx`](src/index.tsx), that shows the whole datastar-kit API:

- named states (`note`, `search`) and a browser-only state (`_ui`);
- a route reading two states from one request;
- validation messages with `read.validate` and `invalid`;
- `toggle()` to flip a signal with no function;
- browser code as TypeScript with `client(...)`, server values passed as args, and the `del`
  fetch action;
- an element `ref(...)` focused by a keyboard shortcut;
- a `reply.live` stream that updates the total in every open tab.

```sh
pnpm --filter @datastar-kit/example-hono-tour dev
```
