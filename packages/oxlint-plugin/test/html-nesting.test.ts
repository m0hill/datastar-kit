import { describe, expect, it } from "vitest"
import { lint } from "./lint.ts"

const closes = (child: string, parent: string): string =>
  `<${child}> inside <${parent}>: the HTML parser closes the <${parent}> first, so the browser's DOM will not match this markup`

describe("datastar-kit/html-nesting", () => {
  it("reports nesting the HTML parser rewrites, through fragments, expressions and callbacks", async () => {
    expect(await lint("html-nesting", "nesting.tsx")).toEqual([
      `6: ${closes("div", "p")}`,
      `10: ${closes("ul", "p")}`,
      `13: ${closes("section", "p")}`,
      `16: ${closes("a", "a")}`,
      "21: <form> inside <form>: the HTML parser drops the inner <form> tag, so the browser's DOM will not match this markup",
      `25: ${closes("button", "button")}`,
      `30: ${closes("li", "li")}`,
      `35: ${closes("h2", "h1")}`,
      "38: <tr> inside <table>: the HTML parser inserts <tbody> around it, so the browser's DOM will not match this markup",
      "42: <tr> inside <table>: the HTML parser inserts <tbody> around it, so the browser's DOM will not match this markup",
      "49: <td> inside <tbody>: the HTML parser inserts <tr> around it, so the browser's DOM will not match this markup",
      "53: <div> inside <table>: the HTML parser moves it out of the <table>, so the browser's DOM will not match this markup",
      "57: Text inside <tr>: the HTML parser moves it out of the <tr>, so the browser's DOM will not match this markup",
      "61: Text inside <colgroup>: the HTML parser moves it out of the <colgroup>, so the browser's DOM will not match this markup"
    ])
  })

  it("stops at components and accepts nesting the parser keeps", async () => {
    expect(await lint("html-nesting", "nesting-clean.tsx")).toEqual([])
  })
})
