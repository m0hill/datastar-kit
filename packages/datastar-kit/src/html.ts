import { isDatastarPresenceAttribute } from "./ds/attribute-metadata.js"

/**
 * A primitive value that can be serialized as an HTML attribute value.
 */
export type HtmlPropValue = string | number | boolean | null | undefined

/**
 * A readonly map of HTML attribute names to serializable values.
 */
export type HtmlProps = Readonly<Record<string, HtmlPropValue>>

interface RawHtml {
  readonly _tag: "RawHtml"
  readonly html: string
}

/**
 * A value that can be rendered by Datastar Kit's server-side HTML renderer.
 */
export type HtmlChild =
  | HtmlNode
  | RawHtml
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly HtmlChild[]

/**
 * A lightweight HTML element node built by `h()` and JSX.
 */
export interface HtmlNode {
  /** The HTML tag name to render. */
  readonly tag: string
  /** The attributes rendered on the opening tag. */
  readonly props: HtmlProps
  /** The child nodes rendered inside this element. */
  readonly children: readonly HtmlChild[]
}

/**
 * Error thrown when an HTML tag or attribute name cannot be rendered safely.
 */
export class HtmlNameError extends Error {
  constructor(
    readonly kind: "tag" | "attribute",
    readonly htmlName: string
  ) {
    super(`Invalid HTML ${kind} name: ${JSON.stringify(htmlName)}`)
  }
}

/**
 * Elements with no closing tag and no children.
 *
 * @internal
 */
export const voidTagNames = [
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr"
] as const

const voidTags = new Set<string>(voidTagNames)

const isRawHtml = (value: unknown): value is RawHtml =>
  typeof value === "object" && value !== null && "_tag" in value && value._tag === "RawHtml"

/** @internal */
export const isHtmlNode = (value: unknown): value is HtmlNode =>
  typeof value === "object" &&
  value !== null &&
  "tag" in value &&
  "props" in value &&
  "children" in value

const escapeHtmlText = (value: string): string =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")

const escapeHtmlAttribute = (value: string): string =>
  escapeHtmlText(value).replaceAll('"', "&quot;").replaceAll("'", "&#39;")

const tagNamePattern = /^[A-Za-z][A-Za-z0-9:-]*$/
const attributeNamePattern = /^[^\s"'<>/=]+$/

const assertTagName = (name: string): void => {
  if (!tagNamePattern.test(name)) {
    throw new HtmlNameError("tag", name)
  }
}

export const assertHtmlAttributeName = (name: string): void => {
  if (!attributeNamePattern.test(name)) {
    throw new HtmlNameError("attribute", name)
  }
}

/**
 * Attributes that render bare when true and are left out when false. `capture`, `download`,
 * `hidden`, and `popover` also take string values, which render as usual.
 *
 * @internal
 */
export const booleanAttributeNames = [
  "allowfullscreen",
  "async",
  "autofocus",
  "autoplay",
  "capture",
  "checked",
  "controls",
  "credentialless",
  "default",
  "defer",
  "disabled",
  "disablepictureinpicture",
  "disableremoteplayback",
  "download",
  "formnovalidate",
  "hidden",
  "inert",
  "ismap",
  "itemscope",
  "loop",
  "multiple",
  "muted",
  "nomodule",
  "novalidate",
  "open",
  "playsinline",
  "popover",
  "readonly",
  "required",
  "reversed",
  "selected",
  "shadowrootclonable",
  "shadowrootcustomelementregistry",
  "shadowrootdelegatesfocus",
  "shadowrootserializable",
  "webkitdirectory"
] as const

const booleanAttributes = new Set<string>(booleanAttributeNames)

const isPresenceAttribute = (name: string): boolean =>
  booleanAttributes.has(name.toLowerCase()) || isDatastarPresenceAttribute(name)

/** @internal Renders HTML attributes with a leading space when any attributes are present. */
export const renderHtmlAttributes = (props: HtmlProps): string => {
  const rendered: Array<string> = []

  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined) {
      continue
    }

    assertHtmlAttributeName(key)

    if (value === true) {
      rendered.push(isPresenceAttribute(key) ? key : `${key}="true"`)
      continue
    }

    if (value === false) {
      if (!isPresenceAttribute(key)) {
        rendered.push(`${key}="false"`)
      }
      continue
    }

    rendered.push(`${key}="${escapeHtmlAttribute(String(value))}"`)
  }

  return rendered.length === 0 ? "" : ` ${rendered.join(" ")}`
}

/**
 * Builds an HTML node from already-normalized attributes. Application code uses `h()` or JSX,
 * which type-check props and normalize Datastar values first.
 *
 * @internal
 */
export const htmlNode = (
  tag: string,
  props: HtmlProps = {},
  ...children: readonly HtmlChild[]
): HtmlNode => {
  assertTagName(tag)
  return {
    tag,
    props,
    children
  }
}

/**
 * Marks a string as trusted HTML so it is inserted without escaping.
 *
 * @remarks
 * This is a trust-boundary escape hatch. Only pass HTML that your application has already
 * sanitized or produced from a trusted source. User input must not be passed to this function.
 *
 * @param html Trusted HTML markup.
 * @returns A renderable HTML child that bypasses text escaping.
 */
export const unsafeHtml = (html: string): HtmlChild => ({
  _tag: "RawHtml",
  html
})

/**
 * Renders an HTML child tree to a string.
 *
 * @remarks
 * Text and attribute values are escaped by default. Use `unsafeHtml()` only for trusted markup that
 * should cross the escaping boundary deliberately.
 *
 * @param child The child tree to render.
 * @returns Serialized HTML markup.
 */
export const renderToString = (child: HtmlChild): string => {
  if (Array.isArray(child)) {
    return child.map(renderToString).join("")
  }

  if (child === null || child === undefined || typeof child === "boolean") {
    return ""
  }

  if (isRawHtml(child)) {
    return child.html
  }

  if (!isHtmlNode(child)) {
    return escapeHtmlText(String(child))
  }

  assertTagName(child.tag)
  const renderedProps = renderHtmlAttributes(child.props)

  if (voidTags.has(child.tag)) {
    return `<${child.tag}${renderedProps}>`
  }

  return `<${child.tag}${renderedProps}>${child.children.map(renderToString).join("")}</${child.tag}>`
}
