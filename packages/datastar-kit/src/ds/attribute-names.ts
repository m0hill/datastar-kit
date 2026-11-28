import {
  datastarAttributeDefinitions,
  datastarAttributeRoot,
  resolveDatastarAttribute,
  type ResolvedDatastarAttribute
} from "./attribute-metadata.js"

// Datastar turns the key `first-name` into the signal `firstName`.
const camelKey = (key: string): string =>
  key.replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase())

// Keyed forms that create a signal named by the key, which no typed ref points at.
const keyedSignalFix = (attribute: string, key: string): string | undefined => {
  const name = camelKey(key)
  switch (attribute) {
    case "data-bind":
      return `it creates a signal with no typed ref. Declare the field in a state and write data-bind={state.refs.${name}}.`
    case "data-signals":
      return `it creates a signal with no typed ref. Declare it in a state, such as state("ui", { ${name}: ... }), and put the state on the page with data-signals={ui}.`
    case "data-indicator":
      return `it creates a signal with no typed ref. Declare a boolean field, such as state("request", { ${name}: false }), and write data-indicator={request.refs.${name}}.`
    case "data-ref":
      return `it creates a signal with no typed ref. Write const ${name} = ref("${name}", "<tag>") and data-ref={${name}}.`
    default:
      return undefined
  }
}

/** How an attribute name reads to Datastar. */
export type DatastarAttributeName =
  /** Datastar would ignore or misread it; `problem` says why and names the fix. */
  | { readonly _tag: "invalid"; readonly problem: string }
  | { readonly _tag: "datastar"; readonly resolved: ResolvedDatastarAttribute }
  /** Not Datastar's own, such as `data-testid` or `id`. */
  | { readonly _tag: "custom" }

// Datastar 1.0 writes keys after a colon. `data-on-click` and `data-attr-disabled` are older
// syntax that Datastar now ignores without a word.
const oldSyntaxProblem = (root: string): string | undefined => {
  const prefixed = datastarAttributeDefinitions
    .filter((definition) => root.startsWith(`${definition.name}-`))
    .reduce<(typeof datastarAttributeDefinitions)[number] | undefined>(
      (longest, definition) =>
        longest === undefined || definition.name.length > longest.name.length
          ? definition
          : longest,
      undefined
    )
  if (prefixed === undefined) return undefined
  // A longer attribute of Datastar's own, such as data-on-intersect, is not old syntax.
  if (resolveDatastarAttribute(root) !== undefined) return undefined
  const key = root.slice(prefixed.name.length + 1)
  const fix = keyedSignalFix(prefixed.name, key)
  const instead =
    fix !== undefined
      ? `Instead, ${fix} `
      : prefixed.key === "forbidden"
        ? ""
        : `Write the key after a colon: ${prefixed.name}:${key}. `
  return `Datastar ignores this name. ${instead}If this is your own attribute, give it a name that does not start with ${prefixed.name}-.`
}

const resolvedProblem = (name: string, resolved: ResolvedDatastarAttribute): string | undefined => {
  const root = datastarAttributeRoot(name)
  if (name !== root) {
    return `write modifiers with mod(value, { ... }) on ${root}, not as __ suffixes in the name.`
  }

  const { definition } = resolved
  if (definition.unsupported !== undefined) return definition.unsupported
  if (resolved.form === "exact") {
    return definition.key === "required"
      ? `${definition.name} needs a key, such as ${definition.name}:click.`
      : undefined
  }

  const fix = keyedSignalFix(definition.name, resolved.key)
  if (fix !== undefined) return fix
  if (definition.key === "forbidden") {
    return `${definition.name} takes no key. Write ${definition.name}.`
  }
  if (resolved.key === "") {
    return `${definition.name} needs a key after the colon, such as ${definition.name}:click.`
  }
  if (/[A-Z]/.test(resolved.key)) {
    return `HTML lowercases attribute names, so Datastar would see ${definition.name}:${resolved.key.toLowerCase()}. Write the key in lowercase kebab-case.`
  }
  const written =
    definition.name === "data-attr" ? resolveDatastarAttribute(resolved.key) : undefined
  if (written !== undefined) {
    const target = written.definition.name
    return `this writes a ${target} attribute in the browser, where nothing checks it. Write ${target} on the element directly, with a typed value.`
  }
  if (definition.name === "data-on" && resolved.key.includes(".")) {
    return `write modifiers with mod(value, { ... }) on data-on:${resolved.key.split(".", 1)[0]}, not after a dot.`
  }
  return undefined
}

/** Classifies an attribute name as Datastar reads it, with the fix for one it would misread. */
export const classifyDatastarAttributeName = (name: string): DatastarAttributeName => {
  const resolved = resolveDatastarAttribute(name)
  if (resolved === undefined) {
    const problem = oldSyntaxProblem(datastarAttributeRoot(name))
    return problem === undefined ? { _tag: "custom" } : { _tag: "invalid", problem }
  }
  const problem = resolvedProblem(name, resolved)
  return problem === undefined ? { _tag: "datastar", resolved } : { _tag: "invalid", problem }
}
