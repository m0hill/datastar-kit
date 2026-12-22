# Changelog

## 0.2.1 - 2026-12-23

### Added

- Support for Effect 4.2, alongside 4.1.

## 0.2.0 - 2026-12-23

### Changed

- **Breaking:** requires datastar-kit 0.9.0 or newer, which names every `state(...)`.
- **Breaking:** `read.decode(state, schema)` now takes the `state(...)` to read and decodes only that state's signals, matching datastar-kit's named state. The schema describes the state's own fields.
- **Breaking:** the schema passed to `read.decode` may only read what the browser sends: the state's fields, minus the ones starting with `_`. A key outside those, such as a misspelling, is now a type error that names its path, inside nested objects and array items too. So is an encoded type that cannot match the field's, such as `Schema.Number` for a text field.
- **Breaking:** passing `read.decode` a state whose name starts with `_`, such as `state("_menu", ...)`, is a type error, as in datastar-kit's `read.validate`: the browser sends none of it.
- **Breaking:** `read.flattenError(error)` is removed. Write `read.flattenIssues(read.issues(error))`, with datastar-kit's `read.flattenIssues`.
- A route that leaves `SignalReadError` unhandled now answers `400` instead of `500`, as Effect does for a `SchemaError`. Catch either one only to show something on the page.

### Added

- `read.issues(error)` returns a `SchemaError`'s issues for datastar-kit's `state.invalid(...)`: `reply.signals(form.invalid(read.issues(error)))`.

## 0.1.0 - 2026-11-21

### Added

- First release. `read.signals` reads the current request's Datastar signals through Effect's cached body, and `read.decode(schema)` decodes them with an Effect schema, failing with `SignalReadError` or `SchemaError`. `read.flattenError` groups a `SchemaError`'s messages into `{ form, fields }`. `reply.page`, `patch`, `signals`, `remove`, `navigate`, `done`, and `stream` return Effects of datastar-kit's responses as `HttpServerResponse`s; `navigate` fails with `NavigationError` for an unsafe URL, and `stream` turns an Effect `Stream` of events into an SSE response that stops when the client disconnects.
