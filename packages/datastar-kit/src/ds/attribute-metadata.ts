type DatastarAttributeForm = "exact" | "key"
type DatastarAttributeKeyPolicy = "forbidden" | "optional" | "required"

export type DatastarModifierTarget =
  | "bind"
  | "case"
  | "ignore"
  | "init"
  | "intersect"
  | "interval"
  | "jsonSignals"
  | "on"
  | "signalPatch"

type DatastarAttributeDefinition = {
  readonly name: string
  readonly key: DatastarAttributeKeyPolicy
  readonly presence?: readonly DatastarAttributeForm[]
  readonly expression?: readonly DatastarAttributeForm[]
  readonly exactModifierTarget?: DatastarModifierTarget
  readonly keyedModifierTarget?: DatastarModifierTarget
  readonly signalNameValue?: boolean
  readonly signalFilterValue?: boolean
  /** Why the kit rejects the attribute in every form, with the typed fix. */
  readonly unsupported?: string
  /**
   * Set where a key names a new signal, which no typed ref points at. Given the signal's name,
   * returns how to write it with a typed ref instead.
   */
  readonly keyedSignalFix?: (signal: string) => string
}

/** Canonical Datastar attribute names and key, expression, presence, and modifier behavior. */
export const datastarAttributeDefinitions = [
  { name: "data-attr", key: "optional", expression: ["exact", "key"] },
  {
    name: "data-bind",
    key: "forbidden",
    exactModifierTarget: "bind",
    signalNameValue: true,
    keyedSignalFix: (signal: string) =>
      `Declare the field in a state and write data-bind={state.refs.${signal}}.`
  },
  {
    name: "data-class",
    key: "optional",
    expression: ["exact", "key"],
    keyedModifierTarget: "case"
  },
  {
    name: "data-computed",
    key: "optional",
    unsupported:
      "it creates signals no typed ref reads. Derive the value where it is read, such as data-text={client([cart], ({ $ }) => $.cart.items.length)}."
  },
  { name: "data-effect", key: "forbidden", expression: ["exact"] },
  {
    name: "data-ignore",
    key: "forbidden",
    presence: ["exact"],
    exactModifierTarget: "ignore"
  },
  { name: "data-ignore-morph", key: "forbidden", presence: ["exact"] },
  {
    name: "data-indicator",
    key: "forbidden",
    signalNameValue: true,
    keyedSignalFix: (signal: string) =>
      `Declare a boolean field, such as state("request", { ${signal}: false }), and write data-indicator={request.refs.${signal}}.`
  },
  {
    name: "data-init",
    key: "forbidden",
    expression: ["exact"],
    exactModifierTarget: "init"
  },
  {
    name: "data-json-signals",
    key: "forbidden",
    presence: ["exact"],
    exactModifierTarget: "jsonSignals",
    signalFilterValue: true
  },
  {
    name: "data-on",
    key: "required",
    expression: ["key"],
    keyedModifierTarget: "on"
  },
  {
    name: "data-on-intersect",
    key: "forbidden",
    expression: ["exact"],
    exactModifierTarget: "intersect"
  },
  {
    name: "data-on-interval",
    key: "forbidden",
    expression: ["exact"],
    exactModifierTarget: "interval"
  },
  {
    name: "data-on-signal-patch",
    key: "forbidden",
    expression: ["exact"],
    exactModifierTarget: "signalPatch"
  },
  { name: "data-on-signal-patch-filter", key: "forbidden", signalFilterValue: true },
  {
    name: "data-persist",
    key: "optional",
    presence: ["exact", "key"],
    signalFilterValue: true
  },
  { name: "data-preserve-attr", key: "forbidden" },
  {
    name: "data-query-string",
    key: "forbidden",
    presence: ["exact"],
    signalFilterValue: true
  },
  {
    name: "data-ref",
    key: "forbidden",
    signalNameValue: true,
    keyedSignalFix: (signal: string) =>
      `Write const ${signal} = ref("${signal}", "<tag>") and data-ref={${signal}}.`
  },
  { name: "data-scope-children", key: "forbidden", presence: ["exact"] },
  { name: "data-scroll-into-view", key: "forbidden", presence: ["exact"] },
  { name: "data-show", key: "forbidden", expression: ["exact"] },
  {
    name: "data-signals",
    key: "forbidden",
    expression: ["exact"],
    keyedSignalFix: (signal: string) =>
      `Declare it in a state, such as state("ui", { ${signal}: ... }), and put the state on the page with data-signals={ui}.`
  },
  { name: "data-style", key: "optional", expression: ["exact", "key"] },
  { name: "data-text", key: "forbidden", expression: ["exact"] }
] as const satisfies readonly DatastarAttributeDefinition[]

/** A canonical Datastar attribute resolved to its exact or keyed form. */
export type ResolvedDatastarAttribute =
  | {
      readonly definition: DatastarAttributeDefinition
      readonly form: "exact"
    }
  | {
      readonly definition: DatastarAttributeDefinition
      readonly form: "key"
      readonly key: string
    }

const appliesToForm = (
  forms: readonly DatastarAttributeForm[] | undefined,
  form: DatastarAttributeForm
): boolean => forms?.includes(form) ?? false

/** Returns the attribute name before any handwritten `__modifier` suffixes. */
export const datastarAttributeRoot = (name: string): string => name.split("__", 1)[0] ?? name

/** Resolves a modifier-free attribute name against the canonical Datastar attributes. */
const resolveDatastarAttributeRoot = (root: string): ResolvedDatastarAttribute | undefined => {
  const separator = root.indexOf(":")
  const name = separator === -1 ? root : root.slice(0, separator)
  const definition: DatastarAttributeDefinition | undefined = datastarAttributeDefinitions.find(
    (candidate) => candidate.name === name
  )
  if (definition === undefined) return undefined

  return separator === -1
    ? { definition, form: "exact" }
    : { definition, form: "key", key: root.slice(separator + 1) }
}

export const resolveDatastarAttribute = (name: string): ResolvedDatastarAttribute | undefined =>
  resolveDatastarAttributeRoot(datastarAttributeRoot(name))

/** Returns whether a name belongs to an HTML `data-*` attribute. */
export const isDatastarAttribute = (name: string): boolean => name.startsWith("data-")

/** Whether `true` renders the attribute bare, with no value. */
const isPresenceForm = (resolved: ResolvedDatastarAttribute): boolean =>
  appliesToForm(resolved.definition.presence, resolved.form)

/** Whether primitive values are Datastar expression source to serialize. */
export const isExpressionForm = (resolved: ResolvedDatastarAttribute): boolean =>
  appliesToForm(resolved.definition.expression, resolved.form)

export const takesSignalName = (resolved: ResolvedDatastarAttribute): boolean =>
  resolved.form === "exact" && resolved.definition.signalNameValue === true

export const takesSignalFilter = (resolved: ResolvedDatastarAttribute): boolean =>
  resolved.definition.signalFilterValue === true

export const modifierTargetOf = (
  resolved: ResolvedDatastarAttribute
): DatastarModifierTarget | undefined =>
  resolved.form === "exact"
    ? resolved.definition.exactModifierTarget
    : resolved.definition.keyedModifierTarget

export const isDatastarPresenceAttribute = (name: string): boolean => {
  const resolved = resolveDatastarAttribute(name)
  return resolved !== undefined && isPresenceForm(resolved)
}
