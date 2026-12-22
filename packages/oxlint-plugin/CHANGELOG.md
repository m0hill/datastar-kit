# Changelog

## 0.1.0 - 2026-12-23

First release.

### Added

- `no-server-capture` reports a `client(...)` function that uses a server variable, passes its function by name, uses the server's `this`, renders JSX, or calls `import()`. The function runs in the browser, so each of these fails there. Server values belong in the args object.
- `html-nesting` reports JSX nesting the HTML parser rewrites, such as a `<div>` inside a `<p>` or a `<tr>` directly inside a `<table>`.
- `attribute-names` reports a misspelled Datastar or ARIA attribute, with the likely name, and a Datastar name Datastar would ignore or misread.
