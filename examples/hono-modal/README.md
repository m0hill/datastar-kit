# Hono modal example

Run `pnpm run dev:hono-modal` from the repository root and open <http://localhost:3000> in a browser with HTML button command support.

The page includes the dialog. `command="show-modal"` opens it, Cancel has `command="close"`, and the browser handles focus and Escape. Browsers supporting `closedby="any"` also dismiss on a backdrop click.

Confirm submits a `method="dialog"` form. Listen for the submit event on the surrounding dialog so the form keeps its native close behavior. Starting the request on the button's click would disable it before it could submit.

While the POST is in flight, `data-indicator` supplies the only local signal. Reopening the dialog shows Confirm disabled. The previous result stays visible until the server patches it.

Run `pnpm --filter @datastar-kit/example-hono-modal test` in the workspace to check focus, dismissal and a delayed response in Chromium.
