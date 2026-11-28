import { describe, expect, it } from "vitest"
import { HtmlNameError, renderToString, unsafeHtml } from "../src/index.js"
import type { HtmlChild, HtmlPropValue } from "../src/index.js"
import { jsx as runtimeJsx } from "../src/jsx-runtime.js"

// Untyped callers, such as plain JavaScript or a cast, still reach the renderer.
const node = (
  tag: string,
  props: Readonly<Record<string, HtmlPropValue>> = {},
  ...children: HtmlChild[]
) => runtimeJsx(tag, { ...props, children })

describe("HTML rendering boundary", () => {
  it("escapes text by default and requires explicit unsafe HTML", () => {
    expect(renderToString(node("p", {}, "<script>alert(1)</script>"))).toBe(
      "<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>"
    )
    expect(renderToString(node("p", {}, unsafeHtml("<strong>trusted</strong>")))).toBe(
      "<p><strong>trusted</strong></p>"
    )
  })

  it("escapes attribute values so they cannot break out of the quoted value", () => {
    expect(renderToString(node("a", { title: `" onmouseover="alert(1)' <&>`, tabindex: 0 }))).toBe(
      '<a title="&quot; onmouseover=&quot;alert(1)&#39; &lt;&amp;&gt;" tabindex="0"></a>'
    )
  })

  it("omits null and undefined attributes", () => {
    expect(renderToString(node("a", { href: null, title: undefined, id: "" }))).toBe(
      '<a id=""></a>'
    )
  })

  it("rejects unsafe tag and rendered attribute names", () => {
    expect(() => node('div onclick="alert(1)"')).toThrow(HtmlNameError)

    expect(() => renderToString(node("button", { 'data-x" onclick="alert(1)': true }))).toThrow(
      HtmlNameError
    )

    expect(() => renderToString(node("button", { 'data-x" onclick="alert(1)': false }))).toThrow(
      HtmlNameError
    )
  })

  it("renders boolean attributes as presence-only attributes", () => {
    expect(renderToString(node("button", { disabled: true }, "Save"))).toBe(
      "<button disabled>Save</button>"
    )
    expect(renderToString(node("button", { disabled: false }, "Save"))).toBe(
      "<button>Save</button>"
    )
    expect(renderToString(node("details", { open: true }))).toBe("<details open></details>")
    expect(renderToString(node("details", { open: false }))).toBe("<details></details>")
    expect(renderToString(node("div", { popover: true }))).toBe("<div popover></div>")
    expect(renderToString(node("div", { popover: false }))).toBe("<div></div>")
    expect(renderToString(node("div", { popover: "manual" }))).toBe('<div popover="manual"></div>')
    expect(renderToString(node("a", { download: true }, "Download"))).toBe(
      "<a download>Download</a>"
    )
    expect(renderToString(node("a", { download: "report.csv" }, "Download"))).toBe(
      '<a download="report.csv">Download</a>'
    )
    expect(renderToString(node("input", { type: "file", capture: false }))).toBe(
      '<input type="file">'
    )
    expect(renderToString(node("input", { DISABLED: true }))).toBe("<input DISABLED>")
  })

  it("renders boolean values on string-valued attributes", () => {
    expect(renderToString(node("div", { "aria-hidden": false, "aria-expanded": true }))).toBe(
      '<div aria-hidden="false" aria-expanded="true"></div>'
    )
    expect(renderToString(node("div", { draggable: false, contenteditable: true }))).toBe(
      '<div draggable="false" contenteditable="true"></div>'
    )
    expect(renderToString(node("div", { "data-enabled": false, "data-active": true }))).toBe(
      '<div data-enabled="false" data-active="true"></div>'
    )
  })

  it("renders boolean children as empty strings", () => {
    expect(renderToString(true)).toBe("")
    expect(renderToString(false)).toBe("")
    expect(renderToString(node("div", {}, true, "x", false))).toBe("<div>x</div>")
  })
})
