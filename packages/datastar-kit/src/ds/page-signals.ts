import type { HtmlChild, HtmlNode } from "../html.js"
import { ExprBase } from "./expression.js"
import { isDatastarModifiedValue } from "./modifiers.js"
import { Signal } from "./signals.js"
import { isState } from "./state.js"

/** What one element's Datastar attributes read, and the signals they put on the page. */
type SignalUse = {
  /** Top-level signals read, such as `form` for `$form.email`. */
  readonly reads: readonly string[]
  /** Top-level signals put on the page: states by `data-signals`, refs by `data-ref`. */
  readonly places: readonly string[]
  /** Set by an `unsafeExpression` `data-signals`, which may put signals nobody can list. */
  readonly opaque: boolean
}

const noUse: SignalUse = { reads: [], places: [], opaque: false }

const usesByNode = new WeakMap<HtmlNode, SignalUse>()

const rootsIn = (value: unknown): readonly string[] => {
  if (isDatastarModifiedValue(value)) return rootsIn(value.value)
  if (value instanceof ExprBase) return value.signalRoots()
  if (isState(value)) return [value.name]
  if (Array.isArray(value)) return value.flatMap(rootsIn)
  // Maps and filters, such as data-class={{ open: menu.refs.open }}.
  if (value instanceof Object && !(value instanceof RegExp)) {
    return Object.values(value).flatMap(rootsIn)
  }
  return []
}

const useOfProp = (name: string, value: unknown): SignalUse => {
  if (name === "data-signals") {
    const states = isState(value) ? [value] : value
    if (Array.isArray(states) && states.every(isState)) {
      return { reads: [], places: states.map((state) => state.name), opaque: false }
    }
    return { reads: [], places: [], opaque: value instanceof ExprBase }
  }
  if (name === "data-ref" && value instanceof Signal) {
    return { reads: [], places: [value.name], opaque: false }
  }
  return name.startsWith("data-") ? { reads: rootsIn(value), places: [], opaque: false } : noUse
}

/** Remembers what a built element's attributes read and place, from the props as written. */
export const recordSignalUse = (
  node: HtmlNode,
  props: readonly (readonly [name: string, value: unknown])[]
): void => {
  const uses = props.map(([name, value]) => useOfProp(name, value))
  usesByNode.set(node, {
    reads: uses.flatMap((use) => use.reads),
    places: uses.flatMap((use) => use.places),
    opaque: uses.some((use) => use.opaque)
  })
}

const isNode = (child: HtmlChild): child is HtmlNode =>
  child instanceof Object && !Array.isArray(child) && "tag" in child

const usesIn = (child: HtmlChild): readonly SignalUse[] => {
  if (Array.isArray(child)) return child.flatMap(usesIn)
  if (!isNode(child)) return []
  return [usesByNode.get(child) ?? noUse, ...child.children.flatMap(usesIn)]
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
  const uses = usesIn(page)
  if (uses.some((use) => use.opaque)) return
  const placed = new Set(uses.flatMap((use) => use.places))
  const unplaced = [...new Set(uses.flatMap((use) => use.reads))].filter(
    (name) => !placed.has(name)
  )
  if (unplaced.length > 0) throw new UnplacedSignalError(unplaced)
}
