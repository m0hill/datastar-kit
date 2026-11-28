# Changelog

## Unreleased

### Added

- `no-server-capture` reports a `client(...)` function that uses a server variable, passes its function by name, uses the server's `this`, renders JSX, or calls `import()`. The function runs in the browser, so each of these fails there. Server values belong in the args object.
