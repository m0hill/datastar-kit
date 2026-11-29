import { isHtmlNode, type HtmlChild, type HtmlNode } from "../html.js"
import { rootOf } from "./signals.js"
import { errorsKey, formErrorKey } from "./state.js"

/** What Datastar attributes read, and the signals they put on the page. */
export type SignalUse = {
  /** Signals read, as a path such as `form.email` or a top-level name such as `form`. */
  readonly reads: readonly string[]
  /** Top-level signals put on the page: states by `data-signals`, refs by `data-ref`. */
  readonly places: readonly string[]
}

export const noSignalUse: SignalUse = { reads: [], places: [] }

export const mergeSignalUses = (uses: readonly SignalUse[]): SignalUse => ({
  reads: uses.flatMap((use) => use.reads),
  places: uses.flatMap((use) => use.places)
})

const usesByNode = new WeakMap<HtmlNode, SignalUse>()

/** Remembers what a built element's attributes read and place, for the page it ends up on. */
export const recordSignalUse = (node: HtmlNode, use: SignalUse): void => {
  usesByNode.set(node, use)
}

const usesIn = (child: HtmlChild): readonly SignalUse[] => {
  if (Array.isArray(child)) return child.flatMap(usesIn)
  if (!isHtmlNode(child)) return []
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

// The states whose field messages a page shows without the message about the whole state.
const statesMissingFormMessage = (reads: readonly string[]): readonly string[] => {
  const shown = new Map<string, Set<string>>()
  for (const read of reads) {
    const [state, key, message] = read.split(".")
    if (state === undefined || key !== errorsKey || message === undefined) continue
    shown.set(state, (shown.get(state) ?? new Set()).add(message))
  }
  return [...shown].flatMap(([state, messages]) => (messages.has(formErrorKey) ? [] : [state]))
}

/**
 * Checks that a page puts every state and ref it reads on itself, each one only once, and that a
 * page showing a state's field messages also shows its message about the whole state.
 *
 * @throws {@link UnplacedSignalError} When it reads one it never puts there.
 * @throws {TypeError} When it puts one there twice, since both would share one signal, or when it
 *   shows a state's field messages without `errors._form`.
 */
export const assertPagePlacesSignals = (page: HtmlChild): void => {
  const use = mergeSignalUses(usesIn(page))
  const placed = new Set<string>()
  const repeated = new Set<string>()
  for (const name of use.places) (placed.has(name) ? repeated : placed).add(name)
  if (repeated.size > 0) {
    const listed = [...repeated].map((name) => `$${name}`).join(", ")
    throw new TypeError(
      `The page puts ${listed} on itself more than once. Each placement names the same signal, so only one takes effect: a second data-signals sets no values, and a second data-ref replaces the first element. Put each state and ref on the page once. To change a state's values afterwards, send reply.signals(state.patch(values)).`
    )
  }
  const unplaced = [...new Set(use.reads.map(rootOf))].filter((name) => !placed.has(name))
  if (unplaced.length > 0) throw new UnplacedSignalError(unplaced)
  const [unshown] = statesMissingFormMessage(use.reads)
  if (unshown !== undefined) {
    throw new TypeError(
      `The page shows field messages of the state ${unshown}, but never its errors.${formErrorKey}. A message about no one field, such as one from a schema's refine or a request that sent none of the state's signals, goes there and would show nowhere. Add <small data-text={${unshown}.errors.${formErrorKey}} /> to the form.`
    )
  }
}
