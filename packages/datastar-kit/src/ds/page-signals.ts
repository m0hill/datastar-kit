import type { HtmlChild, HtmlNode } from "../html.js"

/** What Datastar attributes read, and the signals they put on the page. */
export type SignalUse = {
  /** Top-level signals read, such as `form` for `$form.email`. */
  readonly reads: readonly string[]
  /** Top-level signals put on the page: states by `data-signals`, refs by `data-ref`. */
  readonly places: readonly string[]
  /** Set by an `unsafeExpression` `data-signals`, which may put signals nobody can list. */
  readonly opaque: boolean
}

export const noSignalUse: SignalUse = { reads: [], places: [], opaque: false }

export const mergeSignalUses = (uses: readonly SignalUse[]): SignalUse => ({
  reads: uses.flatMap((use) => use.reads),
  places: uses.flatMap((use) => use.places),
  opaque: uses.some((use) => use.opaque)
})

const usesByNode = new WeakMap<HtmlNode, SignalUse>()

/** Remembers what a built element's attributes read and place, for the page it ends up on. */
export const recordSignalUse = (node: HtmlNode, use: SignalUse): void => {
  usesByNode.set(node, use)
}

const isNode = (child: HtmlChild): child is HtmlNode =>
  child instanceof Object && !Array.isArray(child) && "tag" in child

const usesIn = (child: HtmlChild): readonly SignalUse[] => {
  if (Array.isArray(child)) return child.flatMap(usesIn)
  if (!isNode(child)) return []
  return [usesByNode.get(child) ?? noSignalUse, ...child.children.flatMap(usesIn)]
}

/**
 * Error thrown by `reply.page()` when the page reads a signal it never puts on itself: a state
 * with no `data-signals={state}`, or a `ref(...)` with no `data-ref={ref}`.
 */
export class UnplacedSignalError extends Error {
  constructor(readonly names: readonly string[]) {
    const listed = names.map((name) => `$${name}`).join(", ")
    super(
      `The page reads ${listed}, but never puts ${names.length === 1 ? "it" : "them"} on itself, so Datastar would read undefined. Put each state on an element with data-signals={${names[0]}}, such as <main>, and set each ref with data-ref={${names[0]}} on its element.`
    )
  }
}

/**
 * Checks that a page puts every state and ref it reads on itself.
 *
 * @throws {@link UnplacedSignalError} When it reads one it never puts there.
 */
export const assertPagePlacesSignals = (page: HtmlChild): void => {
  const use = mergeSignalUses(usesIn(page))
  if (use.opaque) return
  const placed = new Set(use.places)
  const unplaced = [...new Set(use.reads)].filter((name) => !placed.has(name))
  if (unplaced.length > 0) throw new UnplacedSignalError(unplaced)
}
