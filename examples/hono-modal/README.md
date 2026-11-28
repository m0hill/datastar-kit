# Hono modal example

Minimal Hono + TSX example showing a server-rendered native `<dialog>` controlled by a Datastar signal.

- `serveStatic` serves `static/styles.css`.
- `get("/modal")` patches the dialog into `#modal-slot` and opens it by sending `_modal.open`.
- `_modal.open` drives `showModal()` / `close()` with `data-effect`. Its name starts with `_`, so it stays in the browser: the server sends it but never reads it.

## Run

From the repository root:

```sh
pnpm run dev:hono-modal
```

Open <http://localhost:3000>.
