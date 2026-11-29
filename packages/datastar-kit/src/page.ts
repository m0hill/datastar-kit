import { assertPagePlacesSignals } from "./ds/page-signals.js"
import { htmlNode, renderToString, type HtmlChild } from "./html.js"

/**
 * Options for the full HTML document rendered by `reply.page()`.
 */
export interface PageOptions {
  /** Language rendered on the root `<html>` element. @defaultValue `"en"` */
  readonly lang?: string
  /** Children rendered into the document `<head>`. */
  readonly head?: HtmlChild | readonly HtmlChild[]
  /** Optional document title rendered before additional head children. */
  readonly title?: string
  /**
   * Per-request CSP nonce rendered as `data-nonce` on the root `<html>` element, which turns on
   * Datastar's CSP mode so Datastar's own expressions run without `unsafe-eval`. Send a matching
   * `Content-Security-Policy` `script-src` directive, and generate a new nonce for every page.
   * Requires Datastar 1.0.3 or newer; older runtimes ignore it.
   *
   * A page that uses `client(...)` still needs `'unsafe-eval'` in `script-src`: the browser builds
   * each client function from its source.
   *
   * @see https://data-star.dev/reference/security#csp-mode
   */
  readonly nonce?: string
}

/**
 * Renders a full HTML document, as `reply.page()` sends it.
 *
 * @param body Children rendered inside the document `<body>`.
 * @param options Document rendering options.
 * @returns Serialized HTML document markup, starting with `<!doctype html>`.
 * @throws {@link UnplacedSignalError} When the page reads a state or ref it never puts on itself.
 * @throws {TypeError} When the page puts a state or ref on itself twice, or shows a state's field
 *   messages without its `errors._form`.
 */
export const renderPage = (
  body: HtmlChild | readonly HtmlChild[],
  options: PageOptions = {}
): string => {
  const page = htmlNode(
    "html",
    { lang: options.lang ?? "en", "data-nonce": options.nonce },
    htmlNode(
      "head",
      {},
      options.title === undefined ? null : htmlNode("title", {}, options.title),
      options.head
    ),
    htmlNode("body", {}, body)
  )
  assertPagePlacesSignals(page)
  return `<!doctype html>${renderToString(page)}`
}
